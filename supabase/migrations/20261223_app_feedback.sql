-- Send feedback (Settings → About → Send feedback): a problem, an idea or anything else, with the app version and
-- phone model, and an optional small screenshot (a JPEG data URL, made small on the phone first).
-- Private: nobody reads it through the API, only in the Supabase dashboard. Removed with the account.
create table if not exists public.app_feedback (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete cascade,
  username text,
  kind text not null check (kind in ('problem', 'idea', 'other')),
  message text not null check (char_length(message) between 1 and 1000),
  app_version text,
  device text,
  screen text,
  photo text check (photo is null or char_length(photo) <= 700000),
  created_at timestamptz not null default now()
);
create index if not exists app_feedback_user_idx on public.app_feedback (user_id, created_at);
create index if not exists app_feedback_created_idx on public.app_feedback (created_at);
alter table public.app_feedback enable row level security;   -- no policies: nobody reads or writes it through the API

-- Returns OK, EMPTY, BAD_KIND, BAD_PHOTO or LIMIT (10 a day per account; 100 a day in all from players without one).
create or replace function public.send_feedback(p_kind text, p_message text, p_app_version text, p_device text, p_screen text, p_photo text)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); msg text := left(trim(coalesce(p_message, '')), 1000); name text;
begin
  if msg = '' then return 'EMPTY'; end if;
  if p_kind not in ('problem', 'idea', 'other') then return 'BAD_KIND'; end if;
  if p_photo is not null and (char_length(p_photo) > 700000 or p_photo !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') then return 'BAD_PHOTO'; end if;
  if uid is not null then
    if (select count(*) from app_feedback where user_id = uid and created_at > now() - interval '1 day') >= 10 then return 'LIMIT'; end if;
    select username into name from player_profiles where user_id = uid;
  elsif (select count(*) from app_feedback where user_id is null and created_at > now() - interval '1 day') >= 100 then
    return 'LIMIT';
  end if;
  insert into app_feedback (user_id, username, kind, message, app_version, device, screen, photo)
  values (uid, name, p_kind, msg, left(p_app_version, 40), left(p_device, 80), left(p_screen, 40), p_photo);
  return 'OK';
end $$;

revoke execute on function public.send_feedback(text, text, text, text, text, text) from public;
grant execute on function public.send_feedback(text, text, text, text, text, text) to anon, authenticated;
