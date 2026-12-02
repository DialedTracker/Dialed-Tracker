-- Dialed Team chat: owners post updates, everyone reacts.
-- Messages live in app_docs collection 'news' (one row per owner).
-- Reactions live in collection 'reacts' (one row per member, only their own).
-- Safe to run more than once.

alter table public.app_docs drop constraint if exists app_docs_collection_check;
alter table public.app_docs add constraint app_docs_collection_check
  check (collection in ('players','cheers','posts','likes','reports','news','reacts'));

create or replace function public.app_docs_guard() returns trigger
language plpgsql as $$
declare it jsonb;
begin
  new.updated_at := now();
  -- Only owners can post in the Dialed Team chat.
  if new.collection = 'news' and not public.is_owner() then
    raise exception 'Only the Dialed team can post here' using errcode = '42501';
  end if;
  -- Reactions stay small: a map of message -> emoji ids.
  if new.collection = 'reacts' then
    if jsonb_typeof(coalesce(new.data->'r','{}'::jsonb)) <> 'object'
       or pg_column_size(new.data) > 20000 then
      raise exception 'Bad reaction' using errcode = '22023';
    end if;
  end if;
  if new.collection = 'posts' and not public.is_admin() then
    for it in select * from jsonb_array_elements(coalesce(new.data->'items','[]'::jsonb)) loop
      if public.is_bad_text(it->>'cap') then
        raise exception 'Keep captions friendly' using errcode = '22023';
      end if;
    end loop;
  end if;
  return new;
end $$;
