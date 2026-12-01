-- =====================================================================
-- Creator contracts: sent automatically for e-signature (Dropbox Sign)
-- the moment a creator is added. No signed contract = code doesn't work,
-- no commission is earned and no payout can be made.
-- Run after 0001 and 0002. Needs the pg_net extension (Database → Extensions).
-- =====================================================================

create extension if not exists pg_net;

alter table public.creators
  add column contract_status     text not null default 'not_sent'
      check (contract_status in ('not_sent','sending','sent','viewed','signed','declined','error')),
  add column contract_request_id text unique,      -- Dropbox Sign signature_request_id
  add column contract_sent_at    timestamptz,
  add column contract_pdf_path   text,             -- signed PDF in the private "contracts" storage bucket
  add column contract_error      text;
-- agreement_signed_at already exists (0001) and is set when the contract is fully signed.

-- Server-only settings (no policies = nobody but the server can read them).
create table public.app_settings (
  key   text primary key,
  value text not null
);
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
-- Fill these in once (see SETUP.md):
--   insert into app_settings values
--     ('contract_function_url', 'https://YOUR_REF.supabase.co/functions/v1/send-creator-contract'),
--     ('internal_secret',       '<long random string, same as the INTERNAL_SECRET function secret>');

-- Calls the Edge Function that sends the contract.
create or replace function public.request_contract_send(p_creator_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_url text; v_secret text;
begin
  select value into v_url    from app_settings where key = 'contract_function_url';
  select value into v_secret from app_settings where key = 'internal_secret';
  if v_url is null or v_secret is null then
    update creators set contract_status = 'error', contract_error = 'Contract sending is not set up yet (app_settings)' where id = p_creator_id;
    return;
  end if;
  update creators set contract_status = 'sending', contract_error = null where id = p_creator_id;
  perform net.http_post(
    url     := v_url,
    body    := jsonb_build_object('creator_id', p_creator_id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-dialed-secret', v_secret)
  );
end $$;
revoke execute on function public.request_contract_send(uuid) from public, anon, authenticated;

-- New creator → contract goes out right away.
create or replace function public.creator_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.request_contract_send(new.id);
  return new;
end $$;
create trigger creators_send_contract after insert on public.creators
  for each row execute function public.creator_added();

-- Owner: resend (lost email, declined, wrong details fixed).
create or replace function public.resend_creator_contract(p_creator_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_owner() then raise exception 'owner only'; end if;
  if exists (select 1 from creators where id = p_creator_id and contract_status = 'signed') then
    raise exception 'This creator already signed';
  end if;
  perform public.request_contract_send(p_creator_id);
end $$;
revoke execute on function public.resend_creator_contract(uuid) from public, anon;
grant  execute on function public.resend_creator_contract(uuid) to authenticated;

-- Changing the deal after signing needs a new contract.
create or replace function public.creator_terms_guard() returns trigger
language plpgsql as $$
begin
  if old.contract_status = 'signed' and (
       new.commission_rate   is distinct from old.commission_rate or
       new.commission_months is distinct from old.commission_months or
       new.hold_days         is distinct from old.hold_days or
       new.min_payout_cents  is distinct from old.min_payout_cents) then
    raise exception 'This creator signed with the current terms. Changing them needs a new contract: set contract_status to ''not_sent'' and resend.';
  end if;
  return new;
end $$;
create trigger creators_terms_guard before update on public.creators
  for each row execute function public.creator_terms_guard();

-- ---------------------------------------------------------------------
-- "No contract, no money": update the three rules from 0001
-- ---------------------------------------------------------------------

-- 1) Codes only work once the creator has signed.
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
    and c.agreement_signed_at is not null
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

-- 2) No commission is created for a creator without a signed contract.
create or replace function public.commission_needs_contract() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.amount_cad_cents > 0 and not exists (
       select 1 from creators where id = new.creator_id and agreement_signed_at is not null) then
    return null;   -- skip silently: the sale is still recorded, just no commission
  end if;
  return new;
end $$;
create trigger commissions_need_contract before insert on public.commissions
  for each row execute function public.commission_needs_contract();

-- 3) No payout without a signed contract.
create or replace function public.payout_needs_contract() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from creators where id = new.creator_id and agreement_signed_at is not null) then
    raise exception 'Creator has not signed their contract';
  end if;
  return new;
end $$;
create trigger payouts_need_contract before insert on public.payouts
  for each row execute function public.payout_needs_contract();

-- create_payouts: skip unsigned creators instead of failing the whole run
create or replace function public.create_payouts(p_period_end date default current_date) returns int
language plpgsql security definer set search_path = public as $$
declare r record; v_p uuid; n int := 0;
begin
  if auth.uid() is not null and not public.is_owner() then
    raise exception 'owner only';
  end if;
  perform pg_advisory_xact_lock(hashtext('dialed_create_payouts'));
  perform public.approve_due_commissions();
  for r in
    select c.creator_id, sum(c.amount_cad_cents)::int as total, cr.min_payout_cents
    from commissions c join creators cr on cr.id = c.creator_id
    where c.status = 'approved' and c.payout_id is null and c.available_at::date <= p_period_end
      and cr.status <> 'ended'
      and cr.stripe_connect_account_id is not null
      and cr.tax_info_status <> 'missing'
      and cr.agreement_signed_at is not null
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

-- Contract status in the creator report
drop view if exists public.v_creator_summary;
create view public.v_creator_summary with (security_invoker = on) as
select c.id, c.name, c.email, c.status, c.commission_rate, c.contract_status, c.agreement_signed_at,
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

-- Private bucket for signed PDFs (owner downloads them from Supabase → Storage).
insert into storage.buckets (id, name, public) values ('contracts', 'contracts', false)
on conflict (id) do nothing;
