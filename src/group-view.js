import { convertCents, equalShares, formatMoney, owedTotals, paidTotals, parseCents, settlementPayments } from './money.js';

function inputAmount(cents) {
  const value = BigInt(cents);
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;
}

export function createGroupView({ groups, expenses, debtPayments, session, language, text, navigate, run, notify, showError, validateForm }) {
  const get = (id) => document.getElementById(id);
  const elements = Object.fromEntries([
    'group-title', 'group-currency', 'copy-invitation', 'paid-totals', 'debts-list', 'expenses-list',
    'new-debt-payment', 'debt-payment-history', 'debt-payment-form', 'debt-payment-from',
    'debt-payment-to', 'debt-payment-amount', 'debt-payment-currency',
    'debt-payment-exchange-rate-field', 'debt-payment-exchange-rate-label', 'debt-payment-exchange-rate',
    'new-expense', 'expense-heading', 'expense-form', 'expense-description',
    'expense-amount', 'expense-currency', 'exchange-rate-field', 'exchange-rate-label',
    'exchange-rate', 'payers-list', 'participants-list', 'split-mode',
  ].map((id) => [id, get(id)]));
  let state;
  let recordingPayment = false;
  let version = 0;

  function memberName(userId) {
    const member = state.members.find((item) => item.user_id === userId);
    if (!member) throw new Error('UNKNOWN_MEMBER');
    return member.display_name;
  }

  function messageElement(tag, key) {
    const element = document.createElement(tag);
    element.dataset.message = key;
    element.textContent = text()[key];
    return element;
  }

  function paymentText(key, from, to, amount) {
    const values = { from: memberName(from), to: memberName(to), amount };
    return text()[key].replace(/\{(from|to|amount)\}/g, (_, field) => values[field]);
  }

  function refreshExchangeRate(kind) {
    if (!state) return;
    const prefix = kind === 'payment' ? 'debt-payment-' : '';
    const currency = elements[kind === 'payment' ? 'debt-payment-currency' : 'expense-currency'].value;
    const differs = currency !== state.group.currency;
    elements[`${prefix}exchange-rate-field`].hidden = !differs;
    elements[`${prefix}exchange-rate`].disabled = !differs;
    elements[`${prefix}exchange-rate`].required = differs;
    elements[`${prefix}exchange-rate-label`].textContent = text().exchangeRate
      .replace('{from}', currency).replace('{to}', state.group.currency);
  }

  function renderGroup() {
    const { group, members, items, recordedPayments } = state;
    elements['group-title'].textContent = group.name;
    elements['group-currency'].textContent = `${text().currency}: ${group.currency}`;
    elements['copy-invitation'].hidden = group.creator_id !== session().user.id;
    elements['paid-totals'].replaceChildren();
    const totals = paidTotals(items, members);
    for (const member of members) {
      const item = document.createElement('li');
      item.textContent = `${member.display_name}: ${formatMoney(totals.get(member.user_id), group.currency, language())}`;
      elements['paid-totals'].append(item);
    }

    elements['debts-list'].replaceChildren();
    const payments = settlementPayments(totals, owedTotals(items, members), recordedPayments);
    if (payments.length === 0) {
      elements['debts-list'].append(messageElement('li', 'noDebts'));
    }
    for (const payment of payments) {
      const item = document.createElement('li');
      const description = document.createElement('span');
      description.textContent = paymentText('debtPayment', payment.from, payment.to,
        formatMoney(payment.cents, group.currency, language()));
      const record = messageElement('button', 'markDebtPaid');
      record.type = 'button';
      record.addEventListener('click', async () => {
        if (recordingPayment) return;
        recordingPayment = true;
        record.disabled = true;
        try {
          await run(async () => {
            await debtPayments().create(group.id, {
              from_user_id: payment.from,
              to_user_id: payment.to,
              amount_cents: String(payment.cents),
              currency: group.currency,
              exchange_rate_cents: '100',
            });
            notify('debtPaymentSaved', 'success');
            if (window.location.pathname === `/groups/${group.id}`) {
              await load({ groupId: group.id, kind: 'group' });
            }
          }, 'debtPaymentSaveFailed');
        } finally {
          recordingPayment = false;
          record.disabled = false;
        }
      });
      item.append(description, ' ', record);
      elements['debts-list'].append(item);
    }

    elements['debt-payment-history'].replaceChildren();
    if (recordedPayments.length === 0) {
      elements['debt-payment-history'].append(messageElement('li', 'noDebtPayments'));
    }
    for (const payment of recordedPayments) {
      let amount = formatMoney(payment.amount_cents, payment.currency, language());
      if (payment.currency !== group.currency) {
        amount += ` (${formatMoney(convertCents(payment.amount_cents, payment.exchange_rate_cents), group.currency, language())})`;
      }
      const date = new Intl.DateTimeFormat(language(), { dateStyle: 'medium', timeStyle: 'short' })
        .format(new Date(payment.created_at));
      const item = document.createElement('li');
      item.textContent = `${date} - ${paymentText('recordedDebtPayment', payment.from_user_id, payment.to_user_id, amount)}`;
      elements['debt-payment-history'].append(item);
    }

    elements['expenses-list'].replaceChildren();
    if (items.length === 0) {
      elements['expenses-list'].append(messageElement('li', 'noExpenses'));
      return;
    }
    for (const expense of items) {
      const item = document.createElement('li');
      const title = document.createElement('strong');
      title.textContent = `${expense.description}: ${formatMoney(expense.amount_cents, expense.currency, language())}`;
      item.append(title);
      for (const [key, entries] of [['payers', expense.payments], ['participants', expense.shares]]) {
        const line = document.createElement('p');
        const label = messageElement('span', key);
        line.append(label, `: ${entries.map((entry) => `${memberName(entry.user_id)} (${formatMoney(entry.cents, expense.currency, language())})`).join(', ')}`);
        item.append(line);
      }
      const edit = messageElement('button', 'editExpense');
      edit.type = 'button';
      edit.addEventListener('click', () => navigate(`/groups/${group.id}/expenses/${expense.id}/edit`));
      const remove = messageElement('button', 'deleteExpense');
      remove.type = 'button';
      remove.addEventListener('click', () => {
        if (!window.confirm(text().confirmDeleteExpense)) return;
        run(async () => {
          await expenses().remove(group.id, expense.id);
          notify('expenseDeleted', 'success');
          if (window.location.pathname === `/groups/${group.id}`) {
            await load({ groupId: group.id, kind: 'group' });
          }
        }, 'expenseDeleteFailed');
      });
      const actions = document.createElement('div');
      actions.className = 'actions';
      actions.append(edit, remove);
      item.append(actions);
      elements['expenses-list'].append(item);
    }
  }

  function setAllocationFields(container, allocations, isPayer) {
    const selected = new Map(allocations.map((entry) => [entry.user_id, entry.cents]));
    container.replaceChildren();
    for (const member of state.members) {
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
      amount.value = selected.has(member.user_id) ? inputAmount(selected.get(member.user_id)) : '';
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

  function renderExpense(expense) {
    const { group, members } = state;
    elements['expense-form'].reset();
    elements['expense-heading'].dataset.message = expense ? 'editExpense' : 'addExpense';
    elements['expense-heading'].textContent = text()[elements['expense-heading'].dataset.message];
    elements['expense-description'].value = expense?.description ?? '';
    elements['expense-amount'].value = expense ? inputAmount(expense.amount_cents) : '';
    elements['expense-currency'].value = expense?.currency ?? group.currency;
    elements['exchange-rate'].value = expense ? inputAmount(expense.exchange_rate_cents) : '';
    elements['split-mode'].value = expense?.split_mode ?? 'equal';
    const initialPayers = expense?.payments ?? [{ user_id: session().user.id, cents: '0' }];
    const initialParticipants = expense?.shares ?? members.map((member) => ({ user_id: member.user_id, cents: '0' }));
    setAllocationFields(elements['payers-list'], initialPayers, true);
    setAllocationFields(elements['participants-list'], initialParticipants, false);
    if (!expense) updateSinglePayer();
    refreshExchangeRate('expense');
  }

  function renderDebtPayment() {
    const { group, members } = state;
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
    refreshExchangeRate('payment');
  }

  async function load(route) {
    const request = ++version;
    try {
      const group = await groups().get(route.groupId);
      const [members, items, recordedPayments] = await Promise.all([
        groups().members(route.groupId),
        expenses().list(route.groupId),
        debtPayments().list(route.groupId),
      ]);
      if (request !== version) return;
      members.sort((a, b) => a.display_name.localeCompare(b.display_name, 'en') || a.user_id.localeCompare(b.user_id, 'en'));
      state = { group, members, items, recordedPayments, route };
      if (route.kind === 'group') {
        renderGroup();
      } else if (route.kind === 'payment') {
        renderDebtPayment();
      } else {
        const expense = route.expenseId ? items.find((item) => item.id === route.expenseId) : null;
        if (route.expenseId && !expense) throw new Error('EXPENSE_NOT_FOUND');
        renderExpense(expense);
      }
      const page = { group: 'group-page', expense: 'expense-page', payment: 'debt-payment-page' }[route.kind];
      get(page).hidden = false;
    } catch (error) {
      if (request !== version) return;
      showError('groupLoadFailed', error);
      navigate('/', true);
    }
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

  elements['copy-invitation'].addEventListener('click', () => run(async () => {
    const invitation = await groups().invite(state.group.id);
    const link = new URL('/', window.location.origin);
    link.searchParams.set('invite', invitation.id);
    await navigator.clipboard.writeText(link.href);
    notify('invitationCopied', 'success');
  }, 'invitationCopyFailed'));

  elements['new-expense'].addEventListener('click', () => navigate(`/groups/${state.group.id}/expenses/new`));
  elements['new-debt-payment'].addEventListener('click', () => navigate(`/groups/${state.group.id}/payments/new`));
  elements['expense-currency'].addEventListener('change', () => refreshExchangeRate('expense'));
  elements['debt-payment-currency'].addEventListener('change', () => refreshExchangeRate('payment'));
  elements['split-mode'].addEventListener('change', updateAllocationFields);
  elements['expense-amount'].addEventListener('input', updateSinglePayer);
  elements['debt-payment-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateForm(event.currentTarget)) return;
    run(async () => {
      let amount;
      let rate;
      try {
        amount = parseCents(elements['debt-payment-amount'].value);
        rate = elements['debt-payment-currency'].value === state.group.currency
          ? 100n : parseCents(elements['debt-payment-exchange-rate'].value);
        if (amount === 0n || rate === 0n) throw new Error('INVALID_AMOUNT');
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
  elements['expense-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateForm(event.currentTarget)) return;
    run(async () => {
      let values;
      try {
        const amount = parseCents(elements['expense-amount'].value);
        const rate = elements['expense-currency'].value === state.group.currency
          ? 100n : parseCents(elements['exchange-rate'].value);
        if (amount === 0n || rate === 0n) throw new Error('INVALID_AMOUNT');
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
    load,
    clear() { version += 1; state = undefined; },
    refreshLanguage() {
      if (!state) return;
      if (state.route.kind === 'group') renderGroup();
      else if (state.route.kind === 'payment') {
        elements['debt-payment-from'].options[0].textContent = text().selectMember;
        elements['debt-payment-to'].options[0].textContent = text().selectMember;
        refreshExchangeRate('payment');
      } else {
        updateAllocationFields();
        refreshExchangeRate('expense');
      }
    },
  };
}
