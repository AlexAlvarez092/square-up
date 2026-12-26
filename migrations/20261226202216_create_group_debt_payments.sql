create table public.group_debt_payments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.expense_groups(id) on delete cascade,
  from_user_id text not null,
  to_user_id text not null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  amount_cents bigint not null check (amount_cents between 1 and 9007199254740991),
  exchange_rate_cents bigint not null check (exchange_rate_cents between 1 and 9007199254740991),
  created_at timestamptz not null default now(),
  check (from_user_id <> to_user_id),
  foreign key (group_id, from_user_id) references public.group_roster(group_id, user_id),
  foreign key (group_id, to_user_id) references public.group_roster(group_id, user_id)
);

create index group_debt_payments_group_from_idx on public.group_debt_payments (group_id, from_user_id);
create index group_debt_payments_group_to_idx on public.group_debt_payments (group_id, to_user_id);

alter table public.group_debt_payments enable row level security;
create policy "debt_payments_read_by_members" on public.group_debt_payments for select
  to authenticated using (group_id in (select id from public.expense_groups));
create policy "debt_payments_create_by_members" on public.group_debt_payments for insert
  to authenticated with check (
    exists (
      select 1 from public.expense_groups
      where id = group_debt_payments.group_id
        and (currency <> group_debt_payments.currency or group_debt_payments.exchange_rate_cents = 100)
    )
  );
grant select on public.group_debt_payments to authenticated;
grant insert (group_id, from_user_id, to_user_id, currency, amount_cents, exchange_rate_cents)
  on public.group_debt_payments to authenticated;
