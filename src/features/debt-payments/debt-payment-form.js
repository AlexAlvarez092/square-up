import { readAmountAndRate, updateExchangeRate } from '../../shared/money-input.js';

export function createDebtPaymentForm({ elements, getState, session, text, navigate, run, notify, validateForm, debtPayments }) {
  function refreshExchangeRate() {
    const state = getState();
    if (!state) return;
    updateExchangeRate({
      field: elements['debt-payment-exchange-rate-field'],
      input: elements['debt-payment-exchange-rate'],
      label: elements['debt-payment-exchange-rate-label'],
      currency: elements['debt-payment-currency'].value,
      groupCurrency: state.group.currency,
      text: text(),
    });
  }

  function render() {
    const { group, members } = getState();
    elements['debt-payment-form'].reset();
    for (const id of ['debt-payment-from', 'debt-payment-to']) {
      const select = elements[id];
      select.replaceChildren(new Option(text().selectMember, ''));
      for (const member of members) select.add(new Option(member.display_name, member.user_id));
    }
    elements['debt-payment-from'].value = session().user.id;
    elements['debt-payment-to'].value = '';
    elements['debt-payment-amount'].value = '';
    elements['debt-payment-currency'].value = group.currency;
    refreshExchangeRate();
  }

  elements['debt-payment-currency'].addEventListener('change', refreshExchangeRate);
  elements['debt-payment-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateForm(event.currentTarget)) return;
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
      await debtPayments().create(groupId, {
        from_user_id: from,
        to_user_id: to,
        amount_cents: String(amount),
        currency: elements['debt-payment-currency'].value,
        exchange_rate_cents: String(rate),
      });
      elements['debt-payment-form'].reset();
      notify('debtPaymentSaved', 'success');
      if (window.location.pathname === path) navigate(`/groups/${groupId}`);
    }, 'debtPaymentSaveFailed');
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
