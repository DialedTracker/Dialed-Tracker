-- 0018: log in with a phone number + password.
-- Supabase logs in with email + password. When someone types their phone number instead, the app calls
-- login_email_for_phone(phone, password). It returns the account's email ONLY if that phone belongs to an
-- account with an email login AND the password is right. Otherwise it returns null, so it never reveals
-- whether a phone number or email exists. The app then signs in with that email + password as normal.
-- Attempts are limited per phone number (10 per 15 minutes) so passwords can't be guessed through it.

create table if not exists public.login_attempts (
  id          bigint generated always as identity primary key,
  phone_e164  text not null,
  at          timestamptz not null default now()
);
create index if not exists login_attempts_phone_at on public.login_attempts (phone_e164, at desc);
alter table public.login_attempts enable row level security;   -- no policies: only the function below touches it
revoke all on public.login_attempts from anon, authenticated;

create or replace function public.login_email_for_phone(p_phone text, p_password text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text;
  v_recent int;
begin
  if p_phone is null or p_phone !~ '^\+[1-9][0-9]{7,14}$' then return null; end if;
  if p_password is null or length(p_password) < 8 or length(p_password) > 200 then return null; end if;

  select count(*) into v_recent from login_attempts
   where phone_e164 = p_phone and at > now() - interval '15 minutes';
  if v_recent >= 10 then return null; end if;
  insert into login_attempts(phone_e164) values (p_phone);
  delete from login_attempts where at < now() - interval '1 day';

  select u.email into v_email
    from contacts c
    join auth.users u on u.id = c.user_id
   where c.phone_e164 = p_phone
     and u.email is not null
     and u.encrypted_password is not null and u.encrypted_password <> ''
     and u.encrypted_password = crypt(p_password, u.encrypted_password)
   limit 1;

  return v_email;
end $$;

revoke all on function public.login_email_for_phone(text, text) from public;
grant execute on function public.login_email_for_phone(text, text) to anon, authenticated;
