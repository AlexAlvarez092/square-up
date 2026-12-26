import { test } from 'node:test';
import assert from 'node:assert/strict';
import { equalShares, formatCurrency, formatCurrencyOption, formatMoney, owedTotals, paidTotals, parseCents, settlementPayments } from './money.js';

const members = [
  { user_id: 'b', display_name: 'Bea' },
  { user_id: 'a', display_name: 'Ana' },
  { user_id: 'c', display_name: 'Carlos' },
];

test('parses and displays exact amounts with at most two decimal places', () => {
  assert.equal(parseCents('12,30'), 1230n);
  assert.equal(parseCents('2'), 200n);
  assert.equal(formatMoney(1230n, 'EUR', 'es'), '12,30 €');
  assert.throws(() => parseCents('1.005'), /INVALID_AMOUNT/);
  assert.throws(() => parseCents('-1'), /INVALID_AMOUNT/);
});

test('shows localized currency symbols while distinguishing shared symbols and preserving cents', () => {
  assert.equal(formatMoney(9007199254740991n, 'EUR', 'en'), '90,071,992,547,409.91 €');
  assert.equal(formatMoney(1230n, 'USD', 'en'), '12.30 $ USD');
  assert.equal(formatMoney(1230n, 'CAD', 'es'), '12,30 $ CAD');
  assert.equal(formatCurrency('EUR', 'es'), '€');
  assert.equal(formatCurrency('USD', 'en'), '$ USD');
  assert.equal(formatCurrencyOption('EUR', 'es'), '€ — EUR');
  assert.equal(formatCurrencyOption('USD', 'en'), '$ — USD');
  assert.equal(formatCurrencyOption('CAD', 'en'), '$ — CAD');
  assert.equal(formatCurrency('XTS', 'en'), 'XTS');
  assert.equal(formatCurrencyOption('XTS', 'en'), 'XTS');
});

test('splits an uneven amount alphabetically without losing cents', () => {
  assert.deepEqual(equalShares(1000n, members), [
    { user_id: 'a', cents: '334' },
    { user_id: 'b', cents: '333' },
    { user_id: 'c', cents: '333' },
  ]);
  assert.throws(() => equalShares(1n, []), /NO_PARTICIPANTS/);
});

test('converts and rounds each expense while preserving its total across payers', () => {
  const totals = paidTotals([
    { amount_cents: 2, exchange_rate_cents: 150, payments: [
      { user_id: 'b', cents: '1' }, { user_id: 'a', cents: '1' },
    ] },
    { amount_cents: 1, exchange_rate_cents: 150, payments: [{ user_id: 'c', cents: '1' }] },
  ], members);
  assert.equal(totals.get('a'), 2n);
  assert.equal(totals.get('b'), 1n);
  assert.equal(totals.get('c'), 2n);
});

test('nets debts across expenses instead of requiring intermediate payments', () => {
  const expenses = [
    { amount_cents: 1000, exchange_rate_cents: 100,
      payments: [{ user_id: 'b', cents: '1000' }], shares: [{ user_id: 'a', cents: '1000' }] },
    { amount_cents: 1000, exchange_rate_cents: 100,
      payments: [{ user_id: 'c', cents: '1000' }], shares: [{ user_id: 'b', cents: '1000' }] },
  ];
  assert.deepEqual(settlementPayments(paidTotals(expenses, members), owedTotals(expenses, members)), [
    { from: 'a', to: 'c', cents: 1000n },
  ]);
});

test('converts each expense consistently across multiple payers and participants', () => {
  const expenses = [
    { amount_cents: 2, exchange_rate_cents: 150,
      payments: [{ user_id: 'a', cents: '1' }, { user_id: 'b', cents: '1' }],
      shares: [{ user_id: 'b', cents: '1' }, { user_id: 'c', cents: '1' }] },
    { amount_cents: 1, exchange_rate_cents: 150,
      payments: [{ user_id: 'b', cents: '1' }], shares: [{ user_id: 'a', cents: '1' }] },
  ];
  assert.deepEqual(settlementPayments(paidTotals(expenses, members), owedTotals(expenses, members)), [
    { from: 'c', to: 'b', cents: 1n },
  ]);
});

test('splits payments among creditors and reports no debts for settled balances', () => {
  const paid = new Map([['a', 600n], ['b', 400n], ['c', 0n]]);
  const owed = new Map([['a', 0n], ['b', 0n], ['c', 1000n]]);
  assert.deepEqual(settlementPayments(paid, owed), [
    { from: 'c', to: 'a', cents: 600n },
    { from: 'c', to: 'b', cents: 400n },
  ]);
  assert.deepEqual(settlementPayments(paid, paid), []);
  assert.throws(() => settlementPayments(paid, new Map([['a', 1n]])), /UNKNOWN_MEMBER/);
  assert.throws(() => settlementPayments(paid, new Map([['a', 0n], ['b', 0n], ['c', 999n]])), /UNBALANCED_EXPENSES/);
});

test('recorded payments reduce, settle or reverse a net debt', () => {
  const paid = new Map([['a', 0n], ['b', 0n], ['c', 1000n]]);
  const owed = new Map([['a', 1000n], ['b', 0n], ['c', 0n]]);
  const record = (amount) => ({
    from_user_id: 'a', to_user_id: 'c', amount_cents: amount, exchange_rate_cents: 100,
  });
  assert.deepEqual(settlementPayments(paid, owed, [record(400)]), [{ from: 'a', to: 'c', cents: 600n }]);
  assert.deepEqual(settlementPayments(paid, owed, [record(1000)]), []);
  assert.deepEqual(settlementPayments(paid, owed, [record(1500)]), [{ from: 'c', to: 'a', cents: 500n }]);
  assert.equal(paid.get('a'), 0n);
});

test('converts and rounds each recorded payment independently', () => {
  const paid = new Map([['a', 0n], ['b', 10n]]);
  const owed = new Map([['a', 10n], ['b', 0n]]);
  const payment = { from_user_id: 'a', to_user_id: 'b', amount_cents: 1, exchange_rate_cents: 150 };
  assert.deepEqual(settlementPayments(paid, owed, [payment, payment]), [{ from: 'a', to: 'b', cents: 6n }]);
  assert.throws(() => settlementPayments(paid, owed, [{ ...payment, to_user_id: 'c' }]), /UNKNOWN_MEMBER/);
});
