import { listGroupRows } from '../../shared/data.js';
import { unwrap } from '../../shared/result.js';

const fields = 'id, group_id, description, currency, amount_cents, exchange_rate_cents, split_mode, payments, shares, created_at';

export function createExpenses(backend) {
  return {
    async list(groupId) {
      return listGroupRows(backend, 'group_expenses', fields, groupId);
    },
    async save(groupId, expenseId, values) {
      const table = backend.from('group_expenses');
      const query = expenseId
        ? table.update(values).eq('group_id', groupId).eq('id', expenseId)
        : table.insert({ group_id: groupId, ...values });
      return unwrap(await query.select(fields).single());
    },
    async remove(groupId, expenseId) {
      return unwrap(await backend.from('group_expenses').delete()
        .eq('group_id', groupId).eq('id', expenseId).select('id').single());
    },
  };
}
