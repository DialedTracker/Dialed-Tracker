-- 0013: let the app save each user's skins (equipped skin, unlocked skins, reveals seen) to their account.
-- Stored in app_docs as collection 'skins', one row per user (id = auth.uid()); the existing app_docs
-- policies already limit writes to the owner of the row.
alter table public.app_docs drop constraint if exists app_docs_collection_check;
alter table public.app_docs add constraint app_docs_collection_check
  check (collection in ('players','cheers','posts','likes','reports','news','reacts','replies','refs','skins'));
