import { formatCurrency, parseCents } from './money.js';

export function readAmountAndRate(amountValue, currency, groupCurrency, rateValue) {
  const amount = parseCents(amountValue);
  const rate = currency === groupCurrency ? 100n : parseCents(rateValue);
  if (amount === 0n || rate === 0n) throw new Error('INVALID_AMOUNT');
  return { amount, rate };
}

export function updateExchangeRate({ field, input, label, currency, groupCurrency, language, text }) {
  const differs = currency !== groupCurrency;
  field.hidden = !differs;
  input.disabled = !differs;
  input.required = differs;
  label.textContent = text.exchangeRate
    .replace('{from}', formatCurrency(currency, language))
    .replace('{to}', formatCurrency(groupCurrency, language));
}
