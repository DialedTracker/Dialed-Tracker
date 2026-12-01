-- =====================================================================
-- Dialed backend (Supabase / Postgres)
-- Money in, profit, creators, creator codes, commissions, payouts,
-- users' emails + phone numbers, marketing consent, audit trail.
--
-- Card numbers are NEVER stored here. Apple, Google (and Stripe for web)
-- hold the cards. We only keep their transaction / customer IDs.
--
-- Money is stored as integer cents. Reporting currency is CAD.
-- Run in Supabase: SQL Editor → paste → Run  (or `supabase db push`).
-- =====================================================================

create extension if not exists citext;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Admins: only people in this table can see the business data.
-- Add yourself once after you sign up (see SETUP.md).
-- ---------------------------------------------------------------------
create table public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       text not null default 'owner' check (role in ('owner','support')),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid() and role = 'owner');
$$;

-- ---------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text check (char_length(display_name) <= 60),
  country       text check (country in ('CA','US')),
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz,
  deleted_at    timestamptz            -- set when the user deletes their account
);

-- Emails and phone numbers live in their own table so access is easy to lock down.
create table public.contacts (
  user_id         uuid primary key references public.profiles(id) on delete cascade,
  email           citext unique check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  email_verified  boolean not null default false,
  phone_e164      text unique check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  phone_verified  boolean not null default false,
  updated_at      timestamptz not null default now()
);

-- Proof of consent (CASL in Canada, TCPA/CAN-SPAM in the US). Append-only.
create table public.consents (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  channel     text not null check (channel in ('email','sms','push')),
  purpose     text not null check (purpose in ('marketing','trial_reminders','account')),
  granted     boolean not null,
  wording     text not null,           -- the exact checkbox text the user saw
  source      text not null default 'app',
  created_at  timestamptz not null default now()
);
create index on public.consents (user_id, channel, purpose, created_at desc);

-- Latest consent per user / channel / purpose
create view public.v_consent_now with (security_invoker = on) as
select distinct on (user_id, channel, purpose) user_id, channel, purpose, granted, created_at
from public.consents order by user_id, channel, purpose, created_at desc;

-- ---------------------------------------------------------------------
-- Creators, their codes, and who signed up with which code
-- ---------------------------------------------------------------------
create table public.creators (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid unique references public.profiles(id) on delete set null, -- if they also use the app
  name                       text not null,
  email                      citext not null,
  phone_e164                 text check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  country                    text not null check (country in ('CA','US')),
  status                     text not null default 'active' check (status in ('active','paused','ended')),
  commission_rate            numeric(5,4) not null default 0.2000 check (commission_rate between 0 and 1), -- 0.20 = 20 %
  commission_months          int check (commission_months is null or commission_months > 0),  -- null = for as long as the user pays
  hold_days                  int not null default 30 check (hold_days >= 0),                   -- wait out the refund window
  min_payout_cents           int not null default 5000,                                         -- $50 CAD
  stripe_connect_account_id  text unique,                                                        -- Stripe holds their bank details
  tax_info_status            text not null default 'missing' check (tax_info_status in ('missing','submitted','verified')),
  agreement_signed_at        timestamptz,
  notes                      text,
  created_at                 timestamptz not null default now()
);

create table public.creator_codes (
  code        citext primary key check (code ~* '^[a-z0-9_-]{3,24}$'),
  creator_id  uuid not null references public.creators(id) on delete cascade,
  active      boolean not null default true,
  offer       text,                       -- e.g. '1 extra free week'
  expires_at  timestamptz,
  created_at  timestamptz not null default now()
);

-- One creator per user (first code wins).
create table public.referrals (
  user_id       uuid primary key references public.profiles(id) on delete cascade,
  creator_id    uuid not null references public.creators(id),
  code          citext not null references public.creator_codes(code),
  attributed_at timestamptz not null default now(),
  source        text not null default 'code' check (source in ('code','link','admin'))
);
create index on public.referrals (creator_id);

-- ---------------------------------------------------------------------
-- Products, subscriptions and every dollar in or out
-- ---------------------------------------------------------------------
create table public.products (
  id            text primary key,         -- the store product id, e.g. dialed_monthly
  name          text not null,
  period        text not null check (period in ('month','year','lifetime')),
  price_cents   int  not null,
  currency      text not null default 'CAD'
);
insert into public.products values
  ('dialed_monthly','Dialed monthly','month',1500,'CAD'),
  ('dialed_yearly','Dialed yearly','year',11999,'CAD');

create table public.subscriptions (
  id                       uuid primary key default gen_random_uuid(),
  user_id                  uuid references public.profiles(id) on delete set null,
  store                    text not null check (store in ('app_store','play_store','stripe','promo')),
  product_id               text not null references public.products(id),
  original_transaction_id  text not null unique,
  status                   text not null check (status in ('trial','active','grace','billing_issue','cancelled','expired','refunded')),
  started_at               timestamptz not null,
  current_period_end       timestamptz,
  auto_renew               boolean not null default true,
  updated_at               timestamptz not null default now()
);
create index on public.subscriptions (user_id);
create index on public.subscriptions (status);

-- Money in. Refunds/chargebacks are negative rows. store_transaction_id makes webhooks idempotent.
create table public.transactions (
  id                       uuid primary key default gen_random_uuid(),
  store_transaction_id     text not null unique,
  original_transaction_id  text,
  subscription_id          uuid references public.subscriptions(id) on delete set null,
  user_id                  uuid references public.profiles(id) on delete set null,
  store                    text not null check (store in ('app_store','play_store','stripe')),
  product_id               text references public.products(id),
  kind                     text not null check (kind in ('purchase','renewal','refund','chargeback')),
  occurred_at              timestamptz not null,
  currency                 text not null,            -- what the customer paid in
  gross_cents              int not null,             -- price paid incl. tax (negative for refunds)
  tax_cents                int not null default 0,
  store_fee_cents          int not null default 0,   -- Apple / Google / Stripe cut
  net_cents                int generated always as (gross_cents - tax_cents - store_fee_cents) stored,
  fx_to_cad                numeric(12,6) not null default 1,
  net_cad_cents            int generated always as (round((gross_cents - tax_cents - store_fee_cents) * fx_to_cad)) stored,
  gross_cad_cents          int generated always as (round(gross_cents * fx_to_cad)) stored,
  refund_of                uuid references public.transactions(id),
  created_at               timestamptz not null default now()
);
create index on public.transactions (occurred_at);
create index on public.transactions (user_id);

-- Costs, so profit can be calculated (servers, AI, Instacart, ads, payroll...).
create table public.expenses (
  id               bigint generated always as identity primary key,
  occurred_on      date not null,
  category         text not null check (category in ('ai','hosting','software','marketing','contractors','legal','payment_fees','other')),
  vendor           text not null,
  description      text,
  amount_cad_cents int not null check (amount_cad_cents >= 0),
  receipt_url      text,
  created_by       uuid default auth.uid(),
  created_at       timestamptz not null default now()
);
create index on public.expenses (occurred_on);

-- ---------------------------------------------------------------------
-- Commissions and payouts
-- ---------------------------------------------------------------------
create table public.payouts (
  id                  uuid primary key default gen_random_uuid(),
  creator_id          uuid not null references public.creators(id),
  amount_cad_cents    int not null,
  status              text not null default 'draft' check (status in ('draft','processing','paid','failed','cancelled')),
  stripe_transfer_id  text unique,
  period_end          date not null,
  created_at          timestamptz not null default now(),
  paid_at             timestamptz
);

create table public.commissions (
  id                uuid primary key default gen_random_uuid(),
  transaction_id    uuid not null unique references public.transactions(id),
  creator_id        uuid not null references public.creators(id),
  user_id           uuid references public.profiles(id) on delete set null,
  rate              numeric(5,4) not null,
  basis_cad_cents   int not null,                 -- net revenue the commission is based on
  amount_cad_cents  int not null,                 -- negative = clawback for a refund
  status            text not null default 'pending' check (status in ('pending','approved','paid','reversed')),
  available_at      timestamptz not null,         -- end of the hold period
  payout_id         uuid references public.payouts(id),
  created_at        timestamptz not null default now()
);
create index on public.commissions (creator_id, status);
create index on public.commissions (payout_id);

-- ---------------------------------------------------------------------
-- Webhook log (RevenueCat / Stripe) and audit trail
-- ---------------------------------------------------------------------
create table public.webhook_events (
  id            text primary key,          -- provider's event id (prevents double counting)
  provider      text not null check (provider in ('revenuecat','stripe')),
  type          text not null,
  payload       jsonb not null,
  received_at   timestamptz not null default now(),
  processed_at  timestamptz,
  error         text
);

create table public.audit_log (
  id         bigint generated always as identity primary key,
  actor      uuid default auth.uid(),
  action     text not null,
  table_name text not null,
  row_id     text,
  old_row    jsonb,
  new_row    jsonb,
  at         timestamptz not null default now()
);

create or replace function public.audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log(action, table_name, row_id, old_row, new_row)
  values (tg_op, tg_table_name,
          coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'id',
                   (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'user_id'),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

create trigger audit_admins      after insert or update or delete on public.admins      for each row execute function public.audit();
create trigger audit_creators    after insert or update or delete on public.creators    for each row execute function public.audit();
create trigger audit_codes       after insert or update or delete on public.creator_codes for each row execute function public.audit();
create trigger audit_commissions after update or delete on public.commissions           for each row execute function public.audit();
create trigger audit_payouts     after insert or update or delete on public.payouts     for each row execute function public.audit();
create trigger audit_expenses    after insert or update or delete on public.expenses    for each row execute function public.audit();
create trigger audit_referrals   after update or delete on public.referrals             for each row execute function public.audit();

-- =====================================================================
-- Business logic
-- =====================================================================

-- Called by the payment webhook (service role only). Records money in or out
-- and creates or claws back the creator commission in the same step.
create or replace function public.record_transaction(
  p_store_transaction_id text, p_original_transaction_id text, p_user_id uuid,
  p_store text, p_product_id text, p_kind text, p_occurred_at timestamptz,
  p_currency text, p_gross_cents int, p_tax_cents int, p_store_fee_cents int,
  p_fx_to_cad numeric default 1, p_refund_of_store_tx text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_tx uuid; v_sub uuid; v_ref record; v_cr record; v_first timestamptz;
  v_orig uuid; v_orig_comm record; v_net int;
begin
  -- idempotent: the same store transaction is never counted twice
  select id into v_tx from transactions where store_transaction_id = p_store_transaction_id;
  if found then return v_tx; end if;

  select id into v_sub from subscriptions where original_transaction_id = p_original_transaction_id;
  if p_refund_of_store_tx is not null then
    select id into v_orig from transactions where store_transaction_id = p_refund_of_store_tx;
  end if;

  insert into transactions(store_transaction_id, original_transaction_id, subscription_id, user_id, store, product_id,
                           kind, occurred_at, currency, gross_cents, tax_cents, store_fee_cents, fx_to_cad, refund_of)
  values (p_store_transaction_id, p_original_transaction_id, v_sub, p_user_id, p_store, p_product_id,
          p_kind, p_occurred_at, upper(p_currency), p_gross_cents, coalesce(p_tax_cents,0), coalesce(p_store_fee_cents,0),
          coalesce(p_fx_to_cad,1), v_orig)
  returning id, net_cad_cents into v_tx, v_net;

  -- Refund / chargeback: reverse the original commission (or claw it back if already paid)
  if p_kind in ('refund','chargeback') then
    if v_orig is not null then
      select * into v_orig_comm from commissions where transaction_id = v_orig;
      if found then
        if v_orig_comm.status in ('pending','approved') and v_orig_comm.payout_id is null then
          update commissions set status = 'reversed' where id = v_orig_comm.id;
        elsif v_orig_comm.status in ('approved','paid') then
          -- already in a payout: keep that payout as is and take it back from the next one
          insert into commissions(transaction_id, creator_id, user_id, rate, basis_cad_cents, amount_cad_cents, status, available_at)
          values (v_tx, v_orig_comm.creator_id, v_orig_comm.user_id, v_orig_comm.rate, v_net,
                  -v_orig_comm.amount_cad_cents, 'approved', now());
        end if;
      end if;
    end if;
    return v_tx;
  end if;

  -- Purchase / renewal: commission if the user came from an active creator
  if p_user_id is null then return v_tx; end if;
  select * into v_ref from referrals where user_id = p_user_id;
  if not found then return v_tx; end if;
  select * into v_cr from creators where id = v_ref.creator_id;
  if v_cr.status <> 'active' then return v_tx; end if;

  if v_cr.commission_months is not null then
    select min(occurred_at) into v_first from transactions
      where user_id = p_user_id and kind in ('purchase','renewal');
    if p_occurred_at > v_first + make_interval(months => v_cr.commission_months) then return v_tx; end if;
  end if;

  if v_net > 0 then
    insert into commissions(transaction_id, creator_id, user_id, rate, basis_cad_cents, amount_cad_cents, available_at)
    values (v_tx, v_cr.id, p_user_id, v_cr.commission_rate, v_net,
            floor(v_net * v_cr.commission_rate), p_occurred_at + make_interval(days => v_cr.hold_days));
  end if;
  return v_tx;
end $$;

-- Keep subscription status in sync (called by the webhook).
create or replace function public.upsert_subscription(
  p_user_id uuid, p_store text, p_product_id text, p_original_transaction_id text,
  p_status text, p_started_at timestamptz, p_period_end timestamptz, p_auto_renew boolean
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  insert into subscriptions(user_id, store, product_id, original_transaction_id, status, started_at, current_period_end, auto_renew)
  values (p_user_id, p_store, p_product_id, p_original_transaction_id, p_status, p_started_at, p_period_end, p_auto_renew)
  on conflict (original_transaction_id) do update
    set status = excluded.status, product_id = excluded.product_id,
        current_period_end = coalesce(excluded.current_period_end, subscriptions.current_period_end),
        auto_renew = excluded.auto_renew, user_id = coalesce(excluded.user_id, subscriptions.user_id),
        updated_at = now()
  returning id into v;
  return v;
end $$;

-- Daily: commissions past their hold period become payable.
create or replace function public.approve_due_commissions() returns int
language sql security definer set search_path = public as $$
  with u as (update commissions set status = 'approved'
             where status = 'pending' and available_at <= now() returning 1)
  select count(*)::int from u;
$$;

-- Monthly (owner only): bundle approved commissions into one draft payout per creator.
create or replace function public.create_payouts(p_period_end date default current_date) returns int
language plpgsql security definer set search_path = public as $$
declare r record; v_p uuid; n int := 0;
begin
  -- signed-in app users must be the owner; the SQL editor / server (no user) is allowed
  if auth.uid() is not null and not public.is_owner() then
    raise exception 'owner only';
  end if;
  perform pg_advisory_xact_lock(hashtext('dialed_create_payouts'));   -- never two runs at once
  perform public.approve_due_commissions();
  for r in
    select c.creator_id, sum(c.amount_cad_cents)::int as total, cr.min_payout_cents
    from commissions c join creators cr on cr.id = c.creator_id
    where c.status = 'approved' and c.payout_id is null and c.available_at::date <= p_period_end
      and cr.status <> 'ended'
      and cr.stripe_connect_account_id is not null          -- can't pay without Stripe Connect
      and cr.tax_info_status <> 'missing'                   -- need a W-9 / tax info before paying
    group by c.creator_id, cr.min_payout_cents
  loop
    if r.total >= r.min_payout_cents then
      insert into payouts(creator_id, amount_cad_cents, period_end) values (r.creator_id, r.total, p_period_end) returning id into v_p;
      update commissions set payout_id = v_p
        where creator_id = r.creator_id and status = 'approved' and payout_id is null and available_at::date <= p_period_end;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- When a payout is marked paid, its commissions are marked paid.
create or replace function public.payout_paid() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.amount_cad_cents <> old.amount_cad_cents or new.creator_id <> old.creator_id then
    raise exception 'A payout amount or creator can''t be changed. Cancel it and create payouts again.';
  end if;
  if old.status = 'paid' and new.status <> 'paid' then
    raise exception 'A paid payout is final.';
  end if;
  if new.status = 'paid' and old.status is distinct from 'paid' then
    new.paid_at := coalesce(new.paid_at, now());
    update commissions set status = 'paid' where payout_id = new.id;
  elsif new.status in ('failed','cancelled') and old.status not in ('failed','cancelled') then
    update commissions set payout_id = null where payout_id = new.id and status = 'approved';
  end if;
  return new;
end $$;
create trigger payouts_paid before update on public.payouts for each row execute function public.payout_paid();

-- App: user enters a creator code (once).
create or replace function public.redeem_creator_code(p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare v record;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if exists (select 1 from referrals where user_id = auth.uid()) then
    return json_build_object('ok', false, 'reason', 'You already used a creator code');
  end if;
  select cc.code, cc.creator_id, c.name into v
  from creator_codes cc join creators c on c.id = cc.creator_id
  where cc.code = p_code::citext and cc.active and c.status = 'active'
    and (cc.expires_at is null or cc.expires_at > now());
  if not found then return json_build_object('ok', false, 'reason', 'Code not found'); end if;
  if exists (select 1 from creators where id = v.creator_id and user_id = auth.uid()) then
    return json_build_object('ok', false, 'reason', 'You can''t use your own code');
  end if;
  if exists (select 1 from transactions where user_id = auth.uid() and kind in ('purchase','renewal')) then
    return json_build_object('ok', false, 'reason', 'Codes can only be added before your first payment');
  end if;
  insert into referrals(user_id, creator_id, code) values (auth.uid(), v.creator_id, v.code);
  return json_build_object('ok', true, 'creator', v.name);
end $$;

-- App: user deletes their account (Apple requires this). Money records are kept
-- for tax law but unlinked from the person; contact details are erased.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  delete from contacts where user_id = auth.uid();
  update profiles set display_name = null, country = null, deleted_at = now() where id = auth.uid();
  -- keep the money records for tax law, but no longer tied to the person
  update transactions  set user_id = null where user_id = auth.uid();
  update commissions   set user_id = null where user_id = auth.uid();
  update subscriptions set user_id = null where user_id = auth.uid();
  insert into consents(user_id, channel, purpose, granted, wording, source)
  select auth.uid(), ch, pu, false, 'Account deleted', 'delete'
  from unnest(array['email','sms','push']) ch, unnest(array['marketing','trial_reminders']) pu;
end $$;

-- =====================================================================
-- Reports (admin only)
-- =====================================================================

create view public.v_revenue_monthly with (security_invoker = on) as
select date_trunc('month', occurred_at)::date as month,
       sum(gross_cad_cents) filter (where kind in ('purchase','renewal'))       as gross_cad_cents,
       -sum(gross_cad_cents) filter (where kind in ('refund','chargeback'))     as refunds_cad_cents,
       sum(round(tax_cents * fx_to_cad))::bigint                                 as tax_cad_cents,
       sum(round(store_fee_cents * fx_to_cad))::bigint                           as store_fees_cad_cents,
       sum(net_cad_cents)                                                        as net_revenue_cad_cents,
       count(*) filter (where kind = 'purchase')                                 as new_paid,
       count(*) filter (where kind = 'renewal')                                  as renewals
from public.transactions group by 1;

create view public.v_profit_monthly with (security_invoker = on) as
with m as (
  select month from public.v_revenue_monthly
  union select date_trunc('month', occurred_on)::date from public.expenses
  union select date_trunc('month', created_at)::date from public.commissions
)
select m.month,
       coalesce(r.net_revenue_cad_cents, 0)                                       as net_revenue_cad_cents,
       coalesce(c.commissions_cad_cents, 0)                                       as commissions_cad_cents,
       coalesce(e.expenses_cad_cents, 0)                                          as expenses_cad_cents,
       coalesce(r.net_revenue_cad_cents,0) - coalesce(c.commissions_cad_cents,0) - coalesce(e.expenses_cad_cents,0) as profit_cad_cents
from m
left join public.v_revenue_monthly r on r.month = m.month
left join (select date_trunc('month', t.occurred_at)::date as month, sum(cm.amount_cad_cents) as commissions_cad_cents
           from public.commissions cm join public.transactions t on t.id = cm.transaction_id
           where cm.status <> 'reversed' group by 1) c on c.month = m.month
left join (select date_trunc('month', occurred_on)::date as month, sum(amount_cad_cents) as expenses_cad_cents
           from public.expenses group by 1) e on e.month = m.month
order by m.month;

-- Monthly recurring revenue right now (yearly plans counted as /12).
create view public.v_mrr with (security_invoker = on) as
select count(*) filter (where s.status in ('active','grace','billing_issue')) as paying_subscribers,
       count(*) filter (where s.status = 'trial')                             as trials,
       coalesce(sum(case p.period when 'month' then p.price_cents when 'year' then round(p.price_cents / 12.0) else 0 end)
         filter (where s.status in ('active','grace','billing_issue')), 0)    as mrr_cad_cents
from public.subscriptions s join public.products p on p.id = s.product_id;

create view public.v_creator_summary with (security_invoker = on) as
select c.id, c.name, c.email, c.status, c.commission_rate,
       (select string_agg(code::text, ', ') from public.creator_codes cc where cc.creator_id = c.id and cc.active) as codes,
       (select count(*) from public.referrals r where r.creator_id = c.id)                                          as signups,
       (select count(distinct s.user_id) from public.subscriptions s join public.referrals r on r.user_id = s.user_id
          where r.creator_id = c.id and s.status in ('active','grace','billing_issue'))                              as paying_now,
       coalesce((select sum(cm.basis_cad_cents) from public.commissions cm where cm.creator_id = c.id and cm.status <> 'reversed'),0) as revenue_generated_cad_cents,
       coalesce((select sum(amount_cad_cents) from public.commissions where creator_id = c.id and status = 'pending'),0)  as pending_cad_cents,
       coalesce((select sum(amount_cad_cents) from public.commissions where creator_id = c.id and status = 'approved'),0) as owed_cad_cents,
       coalesce((select sum(amount_cad_cents) from public.commissions where creator_id = c.id and status = 'paid'),0)     as paid_cad_cents,
       c.stripe_connect_account_id is not null as payout_ready, c.tax_info_status
from public.creators c;

create view public.v_users_admin with (security_invoker = on) as
select p.id, p.display_name, p.country, p.created_at, p.last_seen_at, p.deleted_at,
       ct.email, ct.email_verified, ct.phone_e164, ct.phone_verified,
       s.status as plan_status, s.product_id, s.store, s.current_period_end,
       cr.name as creator, r.code as creator_code,
       coalesce((select sum(net_cad_cents) from public.transactions t where t.user_id = p.id),0) as lifetime_net_cad_cents,
       (select granted from public.v_consent_now v where v.user_id = p.id and v.channel = 'email' and v.purpose = 'marketing') as email_marketing_ok,
       (select granted from public.v_consent_now v where v.user_id = p.id and v.channel = 'sms' and v.purpose = 'marketing')   as sms_marketing_ok
from public.profiles p
left join public.contacts ct on ct.user_id = p.id
left join lateral (select * from public.subscriptions s where s.user_id = p.id order by s.updated_at desc limit 1) s on true
left join public.referrals r on r.user_id = p.id
left join public.creators cr on cr.id = r.creator_id;

-- =====================================================================
-- Row level security: users see only their own rows; admins see business data.
-- Payment tables are written only by the server (service role) through the functions above.
-- =====================================================================
alter table public.admins          enable row level security;
alter table public.profiles        enable row level security;
alter table public.contacts        enable row level security;
alter table public.consents        enable row level security;
alter table public.creators        enable row level security;
alter table public.creator_codes   enable row level security;
alter table public.referrals       enable row level security;
alter table public.products        enable row level security;
alter table public.subscriptions   enable row level security;
alter table public.transactions    enable row level security;
alter table public.expenses        enable row level security;
alter table public.payouts         enable row level security;
alter table public.commissions     enable row level security;
alter table public.webhook_events  enable row level security;
alter table public.audit_log       enable row level security;

-- admins
create policy admins_read  on public.admins for select using (public.is_admin());
create policy admins_owner on public.admins for all    using (public.is_owner()) with check (public.is_owner());
-- profiles
create policy profiles_own_read   on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy profiles_own_insert on public.profiles for insert with check (id = auth.uid());
create policy profiles_own_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
-- contacts (email + phone)
create policy contacts_own_read   on public.contacts for select using (user_id = auth.uid() or public.is_admin());
create policy contacts_own_update on public.contacts for update using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, update on public.contacts from anon, authenticated;
grant update (phone_e164) on public.contacts to authenticated;     -- email changes go through Supabase Auth

-- A changed phone number must be verified again
create or replace function public.contacts_guard() returns trigger
language plpgsql as $$
begin
  -- only the user's own edits reset it; the server (or Supabase Auth) sets verification
  if current_user = 'authenticated' and new.phone_e164 is distinct from old.phone_e164 then new.phone_verified := false; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger contacts_guard before update on public.contacts for each row execute function public.contacts_guard();
-- consents: users add + read their own; nobody edits history
create policy consents_own_read   on public.consents for select using (user_id = auth.uid() or public.is_admin());
create policy consents_own_insert on public.consents for insert with check (user_id = auth.uid());
-- products are public
create policy products_read on public.products for select using (true);
create policy products_admin on public.products for all using (public.is_owner()) with check (public.is_owner());
-- users can see their own subscription + referral
create policy subs_read      on public.subscriptions for select using (user_id = auth.uid() or public.is_admin());
create policy referrals_read on public.referrals     for select using (user_id = auth.uid() or public.is_admin());
-- business data: admins read, owner writes
create policy creators_admin  on public.creators      for select using (public.is_admin());
create policy creators_owner  on public.creators      for all    using (public.is_owner()) with check (public.is_owner());
create policy codes_admin     on public.creator_codes for select using (public.is_admin());
create policy codes_owner     on public.creator_codes for all    using (public.is_owner()) with check (public.is_owner());
create policy tx_admin        on public.transactions  for select using (public.is_admin());
create policy exp_admin       on public.expenses      for select using (public.is_admin());
create policy exp_owner       on public.expenses      for all    using (public.is_owner()) with check (public.is_owner());
create policy payouts_admin   on public.payouts       for select using (public.is_admin());
create policy payouts_owner   on public.payouts       for update using (public.is_owner()) with check (public.is_owner());
create policy comm_admin      on public.commissions   for select using (public.is_admin());
create policy webhooks_admin  on public.webhook_events for select using (public.is_admin());
create policy audit_owner     on public.audit_log     for select using (public.is_owner());

-- Server-only functions: not callable from the app
revoke execute on function public.record_transaction(text,text,uuid,text,text,text,timestamptz,text,int,int,int,numeric,text) from public, anon, authenticated;
revoke execute on function public.upsert_subscription(uuid,text,text,text,text,timestamptz,timestamptz,boolean) from public, anon, authenticated;
revoke execute on function public.approve_due_commissions() from public, anon, authenticated;
revoke execute on function public.create_payouts(date) from public, anon;
revoke execute on function public.redeem_creator_code(text) from public, anon;
revoke execute on function public.delete_my_account() from public, anon;
grant  execute on function public.redeem_creator_code(text) to authenticated;
grant  execute on function public.delete_my_account() to authenticated;
grant  execute on function public.create_payouts(date) to authenticated;   -- checks is_owner() inside

-- New sign-up → profile + contact row (email from the auth account)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id) values (new.id) on conflict do nothing;
  insert into public.contacts(user_id, email, phone_e164, email_verified)
  values (new.id, new.email,
          case when new.phone ~ '^\+?[1-9][0-9]{7,14}$' then '+' || ltrim(new.phone, '+') end,  -- Supabase stores phones without '+'
          new.email_confirmed_at is not null)
  on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.handle_user_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.contacts
     set email = new.email,
         email_verified = new.email_confirmed_at is not null,
         updated_at = now()
   where user_id = new.id;
  return new;
end $$;
create trigger on_auth_user_updated after update of email, email_confirmed_at on auth.users
  for each row execute function public.handle_user_update();
