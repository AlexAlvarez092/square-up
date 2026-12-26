import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupRouteFor, isPlainLeftClick } from './navigation.js';

test('parses group, expense and payment routes', () => {
  const id = '12345678-1234-4123-8123-123456789abc';
  assert.deepEqual(groupRouteFor(`/groups/${id}`), { groupId: id, kind: 'group', expenseId: undefined });
  assert.deepEqual(groupRouteFor(`/groups/${id}/expenses/new`), { groupId: id, kind: 'expense', expenseId: undefined });
  assert.deepEqual(groupRouteFor(`/groups/${id}/expenses/${id}/edit`), { groupId: id, kind: 'expense', expenseId: id });
  assert.deepEqual(groupRouteFor(`/groups/${id}/payments/new`), { groupId: id, kind: 'payment' });
  assert.deepEqual(groupRouteFor(`/groups/${id}/payments/${id}/edit`), { groupId: id, kind: 'payment', paymentId: id });
  assert.equal(groupRouteFor(`/groups/${id}/payments/invalid/edit`), null);
  assert.equal(groupRouteFor('/groups/invalid'), null);
});

test('only intercepts an unmodified left click', () => {
  assert.equal(isPlainLeftClick({ button: 0 }), true);
  assert.equal(isPlainLeftClick({ button: 1 }), false);
  assert.equal(isPlainLeftClick({ button: 0, metaKey: true }), false);
});
