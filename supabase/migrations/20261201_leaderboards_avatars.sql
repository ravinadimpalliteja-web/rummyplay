-- Leaderboards and avatars.
--
-- 1. Points: every finished game adds points to a per-day row (player, IST day, game). Leaderboards add the rows up
--    for Today, This week (Monday to Sunday, India time) or All time. Points come from player_game_stats changes,
--    so the room server (friends games) and record_my_practice (practice games) feed them with no client changes:
--      friends game: 1 for playing, +10 for a win, +5 for 2nd place, +3 for 3rd place
--      practice game: 1 for playing, +2 for a win (self-reported, so it counts for less)
-- 2. Avatars: player_profiles.avatar holds the avatar id ('p0'..'p5' people, 'a0'..'a5' animals).
-- 3. Word Puzzle: a level board (highest level reached, stars) and a global Word of the Day board.
--
-- All reads go through security-definer functions that return names, avatars and numbers only.

-- ---------- 1. points ----------
create table if not exists public.player_points_daily (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  game text not null check (game ~ '^[a-z][a-z0-9]{1,19}$'),
  points integer not null default 0 check (points >= 0),
  wins integer not null default 0 check (wins >= 0),
  played integer not null default 0 check (played >= 0),
  primary key (user_id, day, game)
);
create index if not exists player_points_daily_day on public.player_points_daily (day, game);
alter table public.player_points_daily enable row level security;
revoke all on public.player_points_daily from anon, authenticated;

create or replace function public._ist_day() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create or replace function public._points_from_stats() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d_played int := new.played - coalesce(old.played, 0);
  d_wins int := new.wins - coalesce(old.wins, 0);
  d_2nd int := new.second_places - coalesce(old.second_places, 0);
  d_3rd int := new.third_places - coalesce(old.third_places, 0);
  pts int;
begin
  if d_played <= 0 then return new; end if;
  if new.mode = 'friends' then pts := d_played + 10 * greatest(d_wins, 0) + 5 * greatest(d_2nd, 0) + 3 * greatest(d_3rd, 0);
  else pts := d_played + 2 * greatest(d_wins, 0); end if;
  insert into public.player_points_daily as p (user_id, day, game, points, wins, played)
  values (new.user_id, public._ist_day(), new.game, pts, greatest(d_wins, 0), d_played)
  on conflict (user_id, day, game) do update
    set points = p.points + excluded.points, wins = p.wins + excluded.wins, played = p.played + excluded.played;
  return new;
end $$;
revoke execute on function public._points_from_stats() from public, anon, authenticated;

drop trigger if exists player_points_from_stats on public.player_game_stats;
create trigger player_points_from_stats after insert or update on public.player_game_stats
  for each row execute function public._points_from_stats();

-- ---------- 2. avatars ----------
alter table public.player_profiles add column if not exists avatar text check (avatar is null or avatar ~ '^[pa][0-5]$');

create or replace function public.set_my_avatar(p_avatar text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'SIGN_IN_REQUIRED'; end if;
  if p_avatar !~ '^[pa][0-5]$' then raise exception 'BAD_AVATAR'; end if;
  update public.player_profiles set avatar = p_avatar where user_id = (select auth.uid());
end $$;
revoke execute on function public.set_my_avatar(text) from public, anon;
grant execute on function public.set_my_avatar(text) to authenticated;

-- ---------- leaderboard ----------
-- p_period: 'today' | 'week' | 'all';  p_game: a game id, or null for all games;  p_friends: only me and my friends.
-- Returns {top: [{rank, name, avatar, points, wins, me}], me: {rank, points} | null}. Top 50.
create or replace function public.leaderboard(p_period text default 'week', p_game text default null, p_friends boolean default false)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  today date := public._ist_day();
  since date := case p_period when 'today' then today when 'week' then today - ((extract(isodow from today))::int - 1) else date '2000-01-01' end;
  result jsonb;
begin
  if p_friends and uid is null then return jsonb_build_object('top', '[]'::jsonb, 'me', null); end if;
  with circle as (
    select uid as id where uid is not null
    union select case when f.user_id = uid then f.friend_id else f.user_id end
      from public.friendships f where p_friends and f.status = 'accepted' and uid in (f.user_id, f.friend_id)
  ), totals as (
    select p.user_id, sum(p.points)::int as points, sum(p.wins)::int as wins
    from public.player_points_daily p
    where p.day >= since and (p_game is null or p.game = p_game)
      and (not p_friends or p.user_id in (select id from circle))
    group by p.user_id having sum(p.points) > 0
  ), ranked as (
    select t.*, rank() over (order by t.points desc, t.wins desc) as rk from totals t
  )
  select jsonb_build_object(
    'top', coalesce((select jsonb_agg(jsonb_build_object('rank', r.rk, 'name', coalesce(pp.username, pp.display_name, 'Player'),
              'avatar', pp.avatar, 'points', r.points, 'wins', r.wins, 'me', r.user_id = uid) order by r.rk, pp.username)
            from (select * from ranked order by rk limit 50) r left join public.player_profiles pp on pp.user_id = r.user_id), '[]'::jsonb),
    'me', (select jsonb_build_object('rank', r.rk, 'points', r.points) from ranked r where r.user_id = uid))
  into result;
  return result;
end $$;
revoke execute on function public.leaderboard(text, text, boolean) from public;
grant execute on function public.leaderboard(text, text, boolean) to anon, authenticated;

-- ---------- 3. Word Puzzle ----------
create table if not exists public.word_level_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  best_level integer not null default 0 check (best_level between 0 and 10000),
  stars integer not null default 0 check (stars between 0 and 30000),
  updated_at timestamptz not null default now()
);
alter table public.word_level_progress enable row level security;
revoke all on public.word_level_progress from anon, authenticated;

-- The player's device reports the highest level finished and total stars (the levels are played offline).
create or replace function public.record_word_level(p_level integer, p_stars integer default 0) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'SIGN_IN_REQUIRED'; end if;
  if p_level is null or p_level < 1 or p_level > 10000 then raise exception 'BAD_LEVEL'; end if;
  insert into public.word_level_progress as w (user_id, best_level, stars) values (uid, p_level, least(greatest(coalesce(p_stars, 0), 0), p_level * 3))
  on conflict (user_id) do update set best_level = greatest(w.best_level, excluded.best_level),
    stars = greatest(w.stars, excluded.stars), updated_at = now();
end $$;
revoke execute on function public.record_word_level(integer, integer) from public, anon;
grant execute on function public.record_word_level(integer, integer) to authenticated;

-- p_kind 'levels': highest level reached (ties: more stars, then who got there first).
-- p_kind 'daily': today's Word of the Day (p_mode 'easy' | 'classic'), fewest tries first. Unsolved players are not listed.
create or replace function public.word_leaderboard(p_kind text default 'levels', p_mode text default 'classic')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if p_kind = 'levels' then
    return (with ranked as (
      select w.user_id, w.best_level, w.stars, rank() over (order by w.best_level desc, w.stars desc) as rk, w.updated_at
      from public.word_level_progress w where w.best_level > 0)
    select jsonb_build_object(
      'top', coalesce((select jsonb_agg(jsonb_build_object('rank', r.rk, 'name', coalesce(pp.username, pp.display_name, 'Player'),
                'avatar', pp.avatar, 'level', r.best_level, 'stars', r.stars, 'me', r.user_id = uid) order by r.rk, r.updated_at)
              from (select * from ranked order by rk, updated_at limit 50) r left join public.player_profiles pp on pp.user_id = r.user_id), '[]'::jsonb),
      'me', (select jsonb_build_object('rank', r.rk, 'level', r.best_level) from ranked r where r.user_id = uid)));
  end if;
  return (with ranked as (
    select r.user_id, array_length(r.guesses, 1) as tries, rank() over (order by array_length(r.guesses, 1)) as rk
    from public.word_rounds r
    where r.mode = p_mode and r.puzzle_date = public._ist_today() and r.finished and r.solved)
  select jsonb_build_object(
    'top', coalesce((select jsonb_agg(jsonb_build_object('rank', x.rk, 'name', coalesce(pp.username, pp.display_name, 'Player'),
              'avatar', pp.avatar, 'tries', x.tries, 'me', x.user_id = uid) order by x.rk, pp.username)
            from (select * from ranked order by rk limit 50) x left join public.player_profiles pp on pp.user_id = x.user_id), '[]'::jsonb),
    'me', (select jsonb_build_object('rank', x.rk, 'tries', x.tries) from ranked x where x.user_id = uid)));
end $$;
revoke execute on function public.word_leaderboard(text, text) from public;
grant execute on function public.word_leaderboard(text, text) to anon, authenticated;
