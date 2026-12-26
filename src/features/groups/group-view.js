import { convertCents, formatMoney, owedTotals, paidTotals, settlementPayments } from '../../shared/money.js';
import { createDebtPaymentForm } from '../debt-payments/debt-payment-form.js';
import { createExpenseForm } from '../expenses/expense-form.js';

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
        debtPaymentForm.render();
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
