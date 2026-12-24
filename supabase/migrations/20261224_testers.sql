-- Testers: accounts that see every shop look unlocked in the app (for closed testing).
-- Nobody can read or change this list from the app; add or remove testers in the Supabase SQL editor:
--   insert into public.testers (user_id, note) select user_id, 'friend' from public.player_profiles where username = 'their_name';
--   delete from public.testers where user_id = (select user_id from public.player_profiles where username = 'their_name');
-- The app only asks "am I a tester?" with am_i_tester(). Unlocks are shown, never saved to the wallet.
create table if not exists public.testers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text check (char_length(note) <= 100),
  added_at timestamptz not null default now()
);
alter table public.testers enable row level security;

create or replace function public.am_i_tester()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.testers where user_id = auth.uid());
$$;
revoke all on function public.am_i_tester() from public;
grant execute on function public.am_i_tester() to authenticated;
