-- 0014: a cloud copy of each signed-in person's app data, so they can sign back in
-- after deleting the app, signing out or getting a new phone. Only signed-in (Apple) accounts write here.
-- Each person can only read and write their own row. Deleting the account deletes it (cascade).

create table if not exists public.backups (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  constraint backups_size check (pg_column_size(data) < 2000000)
);

alter table public.backups enable row level security;

drop policy if exists backups_own_read on public.backups;
drop policy if exists backups_own_insert on public.backups;
drop policy if exists backups_own_update on public.backups;
drop policy if exists backups_own_delete on public.backups;
create policy backups_own_read   on public.backups for select using (user_id = auth.uid());
create policy backups_own_insert on public.backups for insert with check (user_id = auth.uid());
create policy backups_own_update on public.backups for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy backups_own_delete on public.backups for delete using (user_id = auth.uid());

revoke all on public.backups from anon;
grant select, insert, update, delete on public.backups to authenticated;

-- Email and phone people type in setup (shown in DIALED HQ). Signing in is done with Apple,
-- so these are contact details only, not sign-in details. Each person can set only their own.
create or replace function public.set_my_contact(p_email text, p_phone text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_email is not null and p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'bad email'; end if;
  if p_phone is not null and p_phone !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'bad phone'; end if;
  insert into contacts(user_id) values (auth.uid()) on conflict (user_id) do nothing;
  begin
    if p_email is not null then
      update contacts set email = p_email, email_verified = false, updated_at = now()
      where user_id = auth.uid() and email is distinct from p_email::citext;
    end if;
  exception when unique_violation then null;  -- already on another account: keep the old one
  end;
  begin
    if p_phone is not null then
      update contacts set phone_e164 = p_phone, phone_verified = false, updated_at = now()
      where user_id = auth.uid() and phone_e164 is distinct from p_phone;
    end if;
  exception when unique_violation then null;
  end;
end $$;
revoke all on function public.set_my_contact(text, text) from public, anon;
grant execute on function public.set_my_contact(text, text) to authenticated;
