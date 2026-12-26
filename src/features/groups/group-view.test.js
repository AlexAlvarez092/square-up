import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGroupView } from './group-view.js';
import { messagesFor } from '../../shared/messages.js';

function setup(context, createPayment) {
  const elements = new Map();
  function element() {
    return {
      dataset: {},
      children: [],
      listeners: {},
      addEventListener(name, callback) { this.listeners[name] = callback; },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
    };
  }
  const previousDocument = globalThis.document;
  const previousWindow = globalThis.window;
  globalThis.document = {
    createElement: element,
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, element());
      return elements.get(id);
    },
  };
  globalThis.window = { location: { pathname: '/groups/group-1' } };
  context.after(() => {
    globalThis.document = previousDocument;
    globalThis.window = previousWindow;
  });

  const payments = [];
  const notifications = [];
  const errors = [];
  const paths = [];
  const view = createGroupView({
    groups: () => ({
      get: async () => ({ id: 'group-1', currency: 'EUR', creator_id: 'a', name: 'Group' }),
      members: async () => [{ user_id: 'a', display_name: 'Ana' }, { user_id: 'b', display_name: 'Bea' }],
    }),
    expenses: () => ({
      list: async () => [{
        description: 'Dinner', currency: 'EUR', amount_cents: '1000', exchange_rate_cents: '100',
        payments: [{ user_id: 'b', cents: '1000' }], shares: [{ user_id: 'a', cents: '1000' }],
      }],
    }),
    debtPayments: () => ({ list: async () => payments, create: createPayment(payments) }),
    session: () => ({ user: { id: 'a' } }),
    language: () => 'en',
    text: () => messagesFor('en'),
    navigate: (path) => paths.push(path),
    run: async (action, key) => {
      try { await action(); } catch (error) { errors.push([key, error.message]); }
    },
    notify: (...args) => notifications.push(args),
    showError: (key, error) => errors.push([key, error.message]),
    validateForm: () => true,
  });
  return { view, elements, notifications, errors, paths };
}

test('marks a suggested debt paid directly and prevents duplicate clicks', async (context) => {
  let release;
  let calls = 0;
  const fixture = setup(context, (payments) => async (groupId, values) => {
    calls += 1;
    assert.equal(groupId, 'group-1');
    assert.deepEqual(values, {
      from_user_id: 'a', to_user_id: 'b', amount_cents: '1000', currency: 'EUR', exchange_rate_cents: '100',
    });
    await new Promise((resolve) => { release = resolve; });
    payments.push({ ...values, created_at: '2026-01-01T00:00:00Z' });
  });
  await fixture.view.load({ groupId: 'group-1', kind: 'group' });
  const button = fixture.elements.get('debts-list').children[0].children[2];
  assert.equal(button.textContent, 'Mark as paid');
  const first = button.listeners.click();
  await button.listeners.click();
  assert.equal(calls, 1);
  assert.equal(button.disabled, true);
  release();
  await first;
  assert.equal(fixture.elements.get('debts-list').children[0].textContent, 'There are no outstanding debts.');
  assert.match(fixture.elements.get('debt-payment-history').children[0].textContent, /Ana paid Bea: 10\.00 EUR/);
  assert.deepEqual(fixture.notifications, [['debtPaymentSaved', 'success']]);
  assert.deepEqual(fixture.errors, []);
  fixture.elements.get('new-debt-payment').listeners.click();
  assert.deepEqual(fixture.paths, ['/groups/group-1/payments/new']);
});

test('reports a failed direct payment and allows retrying', async (context) => {
  const fixture = setup(context, () => async () => { throw new Error('unavailable'); });
  await fixture.view.load({ groupId: 'group-1', kind: 'group' });
  const button = fixture.elements.get('debts-list').children[0].children[2];
  await button.listeners.click();
  assert.deepEqual(fixture.errors, [['debtPaymentSaveFailed', 'unavailable']]);
  assert.equal(button.disabled, false);
  assert.equal(fixture.elements.get('debts-list').children[0].children[0].textContent, 'Ana pays Bea: 10.00 EUR');
});
