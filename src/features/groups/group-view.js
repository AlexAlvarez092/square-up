import { convertCents, formatMoney, owedTotals, paidTotals, settlementPayments } from '../../shared/money.js';
import { labelIconButton } from '../../shared/icon-button.js';
import { createDebtPaymentForm } from '../debt-payments/debt-payment-form.js';
import { createExpenseForm } from '../expenses/expense-form.js';

function compareTransactions(a, b) {
  const subMilliseconds = (date) => Number((date.match(/\.(\d+)/)?.[1] ?? '').padEnd(6, '0').slice(3, 6));
  return Date.parse(b.created_at) - Date.parse(a.created_at)
    || subMilliseconds(b.created_at) - subMilliseconds(a.created_at)
    || b.id.localeCompare(a.id);
}

export function createGroupView({ groups, expenses, debtPayments, session, language, text, navigate, run, notify, showError, validateForm }) {
  const get = (id) => document.getElementById(id);
  const elements = Object.fromEntries([
    'group-title', 'group-currency', 'copy-invitation', 'paid-totals', 'paid-detail', 'debts-list', 'transactions-list',
    'toggle-debts', 'toggle-transactions',
    'new-debt-payment', 'debt-payment-heading', 'debt-payment-form', 'debt-payment-from',
    'debt-payment-to', 'debt-payment-amount', 'debt-payment-currency',
    'debt-payment-exchange-rate-field', 'debt-payment-exchange-rate-label', 'debt-payment-exchange-rate',
    'new-expense', 'expense-heading', 'expense-form', 'expense-description',
    'expense-amount', 'expense-currency', 'exchange-rate-field', 'exchange-rate-label',
    'exchange-rate', 'payers-list', 'participants-list', 'split-mode',
  ].map((id) => [id, get(id)]));
  let state;
  let selectedPaidMember;
  let sectionState = { debts: false, transactions: false };
  let recordingPayment = false;
  let version = 0;
  const formOptions = { elements, getState: () => state, session, text, navigate, run, notify, validateForm };
  const expenseForm = createExpenseForm({ ...formOptions, expenses });
  const debtPaymentForm = createDebtPaymentForm({ ...formOptions, debtPayments });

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

  function paymentFlow(key, from, to, amount) {
    const flow = document.createElement('span');
    flow.className = 'payment-flow';
    const accessible = document.createElement('span');
    accessible.className = 'visually-hidden';
    accessible.textContent = paymentText(key, from, to, amount);
    const people = document.createElement('span');
    people.className = 'payment-flow__people';
    people.setAttribute('aria-hidden', 'true');
    people.textContent = `${memberName(from)} → ${memberName(to)}`;
    const value = document.createElement('strong');
    value.setAttribute('aria-hidden', 'true');
    value.textContent = amount;
    flow.append(accessible, people, value);
    return flow;
  }

  function iconButton(key, icon) {
    const button = messageElement('button', key);
    button.type = 'button';
    button.dataset.icon = icon;
    labelIconButton(button, text()[key]);
    return button;
  }

  function transactionDate(value) {
    const date = document.createElement('time');
    date.className = 'transaction-date';
    date.setAttribute('datetime', value);
    date.textContent = new Intl.DateTimeFormat(language(), { dateStyle: 'medium', timeStyle: 'short' })
      .format(new Date(value));
    return date;
  }

  function transactionActions({ groupId, editKey, deleteKey, confirmKey, deletedKey, deleteFailedKey, editPath, remove }) {
    const edit = iconButton(editKey, 'edit');
    edit.addEventListener('click', () => navigate(editPath));
    const deleteButton = iconButton(deleteKey, 'delete');
    deleteButton.addEventListener('click', () => {
      if (!window.confirm(text()[confirmKey])) return;
      return run(async () => {
        await remove();
        notify(deletedKey, 'success');
        if (window.location.pathname === `/groups/${groupId}`) {
          await load({ groupId, kind: 'group' });
        }
      }, deleteFailedKey);
    });
    const actions = document.createElement('div');
    actions.className = 'actions';
    actions.append(edit, deleteButton);
    return actions;
  }

  function sectionStorageKey(groupId) {
    return `squareup.group-sections.${groupId}`;
  }

  function restoreSections(groupId) {
    sectionState = { debts: false, transactions: false };
    try {
      const saved = window.sessionStorage.getItem(sectionStorageKey(groupId));
      if (saved === null) return;
      const value = JSON.parse(saved);
      if (!value || typeof value.debts !== 'boolean' || typeof value.transactions !== 'boolean') {
        throw new Error('INVALID_SECTION_STATE');
      }
      sectionState = { debts: value.debts, transactions: value.transactions };
    } catch (error) {
      showError('sectionStateLoadFailed', error);
    }
  }

  function renderSections() {
    for (const [section, label] of [['debts', 'Debts'], ['transactions', 'Transactions']]) {
      const expanded = sectionState[section];
      const button = elements[`toggle-${section}`];
      elements[`${section}-list`].hidden = !expanded;
      button.setAttribute('aria-expanded', String(expanded));
      labelIconButton(button, text()[`${expanded ? 'collapse' : 'expand'}${label}`]);
    }
  }

  function renderGroup() {
    const { group, members, items, recordedPayments } = state;
    elements['group-title'].textContent = group.name;
    elements['group-currency'].textContent = `${text().currency}: ${group.currency}`;
    elements['copy-invitation'].hidden = group.creator_id !== session().user.id;
    renderSections();
    elements['paid-totals'].replaceChildren();
    const totals = paidTotals(items, members);
    const largestTotal = [...totals.values()].reduce((largest, total) => total > largest ? total : largest, 0n);
    const paidButtons = new Map();
    function renderPaidDetail() {
      for (const [userId, button] of paidButtons) {
        button.setAttribute('aria-pressed', String(userId === selectedPaidMember));
      }
      const selected = members.find((member) => member.user_id === selectedPaidMember);
      elements['paid-detail'].textContent = selected
        ? `${selected.display_name}: ${formatMoney(totals.get(selected.user_id), group.currency, language())}`
        : '';
    }
    for (const member of members) {
      const total = totals.get(member.user_id);
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'paid-chart__button';
      const formattedAmount = formatMoney(total, group.currency, language());
      button.setAttribute('aria-label', `${member.display_name}: ${formattedAmount}`);
      const plot = document.createElement('span');
      plot.className = 'paid-chart__plot';
      plot.setAttribute('aria-hidden', 'true');
      const bar = document.createElement('span');
      bar.className = 'paid-chart__bar';
      const height = largestTotal === 0n ? 0 : Number(total) / Number(largestTotal) * 100;
      bar.style.setProperty('--paid-height', `${height}%`);
      plot.append(bar);
      const name = document.createElement('span');
      name.className = 'paid-chart__label';
      name.textContent = member.display_name;
      const amount = document.createElement('strong');
      amount.className = 'paid-chart__label';
      amount.textContent = formattedAmount;
      button.append(plot, name, amount);
      button.addEventListener('click', () => {
        selectedPaidMember = selectedPaidMember === member.user_id ? undefined : member.user_id;
        renderPaidDetail();
      });
      paidButtons.set(member.user_id, button);
      item.append(button);
      elements['paid-totals'].append(item);
    }
    renderPaidDetail();

    elements['debts-list'].replaceChildren();
    const payments = settlementPayments(totals, owedTotals(items, members), recordedPayments);
    if (payments.length === 0) {
      elements['debts-list'].append(messageElement('li', 'noDebts'));
    }
    for (const payment of payments) {
      const item = document.createElement('li');
      const description = paymentFlow('debtPayment', payment.from, payment.to,
        formatMoney(payment.cents, group.currency, language()));
      const record = iconButton('markDebtPaid', 'check');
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

    elements['transactions-list'].replaceChildren();
    const transactions = [
      ...items.map((entry) => ({ type: 'expense', entry })),
      ...recordedPayments.map((entry) => ({ type: 'payment', entry })),
    ].sort((a, b) => compareTransactions(a.entry, b.entry));
    if (transactions.length === 0) {
      elements['transactions-list'].append(messageElement('li', 'noTransactions'));
    }
    for (const transaction of transactions) {
      const item = document.createElement('li');
      if (transaction.type === 'payment') {
        const payment = transaction.entry;
        let amount = formatMoney(payment.amount_cents, payment.currency, language());
        if (payment.currency !== group.currency) {
          amount += ` (${formatMoney(convertCents(payment.amount_cents, payment.exchange_rate_cents), group.currency, language())})`;
        }
        item.append(paymentFlow('recordedDebtPayment', payment.from_user_id, payment.to_user_id, amount),
          transactionDate(payment.created_at),
          transactionActions({
            groupId: group.id,
            editKey: 'editDebtPayment',
            deleteKey: 'deleteDebtPayment',
            confirmKey: 'confirmDeleteDebtPayment',
            deletedKey: 'debtPaymentDeleted',
            deleteFailedKey: 'debtPaymentDeleteFailed',
            editPath: `/groups/${group.id}/payments/${payment.id}/edit`,
            remove: () => debtPayments().remove(group.id, payment.id),
          }));
        elements['transactions-list'].append(item);
        continue;
      }
      const expense = transaction.entry;
      const summary = document.createElement('span');
      summary.className = 'payment-flow';
      const description = document.createElement('span');
      description.className = 'payment-flow__people payment-flow__people--truncate';
      description.textContent = `${expense.description} (${expense.payments.map((entry) => memberName(entry.user_id)).join(', ')})`;
      const amount = document.createElement('strong');
      amount.textContent = formatMoney(expense.amount_cents, expense.currency, language());
      summary.append(description, amount);
      item.append(summary, transactionDate(expense.created_at));
      item.append(transactionActions({
        groupId: group.id,
        editKey: 'editExpense',
        deleteKey: 'deleteExpense',
        confirmKey: 'confirmDeleteExpense',
        deletedKey: 'expenseDeleted',
        deleteFailedKey: 'expenseDeleteFailed',
        editPath: `/groups/${group.id}/expenses/${expense.id}/edit`,
        remove: () => expenses().remove(group.id, expense.id),
      }));
      elements['transactions-list'].append(item);
    }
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
      if (route.kind === 'group' && (!state || state.group.id !== group.id)) {
        selectedPaidMember = undefined;
        restoreSections(group.id);
      }
      state = { group, members, items, recordedPayments, route };
      if (route.kind === 'group') {
        renderGroup();
      } else if (route.kind === 'payment') {
        const payment = route.paymentId ? recordedPayments.find((item) => item.id === route.paymentId) : null;
        if (route.paymentId && !payment) throw new Error('DEBT_PAYMENT_NOT_FOUND');
        debtPaymentForm.render(payment);
      } else {
        const expense = route.expenseId ? items.find((item) => item.id === route.expenseId) : null;
        if (route.expenseId && !expense) throw new Error('EXPENSE_NOT_FOUND');
        expenseForm.render(expense);
      }
      const page = { group: 'group-page', expense: 'expense-page', payment: 'debt-payment-page' }[route.kind];
      get(page).hidden = false;
    } catch (error) {
      if (request !== version) return;
      showError('groupLoadFailed', error);
      navigate('/', true);
    }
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
  for (const section of ['debts', 'transactions']) {
    elements[`toggle-${section}`].addEventListener('click', () => {
      sectionState[section] = !sectionState[section];
      renderSections();
      try {
        window.sessionStorage.setItem(sectionStorageKey(state.group.id), JSON.stringify(sectionState));
      } catch (error) {
        showError('sectionStateSaveFailed', error);
      }
    });
  }

  return {
    load,
    clear() { version += 1; state = undefined; },
    refreshLanguage() {
      if (!state) return;
      if (state.route.kind === 'group') renderGroup();
      else if (state.route.kind === 'payment') debtPaymentForm.refreshLanguage();
      else expenseForm.refreshLanguage();
    },
  };
}
