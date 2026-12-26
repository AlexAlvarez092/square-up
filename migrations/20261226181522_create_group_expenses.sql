create schema if not exists private;
grant usage on schema private to authenticated;

create table public.group_roster (
  group_id uuid not null references public.expense_groups(id) on delete cascade,
  user_id text not null default auth.uid(),
  primary key (group_id, user_id)
);

alter table public.group_roster enable row level security;
create policy "roster_read_by_members" on public.group_roster for select
  to authenticated using (group_id in (select id from public.expense_groups));
create policy "roster_insert_self" on public.group_roster for insert
  to authenticated with check (
    user_id = (select auth.uid())
    and group_id in (select id from public.expense_groups)
  );
grant select on public.group_roster to authenticated;
grant insert (group_id) on public.group_roster to authenticated;

insert into public.group_roster (group_id, user_id)
select id, creator_id from public.expense_groups
union
select group_id, user_id from public.group_memberships;

create function private.add_group_roster_entry() returns trigger
  language plpgsql security invoker set search_path = ''
  as $$
  begin
    if tg_table_name = 'expense_groups' then
      insert into public.group_roster (group_id) values (new.id) on conflict do nothing;
    else
      insert into public.group_roster (group_id) values (new.group_id) on conflict do nothing;
    end if;
    return new;
  end;
  $$;

create trigger group_creator_roster after insert on public.expense_groups
  for each row execute function private.add_group_roster_entry();
create trigger group_member_roster after insert on public.group_memberships
  for each row execute function private.add_group_roster_entry();

create function private.valid_expense(
  p_group_id uuid, p_currency text, p_amount bigint, p_rate bigint,
  p_payments jsonb, p_shares jsonb
) returns boolean
  language plpgsql stable security invoker set search_path = ''
  as $$
  declare
    allocation_set jsonb;
    allocation jsonb;
    total numeric;
    member_id text;
    seen text[];
  begin
    if p_amount <= 0 or p_amount > 9007199254740991
      or p_rate <= 0 or p_rate > 9007199254740991
      or p_currency !~ '^[A-Z]{3}$'
      or pg_catalog.jsonb_typeof(p_payments) <> 'array'
      or pg_catalog.jsonb_typeof(p_shares) <> 'array'
      or not exists (
        select 1 from public.expense_groups
        where id = p_group_id and (currency <> p_currency or p_rate = 100)
      )
    then
      return false;
    end if;

    for allocation_set in
      select value from pg_catalog.jsonb_array_elements(pg_catalog.jsonb_build_array(p_payments, p_shares))
    loop
      if pg_catalog.jsonb_array_length(allocation_set) = 0 then return false; end if;
      total := 0;
      seen := array[]::text[];
      for allocation in select value from pg_catalog.jsonb_array_elements(allocation_set)
      loop
        if pg_catalog.jsonb_typeof(allocation) <> 'object'
          or pg_catalog.jsonb_typeof(allocation -> 'user_id') is distinct from 'string'
          or pg_catalog.jsonb_typeof(allocation -> 'cents') is distinct from 'string'
          or (allocation ->> 'cents') !~ '^[0-9]{1,16}$'
        then
          return false;
        end if;
        member_id := allocation ->> 'user_id';
        if member_id = any(seen) or not exists (
          select 1 from public.group_roster where group_id = p_group_id and user_id = member_id
        ) then
          return false;
        end if;
        seen := pg_catalog.array_append(seen, member_id);
        total := total + (allocation ->> 'cents')::numeric;
      end loop;
      if total <> p_amount then return false; end if;
    end loop;
    return true;
  end;
  $$;
revoke all on function private.valid_expense(uuid, text, bigint, bigint, jsonb, jsonb) from public;
grant execute on function private.valid_expense(uuid, text, bigint, bigint, jsonb, jsonb) to authenticated;

create table public.group_expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.expense_groups(id) on delete cascade,
  description text not null check (length(trim(description)) > 0),
  currency text not null,
  amount_cents bigint not null,
  exchange_rate_cents bigint not null,
  split_mode text not null check (split_mode in ('equal', 'custom')),
  payments jsonb not null,
  shares jsonb not null,
  created_at timestamptz not null default now(),
  check (private.valid_expense(group_id, currency, amount_cents, exchange_rate_cents, payments, shares))
);
create index group_expenses_group_idx on public.group_expenses (group_id);

alter table public.group_expenses enable row level security;
create policy "expenses_read_by_members" on public.group_expenses for select
  to authenticated using (group_id in (select id from public.expense_groups));
create policy "expenses_create_by_members" on public.group_expenses for insert
  to authenticated with check (group_id in (select id from public.expense_groups));
create policy "expenses_update_by_members" on public.group_expenses for update
  to authenticated using (group_id in (select id from public.expense_groups))
  with check (group_id in (select id from public.expense_groups));
create policy "expenses_delete_by_members" on public.group_expenses for delete
  to authenticated using (group_id in (select id from public.expense_groups));

grant select, delete on public.group_expenses to authenticated;
grant insert (group_id, description, currency, amount_cents, exchange_rate_cents, split_mode, payments, shares)
  on public.group_expenses to authenticated;
grant update (description, currency, amount_cents, exchange_rate_cents, split_mode, payments, shares)
  on public.group_expenses to authenticated;
