// `node pipeline/cli.js doctor`: a free pre-flight before a paid run. It reads and reports; it never spends a
// credit, never prints a secret (only "set, 51 chars, sk_…") and never deletes or edits a file.
//   keys      ANTHROPIC_API_KEY / ELEVENLABS_API_KEY (env first, then .env): present, shaped right, and, unless
//             --offline, a free status read (ElevenLabs GET /v1/user: needs the user_read permission;
//             Anthropic GET /v1/models: lists models, no tokens)
//   tts       how the voice stage will get its take: the ElevenLabs API, or the connector route
//             (record with the ElevenLabs connector, then run --from voice --audio <mp3> --words <json>)
//   episodes  files under episodes/ that git sees as changed or new (a test or a run left something behind?)
//   temp keys key-looking files in the usual scratch places (warn only: you decide what to delete)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const SHAPE = {
  ANTHROPIC_API_KEY: { re: /^sk-ant-[A-Za-z0-9_-]{20,}$/, prefix: 'sk-ant-', looks: 'sk-ant-…' },
  ELEVENLABS_API_KEY: { re: /^(sk_)?[A-Za-z0-9]{32,}$/, prefix: 'sk_', looks: 'sk_… (or 32+ letters and digits)' },
};

function readDotEnv(root) {
  const out = {}, f = path.join(root, '.env');
  if (!fs.existsSync(f)) return out;
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}
// "set (env), 51 chars, starts sk_" — the only thing ever said about a key
const describe = (name, v, from) => `${name}: set (${from}), ${v.length} chars${SHAPE[name] && v.startsWith(SHAPE[name].prefix) ? `, starts ${SHAPE[name].prefix}` : ''}`;

async function getStatus(fetchFn, url, headers) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
  try {
    const r = await fetchFn(url, { headers, signal: ac.signal });
    const j = await r.json().catch(() => ({}));
    const d = j.detail || {}, code = (typeof d === 'object' && (d.status || d.code)) || (j.error && j.error.type) || '';
    return { ok: r.ok, status: r.status, code: String(code), message: (typeof d === 'object' && d.message) || (j.error && j.error.message) || '' };
  } catch (e) { return { ok: false, status: 0, code: e.name === 'AbortError' ? 'timeout' : 'network', message: e.message }; }
  finally { clearTimeout(t); }
}

// key-looking files in scratch places: names only, never their contents
const KEYISH = /(^\.?[\w-]*\.env$)|(^\.env)|key|secret|token|credential/i;
function tempKeys(dirs, depth = 3) {
  const found = [];
  const walk = (d, n) => {
    let list = []; try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of list) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (n > 0 && !['node_modules', '.git', 'main-wt'].includes(e.name)) walk(p, n - 1); continue; }
      if (!e.isFile() || !KEYISH.test(e.name) || /\.(png|jpe?g|mp[34]|wav|example|sample|template)$/i.test(e.name)) continue;
      let mode = null; try { mode = (fs.statSync(p).mode & 0o777).toString(8); } catch (e2) { /* gone */ }
      found.push({ file: p, mode });
    }
  };
  for (const d of dirs) walk(d, depth);
  return found;
}
function scratchDirs() {
  const tmp = os.tmpdir(), out = [];
  try { for (const a of fs.readdirSync(tmp)) if (/^claude-/.test(a)) { const s = path.join(tmp, a, 's'); try { for (const b of fs.readdirSync(s)) out.push(path.join(s, b, 'scratchpad')); } catch (e) { /* none */ } } } catch (e) { /* none */ }
  return out;
}

// git's view of episodes/: anything modified or new
function episodeChanges(root) {
  const r = spawnSync('git', ['status', '--porcelain', '--untracked-files=all', '--', 'episodes'], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) return null;
  return r.stdout.split('\n').filter(Boolean);
}

async function run({ root = ROOT, env = process.env, offline = false, fetchFn = (...a) => globalThis.fetch(...a), scratch = scratchDirs(), git = true } = {}) {
  const out = [], add = (level, area, msg) => out.push({ level, area, msg });
  const dot = readDotEnv(root);
  const val = (k, alt) => { for (const n of [k, alt].filter(Boolean)) { if (env[n]) return [env[n], 'env']; if (dot[n]) return [dot[n], '.env']; } return [null, null]; };

  // ── keys ──
  const [ak, akFrom] = val('ANTHROPIC_API_KEY');
  if (!ak) add('warn', 'keys', 'ANTHROPIC_API_KEY: not set (write/plan/ideate need it; every other stage is free)');
  else if (/\s/.test(ak)) add('fail', 'keys', `${describe('ANTHROPIC_API_KEY', ak, akFrom)}: contains whitespace (a stray space or line break in .env?)`);
  else if (!SHAPE.ANTHROPIC_API_KEY.re.test(ak)) add('fail', 'keys', `${describe('ANTHROPIC_API_KEY', ak, akFrom)}: does not look like ${SHAPE.ANTHROPIC_API_KEY.looks}`);
  else if (offline) add('ok', 'keys', `${describe('ANTHROPIC_API_KEY', ak, akFrom)} (not tested: --offline)`);
  else {
    const s = await getStatus(fetchFn, 'https://api.anthropic.com/v1/models?limit=1', { 'x-api-key': ak, 'anthropic-version': '2023-06-01' });
    add(s.ok ? 'ok' : 'fail', 'keys', `${describe('ANTHROPIC_API_KEY', ak, akFrom)}: ${s.ok ? 'accepted (free model list, no tokens)' : `refused: HTTP ${s.status} ${s.code} ${s.message}`.trim()}`);
  }
  const [ek, ekFrom] = val('ELEVENLABS_API_KEY', 'XI_API_KEY');
  let tts = 'connector';
  if (!ek) add('warn', 'keys', 'ELEVENLABS_API_KEY: not set');
  else if (/\s/.test(ek)) add('fail', 'keys', `${describe('ELEVENLABS_API_KEY', ek, ekFrom)}: contains whitespace (a stray space or line break in .env?)`);
  else if (!SHAPE.ELEVENLABS_API_KEY.re.test(ek)) add('fail', 'keys', `${describe('ELEVENLABS_API_KEY', ek, ekFrom)}: does not look like ${SHAPE.ELEVENLABS_API_KEY.looks}`);
  else if (offline) { add('ok', 'keys', `${describe('ELEVENLABS_API_KEY', ek, ekFrom)} (not tested: --offline)`); tts = 'api?'; }
  else {
    const s = await getStatus(fetchFn, 'https://api.elevenlabs.io/v1/user', { 'xi-api-key': ek });
    if (s.ok) { add('ok', 'keys', `${describe('ELEVENLABS_API_KEY', ek, ekFrom)}: accepted (free status read)`); tts = 'api'; }
    else if (/missing_permission/i.test(s.code + s.message)) { add('warn', 'keys', `${describe('ELEVENLABS_API_KEY', ek, ekFrom)}: valid, but without the user_read permission: the studio cannot read your quota (give the key "User: read" in ElevenLabs, or ignore if you only need text-to-speech)`); tts = 'api'; }
    else add('fail', 'keys', `${describe('ELEVENLABS_API_KEY', ek, ekFrom)}: refused: HTTP ${s.status} ${s.code}${/invalid/i.test(s.code + s.message) ? ' (invalid API key: copy it again from ElevenLabs → API keys)' : ''}`.trim());
  }

  // ── tts mode ──
  if (tts === 'api') add('ok', 'tts', 'voice stage: ElevenLabs API (paid: only with your OK)');
  else if (tts === 'api?') add('ok', 'tts', 'voice stage: ElevenLabs API, if the key works (run doctor without --offline to test it)');
  else add('warn', 'tts', 'voice stage: connector route: record the take with the ElevenLabs connector, then `node pipeline/cli.js run <slug> --from voice --to voice --audio take.mp3 --words words.json`');

  // ── episodes/ ──
  const ch = git ? episodeChanges(root) : [];
  if (ch == null) add('warn', 'episodes', 'not a git checkout: cannot tell what changed under episodes/');
  else if (!ch.length) add('ok', 'episodes', 'episodes/: no uncommitted changes');
  else add('warn', 'episodes', `episodes/: ${ch.length} uncommitted change(s) (a test or a run left something behind?):\n      ${ch.slice(0, 12).join('\n      ')}${ch.length > 12 ? `\n      … and ${ch.length - 12} more` : ''}`);

  // ── temp key files ──
  const tk = tempKeys(scratch);
  if (!tk.length) add('ok', 'temp keys', 'no key-looking files in scratch folders');
  for (const f of tk) add('warn', 'temp keys', `${f.file} (mode ${f.mode}${f.mode && f.mode !== '600' ? ': readable by others' : ''}): a key file in a scratch folder: delete it yourself when the session is over (doctor never deletes)`);
  return out;
}

const ICON = { ok: '✓', warn: '⚠', fail: '✗' };
const format = (list) => list.map((x) => `${ICON[x.level]} [${x.area}] ${x.msg}`).join('\n');

module.exports = { run, format, tempKeys, readDotEnv, SHAPE };
