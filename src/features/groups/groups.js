import { listAll } from '../../shared/data.js';
import { unwrap } from '../../shared/result.js';

export function createGroups(backend, invitationClient) {
  return {
    async list() {
      const groups = await listAll(() => backend.from('expense_groups')
        .select('id, name, currency, creator_id, created_at'), 'id');
      return groups.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
    },
    async create(name, currency) {
      return unwrap(await backend.from('expense_groups')
        .insert({ name: name.trim(), currency }).select('id').single());
    },
    async get(groupId) {
      const group = unwrap(await backend.from('expense_groups')
        .select('id, name, currency, creator_id').eq('id', groupId).maybeSingle());
      if (!group) throw new Error('GROUP_NOT_FOUND');
      return group;
    },
    async members(groupId) {
      const roster = await listAll(() => backend.from('group_roster')
        .select('user_id').eq('group_id', groupId), 'user_id');
      if (roster.length === 0) throw new Error('EMPTY_GROUP_ROSTER');
      const profiles = [];
      for (let offset = 0; offset < roster.length; offset += 100) {
        const ids = roster.slice(offset, offset + 100).map((member) => member.user_id);
        profiles.push(...unwrap(await backend.from('user_profiles')
          .select('user_id, display_name').in('user_id', ids)));
      }
      if (profiles.length !== roster.length) throw new Error('MISSING_GROUP_PROFILE');
      return profiles;
    },
    async invite(groupId) {
      return unwrap(await backend.from('group_invitations')
        .insert({ group_id: groupId }).select('id, expires_at').single());
    },
    async join(token) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) {
        throw new Error('INVITATION_INVALID');
      }
      const client = invitationClient(token);
      const invitation = unwrap(await client.from('group_invitations')
        .select('group_id').eq('id', token).maybeSingle());
      if (!invitation) throw new Error('INVITATION_INVALID');

      const result = await client.from('group_memberships')
        .insert({ group_id: invitation.group_id });
      if (result.error) {
        const existing = unwrap(await client.from('group_memberships')
          .select('group_id').eq('group_id', invitation.group_id).maybeSingle());
        if (!existing) throw result.error;
      }
      return invitation.group_id;
    },
  };
}
