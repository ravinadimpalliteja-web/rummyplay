-- Crash reports from the app when Firebase Crashlytics isn't set up: JavaScript errors from the games, with the page
-- and line. No names, coins or game data. Anyone (also signed-out players) may report, through report_app_error only.
-- Limits: messages are cut to 600 characters; at most 600 reports a minute in total and 30 a day per distinct message;
-- reports older than 30 days are removed.
create table if not exists public.app_errors (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  page text not null,
  message text not null,
  version text
);
create index if not exists app_errors_at on public.app_errors (at);
create index if not exists app_errors_msg on public.app_errors (message, at);
alter table public.app_errors enable row level security;
revoke all on public.app_errors from anon, authenticated;

create or replace function public.report_app_error(p_message text, p_page text default '', p_version text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare m text := left(coalesce(p_message, ''), 600);
begin
  if m = '' then return; end if;
  if (select count(*) from public.app_errors where at > now() - interval '1 minute') >= 600 then return; end if;
  if (select count(*) from public.app_errors where message = m and at > now() - interval '1 day') >= 30 then return; end if;
  insert into public.app_errors (page, message, version) values (left(coalesce(p_page, ''), 200), m, left(p_version, 40));
  if random() < 0.01 then delete from public.app_errors where at < now() - interval '30 days'; end if;
end $$;
revoke execute on function public.report_app_error(text, text, text) from public;
grant execute on function public.report_app_error(text, text, text) to anon, authenticated;
