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
  const state = {
    group: { id: 'group-1', currency: 'EUR' },
    route: { kind: 'expense' },
    members: [{ user_id: 'a', display_name: 'Ana' }, { user_id: 'b', display_name: 'Bea' }],
  };
  const form = createExpenseForm({
    elements, getState: () => state, session: () => ({ user: { id: 'a' } }),
    text: () => messagesFor('en'), navigate: (path) => paths.push(path), run: runner.run,
    notify: () => {}, validateForm: () => true,
    expenses: () => ({ save: async (...args) => saved.push(args) }),
  });
  form.render(null);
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
