create table public.user_profiles (
  user_id text primary key default auth.uid() references auth."user"(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) > 0),
  avatar text check (
    avatar is null or (
      length(avatar) <= 1333360
      and avatar ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'
      and octet_length(decode(split_part(avatar, ',', 2), 'base64')) <= 1000000
    )
  )
);

alter table public.user_profiles enable row level security;

create policy "profiles_read_authenticated" on public.user_profiles for select
  to authenticated using ((select auth.uid()) is not null);
create policy "profiles_create_own" on public.user_profiles for insert
  to authenticated with check (user_id = (select auth.uid()));
create policy "profiles_update_own" on public.user_profiles for update
  to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select on public.user_profiles to authenticated;
grant insert (display_name) on public.user_profiles to authenticated;
grant update (display_name, avatar) on public.user_profiles to authenticated;
--
-- Write your SQL in this file before you apply or deploy it. A file that holds
-- only comments is still recorded as applied, and adding SQL to it afterwards
-- fails with a checksum mismatch.
--
-- Example: a table that each signed-in user can read and write only their own
-- rows of. Uncomment it and change the names, or replace it.
-- - A new table has no grants, so Data API requests to it fail with
--   permission denied until you grant a role.
-- - Keep row level security on, with a policy for each operation that you
--   grant. Grant anon only what signed-out visitors may read or write.
--
-- create table public.notes (
--   id       bigint generated always as identity primary key,
--   owner_id text not null default auth.uid(),
--   body     text not null
-- );
-- create index notes_owner_idx on public.notes (owner_id);
-- alter table public.notes enable row level security;
--
-- create policy "notes_select_own" on public.notes for select
--   to authenticated using ((select auth.uid()) = owner_id);
-- create policy "notes_insert_own" on public.notes for insert
--   to authenticated with check ((select auth.uid()) = owner_id);
-- create policy "notes_update_own" on public.notes for update
--   to authenticated using ((select auth.uid()) = owner_id)
--   with check ((select auth.uid()) = owner_id);
-- create policy "notes_delete_own" on public.notes for delete
--   to authenticated using ((select auth.uid()) = owner_id);
--
-- grant select, insert, update, delete on public.notes to authenticated;
