-- Dialed Live replies: members reply to team updates. Clean language only.
-- Safe to run more than once. Run after 0007_team_chat.sql.

alter table public.app_docs drop constraint if exists app_docs_collection_check;
alter table public.app_docs add constraint app_docs_collection_check
  check (collection in ('players','cheers','posts','likes','reports','news','reacts','replies'));

-- Swearing, slurs and violent words (also checked in the app before sending).
create or replace function public.is_bad_reply(t text) returns boolean
language sql immutable as $$
  select coalesce(
    regexp_replace(translate(lower(t), '013457@$!|*', 'oieastasii'), '[^a-z'' ]', ' ', 'g') ~
    ('\m(f+u+c+k+\w*|f+u+k+\w*|f+c+k+\w*|fk|phuck\w*|motherf\w*|mf|mofo\w*|wtf|stfu|lmfao|sh+i+t+\w*|bullshit\w*|crap\w*|damn\w*|goddamn\w*|hell|ass|asses|arse\w*|asshole\w*|jackass\w*|dumbass\w*|bitch\w*|bastard\w*|c+u+n+t+\w*|dick(s|head\w*)?|cock(s|sucker\w*)?|pussy\w*|piss\w*|prick\w*|slut\w*|whore\w*|twat\w*|wank\w*|bollock\w*|douche\w*|nigg\w*|fag\w*|retard\w*|tranny\w*|spic|chink\w*|kike\w*|dyke\w*|porn\w*|nudes?|sex\w*|horny|kys|murder\w*|rap(e|es|ed|ing|ist|ists)|stab(s|bed|bing|ber)?|behead\w*|lynch\w*|massacre\w*|genocide|terroris\w*|bomb(s|ed|ing|er)?|strangl\w*|suicide)\M'
     || '|\mkill\w*\s+(you|u|ya|yall|yourself|urself|him|her|them|myself|everyone|everybody|people|someone|somebody)\M'
     || '|\mshoot\w*\s+(you|u|ya|him|her|them|up|people|everyone|myself)\M'
     || '|\m(go|should|gonna|will|ill)\s+die\M|\mhope\s+(you|u)\s+die\M'
     || '|\mbeat\s+(you|u|ur|your)\M|\mslit\s+(your|ur)\M|\mpunch\s+(you|u)\M'),
  false) or public.is_bad_text(t)
$$;

create or replace function public.app_docs_guard() returns trigger
language plpgsql as $$
declare it jsonb;
begin
  new.updated_at := now();
  if new.collection = 'news' and not public.is_owner() then
    raise exception 'Only the Dialed team can post here' using errcode = '42501';
  end if;
  if new.collection = 'reacts' then
    if jsonb_typeof(coalesce(new.data->'r','{}'::jsonb)) <> 'object' or pg_column_size(new.data) > 20000 then
      raise exception 'Bad reaction' using errcode = '22023';
    end if;
  end if;
  if new.collection = 'replies' and not public.is_admin() then
    if jsonb_typeof(coalesce(new.data->'items','[]'::jsonb)) <> 'array'
       or jsonb_array_length(coalesce(new.data->'items','[]'::jsonb)) > 60
       or pg_column_size(new.data) > 60000 then
      raise exception 'Too many replies' using errcode = '22023';
    end if;
    for it in select * from jsonb_array_elements(coalesce(new.data->'items','[]'::jsonb)) loop
      if length(coalesce(it->>'x','')) > 300 then
        raise exception 'Reply too long' using errcode = '22023';
      end if;
      if public.is_bad_reply(it->>'x') then
        raise exception 'Keep it clean' using errcode = '22023';
      end if;
      if it ? 'g' and coalesce(it->'g'->>'u','') !~ '^https://media[0-9]?\.giphy\.com/' then
        raise exception 'Bad GIF' using errcode = '22023';
      end if;
    end loop;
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
