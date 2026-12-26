import { unwrap } from '../../shared/result.js';

export function profileInitial(profile, user) {
  const name = profile?.display_name?.trim() || user.name?.trim() || user.email?.trim();
  if (!name) throw new Error('User has no name or email');
  return Array.from(name)[0].toLocaleUpperCase();
}

export function createProfiles(backend) {
  return {
    async getOrCreate(user) {
      const profile = unwrap(await backend.from('user_profiles')
        .select('display_name, avatar').eq('user_id', user.id).maybeSingle());
      if (profile) return profile;
      if (!user.name?.trim()) throw new Error('User has no name');
      return unwrap(await backend.from('user_profiles')
        .insert({ display_name: user.name.trim() }).select('display_name, avatar').single());
    },
    async update(userId, displayName, avatar) {
      const changes = { display_name: displayName.trim() };
      if (!changes.display_name) throw new Error('Name is empty');
      if (avatar !== undefined) changes.avatar = avatar;
      return unwrap(await backend.from('user_profiles')
        .update(changes).eq('user_id', userId).select('display_name, avatar').single());
    },
  };
}

export function readAvatar(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('AVATAR_TYPE');
  }
  if (file.size > 1000000) throw new Error('AVATAR_SIZE');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result));
    reader.addEventListener('error', () => reject(reader.error));
    reader.readAsDataURL(file);
  });
}
