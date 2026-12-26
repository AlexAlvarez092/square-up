import { profileInitial, readAvatar } from './profiles.js';

export function createProfileView({ elements, auth, profiles, session, run, notify, showError, validateForm }) {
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

  function showProfile(profile) {
    elements['profile-name'].value = profile.display_name;
    elements['profile-avatar'].hidden = !profile.avatar;
    if (profile.avatar) elements['profile-avatar'].src = profile.avatar;
    else elements['profile-avatar'].removeAttribute('src');
    showAccount(session().user, profile);
  }

  elements['profile-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateForm(event.currentTarget)) return;
    run(async () => {
      const currentSession = await auth().session();
      if (!currentSession) throw new Error('No active session');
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
      showProfile(await profiles().update(currentSession.user.id, elements['profile-name'].value, avatar));
      elements.avatar.value = '';
      notify('profileSaved', 'success');
    }, 'profileFailed');
  });

  return { showAccount, showProfile };
}
