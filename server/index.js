#!/usr/bin/env node
// Animate Studio: the local web app. Serves the UI (studio-app/dist), a small JSON API over the episode
// folders, the episode files themselves (for the live preview, audio and the finished film), and a
// server-sent event stream with job progress. Listens on 127.0.0.1 only.
//
//   node server/index.js [--port 4310]
const http = require('http');
const fs = require('fs');
const path = require('path');
const S = require('./state');
const COSTS = require('../pipeline/lib/costs');
const J = require('./jobs');
const SV = require('./services');
const CFG = require('../pipeline/lib/config');
const AU = require('./audio');

// keys live in .env next to package.json (gitignored), never in the repo or the browser
(function loadEnv() {
  const f = path.join(S.ROOT, '.env');
  if (!fs.existsSync(f)) return;
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
})();

const argv = process.argv.slice(2);
const PORT = +(argv[argv.indexOf('--port') + 1] || process.env.PORT || 4310) || 4310;
const DIST = path.join(S.ROOT, 'studio-app', 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };

const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(type === 'application/json' ? JSON.stringify(body) : body); };
const fail = (res, e) => send(res, e.status || 500, { error: e.message });
const body = (req) => new Promise((resolve, reject) => {
  let s = ''; req.on('data', (d) => { s += d; if (s.length > 2e6) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); } });
  req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch (e) { reject(Object.assign(new Error('bad JSON'), { status: 400 })); } });
});

// a file under base, with Range support (the browser seeks audio and video)
function serveFile(req, res, base, rel) {
  let dec; try { dec = decodeURIComponent(rel); } catch (e) { return send(res, 400, { error: 'bad path' }); }
  const f = path.resolve(base, '.' + path.posix.normalize('/' + dec));
  if (!f.startsWith(base + path.sep) && f !== base) return send(res, 403, { error: 'forbidden' });
  // the engine probes an optional brand kit next to every page: a missing one is "no brand", not an error
  let st; try { st = fs.statSync(f); } catch (e) { return path.basename(f) === 'brand.json' ? send(res, 200, null) : send(res, 404, { error: 'not found' }); }
  if (st.isDirectory()) return serveFile(req, res, base, path.posix.join(rel, 'index.html'));
  const type = TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream';
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    let a, b;
    if (range[1]) { a = +range[1]; b = range[2] ? Math.min(+range[2], st.size - 1) : st.size - 1; }
    else { a = Math.max(0, st.size - +range[2]); b = st.size - 1; } // "bytes=-500": the last 500 bytes
    if (!(a <= b) || a >= st.size) { // past the end (or reversed): 416, never a crash
      res.writeHead(416, { 'content-range': `bytes */${st.size}`, 'cache-control': 'no-store' });
      return res.end();
    }
    res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${a}-${b}/${st.size}`, 'accept-ranges': 'bytes', 'content-length': b - a + 1, 'cache-control': 'no-store' });
    return fs.createReadStream(f, { start: a, end: b }).pipe(res);
  }
  res.writeHead(200, { 'content-type': type, 'content-length': st.size, 'accept-ranges': 'bytes', 'cache-control': 'no-store' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(f).pipe(res);
}

// raw bytes (audio uploads), capped
const raw = (req, max) => new Promise((resolve, reject) => {
  const parts = []; let n = 0;
  req.on('data', (d) => { n += d.length; if (n > max) { reject(Object.assign(new Error('file too large (25 MB max)'), { status: 413 })); req.destroy(); } else parts.push(d); });
  req.on('end', () => resolve(Buffer.concat(parts))); req.on('error', reject);
});

const routes = [];
const route = (method, re, fn) => routes.push({ method, re, fn });

// Would running stages from..to of this episode spend Claude or ElevenLabs credits? A paid stage only spends
// when it has to make something new: write without episode.json (or a rewrite), voice without a raw take or its
// words (or a re-voice), plan without plan.json (or a re-plan). Reruns that keep their takes stay free.
function spends(slug, from, to, redo) {
  const { RUN_STAGES } = require('../pipeline/cli');
  const i = RUN_STAGES.indexOf(from), j = to ? RUN_STAGES.indexOf(to) : RUN_STAGES.length - 1;
  if (i < 0) return [];
  const dir = S.dirOf(slug), has = (f) => fs.existsSync(path.join(dir, f));
  const range = RUN_STAGES.slice(i, (j < 0 ? RUN_STAGES.length - 1 : j) + 1), out = [];
  for (const st of range) {
    if (!COSTS.describe(st).paid) continue;
    const again = !!redo && st === from;
    if (st === 'write' && (again || !has('episode.json'))) out.push(st);
    if (st === 'voice' && (again || !has('voice/vo.raw.mp3') || !has('voice/words.raw.json'))) out.push(st);
    if (st === 'plan' && (again || !has('plan.json'))) out.push(st);
  }
  return out;
}
// 402 unless the UI's paid confirmation sent { paid: true }
function requirePaid(slug, from, to, b) {
  const paid = spends(slug, from, to, b.redo);
  if (paid.length && b.paid !== true) throw Object.assign(new Error(`${paid.join(' + ')} would call paid APIs: confirm first (paid: true)`), { status: 402, paid });
}

route('GET', /^\/api\/episodes$/, () => S.list());
route('GET', /^\/api\/episodes\/([a-z0-9-]+)$/, (req, m) => S.detail(m[1]) || Promise.reject(Object.assign(new Error('no such episode'), { status: 404 })));
route('POST', /^\/api\/episodes$/, async (req) => {
  const b = await body(req);
  const premise = String(b.premise || '').trim();
  if (!premise) throw Object.assign(new Error('premise is required'), { status: 400 });
  if (b.format && !require('../pipeline/catalog').FORMATS.includes(b.format)) throw Object.assign(new Error(`unknown format ${b.format}`), { status: 400 });
  if (b.start && b.paid !== true) throw Object.assign(new Error('starting writes the script with Claude (PAID): confirm first (paid: true), or create it without starting'), { status: 402, paid: ['write'] });
  const E = require('../pipeline/lib/episode');
  let slug = E.slugify(b.slug || b.title || premise.split(/\s+/).slice(0, 6).join(' '));
  for (let i = 2; fs.existsSync(path.join(S.EPISODES, slug)); i++) slug = `${slug.replace(/-\d+$/, '')}-${i}`;
  fs.mkdirSync(path.join(S.EPISODES, slug), { recursive: true });
  const idea = { title: String(b.title || '').trim() || premise.split(/[.!?]/)[0].slice(0, 60), premise };
  for (const k of ['hook', 'twist', 'ending']) if (b[k]) idea[k] = String(b[k]);
  if (b.format) idea.format = b.format;
  fs.writeFileSync(path.join(S.EPISODES, slug, 'idea.json'), JSON.stringify(idea, null, 2));
  S.saveSettings(slug, { gates: b.gates || {}, draft: !!b.draft });
  if (b.start) J.enqueue({ slug, from: 'write', to: 'qa', opts: { draft: !!b.draft } });
  return S.detail(slug);
});
route('PUT', /^\/api\/episodes\/([a-z0-9-]+)\/settings$/, async (req, m) => {
  const b = await body(req), patch = {};
  if (b.gates) patch.gates = Object.fromEntries(Object.entries(b.gates).filter(([k]) => Object.values(S.GATES).some((g) => g.id === k)).map(([k, v]) => [k, !!v]));
  if ('draft' in b) patch.draft = !!b.draft;
  // the frame lives in the script (episode.json, or idea.json before there is one): changing it re-stages from score
  if (b.format) {
    if (!require('../pipeline/catalog').FORMATS.includes(b.format)) throw Object.assign(new Error(`unknown format ${b.format}`), { status: 400 });
    const dir = S.dirOf(m[1]);
    for (const f of ['episode.json', 'idea.json']) { const p = path.join(dir, f), j = S.readJSON(p); if (j && j.format !== b.format && (f === 'idea.json' || j.beats)) { j.format = b.format; fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n'); } }
  }
  return S.saveSettings(m[1], patch);
});
// edit the script by hand: validated before it is saved
route('PUT', /^\/api\/episodes\/([a-z0-9-]+)\/episode$/, async (req, m) => {
  const ep = await body(req);
  require('../pipeline/catalog').reload();
  const errs = require('../pipeline/lib/episode').validate(ep);
  if (errs.length) throw Object.assign(new Error(errs.slice(0, 6).join('\n')), { status: 422 });
  fs.writeFileSync(path.join(S.dirOf(m[1]), 'episode.json'), JSON.stringify(ep, null, 2));
  return S.detail(m[1]);
});
// live validation of an unsaved script (Beats Editor): every gate check, mapped to its beat, nothing written
function check(ep) {
  require('../pipeline/catalog').reload();
  const G = require('../pipeline/lib/gate'), list = G.script(JSON.parse(JSON.stringify(ep)));
  const errors = list.map((msg) => { const m = /beats\[(\d+)\]/.exec(msg) || /\bbeat (\d+)\b/i.exec(msg); return { beat: m ? +m[1] : null, msg }; });
  let words = 0; try { words = G.wordCount(ep); } catch (e) { words = 0; }
  const P = require('../pipeline/lib/config').profile(ep), range = P.words; // this voice's measured reading speed
  return { ok: !errors.length, errors, words, range, voice: P.name, wps: P.wps, estSeconds: +(words / P.wps).toFixed(1), inWindow: words >= range.min && words <= range.max };
}
route('POST', /^\/api\/episodes\/([a-z0-9-]+)\/validate$/, async (req, m) => { S.dirOf(m[1]); const b = await body(req); if (!b || !Array.isArray(b.beats)) throw Object.assign(new Error('send the episode (with beats)'), { status: 400 }); return check(b); });
// live preview of an unsaved script: re-score it against the recorded words into build/live/ (free, nothing saved)
route('POST', /^\/api\/episodes\/([a-z0-9-]+)\/live$/, async (req, m) => {
  const dir = S.dirOf(m[1]), ep = await body(req);
  const wf = path.join(dir, 'voice', 'words.json');
  if (!fs.existsSync(wf)) throw Object.assign(new Error('no voice yet: the live preview needs the recorded words'), { status: 409 });
  require('../pipeline/catalog').reload();
  const E = require('../pipeline/lib/episode');
  let errs; try { errs = ep && Array.isArray(ep.beats) ? E.validate(ep) : ['send the episode (with beats)']; } catch (e) { errs = [e.message]; }
  if (errs.length) throw Object.assign(new Error(errs.slice(0, 4).join('\n')), { status: 422 });
  const SC = require('../pipeline/stages/score');
  const words = JSON.parse(fs.readFileSync(wf, 'utf8')).filter((w) => !w.type || w.type === 'word');
  const tl = SC.build(E.normalize(JSON.parse(JSON.stringify(ep))), words);
  const live = path.join(dir, 'build', 'live');
  const ctx = { root: S.ROOT, studio: path.join(S.ROOT, 'studio'), dir: live, slug: m[1], opts: {}, file: (...p) => path.join(live, ...p), log: () => {}, warn: () => {} };
  if (!fs.existsSync(path.join(live, 'build', 'engine'))) require('../pipeline/stages/render').stageStudio(ctx);
  fs.writeFileSync(path.join(live, 'build', 'score.js'), SC.scoreJs(tl));
  return { page: `/ep/${m[1]}/build/live/build/index.html?v=${Date.now()}`, beats: beatTimes(tl), DURATION: tl.DURATION, MUSIC: tl.MUSIC || [], SFX: tl.SFX || [], SHOTS: (tl.SHOTS || []).map((s) => ({ beat: s.beat, at: s.at, end: s.end, scene: s.scene, mood: s.mood, action: s.action, cam: s.cam })) };
});
function beatTimes(tl) {
  const out = [];
  for (const s of tl.SHOTS || []) { const b = out[s.beat] || (out[s.beat] = { beat: s.beat, at: s.at, end: s.end }); b.at = Math.min(b.at, s.at); b.end = Math.max(b.end, s.end); }
  return out.filter(Boolean);
}
route('POST', /^\/api\/episodes\/([a-z0-9-]+)\/run$/, async (req, m) => {
  const b = await body(req), set = S.settings(m[1]), from = String(b.from || 'write'), to = String(b.to || 'qa');
  requirePaid(m[1], from, to, b);
  return J.enqueue({ slug: m[1], from, to, opts: { notes: b.notes ? String(b.notes).slice(0, 2000) : '', redo: !!b.redo && b.paid === true, draft: 'draft' in b ? !!b.draft : set.draft } });
});
// go on past the gate the episode is waiting at
route('POST', /^\/api\/episodes\/([a-z0-9-]+)\/approve$/, async (req, m) => {
  const set = S.settings(m[1]), p = set.paused;
  if (!p) throw Object.assign(new Error('not paused'), { status: 409 });
  if (!p.next) { S.saveSettings(m[1], { paused: null, approved: Date.now() }); return S.detail(m[1]); }
  requirePaid(m[1], p.next, 'qa', await body(req));
  return J.enqueue({ slug: m[1], from: p.next, to: 'qa', opts: { draft: set.draft } });
});
// make build/ current (studio files + score.js) so the browser can play the film live
route('POST', /^\/api\/episodes\/([a-z0-9-]+)\/stage$/, (req, m) => {
  const dir = S.dirOf(m[1]);
  if (!fs.existsSync(path.join(dir, 'build', 'score.js'))) throw Object.assign(new Error('run the score stage first'), { status: 409 });
  const ctx = { root: S.ROOT, studio: path.join(S.ROOT, 'studio'), dir, slug: m[1], opts: {}, file: (...p) => path.join(dir, ...p), log: () => {}, warn: () => {} };
  require('../pipeline/stages/render').stageStudio(ctx);
  return { ok: true, page: `/ep/${m[1]}/build/index.html` };
});
// run a stage range as ONE pipeline run (the cockpit's "finish from the voice", "free rerender"):
// a range that can call Claude or ElevenLabs needs { paid: true }, which the UI sends only after a confirmation
route('POST', /^\/api\/episodes\/([a-z0-9-]+)\/produce$/, async (req, m) => {
  const b = await body(req), from = String(b.from || 'score'), to = String(b.to || 'post');
  const { RUN_STAGES } = require('../pipeline/cli');
  const range = RUN_STAGES.slice(RUN_STAGES.indexOf(from), RUN_STAGES.indexOf(to) + 1);
  const paid = range.filter((st) => COSTS.describe(st).paid);
  if (RUN_STAGES.indexOf(from) >= 0 && paid.length && b.paid !== true) throw Object.assign(new Error(`${paid.join(' + ')} can call paid APIs: confirm first (paid: true)`), { status: 402, paid });
  return J.enqueue({ kind: 'produce', slug: m[1], from, to, opts: { draft: !!b.draft, redo: !!b.redo && b.paid === true } });
});
route('GET', /^\/api\/ideas$/, () => S.readJSON(path.join(S.ROOT, 'ideas.json'), []));
route('POST', /^\/api\/ideas$/, async (req) => { const b = await body(req); if (b.confirm !== true) throw Object.assign(new Error('brainstorming ideas calls Claude (PAID): confirm first (confirm: true)'), { status: 402, plan: { claude: { calls: { min: 1, max: 1 } }, elevenlabs: null } }); return J.enqueue({ kind: 'ideas', opts: { n: Math.min(20, +b.n || 10), theme: b.theme ? String(b.theme).slice(0, 300) : '' } }); });
// autopilot: start a series, see its plan and cost first, pick another candidate idea, missing assets
route('POST', /^\/api\/autopilot$/, async (req) => {
  const b = await body(req);
  const mode = b.mode === 'auto' ? 'auto' : b.mode === 'draft' || b.mode == null ? 'draft' : null;
  if (!mode) throw Object.assign(new Error('mode: draft or auto'), { status: 400 });
  const count = Math.max(1, Math.min(10, +b.count || 1));
  if (b.confirm !== true) throw Object.assign(new Error(`autopilot ${mode} calls paid APIs: confirm first (confirm: true)`), { status: 402, plan: COSTS.plan(mode, count) });
  return Object.assign(J.enqueue({ kind: 'autopilot', opts: { mode, count, topic: b.topic ? String(b.topic).slice(0, 300) : '' } }), { plan: COSTS.plan(mode, count) });
});
route('GET', /^\/api\/autopilot\/plan$/, (req) => { const q = new URL(req.url, 'http://x').searchParams; return COSTS.plan(q.get('mode') === 'auto' ? 'auto' : 'draft', Math.max(1, Math.min(10, +q.get('count') || 1))); });
route('GET', /^\/api\/stages$/, () => ({ pipeline: COSTS.stages(), autopilot: { draft: COSTS.plan('draft').steps, auto: COSTS.plan('auto').steps } }));
// Audio Manager (assets/audio): list, upload (raw body + x-filename, normalized by ffmpeg), revert to synth
route('GET', /^\/api\/audio$/, () => AU.list());
route('PUT', /^\/api\/audio\/(music|sfx)\/([a-z0-9_-]+)$/, async (req, m) => AU.upload(m[1], m[2], await raw(req, AU.MAX_BYTES), decodeURIComponent(String(req.headers['x-filename'] || ''))));
route('DELETE', /^\/api\/audio\/(music|sfx)\/([a-z0-9_-]+)$/, (req, m) => AU.revert(m[1], m[2]));
route('GET', /^\/api\/missing-assets$/, () => require('../pipeline/lib/missing').read(S.ROOT));
route('GET', /^\/api\/episodes\/([a-z0-9-]+)\/candidates$/, (req, m) => S.readJSON(path.join(S.dirOf(m[1]), 'ideas-candidates.json')) || Promise.reject(Object.assign(new Error('no candidates for this episode'), { status: 404 })));
route('POST', /^\/api\/episodes\/([a-z0-9-]+)\/candidates\/(\d+)\/select$/, async (req, m) => {
  S.dirOf(m[1]);
  if (J.list().some((x) => x.slug === m[1] && (x.status === 'queued' || x.status === 'running'))) throw Object.assign(new Error('this episode has a job in the queue'), { status: 409 });
  const idea = require('../pipeline/stages/ideate').select(S.ROOT, m[1], +m[2]);
  return { idea, episode: S.detail(m[1]) };
});
// hand edits to a candidate's hook / twist before the script is written (the chosen one updates idea.json)
route('PUT', /^\/api\/episodes\/([a-z0-9-]+)\/candidates\/(\d+)$/, async (req, m) => {
  const b = await body(req); S.dirOf(m[1]);
  if (J.list().some((x) => x.slug === m[1] && (x.status === 'queued' || x.status === 'running'))) throw Object.assign(new Error('this episode has a job in the queue'), { status: 409 });
  return { candidate: require('../pipeline/stages/ideate').edit(S.ROOT, m[1], +m[2], b), episode: S.detail(m[1]) };
});
// 5 more candidates: calls Claude, so { confirm: true } is required (402 otherwise)
route('POST', /^\/api\/episodes\/([a-z0-9-]+)\/candidates\/more$/, async (req, m) => {
  const b = await body(req), dir = S.dirOf(m[1]);
  if (!fs.existsSync(path.join(dir, 'ideas-candidates.json'))) throw Object.assign(new Error('no candidates for this episode'), { status: 404 });
  if (fs.existsSync(path.join(dir, 'voice'))) throw Object.assign(new Error('this episode already has a voice'), { status: 409 });
  if (b.confirm !== true) throw Object.assign(new Error('5 more candidates call Claude (PAID): confirm first (confirm: true)'), { status: 402, plan: { claude: { calls: { min: 1, max: 2 } }, elevenlabs: null } });
  return J.enqueue({ kind: 'more', slug: m[1], opts: {} });
});
// publishing tracker: TikTok ✓ / Shorts ✓ per episode, kept in episodes/publish-state.json
route('PUT', /^\/api\/episodes\/([a-z0-9-]+)\/publish$/, async (req, m) => {
  const b = await body(req);
  const out = S.setPublished(m[1], String(b.platform || ''), !!b.on);
  J.emit('episode', { slug: m[1] });
  return { slug: m[1], publish: out };
});
// post.txt edits from the QA pack: kept in post.json (episode.json is untouched, so no stage goes stale) and
// post.txt is rebuilt right away (free: ffprobe only); a later post stage keeps the edit
route('PUT', /^\/api\/episodes\/([a-z0-9-]+)\/post$/, async (req, m) => {
  const dir = S.dirOf(m[1]);
  if (!fs.existsSync(dir)) throw Object.assign(new Error('no such episode'), { status: 404 });
  const b = await body(req);
  const caption = typeof b.caption === 'string' ? b.caption.trim() : '';
  if (!caption || caption.length > 2200) throw Object.assign(new Error('caption: 1-2200 characters'), { status: 400 });
  if (b.hashtags != null && !Array.isArray(b.hashtags)) throw Object.assign(new Error('hashtags: a list of strings'), { status: 400 });
  const raw = b.hashtags || [];
  if (raw.length > 30 || raw.some((h) => typeof h !== 'string')) throw Object.assign(new Error('hashtags: up to 30 strings'), { status: 400 });
  const hashtags = raw.map((h) => h.trim().replace(/^#*/, '')).filter((h) => /^[\p{L}\p{N}_]{1,60}$/u.test(h)).map((h) => '#' + h);
  if (hashtags.length !== raw.filter((h) => h.trim()).length) throw Object.assign(new Error('hashtags: letters, digits and _ only'), { status: 400 });
  fs.writeFileSync(path.join(dir, 'post.json'), JSON.stringify({ caption, hashtags, updated: new Date().toISOString() }, null, 2) + '\n');
  require('../pipeline/lib/post').build({ root: S.ROOT, slug: m[1], file: (...p) => path.join(dir, ...p) });
  J.emit('episode', { slug: m[1] });
  return { slug: m[1], caption: S.caption(dir), post: { caption, hashtags } };
});
// studio health: keys (yes/no only), the ElevenLabs character quota (cached 5 min, safe fallback), missing assets,
// drafts waiting for a candidate pick
route('GET', /^\/api\/health$/, async (req) => {
  const fresh = new URL(req.url, 'http://x').searchParams.get('fresh') === '1';
  const miss = require('../pipeline/lib/missing').read(S.ROOT) || {};
  const assets = Object.entries(miss.assets || {}).map(([name, a]) => ({ name, count: a.count || 0, episodes: a.episodes || [] })).sort((a, b) => b.count - a.count);
  const eps = S.list();
  return {
    keys: SV.keys(), quota: await SV.quota({ fresh }), config: CFG.read(), target: CFG.target(),
    missing: { count: assets.length, uses: assets.reduce((n, a) => n + a.count, 0), top: assets.slice(0, 3) },
    pending: eps.filter((e) => e.candidates && !e.voiced).map((e) => ({ slug: e.slug, title: e.title, blocked: !!e.blocked })),
    episodes: { total: eps.length, ready: eps.filter((e) => e.status === 'ready').length, posted: eps.filter((e) => e.posted).length },
  };
});
// local Settings (studio.config.json: default voice, tempo, length target). Never holds or shows a key.
route('GET', /^\/api\/settings$/, () => ({ config: CFG.read(), targets: Object.values(CFG.TARGETS), keys: SV.keys() }));
route('PUT', /^\/api\/settings$/, async (req) => { const b = await body(req); return { config: CFG.save(b), targets: Object.values(CFG.TARGETS) }; });
route('GET', /^\/api\/settings\/voices$/, () => SV.voices());
route('POST', /^\/api\/settings\/test$/, async (req) => { const b = await body(req); return SV.test(String(b.service || '')); });
route('GET', /^\/api\/jobs$/, () => J.list());
route('POST', /^\/api\/jobs\/(\d+)\/cancel$/, (req, m) => J.cancel(m[1]) || Promise.reject(Object.assign(new Error('no such job'), { status: 404 })));
// the plugin library: manifests for the Library screen, and a preview page that draws any one plugin
const LIB = require('../pipeline/lib/library');
const PREVIEW = path.join(S.ROOT, '.cache', 'lib-preview');
function stagePreview() {
  fs.mkdirSync(PREVIEW, { recursive: true });
  const studio = path.join(S.ROOT, 'studio');
  for (const f of ['index.html', 'toon.js', 'world.js', 'lib.js']) fs.copyFileSync(path.join(studio, f), path.join(PREVIEW, f));
  fs.copyFileSync(path.join(studio, 'library-preview.js'), path.join(PREVIEW, 'score.js'));
  fs.writeFileSync(path.join(PREVIEW, 'library.js'), LIB.bundle());
  const E = path.join(PREVIEW, 'engine');
  if (!fs.existsSync(E)) fs.cpSync(path.join(studio, 'engine'), E, { recursive: true });
}
route('GET', /^\/api\/library$/, () => { require('../pipeline/catalog').reload(); return LIB.load(); });
route('POST', /^\/api\/library\/preview$/, () => { stagePreview(); return { ok: true, page: '/lib-preview/index.html' }; });
route('GET', /^\/api\/config$/, () => ({
  stages: S.STAGES, gates: S.GATES, costs: COSTS.stages(),
  keys: { anthropic: !!process.env.ANTHROPIC_API_KEY, elevenlabs: !!process.env.ELEVENLABS_API_KEY },
  catalog: (() => { const C = require('../pipeline/catalog'); C.reload(); const k = (x) => (Array.isArray(x) ? x : Object.keys(x || {})); return { scenes: k(C.SCENES), moods: k(C.MOODS), actions: k(C.ACTIONS), motions: k(C.MOTIONS), cams: k(C.CAMS), camMoves: k(C.CAM_MOVES), fx: k(C.FX), transitions: k(C.TRANSITIONS), times: k(C.TIMES), music: k(C.MUSIC), props: k(C.PROPS), objects: k(C.OBJECTS), sfx: k(C.SFX) }; })(),
}));

function events(req, res) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
  res.write(': hello\n\n');
  const off = J.on((type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`));
  const ping = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => { off(); clearInterval(ping); });
}

// This server runs paid jobs for whoever can reach it, so it only answers the local machine's own pages:
// the Host must be a loopback name (blocks DNS rebinding) and a state-changing request from a browser must come
// from a loopback page (blocks other websites posting to it). Any port: the Vite dev proxy keeps its own.
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);
const hostOf = (h) => { try { return new URL(`http://${h}`).hostname; } catch (e) { return null; } };
function localOnly(req) {
  if (!LOOPBACK.has(hostOf(req.headers.host || ''))) return 'requests must be addressed to 127.0.0.1 or localhost';
  const origin = req.headers.origin;
  if (origin && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    let o = null; try { o = new URL(origin).hostname; } catch (e) { /* "null" or garbage */ }
    if (!LOOPBACK.has(o)) return `cross-site request from ${String(origin).slice(0, 80)} refused`;
  }
  return null;
}
const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  try {
    const why = localOnly(req);
    if (why) return send(res, 403, { error: why });
    if (url === '/api/events') return events(req, res);
    if (url.startsWith('/lib-preview/')) return serveFile(req, res, PREVIEW, url.slice('/lib-preview/'.length));
    { const m = /^\/api\/episodes\/([a-z0-9-]+)\/thumb\.jpg$/.exec(url); if (m) { const f = S.thumb(m[1]); if (!f) return send(res, 404, { error: 'no shot sheet or film yet' }); return serveFile(req, res, path.dirname(f), 'thumb.jpg'); } }
    { const m = /^\/api\/audio\/(music|sfx)\/([a-z0-9_-]+)\/file$/.exec(url); if (m) { const f = AU.fileFor(m[1], m[2]); if (!f) return send(res, 404, { error: 'synthesized: no file' }); return serveFile(req, res, path.dirname(f), path.basename(f)); } }
    if (url.startsWith('/ep/')) { const [, , slug, ...rest] = url.split('/'); return serveFile(req, res, S.dirOf(slug), rest.join('/')); }
    if (url.startsWith('/api/')) {
      for (const r of routes) { const m = r.method === req.method && r.re.exec(url); if (m) return send(res, 200, await r.fn(req, m)); }
      return send(res, 404, { error: 'no such route' });
    }
    if (!fs.existsSync(DIST)) return send(res, 200, '<p>UI not built yet: run <code>npm run studio</code> (builds studio-app, then starts this server).</p>', 'text/html; charset=utf-8');
    const f = path.join(DIST, url);
    if (url !== '/' && fs.existsSync(f) && fs.statSync(f).isFile()) return serveFile(req, res, DIST, url);
    return serveFile(req, res, DIST, 'index.html'); // single-page app
  } catch (e) { fail(res, e); }
});

if (require.main === module) {
  server.listen(PORT, '127.0.0.1', () => console.log(`Animate Studio → http://127.0.0.1:${PORT}`));
}
module.exports = { server };
