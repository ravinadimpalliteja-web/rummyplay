-- Today's times from friends (Sudoku and Word Puzzle daily puzzles). Each signed-in player's best time for a day's
-- daily puzzle is kept here; friends_daily_times() returns the player's own time and their accepted friends' times
-- for one day. Additive: nothing else changes. Rows are only read and written through the two functions below.
create table if not exists public.daily_puzzle_times (
  user_id uuid not null references auth.users (id) on delete cascade,
  game text not null check (game in ('sudoku', 'words')),
  day date not null,
  time_ms integer not null check (time_ms between 1000 and 86400000),
  created_at timestamptz not null default now(),
  primary key (user_id, game, day)
);
alter table public.daily_puzzle_times enable row level security;
revoke all on public.daily_puzzle_times from anon, authenticated;

-- The phone's own calendar day is used (the daily puzzle follows it), so a day within one of the server's is accepted.
create or replace function public.record_daily_time(p_game text, p_day date, p_time_ms integer)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null or (select coalesce((auth.jwt()->>'is_anonymous')::boolean, false)) then return; end if;
  if p_game not in ('sudoku', 'words') or p_day is null or abs(p_day - current_date) > 1
     or p_time_ms is null or p_time_ms < 1000 or p_time_ms > 86400000 then return; end if;
  insert into public.daily_puzzle_times as t (user_id, game, day, time_ms) values (uid, p_game, p_day, p_time_ms)
  on conflict (user_id, game, day) do update set time_ms = least(t.time_ms, excluded.time_ms);
end;
$$;
revoke all on function public.record_daily_time(text, date, integer) from public, anon;
grant execute on function public.record_daily_time(text, date, integer) to authenticated;

-- The player and their accepted friends, fastest first; players without a time today come last (time_ms null).
create or replace function public.friends_daily_times(p_game text, p_day date)
returns jsonb language sql stable security definer set search_path = public as $$
  with people as (
    select auth.uid() as id
    union
    select case when f.user_id = auth.uid() then f.friend_id else f.user_id end
    from friendships f where f.status = 'accepted' and auth.uid() in (f.user_id, f.friend_id)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', coalesce(pp.username, pp.display_name, 'Player'), 'av', pp.avatar,
           'ms', t.time_ms, 'me', p.id = auth.uid())
         order by t.time_ms nulls last, pp.username), '[]'::jsonb)
  from people p
  join player_profiles pp on pp.user_id = p.id
  left join daily_puzzle_times t on t.user_id = p.id and t.game = p_game and t.day = p_day
  where auth.uid() is not null;
$$;
revoke all on function public.friends_daily_times(text, date) from public, anon;
grant execute on function public.friends_daily_times(text, date) to authenticated;
