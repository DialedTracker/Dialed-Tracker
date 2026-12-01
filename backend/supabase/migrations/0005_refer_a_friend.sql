-- =====================================================================
-- 0005: refer a friend
--   * every member gets a personal code (DIAL + 5 characters)
--   * a friend who enters it gets 20% off (Apple / Google offer code)
--   * when the friend's first payment arrives, the referrer earns a free month
--     (granted through RevenueCat, or claimed in the app as an Apple
--      promotional offer if they're already paying)
--   * up to 12 free months a year per person
-- Separate from creator codes: creators keep their 30% commission.
-- =====================================================================

create table public.friend_codes (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  code       citext not null unique check (code ~ '^DIAL[A-Z0-9]{5}$'),
  created_at timestamptz not null default now()
);

create table public.friend_referrals (
  friend_id      uuid primary key references auth.users(id) on delete cascade,  -- one referrer per friend, ever
  referrer_id    uuid references auth.users(id) on delete set null,
  code           citext not null,
  created_at     timestamptz not null default now(),
  purchased_at   timestamptz,                        -- friend's first payment
  reward_status  text not null default 'waiting'
                 check (reward_status in ('waiting','pending','granted','owed','claimed','capped')),
  rewarded_at    timestamptz,
  check (friend_id <> referrer_id)
);
create index friend_referrals_referrer on public.friend_referrals(referrer_id);
alter table public.friend_codes enable row level security;
alter table public.friend_referrals enable row level security;
create policy friend_codes_own on public.friend_codes for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy friend_refs_admin on public.friend_referrals for select to authenticated using (public.is_admin());

-- Your code (made the first time you ask)
create or replace function public.my_friend_code() returns text
language plpgsql security definer set search_path = public as $$
declare c text; chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i int;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select code into c from friend_codes where user_id = auth.uid();
  if found then return c; end if;
  for attempt in 1..20 loop
    c := 'DIAL';
    for i in 1..5 loop c := c || substr(chars, 1 + floor(random() * length(chars))::int, 1); end loop;
    begin
      insert into friend_codes(user_id, code) values (auth.uid(), c);
      return c;
    exception when unique_violation then null;
    end;
  end loop;
  raise exception 'Try again';
end $$;

-- A friend enters a code before paying
create or replace function public.redeem_friend_code(p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare r uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select user_id into r from friend_codes where code = upper(btrim(p_code))::citext;
  if not found then return json_build_object('ok', false, 'reason', 'Code not found'); end if;
  if r = auth.uid() then return json_build_object('ok', false, 'reason', 'You can''t use your own code'); end if;
  if exists (select 1 from friend_referrals where friend_id = auth.uid()) then
    if exists (select 1 from friend_referrals where friend_id = auth.uid() and code = upper(btrim(p_code))::citext) then
      return json_build_object('ok', true);
    end if;
    return json_build_object('ok', false, 'reason', 'You already used a friend code');
  end if;
  if exists (select 1 from transactions where user_id = auth.uid() and kind in ('purchase','renewal')) then
    return json_build_object('ok', false, 'reason', 'Friend codes are for new members');
  end if;
  insert into friend_referrals(friend_id, referrer_id, code) values (auth.uid(), r, upper(btrim(p_code)));
  return json_build_object('ok', true);
end $$;

-- What the referral screen shows
create or replace function public.my_friend_stats() returns json
language sql security definer set search_path = public stable as $$
  select json_build_object(
    'entered', count(*),
    'joined',  count(*) filter (where purchased_at is not null),
    'earned',  count(*) filter (where reward_status in ('granted','claimed')),
    'owed',    count(*) filter (where reward_status = 'owed'))
  from friend_referrals where referrer_id = auth.uid()
$$;

-- Webhook (service key): the friend's first payment arrived.
-- Returns the referrer and what to do: 'grant' (RevenueCat free month),
-- 'owed' (referrer is already paying: they claim an Apple promotional offer in the app),
-- 'capped' (12 this year already) or null (nothing to do).
create or replace function public.record_friend_purchase(p_friend uuid) returns json
language plpgsql security definer set search_path = public as $$
declare fr friend_referrals; n int; paying boolean; st text;
begin
  select * into fr from friend_referrals where friend_id = p_friend for update;
  if not found or fr.purchased_at is not null or fr.referrer_id is null then return null; end if;
  select count(*) into n from friend_referrals
    where referrer_id = fr.referrer_id and reward_status in ('pending','granted','owed','claimed')
      and purchased_at > now() - interval '365 days';
  select exists (select 1 from subscriptions where user_id = fr.referrer_id and status in ('active','trial')) into paying;
  st := case when n >= 12 then 'capped' when paying then 'owed' else 'pending' end;
  update friend_referrals set purchased_at = now(), reward_status = st where friend_id = p_friend;
  return json_build_object('referrer', fr.referrer_id, 'action', case st when 'pending' then 'grant' else st end);
end $$;

create or replace function public.mark_friend_reward(p_friend uuid, p_status text) returns void
language sql security definer set search_path = public as $$
  update friend_referrals set reward_status = p_status, rewarded_at = case when p_status in ('granted','claimed') then now() else rewarded_at end
  where friend_id = p_friend
$$;

-- App: a paying referrer claimed one owed free month (after Apple confirms the promotional offer)
create or replace function public.claim_friend_reward() returns boolean
language plpgsql security definer set search_path = public as $$
declare f uuid;
begin
  select friend_id into f from friend_referrals
    where referrer_id = auth.uid() and reward_status = 'owed' order by purchased_at limit 1 for update;
  if not found then return false; end if;
  update friend_referrals set reward_status = 'claimed', rewarded_at = now() where friend_id = f;
  return true;
end $$;

revoke all on function public.my_friend_code(), public.redeem_friend_code(text), public.my_friend_stats(),
  public.claim_friend_reward(), public.record_friend_purchase(uuid), public.mark_friend_reward(uuid, text) from public, anon;
grant execute on function public.my_friend_code(), public.redeem_friend_code(text), public.my_friend_stats(),
  public.claim_friend_reward() to authenticated;
-- Supabase gives new functions to signed-in users by default: take the server-only ones back.
revoke all on function public.record_friend_purchase(uuid), public.mark_friend_reward(uuid, text) from authenticated;
grant execute on function public.record_friend_purchase(uuid), public.mark_friend_reward(uuid, text) to service_role;

-- Admin: friend referrals at a glance
create or replace view public.friend_referrals_admin as
  select fr.code, fr.created_at, fr.purchased_at, fr.reward_status, fr.rewarded_at,
         pr.display_name as referrer_name, pf.display_name as friend_name
  from friend_referrals fr
  left join profiles pr on pr.id = fr.referrer_id
  left join profiles pf on pf.id = fr.friend_id;
revoke all on public.friend_referrals_admin from anon, authenticated;
grant select on public.friend_referrals_admin to service_role;
