export function registerAuthForms({ elements, auth, navigate, showSession, clearSession, closeAccountMenu, run, notify, validateForm }) {
  function showPasswordMismatch(error, field) {
    if (error.message !== 'PASSWORD_MISMATCH') throw error;
    field.setAttribute('aria-invalid', 'true');
    field.focus();
    notify('passwordMismatch', 'error');
  }

  elements['login-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateForm(event.currentTarget)) return;
    run(async () => {
      const { email, password } = Object.fromEntries(new FormData(elements['login-form']));
      await auth().signIn(email, password);
      notify('signedIn', 'success');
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
        await auth().signUp(name.trim(), email, password, confirmPassword, callbackURL.href);
      } catch (error) {
        showPasswordMismatch(error, elements['confirm-password']);
        return;
      }
      elements['signup-form'].reset();
      notify('verifyEmail', 'info');
    }, 'signUpFailed');
  });

  elements['sign-out'].addEventListener('click', () => {
    closeAccountMenu();
    run(async () => {
      await auth().signOut();
      notify('signedOut', 'info');
      clearSession();
      navigate('/', true);
      await showSession();
    }, 'signOutFailed');
  });

  elements['password-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateForm(event.currentTarget)) return;
    run(async () => {
      const { currentPassword, newPassword, confirmPassword } = Object.fromEntries(new FormData(elements['password-form']));
      try {
        await auth().changePassword(currentPassword, newPassword, confirmPassword);
      } catch (error) {
        showPasswordMismatch(error, elements['confirm-new-password']);
        return;
      }
      elements['password-form'].reset();
      notify('passwordChanged', 'success');
    }, 'passwordChangeFailed');
  });
}
