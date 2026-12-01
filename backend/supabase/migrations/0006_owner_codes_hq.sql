-- =====================================================================
-- 0006: one-time owner codes + Dialed HQ live numbers
--
-- How it works
--  * You create one-time owner codes yourself in the Supabase SQL editor:
--        select public.create_owner_code('me');
--        select public.create_owner_code('partner');
--    Each call shows a code like OWN-7KQ2-M9XP-4TCH once. Only a scrambled
--    (SHA-256) version is stored, so the codes can't be read back later.
--  * Enter the code in the app's "friend or creator code" box. The app calls
--    public.claim_owner(code); if it matches an unused, unexpired code, the
--    signed-in account is added to public.admins as an owner and the code is
--    used up. Five wrong tries in an hour locks that account out for the hour.
--  * public.hq_stats() returns the live numbers for Dialed HQ, owners only.
--  * Remove someone's access:  delete from public.admins where user_id = '...';
-- =====================================================================
create extension if not exists pgcrypto;

create table if not exists public.owner_codes (
  id          bigserial primary key,
  code_hash   text not null unique,
  label       text,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '7 days',
  used_by     uuid references auth.users(id) on delete set null,
  used_at     timestamptz
);
create table if not exists public.owner_claim_attempts (
  id       bigserial primary key,
  user_id  uuid not null,
  at       timestamptz not null default now(),
  ok       boolean not null default false
);
alter table public.owner_codes enable row level security;            -- no policies: nobody reads these from the app
alter table public.owner_claim_attempts enable row level security;
revoke all on public.owner_codes, public.owner_claim_attempts from anon, authenticated;

-- Make a one-time owner code (run this yourself in the SQL editor; the app can't call it).
create or replace function public.create_owner_code(p_label text default null) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   -- no 0/O or 1/I/L
  b bytea := gen_random_bytes(12);
  raw text := '';
  code text;
  i int;
begin
  for i in 0..11 loop raw := raw || substr(alphabet, 1 + (get_byte(b, i) % length(alphabet)), 1); end loop;
  code := 'OWN-' || substr(raw,1,4) || '-' || substr(raw,5,4) || '-' || substr(raw,9,4);
  insert into owner_codes(code_hash, label) values (encode(digest(code, 'sha256'), 'hex'), p_label);
  return code;
end $$;
revoke all on function public.create_owner_code(text) from public, anon, authenticated;

-- Claim a code from the app. Returns {ok:true} or {ok:false, error:'...'}.
create or replace function public.claim_owner(p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  tries int;
  hit bigint;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'Sign in first.'); end if;
  if exists (select 1 from admins where user_id = me and role = 'owner') then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  select count(*) into tries from owner_claim_attempts where user_id = me and not ok and at > now() - interval '1 hour';
  if tries >= 5 then return jsonb_build_object('ok', false, 'error', 'Too many tries. Wait an hour and try again.'); end if;
  update owner_codes set used_by = me, used_at = now()
   where code_hash = encode(digest(upper(trim(coalesce(p_code, ''))), 'sha256'), 'hex')
     and used_by is null and expires_at > now()
  returning id into hit;
  insert into owner_claim_attempts(user_id, ok) values (me, hit is not null);
  if hit is null then return jsonb_build_object('ok', false, 'error', 'That code isn''t valid.'); end if;
  insert into admins(user_id, role) values (me, 'owner') on conflict (user_id) do update set role = 'owner';
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.claim_owner(text) from public, anon;
grant execute on function public.claim_owner(text) to authenticated;

-- Live numbers for Dialed HQ (owners only).
create or replace function public.hq_stats() returns jsonb
language plpgsql security definer set search_path = public as $$
declare out jsonb;
begin
  if not public.is_owner() then raise exception 'not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'at', now(),
    'users', (select jsonb_build_object(
        'total', count(*),
        'today', count(*) filter (where created_at >= date_trunc('day', now())),
        'week',  count(*) filter (where created_at > now() - interval '7 days'),
        'active7', count(*) filter (where last_sign_in_at > now() - interval '7 days'))
      from auth.users),
    'signups14', (select coalesce(jsonb_agg(jsonb_build_object('d', d::date, 'n', n) order by d), '[]'::jsonb) from (
        select g.d, (select count(*) from auth.users u where u.created_at >= g.d and u.created_at < g.d + interval '1 day') n
        from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') g(d)) x),
    'ai', (select jsonb_build_object(
        'total', count(*), 'failed', count(*) filter (where not ok),
        'scans', count(*) filter (where mode = 'scan'), 'chats', count(*) filter (where mode = 'assistant'),
        'avg_ms', coalesce(round(avg(ms) filter (where ok)), 0))
      from ai_events where at > now() - interval '24 hours'),
    'scans_today', (select coalesce(sum(count), 0) from scan_usage where day = current_date),
    'money', (select to_jsonb(m) from v_mrr m),
    'compete', (select jsonb_build_object(
        'players', count(*) filter (where collection = 'players'),
        'posts',   count(*) filter (where collection = 'posts'),
        'reports', count(*) filter (where collection = 'reports'))
      from app_docs),
    'friends', (select jsonb_build_object('referred', count(*), 'purchased', count(*) filter (where purchased_at is not null)) from friend_referrals),
    'creators', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'codes', codes, 'signups', signups, 'paying', paying_now,
        'owed', owed_cad_cents, 'pending', pending_cad_cents) order by signups desc), '[]'::jsonb)
      from (select * from v_creator_summary order by signups desc limit 20) c),
    'owners', (select count(*) from admins where role = 'owner')
  ) into out;
  return out;
end $$;
revoke all on function public.hq_stats() from public, anon;
grant execute on function public.hq_stats() to authenticated;
