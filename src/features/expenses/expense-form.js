import { equalShares, parseCents } from '../../shared/money.js';
import { readAmountAndRate, updateExchangeRate } from '../../shared/money-input.js';

function inputAmount(cents) {
  const value = BigInt(cents);
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;
}

export function createExpenseForm({ elements, getState, session, text, navigate, run, notify, validateForm, expenses }) {
  function refreshExchangeRate() {
    const state = getState();
    if (!state) return;
    updateExchangeRate({
      field: elements['exchange-rate-field'],
      input: elements['exchange-rate'],
      label: elements['exchange-rate-label'],
      currency: elements['expense-currency'].value,
      groupCurrency: state.group.currency,
      text: text(),
    });
  }

  function setAllocationFields(container, allocations, isPayer) {
    const selected = new Map(allocations.map((entry) => [entry.user_id, entry.cents]));
    container.replaceChildren();
    for (const member of getState().members) {
      const row = document.createElement('div');
      row.className = 'allocation-row';
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = member.user_id;
      checkbox.checked = selected.has(member.user_id);
      const name = document.createElement('span');
      name.textContent = member.display_name;
      label.append(checkbox, name);
      const amount = document.createElement('input');
      amount.type = 'text';
      amount.inputMode = 'decimal';
      amount.value = selected.has(member.user_id) || isPayer
        ? inputAmount(selected.get(member.user_id) ?? '0')
        : '';
      amount.dataset.memberName = member.display_name;
      amount.dataset.allocation = member.user_id;
      row.append(label, amount);
      container.append(row);
      checkbox.addEventListener('change', () => {
        updateAllocationFields();
        if (isPayer) updateSinglePayer();
      });
    }
    updateAllocationFields();
  }

  function updateAllocationFields() {
    for (const [container, showAmounts] of [
      [elements['payers-list'], true],
      [elements['participants-list'], elements['split-mode'].value === 'custom'],
    ]) {
      for (const row of container.children) {
        const checkbox = row.querySelector('input[type="checkbox"]');
        const amount = row.querySelector('input[type="text"]');
        amount.disabled = !checkbox.checked || !showAmounts;
        amount.required = checkbox.checked && showAmounts;
        amount.hidden = !showAmounts;
        amount.setAttribute('aria-label', `${text().amount}: ${amount.dataset.memberName}`);
      }
    }
  }

  function updateSinglePayer() {
    const checked = elements['payers-list'].querySelectorAll('input[type="checkbox"]:checked');
    if (checked.length === 1) {
      checked[0].closest('.allocation-row').querySelector('input[type="text"]').value = elements['expense-amount'].value;
    }
  }

  function render(expense) {
    const { group, members } = getState();
    elements['expense-form'].reset();
    elements['expense-heading'].dataset.message = expense ? 'editExpense' : 'addExpense';
    elements['expense-heading'].textContent = text()[elements['expense-heading'].dataset.message];
    elements['expense-description'].value = expense?.description ?? '';
    elements['expense-amount'].value = expense ? inputAmount(expense.amount_cents) : inputAmount('0');
    elements['expense-currency'].value = expense?.currency ?? group.currency;
    elements['exchange-rate'].value = expense ? inputAmount(expense.exchange_rate_cents) : '';
    elements['split-mode'].value = expense?.split_mode ?? 'equal';
    const initialPayers = expense?.payments ?? [{ user_id: session().user.id, cents: '0' }];
    const initialParticipants = expense?.shares ?? members.map((member) => ({ user_id: member.user_id, cents: '0' }));
    setAllocationFields(elements['payers-list'], initialPayers, true);
    setAllocationFields(elements['participants-list'], initialParticipants, false);
    if (!expense) updateSinglePayer();
    refreshExchangeRate();
  }

  function allocations(container, requireAmounts) {
    const values = [];
    for (const row of container.children) {
      const checkbox = row.querySelector('input[type="checkbox"]');
      if (!checkbox.checked) continue;
      const amount = row.querySelector('input[type="text"]');
      values.push({ user_id: checkbox.value, cents: requireAmounts ? String(parseCents(amount.value)) : '0' });
    }
    return values;
  }

  elements['expense-currency'].addEventListener('change', refreshExchangeRate);
  elements['split-mode'].addEventListener('change', updateAllocationFields);
  elements['expense-amount'].addEventListener('input', updateSinglePayer);
  elements['expense-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateForm(event.currentTarget)) return;
    run(async () => {
      const state = getState();
      let values;
      try {
        const { amount, rate } = readAmountAndRate(
          elements['expense-amount'].value,
          elements['expense-currency'].value,
          state.group.currency,
          elements['exchange-rate'].value,
        );
        const payments = allocations(elements['payers-list'], true);
        if (payments.length === 0) throw new Error('NO_PAYERS');
        const selected = allocations(elements['participants-list'], elements['split-mode'].value === 'custom');
        if (selected.length === 0) throw new Error('NO_PARTICIPANTS');
        const members = state.members.filter((member) => selected.some((item) => item.user_id === member.user_id));
        const shares = elements['split-mode'].value === 'equal' ? equalShares(amount, members) : selected;
        if ([payments, shares].some((entries) => entries.reduce((sum, entry) => sum + BigInt(entry.cents), 0n) !== amount)) {
          throw new Error('AMOUNTS_MUST_MATCH');
        }
        values = {
          description: elements['expense-description'].value.trim(),
          currency: elements['expense-currency'].value,
          amount_cents: String(amount),
          exchange_rate_cents: String(rate),
          split_mode: elements['split-mode'].value,
          payments,
          shares,
        };
      } catch (error) {
        const keys = {
          INVALID_AMOUNT: 'invalidAmount',
          NO_PAYERS: 'selectPayer',
          NO_PARTICIPANTS: 'selectParticipant',
          AMOUNTS_MUST_MATCH: 'amountsMustMatch',
        };
        if (!keys[error.message]) throw error;
        notify(keys[error.message], 'error');
        return;
      }
      const groupId = state.group.id;
      const expenseId = state.route.expenseId;
      const path = window.location.pathname;
      await expenses().save(groupId, expenseId, values);
      notify('expenseSaved', 'success');
      if (window.location.pathname === path) navigate(`/groups/${groupId}`);
    }, 'expenseSaveFailed');
  });

  return {
    render,
    refreshLanguage() {
      updateAllocationFields();
      refreshExchangeRate();
    },
  };
}
