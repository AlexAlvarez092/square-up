import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGroupView } from './group-view.js';
import { messagesFor } from '../../shared/messages.js';

function setup(context, createPayment, overrides = {}) {
  const elements = new Map();
  function element() {
    return {
      dataset: {},
      children: [],
      listeners: {},
      attributes: {},
      style: { setProperty(name, value) { this[name] = value; } },
      addEventListener(name, callback) { this.listeners[name] = callback; },
      setAttribute(name, value) { this.attributes[name] = value; },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
    };
  }
  const previousDocument = globalThis.document;
  const previousWindow = globalThis.window;
  const storedSections = new Map();
  globalThis.document = {
    createElement: element,
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, element());
      return elements.get(id);
    },
  };
  globalThis.window = {
    location: { pathname: '/groups/group-1' },
    confirm: overrides.confirm ?? (() => true),
    sessionStorage: overrides.sessionStorage ?? {
      getItem: (key) => storedSections.get(key) ?? null,
      setItem: (key, value) => storedSections.set(key, value),
    },
  };
  context.after(() => {
    globalThis.document = previousDocument;
    globalThis.window = previousWindow;
  });

  const payments = [];
  const notifications = [];
  const errors = [];
  const paths = [];
  const removed = [];
  const removedPayments = [];
  let language = 'en';
  const view = createGroupView({
    groups: () => ({
      get: async (id) => ({ id, currency: 'EUR', creator_id: 'a', name: 'Group' }),
      members: async () => overrides.members ?? [{ user_id: 'a', display_name: 'Ana' }, { user_id: 'b', display_name: 'Bea' }],
    }),
    expenses: () => ({
      list: async () => overrides.items ?? [{
        id: 'expense-1', description: 'Dinner', currency: 'EUR', amount_cents: '1000', exchange_rate_cents: '100',
        created_at: '2025-12-01T00:00:00Z',
        payments: [{ user_id: 'b', cents: '1000' }], shares: [{ user_id: 'a', cents: '1000' }],
      }],
      remove: async (...args) => removed.push(args),
    }),
    debtPayments: () => ({
      list: async () => payments,
      create: createPayment(payments),
      remove: async (groupId, paymentId) => {
        if (overrides.removePayment) await overrides.removePayment(groupId, paymentId);
        removedPayments.push([groupId, paymentId]);
        const index = payments.findIndex((payment) => payment.id === paymentId);
        if (index !== -1) payments.splice(index, 1);
      },
    }),
    session: () => ({ user: { id: 'a' } }),
    language: () => language,
    text: () => messagesFor(language),
    navigate: (path) => paths.push(path),
    run: async (action, key) => {
      try { await action(); } catch (error) { errors.push([key, error.message]); }
    },
    notify: (...args) => notifications.push(args),
    showError: (key, error) => errors.push([key, error.message]),
    validateForm: () => true,
  });
  return { view, elements, notifications, errors, paths, payments, removed, removedPayments, setLanguage(value) { language = value; } };
}

test('edits or deletes recorded payments after confirmation and recalculates debts', async (context) => {
  let confirmed = false;
  const prompts = [];
  const fixture = setup(context, () => async () => {}, {
    confirm: (message) => { prompts.push(message); return confirmed; },
  });
  fixture.payments.push({
    id: 'payment-1', from_user_id: 'a', to_user_id: 'b', amount_cents: '400', currency: 'EUR',
    exchange_rate_cents: '100', created_at: '2026-01-01T00:00:00Z',
  });
  await fixture.view.load({ groupId: 'group-1', kind: 'group' });
  const actions = fixture.elements.get('transactions-list').children[0].children[2];
  assert.equal(actions.children[0].attributes['aria-label'], 'Edit debt payment');
  assert.equal(actions.children[1].attributes['aria-label'], 'Delete debt payment');
  actions.children[0].listeners.click();
  assert.deepEqual(fixture.paths, ['/groups/group-1/payments/payment-1/edit']);
  await actions.children[1].listeners.click();
  assert.deepEqual(fixture.removedPayments, []);
  confirmed = true;
  await actions.children[1].listeners.click();
  assert.deepEqual(prompts, ['Delete this debt payment?', 'Delete this debt payment?']);
  assert.deepEqual(fixture.removedPayments, [['group-1', 'payment-1']]);
  assert.equal(fixture.elements.get('debts-list').children[0].children[0].children[0].textContent,
    'Ana pays Bea: 10.00 EUR');
  assert.deepEqual(fixture.notifications, [['debtPaymentDeleted', 'success']]);
  assert.deepEqual(fixture.errors, []);
});

test('reports payment deletion errors without removing the payment', async (context) => {
  const fixture = setup(context, () => async () => {}, {
    removePayment: async () => { throw new Error('unavailable'); },
  });
  fixture.payments.push({
    id: 'payment-1', from_user_id: 'a', to_user_id: 'b', amount_cents: '400', currency: 'EUR',
    exchange_rate_cents: '100', created_at: '2026-01-01T00:00:00Z',
  });
  await fixture.view.load({ groupId: 'group-1', kind: 'group' });
  await fixture.elements.get('transactions-list').children[0].children[2].children[1].listeners.click();
  assert.equal(fixture.payments.length, 1);
  assert.deepEqual(fixture.errors, [['debtPaymentDeleteFailed', 'unavailable']]);
});

test('rejects an edit route for a missing payment', async (context) => {
  const fixture = setup(context, () => async () => {});
  await fixture.view.load({ groupId: 'group-1', kind: 'payment', paymentId: 'missing' });
  assert.deepEqual(fixture.errors, [['groupLoadFailed', 'DEBT_PAYMENT_NOT_FOUND']]);
  assert.deepEqual(fixture.paths, ['/']);
});

test('collapses sections initially and remembers independent states per group during the session', async (context) => {
  const fixture = setup(context, () => async () => {});
  const load = (groupId) => fixture.view.load({ groupId, kind: 'group' });
  await load('group-1');
  const debts = fixture.elements.get('debts-list');
  const transactions = fixture.elements.get('transactions-list');
  const debtToggle = fixture.elements.get('toggle-debts');
  const transactionToggle = fixture.elements.get('toggle-transactions');
  assert.equal(debts.hidden, true);
  assert.equal(transactions.hidden, true);
  assert.equal(debtToggle.attributes['aria-expanded'], 'false');
  assert.equal(debtToggle.attributes['aria-label'], 'Expand debts');
  assert.equal(transactionToggle.attributes['aria-label'], 'Expand transactions');

  debtToggle.listeners.click();
  assert.equal(debts.hidden, false);
  assert.equal(transactions.hidden, true);
  assert.equal(debtToggle.attributes['aria-expanded'], 'true');
  assert.equal(debtToggle.attributes['aria-label'], 'Collapse debts');
  fixture.setLanguage('es');
  fixture.view.refreshLanguage();
  assert.equal(debtToggle.attributes['aria-label'], 'Colapsar deudas');

  fixture.view.clear();
  await load('group-2');
  assert.equal(debts.hidden, true);
  assert.equal(transactions.hidden, true);
  transactionToggle.listeners.click();
  assert.equal(transactionToggle.attributes['aria-label'], 'Colapsar transacciones');

  fixture.view.clear();
  await load('group-1');
  assert.equal(debts.hidden, false);
  assert.equal(transactions.hidden, true);
  fixture.view.clear();
  await load('group-2');
  assert.equal(debts.hidden, true);
  assert.equal(transactions.hidden, false);
  assert.deepEqual(fixture.errors, []);
});

test('reports session storage failures while keeping section controls usable', async (context) => {
  const fixture = setup(context, () => async () => {}, {
    sessionStorage: {
      getItem() { throw new Error('read unavailable'); },
      setItem() { throw new Error('write unavailable'); },
    },
  });
  await fixture.view.load({ groupId: 'group-1', kind: 'group' });
  assert.equal(fixture.elements.get('debts-list').hidden, true);
  fixture.elements.get('toggle-debts').listeners.click();
  assert.equal(fixture.elements.get('debts-list').hidden, false);
  assert.deepEqual(fixture.errors, [
    ['sectionStateLoadFailed', 'read unavailable'],
    ['sectionStateSaveFailed', 'write unavailable'],
  ]);
});

test('shows proportional paid bars with exact localized totals and zero-paying members', async (context) => {
  const fixture = setup(context, () => async () => {}, {
    members: [
      { user_id: 'a', display_name: 'Ana' },
      { user_id: 'b', display_name: 'Bea' },
      { user_id: 'c', display_name: 'Celia' },
    ],
    items: [{
      id: 'expense-1', description: 'Dinner', currency: 'EUR', amount_cents: '5000', exchange_rate_cents: '100',
      created_at: '2025-12-01T00:00:00Z',
      payments: [{ user_id: 'a', cents: '1000' }, { user_id: 'b', cents: '4000' }],
      shares: [{ user_id: 'a', cents: '5000' }],
    }],
  });
  await fixture.view.load({ groupId: 'group-1', kind: 'group' });
  fixture.setLanguage('es');
  fixture.view.refreshLanguage();
  const [ana, bea, celia] = fixture.elements.get('paid-totals').children;
  const [anaButton, beaButton, celiaButton] = [ana, bea, celia].map((item) => item.children[0]);
  assert.equal(anaButton.children[0].children[0].style['--paid-height'], '25%');
  assert.equal(beaButton.children[0].children[0].style['--paid-height'], '100%');
  assert.equal(celiaButton.children[0].children[0].style['--paid-height'], '0%');
  assert.equal(celiaButton.children[0].attributes['aria-hidden'], 'true');
  assert.equal(anaButton.attributes['aria-label'], 'Ana: 10,00 EUR');
  assert.equal(anaButton.children[1].textContent, 'Ana');
  assert.equal(anaButton.children[2].textContent, '10,00 EUR');
  assert.equal(beaButton.children[2].textContent, '40,00 EUR');
  assert.equal(celiaButton.children[2].textContent, '0,00 EUR');
  const expense = fixture.elements.get('transactions-list').children[0];
  assert.equal(expense.children[0].children[0].textContent, 'Dinner (Ana, Bea)');
  assert.equal(expense.children[0].children[1].textContent, '50,00 EUR');
  assert.equal(expense.children.length, 3);
  assert.deepEqual(fixture.errors, []);
});

test('shows zero-height bars when nobody has paid', async (context) => {
  const fixture = setup(context, () => async () => {}, { items: [] });
  await fixture.view.load({ groupId: 'group-1', kind: 'group' });
  const items = fixture.elements.get('paid-totals').children;
  assert.equal(items.length, 2);
  for (const item of items) {
    assert.equal(item.children[0].children[0].children[0].style['--paid-height'], '0%');
    assert.equal(item.children[0].children[2].textContent, '0.00 EUR');
  }
  assert.deepEqual(fixture.errors, []);
});

test('shows and updates complete bar details when selected', async (context) => {
  const fixture = setup(context, () => async () => {}, {
    members: [
      { user_id: 'a', display_name: 'Ana with a very long name' },
      { user_id: 'b', display_name: 'Bea' },
    ],
  });
  await fixture.view.load({ groupId: 'group-1', kind: 'group' });
  let [ana, bea] = fixture.elements.get('paid-totals').children.map((item) => item.children[0]);
  const detail = fixture.elements.get('paid-detail');
  assert.equal(detail.textContent, '');
  assert.equal(ana.attributes['aria-pressed'], 'false');
  ana.listeners.click();
  assert.equal(detail.textContent, 'Ana with a very long name: 0.00 EUR');
  assert.equal(ana.attributes['aria-pressed'], 'true');
  bea.listeners.click();
  assert.equal(detail.textContent, 'Bea: 10.00 EUR');
  assert.equal(ana.attributes['aria-pressed'], 'false');
  assert.equal(bea.attributes['aria-pressed'], 'true');
  fixture.setLanguage('es');
  fixture.view.refreshLanguage();
  [ana, bea] = fixture.elements.get('paid-totals').children.map((item) => item.children[0]);
  assert.equal(detail.textContent, 'Bea: 10,00 EUR');
  assert.equal(bea.attributes['aria-pressed'], 'true');
  bea.listeners.click();
  assert.equal(detail.textContent, '');
  assert.equal(bea.attributes['aria-pressed'], 'false');
  ana.listeners.click();
  await fixture.view.load({ groupId: 'group-2', kind: 'group' });
  assert.equal(detail.textContent, '');
  assert.deepEqual(fixture.errors, []);
});

test('combines expenses and payments by creation time, including sub-millisecond differences', async (context) => {
  const fixture = setup(context, () => async () => {}, {
    items: [{
      id: 'expense-1', description: 'Dinner', currency: 'EUR', amount_cents: '1000', exchange_rate_cents: '100',
      created_at: '2025-12-31T19:00:00.000100-05:00',
      payments: [{ user_id: 'b', cents: '1000' }], shares: [{ user_id: 'a', cents: '1000' }],
    }, {
      id: 'expense-2', description: 'Lunch', currency: 'EUR', amount_cents: '1000', exchange_rate_cents: '100',
      created_at: '2026-01-02T00:00:00Z',
      payments: [{ user_id: 'b', cents: '1000' }], shares: [{ user_id: 'a', cents: '1000' }],
    }],
  });
  fixture.payments.push({
    id: 'payment-1', from_user_id: 'a', to_user_id: 'b', amount_cents: '400', currency: 'EUR',
    exchange_rate_cents: '100', created_at: '2026-01-01T00:00:00.000900Z',
  });
  await fixture.view.load({ groupId: 'group-1', kind: 'group' });
  const [lunch, payment, dinner] = fixture.elements.get('transactions-list').children;
  assert.equal(lunch.children[0].children[0].textContent, 'Lunch (Bea)');
  assert.equal(lunch.children[0].children[1].textContent, '10.00 EUR');
  assert.equal(lunch.children[1].attributes.datetime, '2026-01-02T00:00:00Z');
  assert.equal(payment.children[0].children[1].textContent, 'Ana → Bea');
  assert.equal(payment.children[1].attributes.datetime, '2026-01-01T00:00:00.000900Z');
  assert.equal(dinner.children[0].children[0].textContent, 'Dinner (Bea)');
  assert.equal(dinner.children[1].attributes.datetime, '2025-12-31T19:00:00.000100-05:00');
  assert.deepEqual(fixture.errors, []);
});

test('shows an empty transactions message only when there are no payments or expenses', async (context) => {
  const fixture = setup(context, () => async () => {}, { items: [] });
  await fixture.view.load({ groupId: 'group-1', kind: 'group' });
  assert.equal(fixture.elements.get('transactions-list').children[0].textContent, 'There are no transactions yet.');
  fixture.payments.push({
    id: 'payment-1', from_user_id: 'a', to_user_id: 'b', amount_cents: '400', currency: 'EUR',
    exchange_rate_cents: '100', created_at: '2026-01-01T00:00:00Z',
  });
  fixture.setLanguage('es');
  fixture.view.refreshLanguage();
  const transactions = fixture.elements.get('transactions-list').children;
  assert.equal(transactions.length, 1);
  assert.equal(transactions[0].children[0].children[0].textContent, 'Ana pagó a Bea: 4,00 EUR');
});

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
    payments.push({ id: 'payment-1', ...values, created_at: '2026-01-01T00:00:00Z' });
  });
  await fixture.view.load({ groupId: 'group-1', kind: 'group' });
  const button = fixture.elements.get('debts-list').children[0].children[2];
  assert.equal(button.textContent, 'Mark as paid');
  assert.equal(button.attributes['aria-label'], 'Mark as paid');
  const first = button.listeners.click();
  await button.listeners.click();
  assert.equal(calls, 1);
  assert.equal(button.disabled, true);
  release();
  await first;
  assert.equal(fixture.elements.get('debts-list').children[0].textContent, 'There are no outstanding debts.');
  const history = fixture.elements.get('transactions-list').children[0];
  assert.equal(history.children[0].children[0].textContent, 'Ana paid Bea: 10.00 EUR');
  assert.equal(history.children[0].children[1].textContent, 'Ana → Bea');
  assert.equal(history.children[1].attributes.datetime, '2026-01-01T00:00:00Z');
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
  assert.equal(fixture.elements.get('debts-list').children[0].children[0].children[0].textContent, 'Ana pays Bea: 10.00 EUR');
});

test('preserves payment currencies and localizes the accessible text and icon actions', async (context) => {
  const fixture = setup(context, () => async () => {});
  fixture.payments.push({
    id: 'payment-1',
    from_user_id: 'a', to_user_id: 'b', amount_cents: '400', currency: 'USD',
    exchange_rate_cents: '200', created_at: '2026-01-01T00:00:00Z',
  });
  await fixture.view.load({ groupId: 'group-1', kind: 'group' });
  fixture.setLanguage('es');
  fixture.view.refreshLanguage();

  const history = fixture.elements.get('transactions-list').children[0];
  assert.equal(history.children[0].children[0].textContent, 'Ana pagó a Bea: 4,00 USD (8,00 EUR)');
  assert.equal(history.children[0].children[1].textContent, 'Ana → Bea');
  assert.equal(history.children[0].children[2].textContent, '4,00 USD (8,00 EUR)');
  assert.equal(history.children[1].attributes.datetime, '2026-01-01T00:00:00Z');
  assert.equal(history.children[2].children[0].attributes['aria-label'], 'Editar pago de deuda');
  assert.equal(history.children[2].children[1].attributes['aria-label'], 'Borrar pago de deuda');
  const actions = fixture.elements.get('transactions-list').children[1].children[2];
  assert.equal(actions.children[0].attributes['aria-label'], 'Editar gasto');
  assert.equal(actions.children[1].attributes['aria-label'], 'Borrar gasto');
  actions.children[0].listeners.click();
  actions.children[1].listeners.click();
  assert.deepEqual(fixture.paths, ['/groups/group-1/expenses/expense-1/edit']);
  assert.deepEqual(fixture.removed, [['group-1', 'expense-1']]);
});
