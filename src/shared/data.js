import { unwrap } from './result.js';

export async function listAll(query, key) {
  const rows = [];
  let last;
  while (true) {
    let pageQuery = query().order(key).limit(500);
    if (last !== undefined) pageQuery = pageQuery.gt(key, last);
    const page = unwrap(await pageQuery);
    rows.push(...page);
    if (page.length < 500) return rows;
    const next = page.at(-1)[key];
    if (next === undefined || next === last) throw new Error('INVALID_PAGINATION');
    last = next;
  }
}

export async function listGroupRows(backend, table, fields, groupId) {
  const rows = await listAll(() => backend.from(table).select(fields).eq('group_id', groupId), 'id');
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
}
