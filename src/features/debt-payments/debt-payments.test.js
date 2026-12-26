import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDebtPayments } from './debt-payments.js';

test('scopes payment updates and deletions to their group and surfaces backend errors', async () => {
  const calls = [];
  let result = { data: { id: 'payment-1' } };
  const query = {
    eq(field, value) { calls.push(['eq', field, value]); return this; },
    select(fields) { calls.push(['select', fields]); return this; },
    async single() { return result; },
  };
  const payments = createDebtPayments({
    from(table) {
      assert.equal(table, 'group_debt_payments');
      return {
        update(values) { calls.push(['update', values]); return query; },
        delete() { calls.push(['delete']); return query; },
      };
    },
  });
  const values = { amount_cents: '1250' };
  assert.deepEqual(await payments.update('group-1', 'payment-1', values), { id: 'payment-1' });
  assert.deepEqual(calls.slice(0, 3), [
    ['update', values], ['eq', 'group_id', 'group-1'], ['eq', 'id', 'payment-1'],
  ]);
  calls.length = 0;
  const failure = new Error('unavailable');
  result = { error: failure };
  await assert.rejects(payments.remove('group-1', 'payment-1'), failure);
  assert.deepEqual(calls, [
    ['delete'], ['eq', 'group_id', 'group-1'], ['eq', 'id', 'payment-1'], ['select', 'id'],
  ]);
});
