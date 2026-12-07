-- Avatar and gender belong to the account: the app loads them on sign-in and saves changes to the signed-in account.
-- Adds player_profiles.gender, allows 'n0' ("No avatar"), and one function to save both.
alter table public.player_profiles add column if not exists gender text
  check (gender is null or gender in ('male', 'female', 'other'));
alter table public.player_profiles drop constraint if exists player_profiles_avatar_check;
alter table public.player_profiles add constraint player_profiles_avatar_check
  check (avatar is null or avatar ~ '^(p(1[0-4]|[0-9])|a[0-9]|n0)$');

create or replace function public.set_my_avatar(p_avatar text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'SIGN_IN_REQUIRED'; end if;
  if p_avatar !~ '^(p(1[0-4]|[0-9])|a[0-9]|n0)$' then raise exception 'BAD_AVATAR'; end if;
  update public.player_profiles set avatar = p_avatar where user_id = (select auth.uid());
end $$;
revoke execute on function public.set_my_avatar(text) from public, anon;
grant execute on function public.set_my_avatar(text) to authenticated;

-- Save the avatar and/or gender (a null argument leaves that one as it is).
create or replace function public.set_my_look(p_avatar text, p_gender text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'SIGN_IN_REQUIRED'; end if;
  if p_avatar is not null and p_avatar !~ '^(p(1[0-4]|[0-9])|a[0-9]|n0)$' then raise exception 'BAD_AVATAR'; end if;
  if p_gender is not null and p_gender not in ('male', 'female', 'other') then raise exception 'BAD_GENDER'; end if;
  update public.player_profiles
     set avatar = coalesce(p_avatar, avatar), gender = coalesce(p_gender, gender)
   where user_id = (select auth.uid());
end $$;
revoke execute on function public.set_my_look(text, text) from public, anon;
grant execute on function public.set_my_look(text, text) to authenticated;
