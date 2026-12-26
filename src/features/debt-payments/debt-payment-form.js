import { formatInputAmount } from '../../shared/money.js';
import { readAmountAndRate, updateExchangeRate } from '../../shared/money-input.js';

export function createDebtPaymentForm({ elements, getState, session, language, text, navigate, run, notify, validateForm, debtPayments }) {
  function refreshExchangeRate() {
    const state = getState();
    if (!state) return;
    updateExchangeRate({
      field: elements['debt-payment-exchange-rate-field'],
      input: elements['debt-payment-exchange-rate'],
      label: elements['debt-payment-exchange-rate-label'],
      currency: elements['debt-payment-currency'].value,
      groupCurrency: state.group.currency,
      language: language(),
      text: text(),
    });
  }

  function render(payment) {
    const { group, members } = getState();
    elements['debt-payment-form'].reset();
    elements['debt-payment-heading'].dataset.message = payment ? 'editDebtPayment' : 'addDebtPayment';
    elements['debt-payment-heading'].textContent = text()[elements['debt-payment-heading'].dataset.message];
    for (const id of ['debt-payment-from', 'debt-payment-to']) {
      const select = elements[id];
      select.replaceChildren(new Option(text().selectMember, ''));
      for (const member of members) select.add(new Option(member.display_name, member.user_id));
    }
    elements['debt-payment-from'].value = payment?.from_user_id ?? session().user.id;
    elements['debt-payment-to'].value = payment?.to_user_id ?? '';
    elements['debt-payment-amount'].value = payment ? formatInputAmount(payment.amount_cents) : '';
    elements['debt-payment-currency'].value = payment?.currency ?? group.currency;
    elements['debt-payment-exchange-rate'].value = payment && payment.currency !== group.currency
      ? formatInputAmount(payment.exchange_rate_cents)
      : '';
    refreshExchangeRate();
  }

  elements['debt-payment-currency'].addEventListener('change', () => {
    if (getState().route.paymentId) elements['debt-payment-exchange-rate'].value = '';
    refreshExchangeRate();
  });
  elements['debt-payment-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateForm(event.currentTarget)) return;
    const paymentId = getState().route.paymentId;
    run(async () => {
      const state = getState();
      let amount;
      let rate;
      try {
        ({ amount, rate } = readAmountAndRate(
          elements['debt-payment-amount'].value,
          elements['debt-payment-currency'].value,
          state.group.currency,
          elements['debt-payment-exchange-rate'].value,
        ));
      } catch (error) {
        if (error.message !== 'INVALID_AMOUNT') throw error;
        notify('invalidAmount', 'error');
        return;
      }
      const from = elements['debt-payment-from'].value;
      const to = elements['debt-payment-to'].value;
      if (from === to) {
        elements['debt-payment-to'].setAttribute('aria-invalid', 'true');
        elements['debt-payment-to'].focus();
        notify('paymentMembersMustDiffer', 'error');
        return;
      }
      const groupId = state.group.id;
      const path = window.location.pathname;
      const values = {
        from_user_id: from,
        to_user_id: to,
        amount_cents: String(amount),
        currency: elements['debt-payment-currency'].value,
        exchange_rate_cents: String(rate),
      };
      if (paymentId) await debtPayments().update(groupId, paymentId, values);
      else await debtPayments().create(groupId, values);
      elements['debt-payment-form'].reset();
      notify(paymentId ? 'debtPaymentUpdated' : 'debtPaymentSaved', 'success');
      if (window.location.pathname === path) navigate(`/groups/${groupId}`);
    }, paymentId ? 'debtPaymentUpdateFailed' : 'debtPaymentSaveFailed');
  });

  return {
    render,
    refreshLanguage() {
      elements['debt-payment-from'].options[0].textContent = text().selectMember;
      elements['debt-payment-to'].options[0].textContent = text().selectMember;
      refreshExchangeRate();
    },
  };
}
