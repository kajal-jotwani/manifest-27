// Who may ask Claude, and how often. Every question passes three counters, and each one stops a different abuse:
//
//   device    AI_PER_DEVICE  a day (3)    Fairness: one person, one browser. A cookie the server sets names the device.
//   network   AI_PER_NETWORK a day (10)   Clearing cookies or opening a private window does not start over. Higher than
//                                          the device limit, because a family or an office shares one address.
//   everyone  AI_PER_DAY     a day (200)  The cost ceiling: however many addresses someone has, one day can only cost
//                                          this many answers. The spend limit in the Claude Console is the last word.
//
// Days are UTC days. A question is only counted when every counter has room, so a turned-away question costs nothing
// and cannot use up anyone else's allowance.
//
// The counts live in Redis (Upstash, added to the Vercel project from its Marketplace), which every server instance
// shares. With no Redis connected at all, each instance counts on its own: still a limit, but a looser one, because
// Vercel starts fresh instances as it likes. With Redis connected but failing, nobody is counted, so nobody is let
// through: the browser's matcher answers until Redis is back. Otherwise breaking Redis would lift the daily ceiling.

const DAY = 86_400_000;
const number = (name, fallback) => {
  const n = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};
export const limits = () => ({ device: number('AI_PER_DEVICE', 3), network: number('AI_PER_NETWORK', 10), everyone: number('AI_PER_DAY', 200) });

/**
 * Where someone who has run out can ask the owner for more boards: AI_REQUEST_FORM_URL, a form the owner made (a
 * Google Form, say). Only an https address is passed on, so a typo cannot turn into a link to somewhere odd.
 */
export function requestForm() {
  try {
    const url = new URL(process.env.AI_REQUEST_FORM_URL ?? '');
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/* ---------- who is asking ---------- */

export const COOKIE = 'm27_device';
const DEVICE = /^[A-Za-z0-9_-]{16,64}$/;

/** The device named by the request's cookie, or a new one (and the cookie that names it) for a first question. */
export function device(request) {
  const sent = (request.headers.get('cookie') ?? '').split(';').map((c) => c.trim().split('=')).find(([k]) => k === COOKIE)?.[1];
  if (sent && DEVICE.test(sent)) return { id: sent, cookie: null };
  const id = crypto.randomUUID().replaceAll('-', '');
  const secure = (request.headers.get('x-forwarded-proto') ?? new URL(request.url).protocol.replace(':', '')) === 'https';
  // Only this function reads it: scripts on the page cannot, and other sites never send it.
  return { id, cookie: `${COOKIE}=${id}; Path=/api; Max-Age=31536000; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}` };
}

/**
 * The network a request comes from. Vercel puts the caller's real address first in x-forwarded-for, replacing what
 * the caller sent. An IPv6 address counts by its /64, the smallest block a home or phone is given, so nobody gets a
 * fresh allowance by stepping through the addresses inside it. (Someone holding many blocks still gets one allowance
 * per block: that is what the ceiling for everyone is for.)
 */
export function network(request) {
  const ip = (request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0] ?? '').trim().toLowerCase().replace(/^\[|\]$|%.*$/g, '');
  if (!ip) return 'unknown';
  // IPv4, including IPv4 written the IPv6 way (::ffff:1.2.3.4).
  if (ip.includes('.')) return ip.slice(ip.lastIndexOf(':') + 1);
  const [head = '', tail = ''] = ip.split('::'), h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
  const groups = ip.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h;
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

/* ---------- counting ---------- */

const today = (now) => new Date(now).toISOString().slice(0, 10);
const tomorrow = (now) => new Date(Math.floor(now / DAY) * DAY + DAY).toISOString();
const LAYERS = ['device', 'network', 'everyone'];
const keysFor = (who, now) => [`ai:${today(now)}:d:${who.device}`, `ai:${today(now)}:n:${who.network}`, `ai:${today(now)}:all`];

const redis = () => {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL, token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
};

// Checks every counter, then counts against all of them, in one step that nothing else can interleave with.
// Returns 0 and the device's new count, or the number of the first full counter (1 device, 2 network, 3 everyone).
const TAKE = `for i = 1, #KEYS do
  if tonumber(redis.call('GET', KEYS[i]) or '0') >= tonumber(ARGV[i]) then return {i, 0} end
end
for i = 1, #KEYS do
  redis.call('INCR', KEYS[i])
  redis.call('EXPIRE', KEYS[i], ARGV[#KEYS + 1])
end
return {0, tonumber(redis.call('GET', KEYS[1]))}`;
const GIVE_BACK = `for i = 1, #KEYS do
  if tonumber(redis.call('GET', KEYS[i]) or '0') > 0 then redis.call('DECR', KEYS[i]) end
end
return 1`;

async function command(store, args) {
  const res = await fetch(store.url, {
    method: 'POST', headers: { authorization: `Bearer ${store.token}`, 'content-type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(1500),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body || body.error) throw new Error(`redis ${res.status}`);
  return body.result;
}

/** Per instance, for when there is no Redis. Forgets yesterday as soon as a new day starts. */
const local = { day: '', counts: new Map() };
function localTake(keys, caps, now) {
  if (local.day !== today(now)) { local.day = today(now); local.counts.clear(); }
  const full = keys.findIndex((k, i) => (local.counts.get(k) ?? 0) >= caps[i]);
  if (full >= 0) return [full + 1, 0];
  for (const k of keys) local.counts.set(k, (local.counts.get(k) ?? 0) + 1);
  // A day's worth of devices and networks stays small, but a flood of new ones must not grow it without end.
  if (local.counts.size > 20_000) for (const k of [...local.counts.keys()].slice(0, 5_000)) if (!keys.includes(k)) local.counts.delete(k);
  return [0, local.counts.get(keys[0])];
}
function localGiveBack(keys) {
  for (const k of keys) { const n = local.counts.get(k) ?? 0; if (n > 0) local.counts.set(k, n - 1); }
}

/**
 * Counters this instance has already seen full, until they reset. A question that would only be turned away again
 * does not cost a Redis command, so nobody can run through the Redis plan's allowance by asking a full counter.
 */
const known = new Map();
const knownFull = (keys, now) => {
  for (const [i, k] of keys.entries()) {
    const until = known.get(k);
    if (until && until > now) return i + 1;
    if (until) known.delete(k);
  }
  return 0;
};

let warned = false;
const warnOnce = (why) => { if (!warned) { warned = true; console.error(`ai limits: ${why}`); } };

/**
 * Counts one question for this device and network, if every counter has room.
 * Resolves to `{ ok: true, left, giveBack }`, where `giveBack()` uncounts it again when the answer failed through no
 * fault of the asker; to `{ ok: false, layer, resetsAt }` when a counter is full; or to `{ ok: false, layer: null }`
 * when Redis is connected but cannot count right now.
 */
export async function take(who, now = Date.now()) {
  const caps = limits(), keys = keysFor(who, now), ttl = 2 * 86_400;
  const order = LAYERS.map((l) => caps[l]);
  const already = knownFull(keys, now);
  if (already) return { ok: false, layer: LAYERS[already - 1], resetsAt: tomorrow(now) };
  const store = redis();
  let result;
  if (store) {
    try {
      result = await command(store, ['EVAL', TAKE, keys.length, ...keys, ...order, ttl]);
    } catch (error) {
      warnOnce(`Redis failed (${error.message}); Claude is paused until it answers again`);
      return { ok: false, layer: null };
    }
  } else {
    if (process.env.VERCEL) warnOnce('no Redis connected; counting per server instance');
    result = localTake(keys, order, now);
  }
  const [full, used] = result.map(Number);
  if (full) {
    // Only the network and everyone counters are worth remembering: a device that is full is one cookie among many.
    if (full > 1) known.set(keys[full - 1], Date.parse(tomorrow(now)));
    if (known.size > 10_000) known.clear();
    return { ok: false, layer: LAYERS[full - 1], resetsAt: tomorrow(now) };
  }
  const giveBack = async () => {
    if (!store) return localGiveBack(keys);
    await command(store, ['EVAL', GIVE_BACK, keys.length, ...keys]).catch(() => undefined);
  };
  return { ok: true, left: Math.max(0, caps.device - used), resetsAt: tomorrow(now), giveBack };
}
