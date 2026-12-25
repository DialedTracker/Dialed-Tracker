-- =====================================================================
-- 0016: Compete v2 — usernames, friend requests, search, blocking,
--       paginated leaderboards with rank movement, head-to-head matchups.
--
--  * profiles.username        unique @handle people can search for (3–20: a-z 0-9 _ .)
--  * profiles.discoverable    off = you never show up in search or suggestions
--  * profiles.allow_compare   off = friends see only leaderboard numbers, not your lifts
--  * friend_requests          request → accept makes you friends both ways
--  * user_blocks              blocking removes the friendship, requests and matchups
--  * rank_snapshots           yesterday's numbers, so the board can show ▲▼ movement
--  * h2h                      weekly head-to-head matchups between friends
--  * a guard on leaderboard rows rejects scores no real week can produce
--
-- Everything the app calls is a security-definer function that checks auth.uid().
-- Safe to run more than once. Needs 0001, 0004, 0005, 0009, 0011, 0012.
-- =====================================================================

-- ---------------------------------------------------------------- profiles
create extension if not exists citext;
alter table public.profiles add column if not exists username citext;
alter table public.profiles add column if not exists discoverable boolean not null default true;
alter table public.profiles add column if not exists allow_compare boolean not null default true;
alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles add constraint profiles_username_check check (username is null or username ~ '^[a-z0-9_.]{3,20}$');
create unique index if not exists profiles_username_key on public.profiles (username) where username is not null;
create index if not exists profiles_name_search on public.profiles (lower(display_name) text_pattern_ops);

-- the view below needs these from 0011 (profile photos) and 0012 (verified check marks);
-- create them here too in case those weren't run yet
alter table public.profiles add column if not exists avatar_path text
  check (avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}/avatar-[0-9]{10,16}\.jpg$');
create table if not exists public.verified_users (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  note       text,
  created_at timestamptz not null default now()
);
alter table public.verified_users enable row level security;
drop policy if exists verified_owner_all on public.verified_users;
create policy verified_owner_all on public.verified_users for all
  using (public.is_owner()) with check (public.is_owner());

create or replace view public.public_profiles as
  select p.id, p.display_name, p.avatar_path,
         (exists (select 1 from public.admins a where a.user_id = p.id and a.role = 'owner')
          or exists (select 1 from public.creators c where c.user_id = p.id and c.status = 'active')
          or exists (select 1 from public.verified_users v where v.user_id = p.id)) as verified,
         p.username
  from public.profiles p
  where p.deleted_at is null;
grant select on public.public_profiles to authenticated;

create or replace function public.set_username(p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare n text := lower(btrim(coalesce(p_name, '')));
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  n := regexp_replace(n, '^@', '');
  if n !~ '^[a-z0-9_.]{3,20}$' then raise exception 'Use 3 to 20 letters, numbers, _ or .' using errcode = '22023'; end if;
  if n ~ '^[._]|[._]$|\.\.' then raise exception 'Usernames can''t start or end with . or _' using errcode = '22023'; end if;
  if n ~ '^(dialed|dialedtracker|admin|support|help|team|official|staff|mod|moderator|owner|founder|system|null|undefined)' then
    raise exception 'That username is reserved' using errcode = '22023'; end if;
  if public.is_bad_text(replace(replace(n, '_', ' '), '.', ' ')) then raise exception 'Pick a different username' using errcode = '22023'; end if;
  insert into profiles (id) values (auth.uid()) on conflict (id) do nothing;
  begin
    update profiles set username = n where id = auth.uid();
  exception when unique_violation then
    raise exception 'That username is taken' using errcode = '23505';
  end;
  return n;
end $$;

-- the same rules apply if someone edits their own profile row directly
create or replace function public.profiles_username_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  if new.username is not distinct from old.username or new.username is null or auth.uid() is null then return new; end if;
  n := lower(new.username::text);
  if n ~ '^[._]|[._]$|\.\.' or n ~ '^(dialed|dialedtracker|admin|support|help|team|official|staff|mod|moderator|owner|founder|system|null|undefined)'
     or public.is_bad_text(replace(replace(n, '_', ' '), '.', ' ')) then
    raise exception 'Pick a different username' using errcode = '22023';
  end if;
  new.username := n;
  return new;
end $$;
drop trigger if exists profiles_username_guard on public.profiles;
create trigger profiles_username_guard before update of username on public.profiles
  for each row execute function public.profiles_username_guard();

create or replace function public.username_free(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from profiles where username = lower(regexp_replace(btrim(coalesce(p_name,'')), '^@', ''))::citext and id <> auth.uid());
$$;

create or replace function public.set_privacy(p_discoverable boolean, p_compare boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  insert into profiles (id) values (auth.uid()) on conflict (id) do nothing;
  update profiles set discoverable = coalesce(p_discoverable, discoverable), allow_compare = coalesce(p_compare, allow_compare) where id = auth.uid();
end $$;

-- ---------------------------------------------------------------- blocks
create table if not exists public.user_blocks (
  user_id    uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id),
  check (user_id <> blocked_id)
);
alter table public.user_blocks enable row level security;
drop policy if exists user_blocks_own on public.user_blocks;
create policy user_blocks_own on public.user_blocks for select to authenticated using (user_id = auth.uid());

create or replace function public.is_blocked_pair(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_blocks where (user_id = a and blocked_id = b) or (user_id = b and blocked_id = a));
$$;
revoke all on function public.is_blocked_pair(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- friend requests
create table if not exists public.friend_requests (
  id           uuid primary key default gen_random_uuid(),
  from_id      uuid not null references auth.users(id) on delete cascade,
  to_id        uuid not null references auth.users(id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  check (from_id <> to_id)
);
create unique index if not exists friend_requests_open on public.friend_requests (least(from_id, to_id), greatest(from_id, to_id)) where status = 'pending';
create index if not exists friend_requests_to on public.friend_requests (to_id, status);
create index if not exists friend_requests_from on public.friend_requests (from_id, created_at desc);
alter table public.friend_requests enable row level security;
drop policy if exists friend_requests_own on public.friend_requests;
create policy friend_requests_own on public.friend_requests for select to authenticated using (from_id = auth.uid() or to_id = auth.uid());

create or replace function public.befriend(a uuid, b uuid) returns void
language sql security definer set search_path = public as $$
  insert into friendships(user_id, friend_id) values (a, b) on conflict do nothing;
  insert into friendships(user_id, friend_id) values (b, a) on conflict do nothing;
$$;
revoke all on function public.befriend(uuid, uuid) from public, anon, authenticated;

create or replace function public.send_friend_request(p_to uuid) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r friend_requests;
begin
  if me is null then raise exception 'sign in first'; end if;
  if p_to is null or p_to = me or not exists (select 1 from profiles where id = p_to and deleted_at is null) then
    return json_build_object('ok', false, 'reason', 'That person isn''t available'); end if;
  if is_blocked_pair(me, p_to) then return json_build_object('ok', false, 'reason', 'That person isn''t available'); end if;
  if exists (select 1 from friendships where user_id = me and friend_id = p_to) and exists (select 1 from friendships where user_id = p_to and friend_id = me) then
    return json_build_object('ok', true, 'state', 'friends'); end if;
  select * into r from friend_requests where status = 'pending' and least(from_id, to_id) = least(me, p_to) and greatest(from_id, to_id) = greatest(me, p_to);
  if r.id is not null then
    if r.from_id = me then return json_build_object('ok', true, 'state', 'requested'); end if;
    update friend_requests set status = 'accepted', responded_at = now() where id = r.id;
    perform befriend(me, p_to);
    return json_build_object('ok', true, 'state', 'friends');
  end if;
  if (select count(*) from friend_requests where from_id = me and created_at > now() - interval '1 hour') >= 30 then
    return json_build_object('ok', false, 'reason', 'Slow down a little. Try again later'); end if;
  if (select count(*) from friend_requests where from_id = me and status = 'pending') >= 100 then
    return json_build_object('ok', false, 'reason', 'You have too many requests waiting'); end if;
  if (select count(*) from friendships where user_id = me) >= 500 then
    return json_build_object('ok', false, 'reason', 'You''ve reached 500 friends'); end if;
  insert into friend_requests(from_id, to_id) values (me, p_to);
  return json_build_object('ok', true, 'state', 'requested');
end $$;

create or replace function public.respond_friend_request(p_from uuid, p_accept boolean) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r friend_requests;
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into r from friend_requests where from_id = p_from and to_id = me and status = 'pending';
  if r.id is null then return json_build_object('ok', false, 'reason', 'That request is gone'); end if;
  update friend_requests set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now() where id = r.id;
  if p_accept and not is_blocked_pair(me, p_from) then perform befriend(me, p_from); end if;
  return json_build_object('ok', true, 'state', case when p_accept then 'friends' else 'none' end);
end $$;

create or replace function public.cancel_friend_request(p_to uuid) returns void
language sql security definer set search_path = public as $$
  update friend_requests set status = 'cancelled', responded_at = now() where from_id = auth.uid() and to_id = p_to and status = 'pending';
$$;

-- removing a friend now removes you from each other's boards
create or replace function public.remove_friend(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from friendships where (user_id = auth.uid() and friend_id = p_id) or (user_id = p_id and friend_id = auth.uid());
$$;

create or replace function public.block_user(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or p_id is null or p_id = me then return; end if;
  insert into user_blocks(user_id, blocked_id) values (me, p_id) on conflict do nothing;
  delete from friendships where (user_id = me and friend_id = p_id) or (user_id = p_id and friend_id = me);
  update friend_requests set status = 'cancelled', responded_at = now()
    where status = 'pending' and ((from_id = me and to_id = p_id) or (from_id = p_id and to_id = me));
  update h2h set status = 'cancelled' where status in ('pending','active') and ((challenger = me and opponent = p_id) or (challenger = p_id and opponent = me));
exception when undefined_table then null;
end $$;

create or replace function public.unblock_user(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from user_blocks where user_id = auth.uid() and blocked_id = p_id;
$$;

create table if not exists public.h2h (
  id           uuid primary key default gen_random_uuid(),
  challenger   uuid not null references auth.users(id) on delete cascade,
  opponent     uuid not null references auth.users(id) on delete cascade,
  kind         text not null check (kind in ('points','consistency','steps','improve')),
  week         text not null,
  status       text not null default 'pending' check (status in ('pending','active','declined','cancelled')),
  base_a       int, base_b int,
  score_a      numeric not null default 0,
  score_b      numeric not null default 0,
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  updated_at   timestamptz not null default now(),
  check (challenger <> opponent)
);
create unique index if not exists h2h_open on public.h2h (least(challenger, opponent), greatest(challenger, opponent), kind, week) where status in ('pending','active');
create index if not exists h2h_people on public.h2h (challenger, opponent);
alter table public.h2h enable row level security;
drop policy if exists h2h_own on public.h2h;
create policy h2h_own on public.h2h for select to authenticated using (challenger = auth.uid() or opponent = auth.uid());

-- ---------------------------------------------------------------- people: shared helpers
-- what someone's equipped skin and level are (from their own saved app data)
create or replace function public.person_card(p uuid, me uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', pr.id, 'name', pr.display_name, 'username', pr.username,
    'avatar_path', pr.avatar_path, 'verified', coalesce(pp.verified, false),
    'lvl', nullif(coalesce((pl.data->>'lvl'), '0'), '')::int,
    'skin', sk.data->>'equipped',
    'mutuals', (select count(*) from friendships a join friendships b on b.friend_id = a.friend_id
                where a.user_id = me and b.user_id = p and a.friend_id <> p and a.friend_id <> me),
    'relation', case
      when exists (select 1 from friendships where user_id = me and friend_id = p) then 'friend'
      when exists (select 1 from friend_requests where from_id = me and to_id = p and status = 'pending') then 'requested'
      when exists (select 1 from friend_requests where from_id = p and to_id = me and status = 'pending') then 'incoming'
      else 'none' end)
  from profiles pr
  left join public_profiles pp on pp.id = pr.id
  left join app_docs pl on pl.collection = 'players' and pl.id = pr.id
  left join app_docs sk on sk.collection = 'skins' and sk.id = pr.id
  where pr.id = p;
$$;
revoke all on function public.person_card(uuid, uuid) from public, anon, authenticated;

-- search by @username or name: discoverable people only (plus anyone you're already connected to)
create or replace function public.search_users(p_q text, p_offset int default 0, p_limit int default 20) returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); q text := lower(btrim(coalesce(p_q, ''))); lim int := least(greatest(coalesce(p_limit, 20), 1), 30);
  pat text; res json;
begin
  if me is null then raise exception 'sign in first'; end if;
  q := regexp_replace(q, '^@', '');
  if char_length(q) < 2 then return json_build_object('rows', '[]'::json, 'more', false); end if;
  pat := replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_');
  with hits as (
    select pr.id, pr.display_name as dn,
           case when pr.username = q::citext then 0 when pr.username::text like pat || '%' then 1
                when lower(pr.display_name) like pat || '%' then 2 else 3 end as score,
           (select count(*) from friendships a join friendships b on b.friend_id = a.friend_id
             where a.user_id = me and b.user_id = pr.id and a.friend_id <> pr.id) as mutuals,
           exists (select 1 from friendships where user_id = me and friend_id = pr.id) as is_friend
    from profiles pr
    where pr.deleted_at is null and pr.id <> me
      and (pr.username::text like pat || '%' or lower(coalesce(pr.display_name, '')) like '%' || pat || '%')
      and not is_blocked_pair(me, pr.id)
      and (pr.discoverable
           or exists (select 1 from friendships where user_id = me and friend_id = pr.id)
           or exists (select 1 from friend_requests where status = 'pending' and ((from_id = me and to_id = pr.id) or (from_id = pr.id and to_id = me))))
    order by score, mutuals desc, is_friend desc, pr.display_name nulls last
    offset greatest(coalesce(p_offset, 0), 0) limit lim + 1),
  ordered as (select hits.*, row_number() over (order by score, mutuals desc, is_friend desc, dn nulls last) as ord from hits)
  select json_build_object('rows', coalesce((select json_agg(person_card(o.id, me) order by o.ord) from ordered o where o.ord <= lim), '[]'::json),
                           'more', (select count(*) from hits) > lim) into res;
  return res;
end $$;

-- friends of your friends you aren't connected with yet
create or replace function public.friend_suggestions(p_limit int default 12) returns json
language sql stable security definer set search_path = public as $$
  with fof as (
    select b.friend_id as id, count(*) as n
    from friendships a join friendships b on b.user_id = a.friend_id
    where a.user_id = auth.uid() and b.friend_id <> auth.uid()
      and not exists (select 1 from friendships f where f.user_id = auth.uid() and f.friend_id = b.friend_id)
    group by b.friend_id)
  select coalesce(json_agg(person_card(fof.id, auth.uid()) order by fof.n desc), '[]'::json)
  from fof join profiles pr on pr.id = fof.id
  where pr.deleted_at is null and pr.discoverable and not is_blocked_pair(auth.uid(), fof.id)
    and not exists (select 1 from friend_requests r where r.status = 'pending' and r.from_id = auth.uid() and r.to_id = fof.id)
  limit least(greatest(coalesce(p_limit, 12), 1), 30);
$$;

create or replace function public.mutual_friends(p_id uuid) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', pr.id, 'name', pr.display_name, 'username', pr.username, 'avatar_path', pr.avatar_path)), '[]'::json)
  from friendships a join friendships b on b.friend_id = a.friend_id join profiles pr on pr.id = a.friend_id
  where a.user_id = auth.uid() and b.user_id = p_id and pr.deleted_at is null and a.friend_id <> p_id;
$$;

create or replace function public.friend_requests_list() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'incoming', coalesce((select json_agg(json_build_object('at', r.created_at, 'person', person_card(r.from_id, auth.uid())) order by r.created_at desc)
                 from friend_requests r where r.to_id = auth.uid() and r.status = 'pending' and not is_blocked_pair(auth.uid(), r.from_id)), '[]'::json),
    'outgoing', coalesce((select json_agg(json_build_object('at', r.created_at, 'person', person_card(r.to_id, auth.uid())) order by r.created_at desc)
                 from friend_requests r where r.from_id = auth.uid() and r.status = 'pending'), '[]'::json),
    'h2h', (select count(*) from h2h where opponent = auth.uid() and status = 'pending'));
$$;

create or replace function public.my_friends_full() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(person_card(f.friend_id, auth.uid())), '[]'::json)
  from friendships f join profiles pr on pr.id = f.friend_id
  where f.user_id = auth.uid() and pr.deleted_at is null and not is_blocked_pair(auth.uid(), f.friend_id);
$$;

-- ---------------------------------------------------------------- leaderboard guard
-- Scores come from each phone. Reject numbers no real week can produce.
create or replace function public.players_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare d jsonb := new.data; w date;
begin
  if new.collection <> 'players' or auth.uid() is null or is_admin() then return new; end if;
  begin w := (d->>'week')::date; exception when others then raise exception 'Bad week' using errcode = '22023'; end;
  if w is null or extract(isodow from w) <> 1 or w < current_date - 8 or w > current_date + 1 then
    raise exception 'Bad week' using errcode = '22023'; end if;
  if coalesce((d->>'pts')::numeric, 0) not between 0 and 4000
     or coalesce((d->>'workouts')::numeric, 0) not between 0 and 21
     or coalesce((d->>'steps')::numeric, 0) not between 0 and 700000
     or coalesce((d->>'vol')::numeric, 0) not between 0 and 2000000
     or coalesce((d->>'perfect')::numeric, 0) not between 0 and 7
     or coalesce((d->>'streak')::numeric, 0) not between 0 and 5000
     or coalesce((d->>'lvl')::numeric, 1) not between 0 and 300
     or coalesce((d->>'xp')::numeric, 0) not between 0 and 10000000 then
    raise exception 'That score looks off' using errcode = '22023';
  end if;
  return new;
exception when invalid_text_representation then raise exception 'That score looks off' using errcode = '22023';
end $$;
drop trigger if exists players_guard on public.app_docs;
create trigger players_guard before insert or update on public.app_docs
  for each row when (new.collection = 'players') execute function public.players_guard();
create index if not exists app_docs_players_week on public.app_docs ((data->>'week')) where collection = 'players';

-- ---------------------------------------------------------------- rank movement
create table if not exists public.rank_snapshots (
  day     date not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  week    text,
  pts     int, steps int, vol bigint, xp bigint,
  primary key (day, user_id)
);
alter table public.rank_snapshots enable row level security;   -- read only through the functions below

create or replace function public.take_rank_snapshot() returns int
language sql security definer set search_path = public as $$
  with ins as (
    insert into rank_snapshots(day, user_id, week, pts, steps, vol, xp)
    select current_date, id, data->>'week', coalesce((data->>'pts')::numeric, 0)::int, coalesce((data->>'steps')::numeric, 0)::int,
           coalesce((data->>'vol')::numeric, 0)::bigint, coalesce((data->>'xp')::numeric, 0)::bigint
    from app_docs where collection = 'players' and updated_at > now() - interval '30 days'
    on conflict (day, user_id) do update set week = excluded.week, pts = excluded.pts, steps = excluded.steps, vol = excluded.vol, xp = excluded.xp
    returning 1)
  select count(*)::int from ins;
$$;
revoke all on function public.take_rank_snapshot() from public, anon, authenticated;

-- one page of a board. scope: world | friends. metric: pts | steps | vol | xp (all time).
create or replace function public.leaderboard(p_scope text, p_metric text, p_week text, p_offset int default 0, p_limit int default 30) returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); lim int := least(greatest(coalesce(p_limit, 30), 1), 50); off int := greatest(coalesce(p_offset, 0), 0);
  m text := case when p_metric in ('pts','steps','vol','xp') then p_metric else 'pts' end; res json; prevday date;
begin
  if me is null then raise exception 'sign in first'; end if;
  select max(day) into prevday from rank_snapshots where day < current_date;
  with base as (
    select d.id, d.data,
           case m when 'steps' then coalesce((d.data->>'steps')::numeric, 0) when 'vol' then coalesce((d.data->>'vol')::numeric, 0)
                  when 'xp' then coalesce((d.data->>'xp')::numeric, 0)
                  else coalesce((d.data->>'pts')::numeric, 0) end as v,
           case m when 'steps' then s.steps when 'vol' then s.vol when 'xp' then s.xp else s.pts end as pv,
           s.week as pweek
    from app_docs d
    join profiles pr on pr.id = d.id and pr.deleted_at is null
    left join rank_snapshots s on s.user_id = d.id and s.day = prevday
    where d.collection = 'players'
      and (m = 'xp' or d.data->>'week' = p_week)
      and not is_blocked_pair(me, d.id)
      and (p_scope <> 'friends' or d.id = me or exists (select 1 from friendships f where f.user_id = me and f.friend_id = d.id))),
  ranked as (
    select b.*, rank() over (order by v desc, coalesce((b.data->>'lvl')::numeric, 0) desc, coalesce((b.data->>'pts')::numeric, 0) desc) as rk,
           case when pv is null or (m <> 'xp' and pweek is distinct from p_week) then null
                else rank() over (partition by (pv is null or (m <> 'xp' and pweek is distinct from p_week)) order by pv desc) end as prk
    from base b)
  select json_build_object(
    'total', (select count(*) from ranked),
    'rows', coalesce((select json_agg(json_build_object('id', r.id, 'rank', r.rk, 'prev', r.prk, 'v', r.v, 'd', r.data,
                        'name', pp.display_name, 'username', pp.username, 'avatar_path', pp.avatar_path, 'verified', pp.verified,
                        'skin', sk.data->>'equipped') order by r.rk)
                      from (select * from ranked order by rk offset off limit lim) r
                      left join public_profiles pp on pp.id = r.id
                      left join app_docs sk on sk.collection = 'skins' and sk.id = r.id), '[]'::json),
    'me', (select json_build_object('rank', r.rk, 'prev', r.prk, 'v', r.v) from ranked r where r.id = me)) into res;
  return res;
end $$;

-- ---------------------------------------------------------------- head-to-head
-- a player's matchup score for that week, read from their own leaderboard row.
-- consistency counts days you hit your daily goals (rest days included), steps are capped at
-- 15,000 a day and improvement is capped at +100%, so overdoing it never wins.
create or replace function public.h2h_score(p_user uuid, p_kind text, p_week text, p_base int) returns numeric
language sql stable security definer set search_path = public as $$
  select case p_kind
    when 'points' then coalesce((d.data->>'pts')::numeric, 0)
    when 'consistency' then coalesce((d.data->>'perfect')::numeric, 0)
    when 'steps' then least(coalesce((d.data->>'steps')::numeric, 0), 105000)
    else round(least(greatest((coalesce((d.data->>'pts')::numeric, 0) - coalesce(p_base, 0)) * 100.0 / greatest(coalesce(p_base, 0), 150), -100), 100), 1) end
  from app_docs d where d.collection = 'players' and d.id = p_user and d.data->>'week' = p_week;
$$;
revoke all on function public.h2h_score(uuid, text, text, int) from public, anon, authenticated;

create or replace function public.h2h_refresh(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update h2h h set
    score_a = coalesce(h2h_score(h.challenger, h.kind, h.week, h.base_a), h.score_a),
    score_b = coalesce(h2h_score(h.opponent, h.kind, h.week, h.base_b), h.score_b),
    updated_at = now()
  where h.id = p_id and h.status = 'active' and now() < (h.week::date + 8);
$$;
revoke all on function public.h2h_refresh(uuid) from public, anon, authenticated;

create or replace function public.last_week_pts(p_user uuid, p_week text) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select max(pts) from rank_snapshots where user_id = p_user and week = (p_week::date - 7)::text),
    (select (d.data->'lastWeek'->>'pts')::int from app_docs d where d.collection = 'players' and d.id = p_user and d.data->'lastWeek'->>'week' = (p_week::date - 7)::text),
    0);
$$;
revoke all on function public.last_week_pts(uuid, text) from public, anon, authenticated;

create or replace function public.h2h_challenge(p_opponent uuid, p_kind text, p_week text) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); w date; nid uuid;
begin
  if me is null then raise exception 'sign in first'; end if;
  if p_kind not in ('points','consistency','steps','improve') then return json_build_object('ok', false, 'reason', 'Pick a matchup type'); end if;
  begin w := p_week::date; exception when others then return json_build_object('ok', false, 'reason', 'Bad week'); end;
  if extract(isodow from w) <> 1 or w < current_date - 7 or w > current_date + 1 then return json_build_object('ok', false, 'reason', 'Bad week'); end if;
  if not exists (select 1 from friendships where user_id = me and friend_id = p_opponent) or is_blocked_pair(me, p_opponent) then
    return json_build_object('ok', false, 'reason', 'You can only challenge friends'); end if;
  if (select count(*) from h2h where status in ('pending','active') and (challenger = me or opponent = me) and week = p_week) >= 6 then
    return json_build_object('ok', false, 'reason', 'You have 6 matchups this week already'); end if;
  if (select count(*) from h2h where challenger = me and created_at > now() - interval '1 day') >= 15 then
    return json_build_object('ok', false, 'reason', 'Slow down a little. Try again tomorrow'); end if;
  begin
    insert into h2h(challenger, opponent, kind, week) values (me, p_opponent, p_kind, p_week) returning id into nid;
  exception when unique_violation then
    return json_build_object('ok', false, 'reason', 'You already have this matchup this week');
  end;
  return json_build_object('ok', true, 'id', nid);
end $$;

create or replace function public.h2h_respond(p_id uuid, p_accept boolean) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); h h2h;
begin
  select * into h from h2h where id = p_id and opponent = me and status = 'pending';
  if h.id is null then return json_build_object('ok', false, 'reason', 'That matchup is gone'); end if;
  if now() > h.week::date + 7 then update h2h set status = 'cancelled' where id = p_id; return json_build_object('ok', false, 'reason', 'That week is over'); end if;
  if p_accept then
    update h2h set status = 'active', responded_at = now(),
      base_a = last_week_pts(challenger, week), base_b = last_week_pts(opponent, week) where id = p_id;
    perform h2h_refresh(p_id);
  else
    update h2h set status = 'declined', responded_at = now() where id = p_id;
  end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.h2h_cancel(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update h2h set status = 'cancelled', responded_at = now()
  where id = p_id and status = 'pending' and challenger = auth.uid();
$$;

create or replace function public.my_h2h() returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r record;
begin
  if me is null then raise exception 'sign in first'; end if;
  for r in select id from h2h where status = 'active' and (challenger = me or opponent = me) and now() < week::date + 8 loop
    perform h2h_refresh(r.id);
  end loop;
  return coalesce((select json_agg(json_build_object(
      'id', h.id, 'kind', h.kind, 'week', h.week, 'status', h.status, 'mine', h.challenger = me,
      'final', now() >= h.week::date + 7,
      'me', case when h.challenger = me then h.score_a else h.score_b end,
      'them', case when h.challenger = me then h.score_b else h.score_a end,
      'base_me', case when h.challenger = me then h.base_a else h.base_b end,
      'base_them', case when h.challenger = me then h.base_b else h.base_a end,
      'person', person_card(case when h.challenger = me then h.opponent else h.challenger end, me),
      'created_at', h.created_at) order by h.created_at desc)
    from h2h h
    where (h.challenger = me or h.opponent = me) and h.status in ('pending','active') and h.week::date > current_date - 35
      and not is_blocked_pair(h.challenger, h.opponent)), '[]'::json);
end $$;

-- ---------------------------------------------------------------- a friend's profile
create or replace function public.friend_profile(p_id uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); pr profiles; card json; pl jsonb; is_friend boolean; res json;
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into pr from profiles where id = p_id and deleted_at is null;
  if pr.id is null or is_blocked_pair(me, p_id) then return null; end if;
  card := person_card(p_id, me);
  is_friend := exists (select 1 from friendships where user_id = me and friend_id = p_id);
  if not (is_friend or pr.discoverable or p_id = me) then return null; end if;
  select data into pl from app_docs where collection = 'players' and id = p_id;
  select json_build_object(
    'card', card,
    'week', case when pl is null then null else json_build_object('week', pl->>'week', 'pts', pl->'pts', 'workouts', pl->'workouts', 'streak', pl->'streak',
                 'perfect', pl->'perfect', 'steps', pl->'steps', 'vol', pl->'vol', 'cc', pl->'cc') end,
    'bests', case when (is_friend or p_id = me) and pr.allow_compare then pl->'bests' else null end,
    'compare', pr.allow_compare,
    'events', case when is_friend or p_id = me then coalesce(pl->'events', '[]'::jsonb) else '[]'::jsonb end,
    'mutual', mutual_friends(p_id),
    'record', json_build_object(
      'w', (select count(*) from h2h where status = 'active' and now() >= week::date + 7 and
              ((challenger = me and opponent = p_id and score_a > score_b) or (opponent = me and challenger = p_id and score_b > score_a))),
      'l', (select count(*) from h2h where status = 'active' and now() >= week::date + 7 and
              ((challenger = me and opponent = p_id and score_a < score_b) or (opponent = me and challenger = p_id and score_b < score_a)))),
    'friends_count', (select count(*) from friendships where user_id = p_id)) into res;
  return res;
end $$;

create or replace function public.my_privacy() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('username', username, 'discoverable', discoverable, 'compare', allow_compare) from profiles where id = auth.uid();
$$;

-- ---------------------------------------------------------------- grants + jobs
do $$ declare f text; begin
  foreach f in array array[
    'set_username(text)','username_free(text)','set_privacy(boolean, boolean)','send_friend_request(uuid)','respond_friend_request(uuid, boolean)',
    'cancel_friend_request(uuid)','remove_friend(uuid)','block_user(uuid)','unblock_user(uuid)','search_users(text, integer, integer)',
    'friend_suggestions(integer)','mutual_friends(uuid)','friend_requests_list()','my_friends_full()','leaderboard(text, text, text, integer, integer)',
    'h2h_challenge(uuid, text, text)','h2h_respond(uuid, boolean)','h2h_cancel(uuid)','my_h2h()','friend_profile(uuid)','my_privacy()']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

do $$ begin perform cron.unschedule('dialed-rank-snapshot'); exception when others then null; end $$;
do $$ begin
  perform cron.schedule('dialed-rank-snapshot', '5 9 * * *', 'select public.take_rank_snapshot(); delete from public.rank_snapshots where day < current_date - 21;');
exception when others then raise notice 'pg_cron not enabled: rank movement arrows will stay hidden'; end $$;
select public.take_rank_snapshot();
