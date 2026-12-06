-- =====================================================================
-- 0010: Dialed Live push notifications
--   * every phone that allows notifications saves its push token here
--   * when an owner posts in Dialed Live (app_docs collection 'news'),
--     the notify-live function sends a push to every saved phone
--   * the function re-reads the message itself and sends each message once,
--     so calling it by hand can never send fake or repeat notifications
-- Safe to run more than once.
-- =====================================================================

create extension if not exists pg_net with schema extensions;

create table if not exists public.push_tokens (
  token       text primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  platform    text not null check (platform in ('ios','android')),
  live        boolean not null default true,       -- Dialed Live updates on/off
  updated_at  timestamptz not null default now()
);
create index if not exists push_tokens_user on public.push_tokens(user_id);
alter table public.push_tokens enable row level security;
drop policy if exists push_tokens_own on public.push_tokens;
create policy push_tokens_own on public.push_tokens for select to authenticated using (user_id = auth.uid());

-- messages already pushed (one row per message, so nothing is sent twice)
create table if not exists public.push_sent (
  msg_key  text primary key,
  sent_at  timestamptz not null default now(),
  devices  int not null default 0
);
alter table public.push_sent enable row level security;

-- App: save (or move) this phone's token
create or replace function public.register_push_token(p_token text, p_platform text, p_live boolean default true)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if p_token is null or length(p_token) < 20 or length(p_token) > 400 then raise exception 'Bad token'; end if;
  insert into push_tokens(token, user_id, platform, live, updated_at)
  values (p_token, auth.uid(), p_platform, coalesce(p_live, true), now())
  on conflict (token) do update set user_id = auth.uid(), platform = excluded.platform,
    live = excluded.live, updated_at = now();
end $$;

-- App: turn Dialed Live updates off/on for this phone, or forget it
create or replace function public.set_push_live(p_token text, p_live boolean) returns void
language sql security definer set search_path = public as $$
  update push_tokens set live = p_live, updated_at = now() where token = p_token and user_id = auth.uid();
$$;

revoke all on function public.register_push_token(text, text, boolean), public.set_push_live(text, boolean) from public, anon;
grant execute on function public.register_push_token(text, text, boolean), public.set_push_live(text, boolean) to authenticated;

-- When an owner's Dialed Live row changes and it has a new message, ask notify-live to send it.
create or replace function public.live_push_hook() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare n_new int; n_old int;
begin
  if new.collection <> 'news' then return new; end if;
  n_new := jsonb_array_length(coalesce(new.data->'items', '[]'::jsonb));
  n_old := case when tg_op = 'UPDATE' then jsonb_array_length(coalesce(old.data->'items', '[]'::jsonb)) else 0 end;
  if n_new = 0 then return new; end if;
  -- a delete makes the list shorter; an edit keeps the same last id: only a newly added last message counts
  if tg_op = 'UPDATE' and (new.data->'items'->-1->>'id') is not distinct from (old.data->'items'->-1->>'id') then return new; end if;
  if n_new < n_old then return new; end if;
  perform net.http_post(
    url := 'https://dqdfphrisvehfqpzclij.supabase.co/functions/v1/notify-live',
    body := jsonb_build_object('owner', new.id),
    headers := '{"Content-Type":"application/json"}'::jsonb
  );
  return new;
end $$;

drop trigger if exists live_push on public.app_docs;
create trigger live_push after insert or update on public.app_docs
  for each row when (new.collection = 'news') execute function public.live_push_hook();
