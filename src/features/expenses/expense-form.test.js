import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExpenseForm } from './expense-form.js';
import { messagesFor } from '../../shared/messages.js';
import { createTestRunner, installDom } from '../../test-support/dom.js';

test('creates an equally shared expense and returns to its group', async (context) => {
  const elements = installDom(context, '/groups/group-1/expenses/new');
  const runner = createTestRunner();
  const saved = [];
  const paths = [];
  const notifications = [];
  const state = {
    group: { id: 'group-1', currency: 'EUR' },
    route: { kind: 'expense' },
    members: [{ user_id: 'a', display_name: 'Ana' }, { user_id: 'b', display_name: 'Bea' }],
  };
  const form = createExpenseForm({
    elements, getState: () => state, session: () => ({ user: { id: 'a' } }),
    language: () => 'en', text: () => messagesFor('en'), navigate: (path) => paths.push(path), run: runner.run,
    notify: (...args) => notifications.push(args), validateForm: () => true,
    expenses: () => ({ save: async (...args) => saved.push(args) }),
  });
  form.render(null);
  assert.equal(elements['expense-amount'].value, '0.00');
  assert.equal(elements['payers-list'].children[0].querySelector('input[type="text"]').value, '0.00');
  elements['expense-description'].value = 'Dinner';
  elements['expense-form'].listeners.submit({ preventDefault() {}, currentTarget: elements['expense-form'] });
  await runner.finish();
  assert.deepEqual(notifications, [['invalidAmount', 'error']]);
  assert.deepEqual(saved, []);
  const otherPayerAmount = elements['payers-list'].children[1].querySelector('input[type="text"]');
  assert.equal(otherPayerAmount.value, '0.00');
  assert.equal(otherPayerAmount.disabled, true);
  const otherPayer = elements['payers-list'].children[1].querySelector('input[type="checkbox"]');
  otherPayer.checked = true;
  otherPayer.listeners.change();
  assert.equal(otherPayerAmount.value, '0.00');
  assert.equal(otherPayerAmount.disabled, false);
  otherPayer.checked = false;
  otherPayer.listeners.change();
  elements['expense-description'].value = 'Dinner';
  elements['expense-amount'].value = '12';
  elements['expense-amount'].listeners.input();
  elements['expense-form'].listeners.submit({ preventDefault() {}, currentTarget: elements['expense-form'] });
  await runner.finish();
  assert.deepEqual(saved, [['group-1', undefined, {
    description: 'Dinner', currency: 'EUR', amount_cents: '1200', exchange_rate_cents: '100',
    split_mode: 'equal', payments: [{ user_id: 'a', cents: '1200' }],
    shares: [{ user_id: 'a', cents: '600' }, { user_id: 'b', cents: '600' }],
  }]]);
  assert.deepEqual(paths, ['/groups/group-1']);
});

test('initializes unselected payers to zero when editing without changing saved amounts', (context) => {
  const elements = installDom(context, '/groups/group-1/expenses/expense-1/edit');
  const state = {
    group: { id: 'group-1', currency: 'EUR' },
    route: { kind: 'expense', expenseId: 'expense-1' },
    members: [{ user_id: 'a', display_name: 'Ana' }, { user_id: 'b', display_name: 'Bea' }],
  };
  const form = createExpenseForm({
    elements, getState: () => state, session: () => ({ user: { id: 'a' } }),
    language: () => 'en', text: () => messagesFor('en'), navigate: () => {}, run: () => {},
    notify: () => {}, validateForm: () => true, expenses: () => ({}),
  });
  form.render({
    description: 'Dinner', currency: 'EUR', amount_cents: '1200', exchange_rate_cents: '100',
    split_mode: 'custom', payments: [{ user_id: 'a', cents: '1200' }],
    shares: [{ user_id: 'a', cents: '600' }, { user_id: 'b', cents: '600' }],
  });

  const [payer, otherPayer] = elements['payers-list'].children;
  assert.equal(elements['expense-amount'].value, '12.00');
  assert.equal(payer.querySelector('input[type="text"]').value, '12.00');
  assert.equal(otherPayer.querySelector('input[type="text"]').value, '0.00');
  assert.equal(otherPayer.querySelector('input[type="text"]').disabled, true);
  assert.equal(elements['participants-list'].children[1].querySelector('input[type="text"]').value, '6.00');
});
