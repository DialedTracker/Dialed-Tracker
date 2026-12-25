-- =====================================================================
-- 0015: DIALED Live v2 — broadcast channel with threads, reactions,
--       polls, challenges, scheduled and pinned posts.
--
--  * live_posts      official broadcasts. Only admins/owners can write (RLS + trigger).
--  * live_replies    one discussion thread per broadcast. Members reply here.
--  * live_reactions  one row per (target, member, reaction): duplicates are impossible.
--  * live_votes      one vote per member per poll; also "joined" for challenges.
--  * live_counts     reaction / reply / vote totals kept by triggers, so the app reads
--                    a few small rows per post instead of every member's reactions.
--  * live_reports, live_bans  moderation. 3 separate reports hide a reply until reviewed.
--  * live_seen       last time each member had the app open: the "online" number is real.
--  * push_tokens.live_mode    notification preference: all / important / off.
--
-- Old Dialed Live posts, replies and reactions (app_docs news/replies/reacts) are copied
-- over once. The old rows are left in place so older app versions keep working.
-- Safe to run more than once. Needs 0001, 0004, 0007, 0008, 0010.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- tables
create table if not exists public.live_posts (
  id          uuid primary key default gen_random_uuid(),
  author      uuid references auth.users(id) on delete set null,
  kind        text not null default 'text' check (kind in
                ('text','media','voice','link','poll','challenge','feature','skin','countdown','founder','milestone')),
  title       text check (length(title) <= 120),
  body        text check (length(body) <= 4000),
  media       jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array' and pg_column_size(media) < 20000),
  meta        jsonb not null default '{}'::jsonb check (jsonb_typeof(meta) = 'object' and pg_column_size(meta) < 20000),
  pinned      boolean not null default false,
  publish_at  timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  edited_at   timestamptz,
  deleted_at  timestamptz,
  pushed_at   timestamptz
);
create index if not exists live_posts_feed on public.live_posts (publish_at desc) where deleted_at is null;
create index if not exists live_posts_legacy on public.live_posts ((meta->>'legacy')) where meta ? 'legacy';

create table if not exists public.live_replies (
  id            uuid primary key default gen_random_uuid(),
  post_id       uuid not null references public.live_posts(id) on delete cascade,
  parent_id     uuid references public.live_replies(id) on delete set null,
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body          text check (length(body) <= 500),
  gif           jsonb,
  rank          int check (rank between 1 and 999),
  created_at    timestamptz not null default now(),
  hidden        boolean not null default false,
  highlighted   boolean not null default false,
  pinned        boolean not null default false,
  founder_liked boolean not null default false,
  check (coalesce(length(body), 0) > 0 or gif is not null)
);
create index if not exists live_replies_post on public.live_replies (post_id, created_at);
create index if not exists live_replies_user on public.live_replies (user_id, created_at desc);

create table if not exists public.live_reactions (
  target_id   uuid not null,
  target_kind text not null check (target_kind in ('post','reply')),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  emoji       text not null check (emoji in
                ('lockedin','dialed','respect','energy','champion','elite','letsgo',
                 '👍','🔥','❤️','😂','🙌','💯','💪','👀','🎉','🙏')),
  created_at  timestamptz not null default now(),
  primary key (target_id, user_id, emoji)
);
create index if not exists live_reactions_user on public.live_reactions (user_id, created_at desc);

create table if not exists public.live_votes (
  post_id    uuid not null references public.live_posts(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  opt        smallint not null check (opt between 0 and 5),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.live_counts (
  target_id uuid not null,
  k         text not null,
  n         int  not null default 0,
  primary key (target_id, k)
);

create table if not exists public.live_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  target_id   uuid not null,
  target_kind text not null default 'reply' check (target_kind in ('reply','post')),
  reason      text not null check (reason in ('spam','harass','hate','sexual','other')),
  created_at  timestamptz not null default now(),
  unique (reporter, target_id)
);

create table if not exists public.live_bans (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  by_user    uuid,
  reason     text,
  created_at timestamptz not null default now()
);

create table if not exists public.live_seen (
  user_id uuid primary key references auth.users(id) on delete cascade,
  at      timestamptz not null default now()
);
create index if not exists live_seen_at on public.live_seen (at desc);

alter table public.push_tokens add column if not exists live_mode text not null default 'all';
alter table public.push_tokens drop constraint if exists push_tokens_live_mode_check;
alter table public.push_tokens add constraint push_tokens_live_mode_check check (live_mode in ('all','important','off'));

-- ---------------------------------------------------------------- row level security
alter table public.live_posts     enable row level security;
alter table public.live_replies   enable row level security;
alter table public.live_reactions enable row level security;
alter table public.live_votes     enable row level security;
alter table public.live_counts    enable row level security;
alter table public.live_reports   enable row level security;
alter table public.live_bans      enable row level security;
alter table public.live_seen      enable row level security;

-- a post everyone may see: published, not deleted
create or replace function public.live_visible(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from live_posts where id = p and deleted_at is null and (publish_at <= now() or is_admin()));
$$;

drop policy if exists live_posts_read  on public.live_posts;
drop policy if exists live_posts_write on public.live_posts;
create policy live_posts_read  on public.live_posts for select to authenticated
  using (deleted_at is null and (publish_at <= now() or public.is_admin()));
-- only owners and admins can publish, edit or delete broadcasts
create policy live_posts_write on public.live_posts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists live_replies_read on public.live_replies;
drop policy if exists live_replies_ins  on public.live_replies;
drop policy if exists live_replies_del  on public.live_replies;
create policy live_replies_read on public.live_replies for select to authenticated
  using ((not hidden or user_id = auth.uid() or public.is_admin()) and public.live_visible(post_id));
create policy live_replies_ins  on public.live_replies for insert to authenticated
  with check (user_id = auth.uid());
create policy live_replies_del  on public.live_replies for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());
-- no update policy: highlight / pin / like / hide go through live_mod_reply (admins only)

drop policy if exists live_reactions_read on public.live_reactions;
drop policy if exists live_reactions_ins  on public.live_reactions;
drop policy if exists live_reactions_del  on public.live_reactions;
create policy live_reactions_read on public.live_reactions for select to authenticated using (user_id = auth.uid());
create policy live_reactions_ins  on public.live_reactions for insert to authenticated with check (user_id = auth.uid());
create policy live_reactions_del  on public.live_reactions for delete to authenticated using (user_id = auth.uid());

drop policy if exists live_votes_read on public.live_votes;
drop policy if exists live_votes_ins  on public.live_votes;
drop policy if exists live_votes_del  on public.live_votes;
create policy live_votes_read on public.live_votes for select to authenticated using (user_id = auth.uid());
create policy live_votes_ins  on public.live_votes for insert to authenticated with check (user_id = auth.uid());
-- poll votes are final; leaving a challenge is allowed
create policy live_votes_del  on public.live_votes for delete to authenticated
  using (user_id = auth.uid() and exists (select 1 from public.live_posts p where p.id = post_id and p.kind = 'challenge'));

drop policy if exists live_counts_read on public.live_counts;
create policy live_counts_read on public.live_counts for select to authenticated using (true);

drop policy if exists live_reports_ins  on public.live_reports;
drop policy if exists live_reports_read on public.live_reports;
create policy live_reports_ins  on public.live_reports for insert to authenticated with check (reporter = auth.uid());
create policy live_reports_read on public.live_reports for select to authenticated using (reporter = auth.uid() or public.is_admin());

drop policy if exists live_bans_admin on public.live_bans;
create policy live_bans_admin on public.live_bans for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- live_seen: no policies, only the security-definer functions below touch it

-- ---------------------------------------------------------------- counters
create or replace function public.live_bump(t uuid, key text, d int) returns void
language sql security definer set search_path = public as $$
  insert into live_counts(target_id, k, n) values (t, key, greatest(d, 0))
  on conflict (target_id, k) do update set n = greatest(live_counts.n + d, 0);
$$;
revoke all on function public.live_bump(uuid, text, int) from public, anon, authenticated;

-- ---------------------------------------------------------------- guards
create or replace function public.live_posts_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is not null then
    if not is_admin() then raise exception 'Only the DIALED team can post here' using errcode = '42501'; end if;
    if tg_op = 'INSERT' then
      new.author := auth.uid(); new.created_at := now(); new.pushed_at := null;
      if new.publish_at is null or new.publish_at < now() then new.publish_at := now(); end if;
    else
      new.author := old.author; new.created_at := old.created_at;
      if new.body is distinct from old.body or new.meta is distinct from old.meta or new.media is distinct from old.media or new.title is distinct from old.title then
        new.edited_at := now();
      end if;
    end if;
  end if;
  if new.kind = 'poll' then
    n := jsonb_array_length(coalesce(new.meta->'options', '[]'::jsonb));
    if n < 2 or n > 6 then raise exception 'A poll needs 2 to 6 options' using errcode = '22023'; end if;
  end if;
  if new.kind = 'countdown' and (new.meta->>'at') is null then
    raise exception 'A countdown needs a date' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists live_posts_guard on public.live_posts;
create trigger live_posts_guard before insert or update on public.live_posts
  for each row execute function public.live_posts_guard();

create or replace function public.live_replies_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare p live_posts; recent int;
begin
  if auth.uid() is null then return new; end if;      -- SQL editor / service role (migration)
  new.user_id := auth.uid(); new.created_at := now();
  new.hidden := false; new.highlighted := false; new.pinned := false; new.founder_liked := false;
  if exists (select 1 from live_bans where user_id = auth.uid()) then
    raise exception 'You can''t reply in DIALED Live right now' using errcode = '42501';
  end if;
  select * into p from live_posts where id = new.post_id;
  if p.id is null or p.deleted_at is not null or p.publish_at > now() then
    raise exception 'That update is gone' using errcode = '22023';
  end if;
  if coalesce(p.meta->>'replies', 'on') = 'off' and not is_admin() then
    raise exception 'Replies are off for this update' using errcode = '22023';
  end if;
  if new.parent_id is not null and not exists (select 1 from live_replies where id = new.parent_id and post_id = new.post_id) then
    new.parent_id := null;
  end if;
  if new.body is not null then new.body := btrim(new.body); end if;
  if public.is_bad_reply(new.body) then raise exception 'Keep it clean' using errcode = '22023'; end if;
  if new.gif is not null and coalesce(new.gif->>'u', '') !~ '^https://media[0-9]?\.giphy\.com/' then
    raise exception 'Bad GIF' using errcode = '22023';
  end if;
  if not is_admin() then
    if exists (select 1 from live_replies where user_id = auth.uid() and created_at > now() - interval '6 seconds') then
      raise exception 'Slow down a little' using errcode = '22023';
    end if;
    select count(*) into recent from live_replies where user_id = auth.uid() and created_at > now() - interval '10 minutes';
    if recent >= 20 then raise exception 'Slow down a little' using errcode = '22023'; end if;
    if exists (select 1 from live_replies where user_id = auth.uid() and post_id = new.post_id
               and body = new.body and created_at > now() - interval '1 hour') then
      raise exception 'You already said that' using errcode = '22023';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists live_replies_guard on public.live_replies;
create trigger live_replies_guard before insert on public.live_replies
  for each row execute function public.live_replies_guard();

create or replace function public.live_replies_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then perform live_bump(new.post_id, 'reply', 1);
  elsif tg_op = 'DELETE' then perform live_bump(old.post_id, 'reply', -1); delete from live_counts where target_id = old.id;
  elsif tg_op = 'UPDATE' and new.hidden is distinct from old.hidden then
    perform live_bump(new.post_id, 'reply', case when new.hidden then -1 else 1 end);
  end if;
  return null;
end $$;
drop trigger if exists live_replies_count on public.live_replies;
create trigger live_replies_count after insert or delete or update of hidden on public.live_replies
  for each row execute function public.live_replies_count();

create or replace function public.live_reactions_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare mine int; recent int;
begin
  if auth.uid() is null then return new; end if;
  new.user_id := auth.uid(); new.created_at := now();
  if new.target_kind = 'post' then
    if not live_visible(new.target_id) then raise exception 'That update is gone' using errcode = '22023'; end if;
  else
    if not exists (select 1 from live_replies r where r.id = new.target_id and not r.hidden and live_visible(r.post_id)) then
      raise exception 'That reply is gone' using errcode = '22023';
    end if;
  end if;
  select count(*) into mine from live_reactions where target_id = new.target_id and user_id = auth.uid();
  if mine >= 3 then raise exception 'Up to 3 reactions each' using errcode = '22023'; end if;
  select count(*) into recent from live_reactions where user_id = auth.uid() and created_at > now() - interval '1 minute';
  if recent >= 40 then raise exception 'Slow down a little' using errcode = '22023'; end if;
  return new;
end $$;
drop trigger if exists live_reactions_guard on public.live_reactions;
create trigger live_reactions_guard before insert on public.live_reactions
  for each row execute function public.live_reactions_guard();

create or replace function public.live_reactions_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then perform live_bump(new.target_id, 'rx:' || new.emoji, 1);
  else perform live_bump(old.target_id, 'rx:' || old.emoji, -1); end if;
  return null;
end $$;
drop trigger if exists live_reactions_count on public.live_reactions;
create trigger live_reactions_count after insert or delete on public.live_reactions
  for each row execute function public.live_reactions_count();

create or replace function public.live_votes_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare p live_posts;
begin
  if auth.uid() is null then return new; end if;
  new.user_id := auth.uid(); new.created_at := now();
  select * into p from live_posts where id = new.post_id;
  if p.id is null or p.deleted_at is not null or p.publish_at > now() then raise exception 'That update is gone' using errcode = '22023'; end if;
  if p.kind = 'poll' then
    if new.opt >= jsonb_array_length(coalesce(p.meta->'options', '[]'::jsonb)) then raise exception 'Bad option' using errcode = '22023'; end if;
    if (p.meta->>'closes') is not null and (p.meta->>'closes')::timestamptz < now() then raise exception 'This poll has closed' using errcode = '22023'; end if;
  elsif p.kind = 'challenge' then
    new.opt := 0;
    if (p.meta->>'ends') is not null and (p.meta->>'ends')::timestamptz < now() then raise exception 'This challenge has ended' using errcode = '22023'; end if;
  else
    raise exception 'Nothing to vote on' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists live_votes_guard on public.live_votes;
create trigger live_votes_guard before insert on public.live_votes
  for each row execute function public.live_votes_guard();

create or replace function public.live_votes_count() returns trigger
language plpgsql security definer set search_path = public as $$
declare r live_votes; d int; k text;
begin
  if tg_op = 'INSERT' then r := new; d := 1; else r := old; d := -1; end if;
  select case when kind = 'challenge' then 'join' else 'vote:' || r.opt end into k from live_posts where id = r.post_id;
  if k is null then return null; end if;
  perform live_bump(r.post_id, k, d);
  if k like 'vote:%' then perform live_bump(r.post_id, 'votes', d); end if;
  return null;
end $$;
drop trigger if exists live_votes_count on public.live_votes;
create trigger live_votes_count after insert or delete on public.live_votes
  for each row execute function public.live_votes_count();

-- three separate reports hide a reply until an admin looks at it
create or replace function public.live_reports_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.target_kind = 'reply' and (select count(*) from live_reports where target_id = new.target_id) >= 3 then
    update live_replies set hidden = true where id = new.target_id and not founder_liked and not pinned;
  end if;
  return null;
end $$;
drop trigger if exists live_reports_after on public.live_reports;
create trigger live_reports_after after insert on public.live_reports
  for each row execute function public.live_reports_after();

-- ---------------------------------------------------------------- functions the app calls
-- presence: the app pings once a minute while it is open; "online" = seen in the last 5 minutes
create or replace function public.live_ping() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('online', 0); end if;
  insert into live_seen(user_id, at) values (me, now())
  on conflict (user_id) do update set at = now() where live_seen.at < now() - interval '30 seconds';
  return jsonb_build_object('online', (select count(*) from live_seen where at > now() - interval '5 minutes'));
end $$;

create or replace function public.live_info() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'members', (select count(*) from profiles where deleted_at is null),
    'online',  (select count(*) from live_seen where at > now() - interval '5 minutes'),
    'posts',   (select count(*) from live_posts where deleted_at is null and publish_at <= now()),
    'admin',   is_admin(),
    'banned',  exists (select 1 from live_bans where user_id = auth.uid()));
$$;

-- founders: highlight, like, pin, hide or remove a member's reply
create or replace function public.live_mod_reply(p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  case p_action
    when 'highlight'   then update live_replies set highlighted = true  where id = p_id;
    when 'unhighlight' then update live_replies set highlighted = false where id = p_id;
    when 'like'        then update live_replies set founder_liked = true  where id = p_id;
    when 'unlike'      then update live_replies set founder_liked = false where id = p_id;
    when 'pin'         then update live_replies set pinned = true  where id = p_id;
    when 'unpin'       then update live_replies set pinned = false where id = p_id;
    when 'hide'        then update live_replies set hidden = true  where id = p_id;
    when 'unhide'      then update live_replies set hidden = false where id = p_id;
    when 'remove'      then delete from live_replies where id = p_id;
    else raise exception 'Unknown action' using errcode = '22023';
  end case;
end $$;

create or replace function public.live_ban(p_user uuid, p_on boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if p_on then
    insert into live_bans(user_id, by_user, reason) values (p_user, auth.uid(), left(p_reason, 200))
    on conflict (user_id) do update set reason = excluded.reason, by_user = excluded.by_user;
    update live_replies set hidden = true where user_id = p_user;
  else
    delete from live_bans where user_id = p_user;
  end if;
end $$;

-- notification preference for this phone: all / important / off
create or replace function public.set_live_mode(p_token text, p_mode text) returns void
language sql security definer set search_path = public as $$
  update push_tokens set live_mode = p_mode, live = (p_mode <> 'off'), updated_at = now()
  where token = p_token and user_id = auth.uid() and p_mode in ('all','important','off');
$$;

revoke all on function public.live_ping(), public.live_info(), public.live_mod_reply(uuid, text),
  public.live_ban(uuid, boolean, text), public.set_live_mode(text, text) from public, anon;
grant execute on function public.live_ping(), public.live_info(), public.live_mod_reply(uuid, text),
  public.live_ban(uuid, boolean, text), public.set_live_mode(text, text) to authenticated;

-- ---------------------------------------------------------------- push notifications
-- a post that goes out now is pushed straight away; a scheduled one is pushed by the cron job below
create or replace function public.live_post_push() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.publish_at > now() + interval '1 minute' or new.meta ? 'legacy' then return new; end if;
  perform net.http_post(
    url := 'https://dqdfphrisvehfqpzclij.supabase.co/functions/v1/notify-live',
    body := jsonb_build_object('post', new.id),
    headers := '{"Content-Type":"application/json"}'::jsonb);
  return new;
end $$;
drop trigger if exists live_post_push on public.live_posts;
create trigger live_post_push after insert on public.live_posts
  for each row execute function public.live_post_push();

create or replace function public.live_push_due() returns int
language plpgsql security definer set search_path = public, extensions as $$
declare r record; n int := 0;
begin
  for r in update live_posts set pushed_at = now()
           where pushed_at is null and deleted_at is null and publish_at <= now()
             and publish_at > now() - interval '30 minutes' and publish_at > created_at + interval '1 minute'
           returning id loop
    perform net.http_post(
      url := 'https://dqdfphrisvehfqpzclij.supabase.co/functions/v1/notify-live',
      body := jsonb_build_object('post', r.id),
      headers := '{"Content-Type":"application/json"}'::jsonb);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.live_push_due() from public, anon, authenticated;

do $$ begin
  perform cron.unschedule('dialed-live-scheduled');
exception when others then null; end $$;
do $$ begin
  perform cron.schedule('dialed-live-scheduled', '* * * * *', 'select public.live_push_due()');
exception when others then raise notice 'pg_cron not enabled: scheduled posts will appear on time but won''t send a notification'; end $$;

-- ---------------------------------------------------------------- realtime
do $$ begin alter publication supabase_realtime add table public.live_posts;   exception when others then null; end $$;
do $$ begin alter publication supabase_realtime add table public.live_counts;  exception when others then null; end $$;
do $$ begin alter publication supabase_realtime add table public.live_replies; exception when others then null; end $$;

-- ---------------------------------------------------------------- copy old Dialed Live content (once)
insert into public.live_posts (author, kind, body, meta, created_at, publish_at, pushed_at)
select d.id, 'text', nullif(it->>'x', ''),
       jsonb_strip_nulls(jsonb_build_object('legacy', d.id::text || ':' || (it->>'id'), 'gif', it->'g')),
       to_timestamp((it->>'t')::double precision / 1000), to_timestamp((it->>'t')::double precision / 1000), now()
from public.app_docs d, jsonb_array_elements(coalesce(d.data->'items', '[]'::jsonb)) it
where d.collection = 'news' and it ? 'id' and it ? 't'
  and (coalesce(it->>'x', '') <> '' or it ? 'g')
  and not exists (select 1 from public.live_posts p where p.meta->>'legacy' = d.id::text || ':' || (it->>'id'));

insert into public.live_replies (post_id, user_id, body, gif, created_at)
select p.id, d.id, nullif(left(it->>'x', 500), ''), it->'g', to_timestamp((it->>'t')::double precision / 1000)
from public.app_docs d
cross join jsonb_array_elements(coalesce(d.data->'items', '[]'::jsonb)) it
join public.live_posts p on p.meta->>'legacy' = it->>'to'
where d.collection = 'replies' and it ? 't'
  and (coalesce(it->>'x', '') <> '' or it ? 'g')
  and not exists (select 1 from public.live_replies r where r.post_id = p.id and r.user_id = d.id
                  and r.created_at = to_timestamp((it->>'t')::double precision / 1000));

insert into public.live_reactions (target_id, target_kind, user_id, emoji)
select distinct p.id, 'post', d.id, m.new_id
from public.app_docs d
cross join jsonb_each(coalesce(d.data->'r', '{}'::jsonb)) kv
cross join jsonb_array_elements_text(case when jsonb_typeof(kv.value) = 'array' then kv.value else '[]'::jsonb end) e
join (values ('dialed','dialed'),('locked','lockedin'),('fire','energy'),('flex','respect'),('iron','respect'),
             ('champ','champion'),('pr','champion'),('w','letsgo'),('hundred','💯'),('love','❤️'),
             ('u:👍','👍'),('u:😂','😂'),('u:🙌','🙌'),('u:👀','👀'),('u:🎉','🎉'),('u:🙏','🙏')) m(old_id, new_id)
  on m.old_id = e
join public.live_posts p on p.meta->>'legacy' = kv.key
where d.collection = 'reacts'
on conflict do nothing;
