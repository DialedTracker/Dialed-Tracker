-- =====================================================================
-- 0011: profile photos
--  * Each person can set one profile photo. The image lives in the public
--    "posts" bucket under their own folder (<user id>/avatar-<time>.jpg),
--    which the existing storage policies already allow.
--  * Only the path is stored, and it must point inside the person's own
--    folder, so nobody can set someone else's image or an outside link.
-- =====================================================================
alter table public.profiles add column if not exists avatar_path text
  check (avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}/avatar-[0-9]{10,16}\.jpg$');

create or replace view public.public_profiles as
  select id, display_name, avatar_path from public.profiles where deleted_at is null;
grant select on public.public_profiles to authenticated;

create or replace function public.set_avatar(p_path text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  if p_path is not null and (p_path !~ '^[0-9a-f-]{36}/avatar-[0-9]{10,16}\.jpg$' or split_part(p_path, '/', 1) <> me::text) then
    raise exception 'That photo can''t be used' using errcode = '22023';
  end if;
  insert into public.profiles (id) values (me) on conflict (id) do nothing;
  update public.profiles set avatar_path = p_path where id = me;
  return p_path;
end $$;
revoke all on function public.set_avatar(text) from public, anon;
grant execute on function public.set_avatar(text) to authenticated;
