-- Games by turns: the friend chips in the app show each friend's avatar, so friend_list also returns 'av'.
-- Additive: the Word Puzzle page ignores the new field.
create or replace function public.friend_list()
returns jsonb language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', case when f.user_id = auth.uid() then f.friend_id else f.user_id end,
           'name', coalesce(pp.username, pp.display_name, 'Player'),
           'av', pp.avatar,
           'status', case when f.status = 'accepted' then 'friend' when f.friend_id = auth.uid() then 'incoming' else 'sent' end)
         order by f.status, pp.username), '[]'::jsonb)
  from friendships f
  join player_profiles pp on pp.user_id = case when f.user_id = auth.uid() then f.friend_id else f.user_id end
  where auth.uid() in (f.user_id, f.friend_id);
$$;
revoke all on function public.friend_list() from public, anon;
grant execute on function public.friend_list() to authenticated;
