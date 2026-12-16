-- =====================================================================
-- 0012: verified check marks
--  * Shown next to the name of the Dialed owners and of creators.
--  * Nobody can verify themselves: it comes only from tables the owners control.
--      - everyone in public.admins with role 'owner' (Ayden and Greyson)
--      - every creator in public.creators with status 'active' whose app
--        account is linked (creators.user_id)
--  * To verify a new creator: add them as a creator in HQ (or the SQL editor)
--    and link their Dialed account to creators.user_id.
--  * Optional manual list for anyone else: insert their user id into
--    public.verified_users.
-- =====================================================================
create table if not exists public.verified_users (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  note       text,
  created_at timestamptz not null default now()
);
alter table public.verified_users enable row level security;
-- only owners can see or change the manual list (the app reads the flag through the view below)
drop policy if exists verified_owner_all on public.verified_users;
create policy verified_owner_all on public.verified_users for all
  using (public.is_owner()) with check (public.is_owner());

create or replace view public.public_profiles as
  select p.id, p.display_name, p.avatar_path,
         (exists (select 1 from public.admins a where a.user_id = p.id and a.role = 'owner')
          or exists (select 1 from public.creators c where c.user_id = p.id and c.status = 'active')
          or exists (select 1 from public.verified_users v where v.user_id = p.id)) as verified
  from public.profiles p
  where p.deleted_at is null;
grant select on public.public_profiles to authenticated;
