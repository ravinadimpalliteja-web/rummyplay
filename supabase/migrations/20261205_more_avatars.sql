-- 25 avatars: people p0..p14, animals a0..a9 (was p0..p5, a0..a5; old ids keep working).
alter table public.player_profiles drop constraint if exists player_profiles_avatar_check;
alter table public.player_profiles add constraint player_profiles_avatar_check
  check (avatar is null or avatar ~ '^(p(1[0-4]|[0-9])|a[0-9])$');

create or replace function public.set_my_avatar(p_avatar text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'SIGN_IN_REQUIRED'; end if;
  if p_avatar !~ '^(p(1[0-4]|[0-9])|a[0-9])$' then raise exception 'BAD_AVATAR'; end if;
  update public.player_profiles set avatar = p_avatar where user_id = (select auth.uid());
end $$;
revoke execute on function public.set_my_avatar(text) from public, anon;
grant execute on function public.set_my_avatar(text) to authenticated;
