create policy "debt_payments_update_by_members" on public.group_debt_payments for update
  to authenticated
  using (group_id in (select id from public.expense_groups))
  with check (
    exists (
      select 1 from public.expense_groups
      where id = group_debt_payments.group_id
        and (currency <> group_debt_payments.currency or group_debt_payments.exchange_rate_cents = 100)
    )
  );

create policy "debt_payments_delete_by_members" on public.group_debt_payments for delete
  to authenticated using (group_id in (select id from public.expense_groups));

grant update (from_user_id, to_user_id, currency, amount_cents, exchange_rate_cents)
  on public.group_debt_payments to authenticated;
grant delete on public.group_debt_payments to authenticated;
