-- =====================================================================
-- 0004: what the phone app needs to run without claude.ai
--   * Compete (leaderboards, cheers, posts, likes) and reports
--   * leaderboard names with a word filter
--   * photo storage for posts
--   * a daily cap on AI scans
-- Every phone gets an anonymous Supabase account on first launch
-- (Authentication > Providers > Anonymous sign-ins: ON).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Compete documents: one row per person per collection, mirroring how
-- the app already stores them ("players/<id>", "posts/<id>", ...).
-- ---------------------------------------------------------------------
create table public.app_docs (
  collection  text not null check (collection in ('players','cheers','posts','likes','reports')),
  id          uuid not null references auth.users(id) on delete cascade,
  data        jsonb not null default '{}'::jsonb check (pg_column_size(data) < 200000),
  updated_at  timestamptz not null default now(),
  primary key (collection, id)
);
alter table public.app_docs enable row level security;

-- Everyone signed in can see Compete; reports are private to the reporter and admins.
create policy app_docs_read on public.app_docs for select to authenticated
  using (collection <> 'reports' or id = auth.uid() or public.is_admin());
-- You can only write your own documents.
create policy app_docs_insert on public.app_docs for insert to authenticated
  with check (id = auth.uid());
-- Admins can edit others' posts, players and reports (to remove content after a report).
create policy app_docs_update on public.app_docs for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
create policy app_docs_delete on public.app_docs for delete to authenticated
  using (id = auth.uid() or public.is_admin());

-- Captions on posts go through the same word filter as names.
create or replace function public.is_bad_text(t text) returns boolean
language sql immutable as $$
  select coalesce(lower(regexp_replace(t, '[^a-zA-Z0-9@ ]', ' ', 'g')) ~
    '\m(f+u+c+k+\w*|sh[i1]t\w*|b[i1]tch\w*|c+u+n+t+\w*|n[i1]gg\w*|f[a@]gg?\w*|wh[o0]re\w*|slut\w*|r[e3]t[a@]rd\w*|d[i1]ck\w*|c[o0]ck\w*|pussy\w*|porn\w*|nud[e3]s?|kys)\M', false)
$$;

create or replace function public.app_docs_guard() returns trigger
language plpgsql as $$
declare it jsonb;
begin
  new.updated_at := now();
  if new.collection = 'posts' and not public.is_admin() then
    for it in select * from jsonb_array_elements(coalesce(new.data->'items','[]'::jsonb)) loop
      if public.is_bad_text(it->>'cap') then
        raise exception 'Keep captions friendly' using errcode = '22023';
      end if;
    end loop;
  end if;
  return new;
end $$;
create trigger app_docs_guard before insert or update on public.app_docs
  for each row execute function public.app_docs_guard();

-- Live updates for leaderboards and the feed.
do $$ begin
  alter publication supabase_realtime add table public.app_docs;
exception when undefined_object then null; when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------
-- Leaderboard names
-- ---------------------------------------------------------------------
create or replace view public.public_profiles as
  select id, display_name from public.profiles where deleted_at is null;
grant select on public.public_profiles to authenticated;

create or replace function public.set_display_name(p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare n text := btrim(regexp_replace(coalesce(p_name,''), '\s+', ' ', 'g'));
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if char_length(n) < 2 or char_length(n) > 30 then
    raise exception 'Use 2 to 30 characters' using errcode = '22023';
  end if;
  if public.is_bad_text(n) then
    raise exception 'Pick a different name' using errcode = '22023';
  end if;
  insert into profiles(id, display_name) values (auth.uid(), n)
    on conflict (id) do update set display_name = excluded.display_name;
  return n;
end $$;
revoke all on function public.set_display_name(text) from public, anon;
grant execute on function public.set_display_name(text) to authenticated;

-- ---------------------------------------------------------------------
-- AI scan limit (used by the ai-scan function with the service key)
-- ---------------------------------------------------------------------
create table public.scan_usage (
  user_id  uuid not null references auth.users(id) on delete cascade,
  day      date not null default current_date,
  count    int  not null default 0,
  primary key (user_id, day)
);
alter table public.scan_usage enable row level security;   -- no policies: server only

create or replace function public.use_scan(p_user uuid, p_limit int) returns int
language plpgsql security definer set search_path = public as $$
declare c int;
begin
  insert into scan_usage(user_id, day, count) values (p_user, current_date, 1)
  on conflict (user_id, day) do update set count = scan_usage.count + 1
    where scan_usage.count < p_limit
  returning count into c;
  return c;   -- null = limit reached
end $$;
revoke all on function public.use_scan(uuid, int) from public, anon, authenticated;
grant execute on function public.use_scan(uuid, int) to service_role;

-- ---------------------------------------------------------------------
-- Photo and video storage for posts: anyone can view, you upload to your own folder
-- ---------------------------------------------------------------------
do $$ begin
  insert into storage.buckets (id, name, public, file_size_limit)
  values ('posts', 'posts', true, 20971520) on conflict (id) do nothing;
exception when undefined_table then null; when invalid_schema_name then null;
end $$;

do $$ begin
  create policy posts_upload on storage.objects for insert to authenticated
    with check (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);
  create policy posts_delete on storage.objects for delete to authenticated
    using (bucket_id = 'posts' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
exception when undefined_table then null; when invalid_schema_name then null; when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------
-- Account deletion also clears Compete (the delete-account function then
-- removes storage files and the login itself).
-- ---------------------------------------------------------------------
create or replace function public.delete_my_app_data() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  delete from app_docs where id = auth.uid();
  delete from scan_usage where user_id = auth.uid();
  perform public.delete_my_account();
end $$;
revoke all on function public.delete_my_app_data() from public, anon;
grant execute on function public.delete_my_app_data() to authenticated;
