import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDebtPaymentForm } from './debt-payment-form.js';
import { messagesFor } from '../../shared/messages.js';
import { createTestRunner, installDom } from '../../test-support/dom.js';

test('validates and records a manual payment with currency conversion', async (context) => {
  const elements = installDom(context, '/groups/group-1/payments/new');
  const runner = createTestRunner();
  const notifications = [];
  const saved = [];
  const paths = [];
  const state = {
    group: { id: 'group-1', currency: 'EUR' },
    members: [{ user_id: 'a', display_name: 'Ana' }, { user_id: 'b', display_name: 'Bea' }],
    route: { kind: 'payment' },
  };
  const form = createDebtPaymentForm({
    elements, getState: () => state, session: () => ({ user: { id: 'a' } }),
    language: () => 'en', text: () => messagesFor('en'), navigate: (path) => paths.push(path), run: runner.run,
    notify: (...args) => notifications.push(args), validateForm: () => true,
    debtPayments: () => ({ create: async (...args) => saved.push(args) }),
  });
  form.render();
  assert.equal(elements['debt-payment-from'].value, 'a');
  elements['debt-payment-to'].value = 'a';
  elements['debt-payment-amount'].value = '10';
  const submit = () => elements['debt-payment-form'].listeners.submit({
    preventDefault() {}, currentTarget: elements['debt-payment-form'],
  });
  submit();
  await runner.finish();
  assert.deepEqual(notifications, [['paymentMembersMustDiffer', 'error']]);
  assert.deepEqual(saved, []);

  elements['debt-payment-to'].value = 'b';
  elements['debt-payment-currency'].value = 'USD';
  elements['debt-payment-exchange-rate'].value = '1.25';
  elements['debt-payment-currency'].listeners.change();
  assert.equal(elements['debt-payment-exchange-rate'].required, true);
  submit();
  await runner.finish();
  assert.deepEqual(saved, [['group-1', {
    from_user_id: 'a', to_user_id: 'b', amount_cents: '1000', currency: 'USD', exchange_rate_cents: '125',
  }]]);
  assert.deepEqual(paths, ['/groups/group-1']);
});

test('preloads and updates all payment fields without losing amount precision', async (context) => {
  const elements = installDom(context, '/groups/group-1/payments/payment-1/edit');
  const runner = createTestRunner();
  const updates = [];
  const notifications = [];
  const paths = [];
  const state = {
    group: { id: 'group-1', currency: 'EUR' },
    members: [{ user_id: 'a', display_name: 'Ana' }, { user_id: 'b', display_name: 'Bea' }],
    route: { kind: 'payment', paymentId: 'payment-1' },
  };
  const form = createDebtPaymentForm({
    elements, getState: () => state, session: () => ({ user: { id: 'a' } }),
    language: () => 'en', text: () => messagesFor('en'), navigate: (path) => paths.push(path), run: runner.run,
    notify: (...args) => notifications.push(args), validateForm: () => true,
    debtPayments: () => ({ update: async (...args) => updates.push(args) }),
  });
  form.render({
    from_user_id: 'a', to_user_id: 'b', currency: 'USD',
    amount_cents: '9007199254740991', exchange_rate_cents: '125',
  });
  assert.equal(elements['debt-payment-heading'].textContent, 'Edit debt payment');
  assert.equal(elements['debt-payment-from'].value, 'a');
  assert.equal(elements['debt-payment-to'].value, 'b');
  assert.equal(elements['debt-payment-amount'].value, '90071992547409.91');
  assert.equal(elements['debt-payment-currency'].value, 'USD');
  assert.equal(elements['debt-payment-exchange-rate'].value, '1.25');
  assert.equal(elements['debt-payment-exchange-rate-field'].hidden, false);

  elements['debt-payment-currency'].value = 'EUR';
  elements['debt-payment-currency'].listeners.change();
  assert.equal(elements['debt-payment-exchange-rate-field'].hidden, true);
  elements['debt-payment-currency'].value = 'USD';
  elements['debt-payment-currency'].listeners.change();
  assert.equal(elements['debt-payment-exchange-rate'].value, '');
  const submit = () => elements['debt-payment-form'].listeners.submit({
    preventDefault() {}, currentTarget: elements['debt-payment-form'],
  });
  submit();
  await runner.finish();
  assert.deepEqual(notifications, [['invalidAmount', 'error']]);
  assert.deepEqual(updates, []);

  elements['debt-payment-from'].value = 'b';
  elements['debt-payment-to'].value = 'a';
  elements['debt-payment-amount'].value = '12.34';
  elements['debt-payment-exchange-rate'].value = '1.50';
  submit();
  await runner.finish();
  assert.deepEqual(updates, [['group-1', 'payment-1', {
    from_user_id: 'b', to_user_id: 'a', currency: 'USD', amount_cents: '1234', exchange_rate_cents: '150',
  }]]);
  assert.deepEqual(notifications, [['invalidAmount', 'error'], ['debtPaymentUpdated', 'success']]);
  assert.deepEqual(paths, ['/groups/group-1']);
});

test('reports failed updates without navigating away', async (context) => {
  const elements = installDom(context, '/groups/group-1/payments/payment-1/edit');
  const errors = [];
  const paths = [];
  let pending;
  const state = {
    group: { id: 'group-1', currency: 'EUR' },
    members: [{ user_id: 'a', display_name: 'Ana' }, { user_id: 'b', display_name: 'Bea' }],
    route: { kind: 'payment', paymentId: 'payment-1' },
  };
  const form = createDebtPaymentForm({
    elements, getState: () => state, session: () => ({ user: { id: 'a' } }),
    language: () => 'en', text: () => messagesFor('en'), navigate: (path) => paths.push(path),
    run: (action, key) => { pending = action().catch((error) => errors.push([key, error.message])); },
    notify: () => assert.fail('Unexpected success notification'),
    validateForm: () => true,
    debtPayments: () => ({ update: async () => { throw new Error('unavailable'); } }),
  });
  form.render({
    from_user_id: 'a', to_user_id: 'b', currency: 'EUR', amount_cents: '1000', exchange_rate_cents: '100',
  });
  elements['debt-payment-form'].listeners.submit({
    preventDefault() {}, currentTarget: elements['debt-payment-form'],
  });
  await pending;
  assert.deepEqual(errors, [['debtPaymentUpdateFailed', 'unavailable']]);
  assert.deepEqual(paths, []);
});
