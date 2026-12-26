const maxCents = 9007199254740991n;
const currencySymbolsByLanguage = new Map();

function symbolFor(currency, language) {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  }).formatToParts(0).find((part) => part.type === 'currency').value;
}

function currencySymbols(language) {
  if (!currencySymbolsByLanguage.has(language)) {
    const symbols = new Map();
    const counts = new Map();
    for (const currency of Intl.supportedValuesOf('currency')) {
      const symbol = symbolFor(currency, language);
      symbols.set(currency, symbol);
      counts.set(symbol, (counts.get(symbol) ?? 0) + 1);
    }
    currencySymbolsByLanguage.set(language, { symbols, counts });
  }
  return currencySymbolsByLanguage.get(language);
}

export function currencySymbol(currency, language) {
  return currencySymbols(language).symbols.get(currency) ?? symbolFor(currency, language);
}

export function formatCurrency(currency, language) {
  const symbol = currencySymbol(currency, language);
  return symbol !== currency && currencySymbols(language).counts.get(symbol) > 1
    ? `${symbol} ${currency}`
    : symbol;
}

export function formatCurrencyOption(currency, language) {
  const symbol = currencySymbol(currency, language);
  return symbol === currency ? currency : `${symbol} — ${currency}`;
}

export function parseCents(value) {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!match) throw new Error('INVALID_AMOUNT');
  const cents = BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
  if (cents > maxCents) throw new Error('INVALID_AMOUNT');
  return cents;
}

export function formatMoney(cents, currency, language) {
  const value = BigInt(cents);
  const formatter = new Intl.NumberFormat(language);
  const separator = formatter.formatToParts(1.1).find((part) => part.type === 'decimal').value;
  return `${formatter.format(value / 100n)}${separator}${String(value % 100n).padStart(2, '0')} ${formatCurrency(currency, language)}`;
}

export function formatInputAmount(cents) {
  const value = BigInt(cents);
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;
}

export function convertCents(cents, rate) {
  return (BigInt(cents) * BigInt(rate) + 50n) / 100n;
}

function sortedMembers(members) {
  const collator = new Intl.Collator('en', { sensitivity: 'base' });
  return [...members].sort((a, b) => collator.compare(a.display_name, b.display_name)
    || a.user_id.localeCompare(b.user_id, 'en'));
}

export function equalShares(total, members) {
  if (members.length === 0) throw new Error('NO_PARTICIPANTS');
  const amount = BigInt(total);
  const count = BigInt(members.length);
  const remainder = amount % count;
  return sortedMembers(members).map((member, index) => ({
    user_id: member.user_id,
    cents: String(amount / count + (BigInt(index) < remainder ? 1n : 0n)),
  }));
}

function allocationTotals(expenses, members, field) {
  const totals = new Map(members.map((member) => [member.user_id, 0n]));
  for (const expense of expenses) {
    const rate = BigInt(expense.exchange_rate_cents);
    const total = convertCents(expense.amount_cents, rate);
    const allocations = expense[field].map((allocation) => {
      if (!totals.has(allocation.user_id)) throw new Error('UNKNOWN_MEMBER');
      const product = BigInt(allocation.cents) * rate;
      return { user_id: allocation.user_id, cents: product / 100n, remainder: product % 100n };
    });
    const remaining = total - allocations.reduce((sum, allocation) => sum + allocation.cents, 0n);
    allocations.sort((a, b) => a.remainder === b.remainder
      ? a.user_id.localeCompare(b.user_id, 'en')
      : a.remainder > b.remainder ? -1 : 1);
    allocations.forEach((allocation, index) => {
      totals.set(allocation.user_id, totals.get(allocation.user_id) + allocation.cents + (BigInt(index) < remaining ? 1n : 0n));
    });
  }
  return totals;
}

export function paidTotals(expenses, members) {
  return allocationTotals(expenses, members, 'payments');
}

export function owedTotals(expenses, members) {
  return allocationTotals(expenses, members, 'shares');
}

export function settlementPayments(paid, owed, recordedPayments = []) {
  if (paid.size !== owed.size || [...paid.keys()].some((id) => !owed.has(id))) {
    throw new Error('UNKNOWN_MEMBER');
  }
  const balances = [...paid].map(([user_id, amount]) => ({
    user_id,
    cents: amount - owed.get(user_id),
  })).sort((a, b) => a.user_id.localeCompare(b.user_id, 'en'));
  const byUser = new Map(balances.map((balance) => [balance.user_id, balance]));
  for (const payment of recordedPayments) {
    const from = byUser.get(payment.from_user_id);
    const to = byUser.get(payment.to_user_id);
    if (!from || !to) throw new Error('UNKNOWN_MEMBER');
    const amount = convertCents(payment.amount_cents, payment.exchange_rate_cents);
    from.cents += amount;
    to.cents -= amount;
  }
  if (balances.reduce((sum, balance) => sum + balance.cents, 0n) !== 0n) {
    throw new Error('UNBALANCED_EXPENSES');
  }
  const debtors = balances.filter((balance) => balance.cents < 0n);
  const creditors = balances.filter((balance) => balance.cents > 0n);
  const payments = [];
  let debtor = 0;
  let creditor = 0;
  while (debtor < debtors.length && creditor < creditors.length) {
    const amount = -debtors[debtor].cents < creditors[creditor].cents
      ? -debtors[debtor].cents : creditors[creditor].cents;
    payments.push({ from: debtors[debtor].user_id, to: creditors[creditor].user_id, cents: amount });
    debtors[debtor].cents += amount;
    creditors[creditor].cents -= amount;
    if (debtors[debtor].cents === 0n) debtor += 1;
    if (creditors[creditor].cents === 0n) creditor += 1;
  }
  return payments;
}
