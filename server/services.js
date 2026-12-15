// What the studio asks the outside world, all of it free and read-only: the ElevenLabs character quota
// (/v1/user/subscription), the account's voices (/v1/voices), and a "test connection" for each key
// (ElevenLabs: the subscription; Claude: GET /v1/models, which lists models and spends no tokens).
// Keys stay on the server: the browser only ever sees yes/no and the numbers. Every call has a safe fallback,
// and tests swap `fetch` (setFetch) so nothing here ever reaches the network during `npm test`.
let FETCH = (...a) => globalThis.fetch(...a);
const setFetch = (fn) => { FETCH = fn; cache.clear(); };
const cache = new Map();
const TTL = 5 * 60 * 1000;

const keys = () => ({ anthropic: !!process.env.ANTHROPIC_API_KEY, elevenlabs: !!process.env.ELEVENLABS_API_KEY });
const ELEVEN = 'https://api.elevenlabs.io';

async function getJSON(url, headers, timeout = 8000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeout);
  try {
    const r = await FETCH(url, { headers, signal: ac.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.detail && (j.detail.message || j.detail.status)) || (j.error && j.error.message) || `HTTP ${r.status}`);
    return j;
  } finally { clearTimeout(t); }
}
async function cached(key, fn, fresh) {
  const c = cache.get(key);
  if (!fresh && c && Date.now() - c.at < TTL) return c.value;
  const value = await fn();
  cache.set(key, { at: Date.now(), value });
  return value;
}

// { available, used, limit, left, resetAt, tier } or { available: false, reason }
async function quota({ fresh = false } = {}) {
  if (!keys().elevenlabs) return { available: false, reason: 'no ElevenLabs key in .env' };
  try {
    return await cached('quota', async () => {
      const j = await getJSON(`${ELEVEN}/v1/user/subscription`, { 'xi-api-key': process.env.ELEVENLABS_API_KEY });
      const used = +j.character_count || 0, limit = +j.character_limit || 0;
      return { available: true, used, limit, left: Math.max(0, limit - used), resetAt: j.next_character_count_reset_unix ? j.next_character_count_reset_unix * 1000 : null, tier: j.tier || null };
    }, fresh);
  } catch (e) { return { available: false, reason: e.name === 'AbortError' ? 'ElevenLabs did not answer in time' : e.message }; }
}

// the account's voices; without a key (or on an error) just the default narrator
const FALLBACK_VOICES = [{ id: 'UtGFWdNXV0N2DR9uhOQX', name: 'Elliot (Young British Narrator)', category: 'default' }];
async function voices() {
  if (!keys().elevenlabs) return { available: false, voices: FALLBACK_VOICES, reason: 'no ElevenLabs key in .env' };
  try {
    const list = await cached('voices', async () => {
      const j = await getJSON(`${ELEVEN}/v1/voices`, { 'xi-api-key': process.env.ELEVENLABS_API_KEY });
      return (j.voices || []).map((v) => ({ id: v.voice_id, name: v.name, category: v.category || '' }));
    });
    return { available: true, voices: list.length ? list : FALLBACK_VOICES };
  } catch (e) { return { available: false, voices: FALLBACK_VOICES, reason: e.message }; }
}

// { ok, service, detail } — never throws
async function test(service) {
  const t0 = Date.now();
  try {
    if (service === 'elevenlabs') {
      if (!keys().elevenlabs) return { ok: false, service, detail: 'no ElevenLabs key in .env' };
      const q = await quota({ fresh: true });
      if (!q.available) return { ok: false, service, detail: q.reason };
      return { ok: true, service, detail: `connected · ${q.left.toLocaleString('en')} of ${q.limit.toLocaleString('en')} characters left`, ms: Date.now() - t0 };
    }
    if (service === 'claude') {
      if (!keys().anthropic) return { ok: false, service, detail: 'no Anthropic key in .env' };
      const j = await getJSON('https://api.anthropic.com/v1/models?limit=5', { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' });
      return { ok: true, service, detail: `connected · ${(j.data || []).length} models visible (no tokens spent)`, ms: Date.now() - t0 };
    }
    return { ok: false, service, detail: 'unknown service' };
  } catch (e) { return { ok: false, service, detail: e.name === 'AbortError' ? 'no answer in time' : e.message }; }
}

module.exports = { quota, voices, test, keys, setFetch, FALLBACK_VOICES };
