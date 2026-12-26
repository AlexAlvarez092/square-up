import { createClient } from '@aws-amplifygen3/backend-client-js';
import { createAuth } from './auth.js';
import { createDebtPayments } from './debt-payments.js';
import { createExpenses } from './expenses.js';
import { createGroups } from './groups.js';
import { createGroupView } from './group-view.js';
import { messagesFor, preferredLanguage } from './messages.js';
import { createNotifications } from './notifications.js';
import { createProfiles, profileInitial, readAvatar } from './profiles.js';
import './style.css';

const elements = Object.fromEntries(
  ['notifications', 'signed-out', 'signed-in', 'login-page', 'signup-page',
    'login-heading', 'signup-heading', 'login-form', 'signup-form',
    'login-email-label', 'login-password-label', 'signup-email-label', 'signup-password-label',
    'signup-password', 'confirm-password', 'confirm-password-label',
    'to-sign-in', 'to-sign-up', 'sign-in', 'sign-up', 'sign-out', 'retry',
    'groups-heading', 'groups-list', 'new-group', 'group-create-page', 'group-create-heading',
    'group-page', 'expense-page', 'debt-payment-page', 'group-form', 'group-name-label',
    'currency-label', 'currency', 'create-group', 'registration-name',
    'copy-invitation', 'paid-totals-heading', 'debts-heading', 'expenses-heading', 'new-expense',
    'new-debt-payment', 'debt-payment-heading', 'debt-payment-history-heading',
    'debt-payment-from-label', 'debt-payment-to-label', 'debt-payment-amount-label',
    'debt-payment-currency-label', 'debt-payment-currency', 'save-debt-payment',
    'expense-description-label', 'expense-amount-label', 'expense-currency-label',
    'expense-currency', 'payers-label', 'participants-label', 'split-mode-label',
    'split-equal', 'split-custom', 'save-expense',
    'registration-name-label', 'profile-heading', 'profile-form', 'profile-avatar',
    'profile-name-label', 'profile-name', 'avatar-label', 'avatar', 'save-profile',
    'password-page', 'password-heading', 'password-form', 'current-password-label',
    'new-password-label', 'confirm-new-password', 'confirm-new-password-label',
    'change-password-link', 'change-password',
    'navigation', 'account', 'account-trigger', 'account-avatar', 'account-initial',
    'account-menu', 'profile-link', 'language-label', 'language',
    'home-page', 'profile-page']
    .map((id) => [id, document.getElementById(id)]),
);

const labels = {
  'profile-link': 'profile',
  'language-label': 'language',
  'registration-name-label': 'registrationName',
  'login-heading': 'signIn',
  'signup-heading': 'signUp',
  'login-email-label': 'email',
  'signup-email-label': 'email',
  'login-password-label': 'password',
  'signup-password-label': 'password',
  'confirm-password-label': 'confirmPassword',
  'to-sign-in': 'goToSignIn',
  'to-sign-up': 'goToSignUp',
  'sign-in': 'signIn',
  'sign-up': 'signUp',
  'sign-out': 'signOut',
  retry: 'retry',
  'groups-heading': 'groups',
  'new-group': 'createGroup',
  'group-create-heading': 'createGroup',
  'group-name-label': 'groupName',
  'currency-label': 'currency',
  'create-group': 'createGroup',
  'copy-invitation': 'invite',
  'paid-totals-heading': 'paidTotals',
  'debts-heading': 'debts',
  'new-debt-payment': 'addDebtPayment',
  'debt-payment-heading': 'addDebtPayment',
  'debt-payment-history-heading': 'debtPaymentHistory',
  'debt-payment-from-label': 'paymentFrom',
  'debt-payment-to-label': 'paymentTo',
  'debt-payment-amount-label': 'amount',
  'debt-payment-currency-label': 'currency',
  'save-debt-payment': 'saveDebtPayment',
  'expenses-heading': 'expenses',
  'new-expense': 'addExpense',
  'expense-description-label': 'description',
  'expense-amount-label': 'amount',
  'expense-currency-label': 'currency',
  'payers-label': 'payers',
  'participants-label': 'participants',
  'split-mode-label': 'splitMode',
  'split-equal': 'splitEqual',
  'split-custom': 'splitCustom',
  'save-expense': 'saveExpense',
  'profile-heading': 'profile',
  'profile-name-label': 'profileName',
  'avatar-label': 'avatar',
  'save-profile': 'saveProfile',
  'current-password-label': 'currentPassword',
  'new-password-label': 'newPassword',
  'confirm-new-password-label': 'confirmPassword',
  'password-heading': 'changePassword',
  'change-password-link': 'changePassword',
  'change-password': 'changePassword',
};

let storedLanguage;
let languageStorageError;
try {
  storedLanguage = localStorage.getItem('squareup.language');
} catch (error) {
  console.error('Could not read the language preference', error);
  languageStorageError = error;
}
let language = preferredLanguage(storedLanguage, navigator.languages);
let text = messagesFor(language);
let refreshClients = () => {};
let refreshGroupLanguage = () => {};
let changeGroupRoute = () => {};
const notifications = createNotifications(elements.notifications, () => text);

function applyLanguage() {
  document.documentElement.lang = language;
  elements.language.value = language;
  elements.navigation.setAttribute('aria-label', text.navigation);
  elements['account-trigger'].setAttribute('aria-label', text.accountMenu);
  for (const [id, key] of Object.entries(labels)) {
    elements[id].textContent = text[key];
  }
  elements.currency.options[0].textContent = text.selectCurrency;
  for (const element of document.querySelectorAll('[data-message]')) {
    element.textContent = text[element.dataset.message];
  }
  notifications.refresh();
  refreshGroupLanguage();
}

elements.currency.add(new Option(text.selectCurrency, ''));
for (const currency of Intl.supportedValuesOf('currency')) {
  elements.currency.add(new Option(currency, currency));
  elements['expense-currency'].add(new Option(currency, currency));
  elements['debt-payment-currency'].add(new Option(currency, currency));
}
applyLanguage();
if (languageStorageError) notifications.show('languageSaveFailed', 'error');

function closeAccountMenu() {
  elements['account-menu'].hidden = true;
  elements['account-trigger'].setAttribute('aria-expanded', 'false');
}

elements['account-trigger'].addEventListener('click', () => {
  const opening = elements['account-menu'].hidden;
  elements['account-menu'].hidden = !opening;
  elements['account-trigger'].setAttribute('aria-expanded', String(opening));
});
document.addEventListener('click', (event) => {
  if (!elements.account.contains(event.target)) closeAccountMenu();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !elements['account-menu'].hidden) {
    closeAccountMenu();
    elements['account-trigger'].focus();
  }
});
elements.account.addEventListener('focusout', (event) => {
  if (!elements.account.contains(event.relatedTarget)) closeAccountMenu();
});

function showPage() {
  closeAccountMenu();
  const isProfile = window.location.pathname === '/profile';
  const isPassword = window.location.pathname === '/profile/password';
  const isSignup = window.location.pathname === '/signup';
  const isGroupCreate = window.location.pathname === '/groups/new';
  const match = /^\/groups\/([0-9a-f-]{36})(?:\/expenses\/(new|([0-9a-f-]{36})\/edit))?$/i
    .exec(window.location.pathname);
  const paymentMatch = /^\/groups\/([0-9a-f-]{36})\/payments\/new$/i.exec(window.location.pathname);
  const groupRoute = paymentMatch ? { groupId: paymentMatch[1], kind: 'payment' }
    : match ? { groupId: match[1], kind: match[2] ? 'expense' : 'group', expenseId: match[3] } : null;
  elements['login-page'].hidden = isSignup;
  elements['signup-page'].hidden = !isSignup;
  elements['profile-page'].hidden = !isProfile;
  if (!isPassword && !elements['password-page'].hidden) elements['password-form'].reset();
  elements['password-page'].hidden = !isPassword;
  elements['home-page'].hidden = isProfile || isPassword || isGroupCreate || Boolean(groupRoute);
  elements['group-create-page'].hidden = !isGroupCreate;
  elements['group-page'].hidden = groupRoute?.kind !== 'group';
  elements['expense-page'].hidden = groupRoute?.kind !== 'expense';
  elements['debt-payment-page'].hidden = groupRoute?.kind !== 'payment';
  for (const id of ['to-sign-in', 'to-sign-up']) {
    const link = elements[id];
    link.search = window.location.search;
  }
  if (isProfile) elements['profile-link'].setAttribute('aria-current', 'page');
  else elements['profile-link'].removeAttribute('aria-current');
  changeGroupRoute(groupRoute);
}

function navigate(path, replace = false) {
  const url = new URL(window.location.href);
  url.pathname = path;
  url.hash = '';
  window.history[replace ? 'replaceState' : 'pushState'](null, '', url);
  showPage();
}

for (const link of document.querySelectorAll('.brand, #profile-link, #change-password-link, #to-sign-in, #to-sign-up')) {
  link.addEventListener('click', (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(link.pathname);
  });
}
window.addEventListener('popstate', showPage);
showPage();

elements.language.addEventListener('change', () => {
  try {
    localStorage.setItem('squareup.language', elements.language.value);
  } catch (error) {
    console.error('Could not save the language preference', error);
    applyLanguage();
    notifications.show('languageSaveFailed', 'error');
    return;
  }
  language = elements.language.value;
  text = messagesFor(language);
  refreshClients();
  applyLanguage();
});

const url = import.meta.env.AMPLIFY_BACKEND_URL;
const key = import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;

if (!url || !key) {
  notifications.show('missingConfig', 'error');
} else {
  let auth;
  let profiles;
  let groups;
  let expenses;
  let debtPayments;
  let currentSession;
  refreshClients = () => {
    const backend = createClient(url, key, { auth: { locale: language } });
    auth = createAuth(backend);
    profiles = createProfiles(backend);
    groups = createGroups(backend, (token) => createClient(url, key, {
      global: { headers: { 'x-squareup-invitation': token } },
      webTokenProvider: async () => {
        const session = await auth.session();
        if (!session?.access_token) throw new Error('No active session');
        return session.access_token;
      },
    }));
    expenses = createExpenses(backend);
    debtPayments = createDebtPayments(backend);
  };
  refreshClients();
  const buttons = document.querySelectorAll('button');

  function setBusy(busy) {
    for (const button of buttons) button.disabled = busy;
    elements.language.disabled = busy;
  }

  function showError(key, error) {
    console.error(text[key], error?.code ?? error);
    notifications.show(key, 'error');
  }

  function validateForm(form) {
    for (const field of form.querySelectorAll('input, select')) {
      let key;
      if (field.validity.valueMissing || (field.required && field.type === 'text' && !field.value.trim())) {
        key = 'requiredField';
      } else if (field.validity.typeMismatch) {
        key = 'invalidEmail';
      } else if (field.validity.tooShort || (field.minLength > 0 && field.value && field.value.length < field.minLength)) {
        key = 'passwordTooShort';
      } else if (!field.validity.valid) {
        key = 'invalidField';
      }
      if (key) {
        field.setAttribute('aria-invalid', 'true');
        field.focus();
        notifications.show(key, 'error', { min: field.minLength });
        return false;
      }
    }
    return true;
  }

  function showPasswordMismatch(error, field) {
    if (error.message !== 'PASSWORD_MISMATCH') throw error;
    field.setAttribute('aria-invalid', 'true');
    field.focus();
    notifications.show('passwordMismatch', 'error');
  }

  for (const form of document.querySelectorAll('form')) {
    for (const event of ['input', 'change']) {
      form.addEventListener(event, ({ target }) => target.removeAttribute('aria-invalid'));
    }
  }

  function showProfile(profile) {
    elements['profile-name'].value = profile.display_name;
    elements['profile-avatar'].hidden = !profile.avatar;
    if (profile.avatar) elements['profile-avatar'].src = profile.avatar;
    else elements['profile-avatar'].removeAttribute('src');
    showAccount(currentSession.user, profile);
  }

  function showAccount(user, profile) {
    const avatar = profile?.avatar;
    elements['account-avatar'].hidden = !avatar;
    elements['account-initial'].hidden = Boolean(avatar);
    if (avatar) {
      elements['account-avatar'].src = avatar;
      elements['account-initial'].textContent = '';
    } else {
      elements['account-avatar'].removeAttribute('src');
      elements['account-initial'].textContent = profileInitial(profile, user);
    }
  }

  async function showGroups() {
    const data = await groups.list();
    elements['groups-list'].replaceChildren();
    if (data.length === 0) {
      const item = document.createElement('li');
      item.dataset.message = 'noGroups';
      item.textContent = text.noGroups;
      elements['groups-list'].append(item);
      return;
    }

    for (const group of data) {
      const item = document.createElement('li');
      const title = document.createElement('a');
      title.href = `/groups/${group.id}`;
      title.textContent = `${group.name} (${group.currency})`;
      title.addEventListener('click', (event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        navigate(title.pathname);
      });
      item.append(title);
      elements['groups-list'].append(item);
    }
  }

  async function showSession() {
    elements.retry.hidden = true;
    try {
      const session = await auth.session();
      currentSession = session;
      elements['signed-out'].hidden = Boolean(session);
      elements['signed-in'].hidden = !session;
      if (session) {
        showAccount(session.user);
        elements.account.hidden = false;
        if (['/login', '/signup'].includes(window.location.pathname)) navigate('/', true);
        try {
          showProfile(await profiles.getOrCreate(session.user));
        } catch (error) {
          showError('profileFailed', error);
        }
        const currentUrl = new URL(window.location.href);
        const token = currentUrl.searchParams.get('invite');
        if (token) {
          try {
            await groups.join(token);
            currentUrl.searchParams.delete('invite');
            window.history.replaceState(null, '', currentUrl);
            notifications.show('joined', 'success');
          } catch (error) {
            showError('invitationInvalid', error);
          }
        }
        try {
          await showGroups();
        } catch (error) {
          showError('groupsFailed', error);
        }
        showPage();
      } else {
        closeAccountMenu();
        elements.account.hidden = true;
        elements['account-avatar'].removeAttribute('src');
        elements['account-avatar'].hidden = true;
        elements['account-initial'].textContent = '';
        elements['groups-list'].replaceChildren();
        elements['profile-form'].reset();
        elements['password-form'].reset();
        elements['profile-avatar'].removeAttribute('src');
        elements['profile-avatar'].hidden = true;
      }
    } catch (error) {
      showError('sessionFailed', error);
      elements.retry.hidden = false;
    }
  }

  async function run(action, failureKey) {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      showError(failureKey, error);
    } finally {
      setBusy(false);
    }
  }

  const groupView = createGroupView({
    groups: () => groups,
    expenses: () => expenses,
    debtPayments: () => debtPayments,
    session: () => currentSession,
    language: () => language,
    text: () => text,
    navigate,
    run,
    notify: (key, type) => notifications.show(key, type),
    showError,
    validateForm,
  });
  changeGroupRoute = (route) => {
    groupView.clear();
    if (route && currentSession) {
      elements['group-page'].hidden = true;
      elements['expense-page'].hidden = true;
      elements['debt-payment-page'].hidden = true;
      void groupView.load(route);
    }
  };
  refreshGroupLanguage = () => groupView.refreshLanguage();

  elements['login-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateForm(event.currentTarget)) return;
    run(async () => {
      const { email, password } = Object.fromEntries(new FormData(elements['login-form']));
      await auth.signIn(email, password);
      notifications.show('signedIn', 'success');
      elements['login-form'].reset();
      await showSession();
    }, 'signInFailed');
  });

  elements['signup-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateForm(event.currentTarget)) return;
    run(async () => {
      const { name, email, password, confirmPassword } = Object.fromEntries(new FormData(elements['signup-form']));
      if (!name.trim()) throw new Error('Name is empty');
      const callbackURL = new URL('/', window.location.origin);
      const invitation = new URL(window.location.href).searchParams.get('invite');
      if (invitation) callbackURL.searchParams.set('invite', invitation);
      try {
        await auth.signUp(name.trim(), email, password, confirmPassword, callbackURL.href);
      } catch (error) {
        showPasswordMismatch(error, elements['confirm-password']);
        return;
      }
      elements['signup-form'].reset();
      notifications.show('verifyEmail', 'info');
    }, 'signUpFailed');
  });

  elements['sign-out'].addEventListener('click', () => {
    closeAccountMenu();
    run(async () => {
      await auth.signOut();
      notifications.show('signedOut', 'info');
      currentSession = null;
      navigate('/', true);
      await showSession();
    }, 'signOutFailed');
  });

  elements['profile-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateForm(event.currentTarget)) return;
    run(async () => {
      const session = await auth.session();
      if (!session) throw new Error('No active session');
      const file = elements.avatar.files[0];
      let avatar;
      try {
        avatar = file ? await readAvatar(file) : undefined;
      } catch (error) {
        if (error.message === 'AVATAR_TYPE') {
          showError('avatarType', error);
          return;
        }
        if (error.message === 'AVATAR_SIZE') {
          showError('avatarSize', error);
          return;
        }
        throw error;
      }
      showProfile(await profiles.update(session.user.id, elements['profile-name'].value, avatar));
      elements.avatar.value = '';
      notifications.show('profileSaved', 'success');
    }, 'profileFailed');
  });

  elements['password-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateForm(event.currentTarget)) return;
    run(async () => {
      const { currentPassword, newPassword, confirmPassword } = Object.fromEntries(new FormData(elements['password-form']));
      try {
        await auth.changePassword(currentPassword, newPassword, confirmPassword);
      } catch (error) {
        showPasswordMismatch(error, elements['confirm-new-password']);
        return;
      }
      elements['password-form'].reset();
      notifications.show('passwordChanged', 'success');
    }, 'passwordChangeFailed');
  });

  elements['new-group'].addEventListener('click', () => navigate('/groups/new'));

  elements['group-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateForm(event.currentTarget)) return;
    run(async () => {
      const { name, currency } = Object.fromEntries(new FormData(elements['group-form']));
      if (!name.trim()) throw new Error('Group name is empty');
      const created = await groups.create(name, currency);
      elements['group-form'].reset();
      notifications.show('groupCreated', 'success');
      navigate(`/groups/${created.id}`);
      try {
        await showGroups();
      } catch (error) {
        showError('groupsFailed', error);
      }
    }, 'groupCreateFailed');
  });

  elements.retry.addEventListener('click', () => run(showSession, 'sessionFailed'));
  run(showSession, 'sessionFailed');
}

