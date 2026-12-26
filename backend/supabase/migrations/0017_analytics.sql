-- 0017 Analytics: first-party product events + metric views.
-- The app writes events (insert only, no reading back). Only admins can read events and metrics.
-- No health data, food, weights, photos, names, emails or payment details are ever sent: the app drops them.
-- Subscription money metrics come from the existing subscriptions / transactions tables (RevenueCat webhook),
-- which already exclude sandbox purchases unless ALLOW_SANDBOX is on.

create table if not exists public.events (
  id          uuid primary key,                       -- made on the phone, so a retried upload never counts twice
  anon_id     text not null check (length(anon_id) between 8 and 64),
  user_id     uuid,                                   -- set when signed in
  name        text not null check (name ~ '^[a-z][a-z0-9_]{1,47}$'),
  props       jsonb not null default '{}'::jsonb check (pg_column_size(props) < 2048),
  env         text not null check (env in ('prod','test','dev')),
  platform    text check (platform in ('ios','android','web')),
  app_version text check (length(app_version) <= 24),
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);
create index if not exists events_name_time on public.events (name, occurred_at);
create index if not exists events_anon_time on public.events (anon_id, occurred_at);
create index if not exists events_env on public.events (env);

alter table public.events enable row level security;
drop policy if exists events_insert on public.events;
create policy events_insert on public.events for insert to anon, authenticated
  with check (
    occurred_at > now() - interval '30 days' and occurred_at < now() + interval '1 day'
    and (user_id is null or user_id = auth.uid())
  );
drop policy if exists events_admin_read on public.events;
create policy events_admin_read on public.events for select to authenticated using (public.is_admin());
revoke update, delete on public.events from anon, authenticated;

-- ---------------------------------------------------------------------
-- Metric views (production installs only). security_invoker: they only return rows to admins.
-- ---------------------------------------------------------------------
create or replace view public.m_active_users with (security_invoker = true) as
select d::date as day,
  (select count(distinct anon_id) from public.events e where e.env='prod' and e.occurred_at >= d and e.occurred_at < d + interval '1 day') as dau,
  (select count(distinct anon_id) from public.events e where e.env='prod' and e.occurred_at >= d - interval '6 days' and e.occurred_at < d + interval '1 day') as wau,
  (select count(distinct anon_id) from public.events e where e.env='prod' and e.occurred_at >= d - interval '29 days' and e.occurred_at < d + interval '1 day') as mau
from generate_series(date_trunc('day', now()) - interval '60 days', date_trunc('day', now()), interval '1 day') d;

-- Day 1 / 7 / 30 retention by install week (came back on that day after first open)
create or replace view public.m_retention with (security_invoker = true) as
with first as (
  select anon_id, min(occurred_at)::date as d0 from public.events where env='prod' and name='app_first_open' group by anon_id
), days as (
  select distinct e.anon_id, e.occurred_at::date as d from public.events e where e.env='prod'
)
select date_trunc('week', f.d0)::date as install_week, count(*) as installs,
  round(100.0 * count(*) filter (where exists (select 1 from days x where x.anon_id=f.anon_id and x.d=f.d0+1))  / nullif(count(*),0), 1) as d1_pct,
  round(100.0 * count(*) filter (where exists (select 1 from days x where x.anon_id=f.anon_id and x.d=f.d0+7))  / nullif(count(*),0), 1) as d7_pct,
  round(100.0 * count(*) filter (where exists (select 1 from days x where x.anon_id=f.anon_id and x.d=f.d0+30)) / nullif(count(*),0), 1) as d30_pct
from first f group by 1 order by 1 desc;

-- Download → setup → paywall → purchase, by install week
create or replace view public.m_funnel with (security_invoker = true) as
with u as (
  select anon_id,
    min(occurred_at) filter (where name='app_first_open')       as opened,
    min(occurred_at) filter (where name='onboarding_started')   as ob_start,
    min(occurred_at) filter (where name='onboarding_completed') as ob_done,
    min(occurred_at) filter (where name='paywall_viewed')       as paywall,
    min(occurred_at) filter (where name='checkout_started')     as checkout,
    min(occurred_at) filter (where name='purchase_completed')   as purchased
  from public.events where env='prod' group by anon_id
)
select date_trunc('week', opened)::date as install_week,
  count(*) filter (where opened is not null) as opened,
  count(*) filter (where ob_start is not null) as onboarding_started,
  count(*) filter (where ob_done is not null) as onboarding_completed,
  count(*) filter (where paywall is not null) as saw_paywall,
  count(*) filter (where checkout is not null) as started_checkout,
  count(*) filter (where purchased is not null) as purchased,
  round(100.0 * count(*) filter (where ob_done is not null) / nullif(count(*) filter (where ob_start is not null),0),1) as onboarding_completion_pct,
  round(100.0 * count(*) filter (where purchased is not null) / nullif(count(*) filter (where paywall is not null),0),1) as paywall_conversion_pct
from u where opened is not null group by 1 order by 1 desc;

-- Where people leave setup
create or replace view public.m_onboarding_steps with (security_invoker = true) as
select props->>'step' as step, (props->>'index')::int as idx, count(distinct anon_id) as people
from public.events where env='prod' and name='onboarding_step_completed'
group by 1,2 order by 2;

-- Feature adoption over the last 30 days (share of active people who used it)
create or replace view public.m_feature_adoption with (security_invoker = true) as
with act as (select count(distinct anon_id)::numeric n from public.events where env='prod' and occurred_at > now()-interval '30 days')
select name as feature, count(distinct anon_id) as people, count(*) as uses,
  round(100.0 * count(distinct anon_id) / nullif((select n from act),0), 1) as adoption_pct
from public.events
where env='prod' and occurred_at > now()-interval '30 days'
  and name in ('workout_started','workout_completed','meal_logged','run_started','run_completed','pr_achieved','progress_card_shared','daily_briefing_viewed','weekly_report_viewed','tab_viewed')
group by 1 order by people desc;

-- Welcome film
create or replace view public.m_welcome_film with (security_invoker = true) as
select count(*) filter (where name='welcome_video_started') as started,
       count(*) filter (where name='welcome_video_completed') as completed,
       count(*) filter (where name='welcome_video_skipped') as skipped,
       count(*) filter (where name='welcome_video_failed') as failed,
       round(avg((props->>'at')::numeric) filter (where name='welcome_video_skipped'),1) as avg_skip_second
from public.events where env='prod';

-- Money (from the RevenueCat webhook tables). Monthly-equivalent price: yearly / 12.
create or replace view public.m_revenue with (security_invoker = true) as
with p as (select id, case period when 'year' then price_cents/12.0 when 'month' then price_cents::numeric else 0 end as monthly_cents from public.products)
select
  (select count(*) from public.subscriptions where status in ('active','grace','billing_issue')) as paying_subscribers,
  (select count(*) from public.subscriptions where status='trial') as in_trial,
  (select round(sum(p.monthly_cents)/100.0,2) from public.subscriptions s join p on p.id=s.product_id where s.status in ('active','grace','billing_issue')) as mrr_cad,
  (select count(*) from public.subscriptions where status in ('cancelled','expired') and updated_at > now()-interval '30 days') as churned_30d,
  (select round(100.0*count(*) filter (where status in ('cancelled','expired') and updated_at > now()-interval '30 days')
          / nullif(count(*) filter (where status in ('active','grace','billing_issue') or (status in ('cancelled','expired') and updated_at > now()-interval '30 days')),0),1)
     from public.subscriptions) as churn_30d_pct,
  (select round(sum(net_cad_cents)/100.0 / nullif(count(distinct user_id),0),2)
     from public.transactions where occurred_at > now()-interval '30 days' and kind in ('purchase','renewal')) as arppu_30d_cad,
  (select count(*) from public.transactions where kind='refund' and occurred_at > now()-interval '30 days') as refunds_30d;

-- Trial → paid: trials that started 4+ days ago and later had a paid transaction
create or replace view public.m_trial_conversion with (security_invoker = true) as
select date_trunc('week', s.started_at)::date as trial_week, count(*) as trials,
  count(*) filter (where exists (select 1 from public.transactions t where t.original_transaction_id = s.original_transaction_id and t.kind in ('purchase','renewal') and t.gross_cents > 0)) as converted,
  round(100.0 * count(*) filter (where exists (select 1 from public.transactions t where t.original_transaction_id = s.original_transaction_id and t.kind in ('purchase','renewal') and t.gross_cents > 0)) / nullif(count(*),0),1) as conversion_pct
from public.subscriptions s
where s.started_at < now() - interval '4 days'
  and exists (select 1 from public.webhook_events w where w.payload->'event'->>'original_transaction_id' = s.original_transaction_id and w.payload->'event'->>'period_type' = 'TRIAL')
group by 1 order by 1 desc;

grant select on public.m_active_users, public.m_retention, public.m_funnel, public.m_onboarding_steps,
  public.m_feature_adoption, public.m_welcome_film, public.m_revenue, public.m_trial_conversion to authenticated;
