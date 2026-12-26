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
  };
  const form = createDebtPaymentForm({
    elements, getState: () => state, session: () => ({ user: { id: 'a' } }),
    text: () => messagesFor('en'), navigate: (path) => paths.push(path), run: runner.run,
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
