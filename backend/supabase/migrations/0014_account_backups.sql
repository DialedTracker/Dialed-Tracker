-- 0014: a cloud copy of each signed-in person's app data, so they can sign back in
-- after deleting the app, signing out or getting a new phone.
-- Only people who have added and confirmed an email write here (the app checks).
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
