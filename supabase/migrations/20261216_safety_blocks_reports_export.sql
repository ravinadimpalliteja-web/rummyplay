-- Safety round: database tidy-ups from the Supabase advisors, block / report a player, download my data.

-- 1. Trigger functions are never called from the app: nobody may call them through the API.
revoke execute on function public.create_player_profile() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- 2. Policies read auth.uid() once per query instead of once per row.
alter policy "Players can view their own profile" on public.player_profiles using ((select auth.uid()) = user_id);
alter policy "Players can update their own profile" on public.player_profiles
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Players can view their own saves" on public.game_saves using ((select auth.uid()) = user_id);
alter policy "Players can create their own saves" on public.game_saves with check ((select auth.uid()) = user_id);
alter policy "Players can update their own saves" on public.game_saves
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Players can delete their own saves" on public.game_saves using ((select auth.uid()) = user_id);

-- 3. Indexes for two foreign keys.
create index if not exists friendships_friend_id_idx on public.friendships (friend_id);
create index if not exists word_puzzles_word_idx on public.word_puzzles (word);

-- 4. Blocks: a player hides another player's chat everywhere; blocked players can't send friend requests.
create table if not exists public.player_blocks (
  user_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id)
);
create index if not exists player_blocks_blocked_idx on public.player_blocks (blocked_id);
alter table public.player_blocks enable row level security;
create policy "Players read their own blocks" on public.player_blocks for select to authenticated
  using ((select auth.uid()) = user_id);

-- Block by username. Also ends any friendship or friend request between the two. Returns OK / NOT_FOUND / SELF.
create or replace function public.block_player(p_username text)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); other uuid;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select user_id into other from player_profiles where lower(username) = lower(p_username);
  if other is null then return 'NOT_FOUND'; end if;
  if other = uid then return 'SELF'; end if;
  if (select count(*) from player_blocks where user_id = uid) >= 500 then return 'FULL'; end if;
  insert into player_blocks (user_id, blocked_id) values (uid, other) on conflict do nothing;
  delete from friendships where (user_id = uid and friend_id = other) or (user_id = other and friend_id = uid);
  return 'OK';
end $$;

create or replace function public.unblock_player(p_username text)
returns void language sql security definer set search_path = public as $$
  delete from player_blocks b using player_profiles p
  where b.user_id = auth.uid() and b.blocked_id = p.user_id and lower(p.username) = lower(p_username);
$$;

create or replace function public.my_blocks()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(p.username order by b.created_at desc), '[]'::jsonb)
  from player_blocks b join player_profiles p on p.user_id = b.blocked_id
  where b.user_id = auth.uid() and p.username is not null;
$$;

-- Friend requests: a player who blocked you (or whom you blocked) can't be sent a request.
create or replace function public.friend_request(p_username text)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); other uuid;
begin
  select user_id into other from player_profiles where lower(username) = lower(p_username);
  if other is null then return 'NOT_FOUND'; end if;
  if other = uid then return 'SELF'; end if;
  if exists (select 1 from player_blocks where (user_id = other and blocked_id = uid) or (user_id = uid and blocked_id = other)) then
    return 'NOT_FOUND';
  end if;
  if exists (select 1 from friendships where user_id = other and friend_id = uid) then
    update friendships set status = 'accepted' where user_id = other and friend_id = uid;  -- they asked first
    return 'ACCEPTED';
  end if;
  insert into friendships(user_id, friend_id) values (uid, other) on conflict do nothing;
  return 'SENT';
end $$;

-- 5. Reports: private, only readable in the Supabase dashboard. Signed-in accounts only, 10 a day.
create table if not exists public.player_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid references auth.users (id) on delete set null,
  reported_name text not null,
  reported_id uuid references auth.users (id) on delete set null,
  reason text not null,
  note text,
  game text,
  room text,
  chat jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists player_reports_reporter_idx on public.player_reports (reporter_id, created_at);
create index if not exists player_reports_reported_idx on public.player_reports (reported_id);
alter table public.player_reports enable row level security;   -- no policies: nobody reads it through the API

create or replace function public.report_player(p_name text, p_reason text, p_note text, p_game text, p_room text, p_chat jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); other uuid; lines jsonb;
begin
  if uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then return 'SIGN_IN'; end if;
  if p_reason not in ('language', 'bullying', 'cheating', 'spam', 'other') then return 'BAD_REASON'; end if;
  if (select count(*) from player_reports where reporter_id = uid and created_at > now() - interval '1 day') >= 10 then return 'LIMIT'; end if;
  select user_id into other from player_profiles where lower(username) = lower(p_name);
  select coalesce(jsonb_agg(jsonb_build_object('name', left(coalesce(e ->> 'name', ''), 40), 'text', left(coalesce(e ->> 'text', e ->> 'sticker', ''), 200))), '[]'::jsonb)
    into lines
    from (select e from jsonb_array_elements(case when jsonb_typeof(p_chat) = 'array' then p_chat else '[]'::jsonb end) e limit 20) x;
  insert into player_reports (reporter_id, reported_name, reported_id, reason, note, game, room, chat)
  values (uid, left(coalesce(p_name, ''), 40), other, p_reason, left(nullif(trim(p_note), ''), 300), left(p_game, 20), left(p_room, 12), lines);
  return 'OK';
end $$;

-- 6. Download my data: everything stored for this account, as one JSON object.
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('id', u.id, 'created_at', u.created_at, 'email', u.email) from auth.users u where u.id = auth.uid()),
    'profile', (select to_jsonb(p) - 'user_id' from player_profiles p where p.user_id = auth.uid()),
    'wallet', (select w.state from player_wallets w where w.user_id = auth.uid()),
    'coin_history', (select coalesce(jsonb_agg(to_jsonb(c) - 'user_id' order by c.created_at), '[]'::jsonb) from coin_ledger c where c.user_id = auth.uid()),
    'game_stats', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id'), '[]'::jsonb) from player_game_stats s where s.user_id = auth.uid()),
    'game_wins', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id'), '[]'::jsonb) from player_game_wins s where s.user_id = auth.uid()),
    'daily_points', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id' order by s.day), '[]'::jsonb) from player_points_daily s where s.user_id = auth.uid()),
    'daily_puzzle_times', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id' order by s.day), '[]'::jsonb) from daily_puzzle_times s where s.user_id = auth.uid()),
    'word_stats', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id'), '[]'::jsonb) from word_stats s where s.user_id = auth.uid()),
    'word_rounds', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id' order by s.puzzle_date), '[]'::jsonb) from word_rounds s where s.user_id = auth.uid()),
    'word_levels', (select to_jsonb(s) - 'user_id' from word_level_progress s where s.user_id = auth.uid()),
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'status', f.status, 'since', f.created_at)), '[]'::jsonb)
                from friendships f join player_profiles p on p.user_id = case when f.user_id = auth.uid() then f.friend_id else f.user_id end
                where auth.uid() in (f.user_id, f.friend_id)),
    'blocked', public.my_blocks(),
    'reports_sent', (select coalesce(jsonb_agg(jsonb_build_object('player', r.reported_name, 'reason', r.reason, 'at', r.created_at)), '[]'::jsonb)
                     from player_reports r where r.reporter_id = auth.uid()),
    'saved_games', (select coalesce(jsonb_agg(to_jsonb(g) - 'user_id'), '[]'::jsonb) from game_saves g where g.user_id = auth.uid())
  ) where auth.uid() is not null;
$$;

revoke all on function public.block_player(text), public.unblock_player(text), public.my_blocks(),
  public.report_player(text, text, text, text, text, jsonb), public.export_my_data(), public.friend_request(text) from public, anon;
grant execute on function public.block_player(text), public.unblock_player(text), public.my_blocks(),
  public.report_player(text, text, text, text, text, jsonb), public.export_my_data(), public.friend_request(text) to authenticated;
