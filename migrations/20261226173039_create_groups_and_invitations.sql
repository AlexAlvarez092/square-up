create table public.expense_groups (
  id uuid primary key default gen_random_uuid(),
  creator_id text not null default auth.uid(),
  name text not null check (length(trim(name)) > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now()
);

create table public.group_memberships (
  group_id uuid not null references public.expense_groups(id) on delete cascade,
  user_id text not null default auth.uid(),
  primary key (group_id, user_id)
);

create table public.group_invitations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.expense_groups(id) on delete cascade,
  creator_id text not null default auth.uid(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

alter table public.expense_groups enable row level security;
alter table public.group_memberships enable row level security;
alter table public.group_invitations enable row level security;

create policy "memberships_read_own" on public.group_memberships for select
  to authenticated using (user_id = (select auth.uid()));

create policy "groups_read_members" on public.expense_groups for select
  to authenticated using (
    creator_id = (select auth.uid())
    or exists (
      select 1 from public.group_memberships
      where group_id = expense_groups.id and user_id = (select auth.uid())
    )
  );
create policy "groups_create_own" on public.expense_groups for insert
  to authenticated with check (creator_id = (select auth.uid()));

create policy "invitations_create_by_creator" on public.group_invitations for insert
  to authenticated with check (
    creator_id = (select auth.uid())
    and exists (
      select 1 from public.expense_groups
      where id = group_invitations.group_id and creator_id = (select auth.uid())
    )
  );
create policy "invitations_read_by_creator_or_token" on public.group_invitations for select
  to authenticated using (
    creator_id = (select auth.uid())
    or (
      expires_at > now()
      and id::text = (coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json ->> 'x-squareup-invitation')
    )
  );

create policy "memberships_join_with_invitation" on public.group_memberships for insert
  to authenticated with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.group_invitations
      where group_id = group_memberships.group_id
        and expires_at > now()
        and id::text = (coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json ->> 'x-squareup-invitation')
    )
  );

grant select on public.expense_groups, public.group_memberships, public.group_invitations to authenticated;
grant insert (name, currency) on public.expense_groups to authenticated;
grant insert (group_id) on public.group_memberships, public.group_invitations to authenticated;
