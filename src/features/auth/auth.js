import { unwrap } from '../../shared/result.js';

function requireMatchingPasswords(password, confirmPassword) {
  if (password !== confirmPassword) throw new Error('PASSWORD_MISMATCH');
}

export function createAuth(backend) {
  return {
    async session() {
      const data = unwrap(await backend.auth.getSession());
      return data?.session ?? null;
    },
    async signIn(email, password) {
      unwrap(await backend.auth.signIn.email({ email, password }));
    },
    async signUp(name, email, password, confirmPassword, callbackURL) {
      requireMatchingPasswords(password, confirmPassword);
      unwrap(await backend.auth.signUp.email({ email, password, name, callbackURL }));
    },
    async changePassword(currentPassword, newPassword, confirmPassword) {
      requireMatchingPasswords(newPassword, confirmPassword);
      unwrap(await backend.auth.changePassword({ currentPassword, newPassword }));
    },
    async signOut() {
      unwrap(await backend.auth.signOut());
    },
  };
}
