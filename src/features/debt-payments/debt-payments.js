import { listGroupRows } from '../../shared/data.js';
import { unwrap } from '../../shared/result.js';

const fields = 'id, group_id, from_user_id, to_user_id, currency, amount_cents, exchange_rate_cents, created_at';

export function createDebtPayments(backend) {
  return {
    async list(groupId) {
      return listGroupRows(backend, 'group_debt_payments', fields, groupId);
    },
    async create(groupId, values) {
      return unwrap(await backend.from('group_debt_payments')
        .insert({ group_id: groupId, ...values }).select(fields).single());
    },
    async update(groupId, paymentId, values) {
      return unwrap(await backend.from('group_debt_payments').update(values)
        .eq('group_id', groupId).eq('id', paymentId).select(fields).single());
    },
    async remove(groupId, paymentId) {
      return unwrap(await backend.from('group_debt_payments').delete()
        .eq('group_id', groupId).eq('id', paymentId).select('id').single());
    },
  };
}
