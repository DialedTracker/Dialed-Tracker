-- =====================================================================
-- 0009: friends + friends leaderboard
--   * add a friend with their Dialed code (the same DIAL code used for
--     refer-a-friend). Adding by code makes you friends both ways.
--   * add someone straight from the world leaderboard (one way: they show
--     on your friends board).
--   * remove a friend at any time.
-- The app shows a World board (everyone) and a Friends board (you + friends).
-- =====================================================================

create table if not exists public.friendships (
  user_id    uuid not null references auth.users(id) on delete cascade,
  friend_id  uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);
alter table public.friendships enable row level security;
drop policy if exists friendships_own on public.friendships;
create policy friendships_own on public.friendships for select to authenticated using (user_id = auth.uid());

-- Add by code: both ways
create or replace function public.add_friend_by_code(p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare f uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select user_id into f from friend_codes where code = upper(btrim(p_code))::citext;
  if not found then return json_build_object('ok', false, 'reason', 'No one has that code'); end if;
  if f = auth.uid() then return json_build_object('ok', false, 'reason', 'That''s your own code'); end if;
  if (select count(*) from friendships where user_id = auth.uid()) >= 500 then
    return json_build_object('ok', false, 'reason', 'You''ve reached 500 friends'); end if;
  insert into friendships(user_id, friend_id) values (auth.uid(), f) on conflict do nothing;
  insert into friendships(user_id, friend_id) values (f, auth.uid()) on conflict do nothing;
  return json_build_object('ok', true, 'id', f);
end $$;

-- Add from the world leaderboard: one way
create or replace function public.add_friend(p_id uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if p_id is null or p_id = auth.uid() then return json_build_object('ok', false); end if;
  if not exists (select 1 from auth.users where id = p_id) then return json_build_object('ok', false); end if;
  if (select count(*) from friendships where user_id = auth.uid()) >= 500 then
    return json_build_object('ok', false, 'reason', 'You''ve reached 500 friends'); end if;
  insert into friendships(user_id, friend_id) values (auth.uid(), p_id) on conflict do nothing;
  return json_build_object('ok', true, 'id', p_id);
end $$;

create or replace function public.remove_friend(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from friendships where user_id = auth.uid() and friend_id = p_id;
$$;

create or replace function public.my_friends() returns setof uuid
language sql security definer set search_path = public stable as $$
  select friend_id from friendships where user_id = auth.uid();
$$;

revoke all on function public.add_friend_by_code(text), public.add_friend(uuid), public.remove_friend(uuid), public.my_friends() from public, anon;
grant execute on function public.add_friend_by_code(text), public.add_friend(uuid), public.remove_friend(uuid), public.my_friends() to authenticated;
