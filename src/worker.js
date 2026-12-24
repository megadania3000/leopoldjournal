const json = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store' }
});
const id = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(value);
const types = ['litter','food','vet','pill','walk','trip','other'];
const date = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d(?:T[\d:.Z]+)?$/.test(value) && Number.isFinite(Date.parse(value));
const title = value => typeof value === 'string' && !!value.trim();
function valid(change) {
  const { key, value: v, rev } = change || {};
  if (typeof key !== 'string' || !/^\d{13}-[a-zA-Z0-9-]+$/.test(rev) ||
      Number(rev.slice(0,13)) > Date.now()+300000) return false;
  if (key === 'reset') return v === null;
  if (key === 'theme') return ['dark','light','system'].includes(v);
  if (key === 'style') return ['glass','minimal'].includes(v);
  const [kind, uid] = key.split(':');
  if (!id(uid) || key !== kind+':'+uid ||
      !['pets','weights','events','expenses','notes','reminders'].includes(kind)) return false;
  if (v === null) return true;
  if (v?.id !== uid) return false;
  if (kind === 'pets') return title(v.name) && ['cat','dog'].includes(v.species) &&
    date(v.birth) && date(v.adopted) && typeof v.breed === 'string' &&
    (!v.avatar || v.avatar === 'assets/leopold.png') &&
    [v.minWeight,v.maxWeight].every(n => n == null || Number.isFinite(n));
  if (v.series != null && (!id(v.series) || !Number.isSafeInteger(v.occurrence))) return false;
  if (!id(v.petId) || !date(v.date)) return false;
  if (kind === 'weights') return Number.isFinite(v.weight) && v.weight > 0;
  if (kind === 'events') return types.includes(v.type) && typeof v.note === 'string';
  if (kind === 'expenses') return Number.isFinite(v.amount) && v.amount > 0 &&
    v.currency === 'CZK' && ['food','litter','vet','other'].includes(v.category) && typeof v.note === 'string';
  if (!title(v.title)) return false;
  if (kind === 'notes') return typeof v.text === 'string';
  return typeof v.completed === 'boolean' && Number.isInteger(v.repeat) &&
    ['',...types].includes(v.eventType) && (!v.completedAt || date(v.completedAt)) &&
    [v.nextId,v.eventId].every(x => x == null || id(x));
}

const prefix = 'paws:';
async function read(kv, known) {
  const keys = [];
  let cursor;
  do {
    const page = await kv.list({ prefix, cursor });
    for (const { name, metadata } of page.keys) {
      if (!metadata || metadata.rev !== known[name.slice(prefix.length)]) keys.push(name);
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  const changes = [];
  for (let i=0; i<keys.length; i+=100) {
    const values = await kv.get(keys.slice(i,i+100), 'json');
    for (const value of values.values()) {
      if (!value) throw Error('Incomplete read');
      changes.push(value);
    }
  }
  return changes;
}
async function save(kv, change) {
  const name = prefix + change.key;
  const previous = await kv.get(name, 'json');
  if (previous && previous.rev >= change.rev) return previous;
  await kv.put(name, JSON.stringify(change), { metadata: { rev: change.rev } });
  const result = await kv.get(name, 'json');
  if (!result || result.rev < change.rev ||
      (result.rev === change.rev && JSON.stringify(result) !== JSON.stringify(change))) throw Error('Unconfirmed write');
  return result;
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/sync') return env.ASSETS.fetch(request);
    if (request.method !== 'POST') return json({},405);
    if (request.headers.get('Origin') !== url.origin) return json({},403);
    if (!env.PAWS_KV) return json({error:'KV'},503);
    const body = await request.json().catch(() => null);
    if (!body || !Array.isArray(body.changes) || body.changes.length > 50 ||
        !body.changes.every(valid) || !body.known || typeof body.known !== 'object') return json({},400);
    try {
      const confirmed = await Promise.all(body.changes.map(c => save(env.PAWS_KV,c)));
      const remote = await read(env.PAWS_KV,body.known);
      // A reset may originate from a device with an incomplete cache.
      const reset = confirmed.find(x => x.key === 'reset');
      if (reset) {
        const stale = remote.filter(x => x.value && x.key.includes(':') && x.rev < reset.rev);
        for (let i=0; i<stale.length; i+=20) {
          await Promise.all(stale.slice(i,i+20).map(x => save(env.PAWS_KV,
            {key:x.key,rev:reset.rev,value:null})));
        }
        for (const x of stale) { x.rev = reset.rev; x.value = null; }
      }
      return json({ confirmed, remote });
    } catch {
      return json({error:'retry'},503);
    }
  }
};
