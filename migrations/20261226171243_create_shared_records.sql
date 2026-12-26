create table public.records (
  id bigint generated always as identity primary key,
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now()
);

alter table public.records enable row level security;

create policy "authenticated_read" on public.records for select
  to authenticated using ((select auth.uid()) is not null);
create policy "authenticated_insert" on public.records for insert
  to authenticated with check ((select auth.uid()) is not null);

grant select, insert on public.records to authenticated;
