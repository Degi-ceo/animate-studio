// Smoke test of the studio server: API shape, stage states, file serving with ranges, path safety,
// validation of hand edits, and a real (fast) job through the queue: the qa stage of an example episode.
//   node server/test.js
process.env.ANIMATE_CONFIG = require('path').join(require('os').tmpdir(), `animate-test-config-${process.pid}.json`); // a local Settings choice never changes what the tests check
const assert = require('assert');
delete process.env.ANTHROPIC_API_KEY; delete process.env.ELEVENLABS_API_KEY; // no key → no request can leave this test
const fs = require('fs');
const path = require('path');
const { server } = require('./index');
const S = require('./state');

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = (u, h) => fetch(base + u, { headers: h });
  const json = async (u, o) => { const r = await fetch(base + u, o); return [r.status, await r.json()]; };
  const ok = (m) => console.log('✓', m);

  const [, eps] = await json('/api/episodes');
  assert(Array.isArray(eps) && eps.length, 'episodes listed');
  const ep = eps.find((e) => e.stages.find((s) => s.id === 'score').status === 'done');
  assert(ep, 'an episode with a timeline exists');
  assert.deepStrictEqual(ep.stages.map((s) => s.id), S.STAGES);
  ok(`episodes: ${eps.map((e) => e.slug).join(', ')}`);

  const [, cfg] = await json('/api/config');
  assert(cfg.catalog.scenes.includes('sofa') && cfg.catalog.moods.length > 5);
  ok('config + catalogue');

  // the plugin library: manifests, a preview page, and the frame formats
  const [, lib] = await json('/api/library');
  assert(lib.kinds.set.find((e) => e.name === 'sofa' && e.file === 'sets/sofa.js'), 'sofa plugin listed with its file');
  assert.deepStrictEqual(lib.kinds.set.map((e) => e.name).filter((n) => cfg.catalog.scenes.includes(n)), cfg.catalog.scenes, 'every scene in the catalogue comes from a set plugin');
  assert(lib.formats['9:16'] && lib.formats['16:9']);
  const [, pv] = await json('/api/library/preview', { method: 'POST' });
  for (const f of ['index.html', 'score.js', 'library.js', 'lib.js']) assert.strictEqual((await get(`${pv.page.replace('index.html', '')}${f}`)).status, 200, f);
  ok(`library: ${Object.entries(lib.kinds).map(([k, v]) => `${v.length} ${k}`).join(', ')} + preview page`);
  const [s400] = await json('/api/episodes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ premise: 'x', format: '4:3' }) });
  assert.strictEqual(s400, 400);
  ok('unknown frame format refused');

  // autopilot API: FREE/PAID stages, the plan + estimate, missing assets, candidates (no job is started: it would call Claude)
  const H = { 'content-type': 'application/json' };
  const [, stg] = await json('/api/stages');
  assert.deepStrictEqual(stg.pipeline.map((s) => s.id), S.STAGES);
  assert(stg.pipeline.find((s) => s.id === 'voice').cost === 'elevenlabs' && stg.pipeline.find((s) => s.id === 'render').paid === false);
  assert(ep.stages.every((s) => typeof s.paid === 'boolean' && s.cost), 'episode stages say free or paid');
  const [, apl] = await json('/api/autopilot/plan?mode=auto&count=2');
  assert(apl.mode === 'auto' && apl.steps.some((s) => s.id === 'shotsheet') && apl.estimate.elevenlabs.ttsChars === 2700);
  const [, dpl] = await json('/api/autopilot/plan?mode=draft');
  assert(dpl.steps.every((s) => s.cost !== 'elevenlabs'), 'draft never voices');
  const [s400b] = await json('/api/autopilot', { method: 'POST', headers: H, body: JSON.stringify({ mode: 'everything' }) });
  assert.strictEqual(s400b, 400);
  const [s402a] = await json('/api/autopilot', { method: 'POST', headers: H, body: JSON.stringify({ mode: 'draft' }) });
  assert.strictEqual(s402a, 402, 'the autopilot never starts without a confirmation');
  const [, mis] = await json('/api/missing-assets');
  assert(mis && typeof mis.assets === 'object');
  const T = 'zz-autopilot-api-test', td = path.join(S.EPISODES, T);
  fs.rmSync(td, { recursive: true, force: true }); fs.mkdirSync(td);
  try {
    const c = (title) => ({ title, premise: `${title} premise`, hook: 'h', twist: 't', loop: 'l', hud_idea: '', sets_used: ['sofa'], scores: { hook: 5, fit: 5, escalation: 5, loop: 5 }, total: 20 });
    fs.writeFileSync(path.join(td, 'idea.json'), JSON.stringify(Object.assign({ slug: T }, c('First'))));
    fs.writeFileSync(path.join(td, 'ideas-candidates.json'), JSON.stringify({ slug: T, candidates: [Object.assign(c('First'), { chosen: true }), c('Second')] }));
    fs.writeFileSync(path.join(td, 'blocked.json'), JSON.stringify({ stage: 'write', errors: ['x'], attempts: 3 }));
    const [, dd] = await json(`/api/episodes/${T}`);
    assert(dd.blocked && dd.blocked.stage === 'write' && dd.candidates === true, 'detail shows the gate report');
    const [, cl] = await json(`/api/episodes/${T}/candidates`);
    assert.deepStrictEqual(cl.candidates.map((x) => x.title), ['First', 'Second']);
    const [sc, sel] = await json(`/api/episodes/${T}/candidates/1/select`, { method: 'POST' });
    assert.strictEqual(sc, 200); assert.strictEqual(sel.idea.title, 'Second'); assert.strictEqual(sel.episode.blocked, null);
    const [s404] = await json(`/api/episodes/${T}/candidates/9/select`, { method: 'POST' });
    assert.strictEqual(s404, 404);
    fs.mkdirSync(path.join(td, 'voice'));
    const [s409] = await json(`/api/episodes/${T}/candidates/0/select`, { method: 'POST' });
    assert.strictEqual(s409, 409);
  } finally { fs.rmSync(td, { recursive: true, force: true }); }
  ok('autopilot API: stages FREE/PAID, plan + estimate, missing assets, candidates + select (409 after the voice)');

  // cockpit: what the grid shows, paid ranges need a confirmation, the stepper follows the CLI output
  const ready = eps.find((e) => e.slug === 'reply-in-a-minute');
  assert(ready && ready.status === 'ready' && ready.duration > 40 && ready.lufs < -13 && ['pass', 'warn'].includes(ready.qa) && /shotsheet\.jpg/.test(ready.shotsheet), JSON.stringify(ready));
  const [s402, e402] = await json(`/api/episodes/${ep.slug}/produce`, { method: 'POST', headers: H, body: JSON.stringify({ from: 'voice', to: 'post' }) });
  assert(s402 === 402 && /voice \+ plan/.test(e402.error), `paid range refused without a confirmation: ${s402} ${e402.error}`);
  const [s400p] = await json(`/api/episodes/${ep.slug}/produce`, { method: 'POST', headers: H, body: JSON.stringify({ from: 'post', to: 'score' }) });
  assert.strictEqual(s400p, 400);
  const J = require('./jobs');
  const fj = { kind: 'autopilot', opts: { mode: 'draft' }, doneSteps: [], stage: 'ideate' }; fj.steps = J.stepsOf(fj);
  for (const l of ['[my-ep] Claude is writing the script and storyboard…', '[my-ep] ✓ check: 41 beats, 190 words, rules OK']) J.track(fj, l);
  assert.deepStrictEqual([fj.steps, fj.doneSteps, fj.slugs], [['ideate', 'write', 'check'], ['ideate', 'write', 'check'], ['my-ep']]);
  const pj = { kind: 'produce', from: 'score', to: 'post', opts: {}, doneSteps: [] }; pj.steps = J.stepsOf(pj);
  J.track(pj, '── score ──'); J.track(pj, '── sound ──');
  assert.deepStrictEqual([pj.steps.length, pj.stage, pj.doneSteps], [6, 'sound', ['score']]);
  ok('cockpit: status / length / LUFS / QA / shot sheet per episode; paid ranges need a confirmation (402); stepper');

  const r = await get(`/ep/${ep.slug}/timeline.json`, { range: 'bytes=0-9' });
  assert.strictEqual(r.status, 206); assert.strictEqual((await r.arrayBuffer()).byteLength, 10);
  ok('episode files with byte ranges');
  { // a range past the end (or reversed) is 416 with the real size, a suffix range works, and the server stays up
    const size = fs.statSync(path.join(S.EPISODES, ep.slug, 'timeline.json')).size;
    for (const rg of [`bytes=${size}-`, `bytes=${size + 50}-${size + 99}`, 'bytes=20-10']) {
      const q = await get(`/ep/${ep.slug}/timeline.json`, { range: rg });
      assert.strictEqual(q.status, 416, rg); assert.strictEqual(q.headers.get('content-range'), `bytes */${size}`); await q.arrayBuffer();
    }
    const sfx = await get(`/ep/${ep.slug}/timeline.json`, { range: 'bytes=-10' });
    assert.strictEqual(sfx.status, 206); assert.strictEqual((await sfx.arrayBuffer()).byteLength, 10);
    assert.strictEqual((await get('/ep/%E0%A4%A/x')).status, 400, 'a malformed path is a 400, not a crash');
    assert.strictEqual((await get('/api/episodes')).status, 200, 'still up');
  }
  ok('byte ranges: past the end / reversed → 416 + bytes */size, suffix range, bad path → 400, server still up');

  { // only this machine's own pages may drive the server: loopback Host, and a loopback Origin on anything that changes state
    const http = require('http'), port = server.address().port;
    const raw = (method, p, headers, data) => new Promise((ok_, ko) => {
      const rq = http.request({ host: '127.0.0.1', port, method, path: p, headers }, (rs) => { let t = ''; rs.on('data', (c) => (t += c)); rs.on('end', () => ok_([rs.statusCode, t])); });
      rq.on('error', ko); if (data) rq.write(data); rq.end();
    });
    const qa = JSON.stringify({ from: 'qa', to: 'qa' });
    let [st] = await raw('GET', '/api/episodes', { host: 'evil.example:4310' }); assert.strictEqual(st, 403, 'DNS rebinding: foreign Host');
    [st] = await raw('GET', '/api/episodes', { host: `localhost:${port}` }); assert.strictEqual(st, 200);
    [st] = await raw('GET', '/api/episodes', { host: `[::1]:${port}` }); assert.strictEqual(st, 200);
    [st] = await raw('POST', `/api/episodes/${ep.slug}/run`, { host: `127.0.0.1:${port}`, origin: 'https://evil.example', 'content-type': 'application/json' }, qa); assert.strictEqual(st, 403, 'CSRF: foreign Origin');
    [st] = await raw('POST', `/api/episodes/${ep.slug}/run`, { host: `127.0.0.1:${port}`, origin: 'null', 'content-type': 'application/json' }, qa); assert.strictEqual(st, 403, 'opaque origin');
    [st] = await raw('POST', '/api/ideas', { host: `127.0.0.1:${port}`, origin: 'http://localhost.evil.example', 'content-type': 'application/json' }, '{"confirm":true}'); assert.strictEqual(st, 403, 'look-alike host');
    [st] = await raw('GET', `/ep/${ep.slug}/timeline.json`, { host: `127.0.0.1:${port}`, origin: 'https://evil.example' }); assert.strictEqual(st, 200, 'a GET with an Origin is fine');
    [st] = await raw('POST', '/api/episodes', { host: `localhost:5173`, origin: 'http://localhost:5173', 'content-type': 'application/json' }, JSON.stringify({ premise: 'x', format: '4:3' })); assert.strictEqual(st, 400, 'the Vite dev proxy (localhost:5173) gets through');
  }
  ok('Origin/Host: foreign Host 403, foreign / opaque / look-alike Origin on a POST 403; loopback names and the dev proxy pass');

  { // paid guard: every route that can start a paid stage answers 402 until the UI confirmed it
    const post = (u, b) => json(u, { method: 'POST', headers: H, body: JSON.stringify(b) });
    let [st, b] = await post(`/api/episodes/${ep.slug}/run`, { from: 'voice', to: 'voice', redo: true });
    assert(st === 402 && /voice/.test(b.error), `re-voice needs paid: true (${st})`);
    [st, b] = await post(`/api/episodes/${ep.slug}/run`, { from: 'plan', to: 'qa', redo: true, notes: 'x' });
    assert(st === 402 && /plan/.test(b.error), `fix with note (re-plan) needs paid: true (${st})`);
    [st] = await post(`/api/episodes/${ep.slug}/run`, { from: 'write', to: 'write', redo: true }); assert.strictEqual(st, 402, 'rewrite');
    [st] = await post('/api/ideas', { n: 3 }); assert.strictEqual(st, 402, 'ideas need confirm: true');
    const before = fs.readdirSync(S.EPISODES).length;
    [st, b] = await post('/api/episodes', { premise: 'A guard test', start: true });
    assert(st === 402 && /PAID/.test(b.error), 'create-and-start needs paid: true');
    assert.strictEqual(fs.readdirSync(S.EPISODES).length, before, 'a refused start leaves no folder');
    // a fresh episode (idea only): any run from write is paid; approving a gate before voice is paid
    const [, fresh] = await post('/api/episodes', { premise: 'A guard test', slug: 'zz-guard' });
    try {
      [st] = await post('/api/episodes/zz-guard/run', { from: 'write', to: 'qa' }); assert.strictEqual(st, 402, 'no episode.json: write would call Claude');
      S.saveSettings('zz-guard', { paused: { stage: 'write', next: 'voice' } });
      [st, b] = await post('/api/episodes/zz-guard/approve', {}); assert(st === 402 && /write|voice/.test(b.error), `approve into a paid stage (${st})`);
    } finally { fs.rmSync(path.join(S.EPISODES, 'zz-guard'), { recursive: true, force: true }); }
    assert.strictEqual(fresh.slug, 'zz-guard');
  }
  ok('paid guard: re-voice / fix with note / rewrite / ideas / create-and-start / approve into a paid stage → 402 (and no folder left)');

  // raw paths (fetch would normalise the dots away before sending)
  const raw = (p) => new Promise((res) => require('http').get({ host: '127.0.0.1', port: server.address().port, path: p }, (r) => { let b = ''; r.on('data', (x) => { b += x; }); r.on('end', () => res([r.statusCode, b])); }));
  for (const bad of [`/ep/${ep.slug}/..%2f..%2fpackage.json`, '/ep/..%2fserver/index.js', `/ep/${ep.slug}/%2e%2e/%2e%2e/package.json`, `/ep/${ep.slug}/../../package.json`]) {
    const [s, b] = await raw(bad);
    assert(!/animate-studio/.test(b) && s !== 200, `${bad} → ${s}`);
  }
  ok('no path traversal');

  const [st, e422] = await json(`/api/episodes/${ep.slug}/episode`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'x', beats: [{ say: 'hi', shot: { scene: 'nope' } }] }) });
  assert.strictEqual(st, 422); assert(/scene/.test(e422.error));
  ok('hand edits are validated (nothing written)');

  // a real job: qa only, then the episode should be paused at the publish gate (or with problems)
  const keep = fs.readFileSync(path.join(S.dirOf(ep.slug), 'qa.txt'), 'utf8');
  const before = S.settings(ep.slug);
  const [, job] = await json(`/api/episodes/${ep.slug}/run`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from: 'qa', to: 'qa' }) });
  let j = job;
  for (let i = 0; i < 120 && (j.status === 'queued' || j.status === 'running'); i++) { await new Promise((res) => setTimeout(res, 1000)); [, j] = await json(`/api/jobs`).then(([c, l]) => [c, l.find((x) => x.id === job.id)]); }
  assert(j.status === 'paused' || j.status === 'done', `job ended ${j.status}: ${j.error || ''}`);
  const [, d] = await json(`/api/episodes/${ep.slug}`);
  assert(!d.paused || d.paused.stage === 'qa');
  assert(!(d.paused && d.paused.reasons.some((r) => /length:/.test(r))), 'the length warning must not stop a run');
  ok(`job through the queue: qa → ${d.paused ? d.paused.kind : 'done'}${d.paused && d.paused.reasons.length ? ` (${d.paused.reasons.join('; ')})` : ''}`);
  fs.writeFileSync(path.join(S.dirOf(ep.slug), 'qa.txt'), '⚠ length: 49.5 s, under 61 s\nloudness: -14.0 LUFS\n⚠ 2 glitches\n');
  const pr = S.problems(ep.slug, 'qa');
  assert.deepStrictEqual(pr, ['⚠ 2 glitches']);
  ok('length under 61 s is a WARN only (never a stop); other ⚠ still stop');
  fs.writeFileSync(path.join(S.dirOf(ep.slug), 'qa.txt'), keep);
  fs.writeFileSync(path.join(S.dirOf(ep.slug), 'studio.json'), JSON.stringify(before, null, 2));

  // ── Sprint B: health, quota, settings, publish tracking, candidate edits (all mocked: no network) ──
  const SV = require('./services');
  let calls = 0; SV.setFetch(async () => { calls++; throw new Error('network is off in tests'); });
  const put = (u, b) => json(u, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  const post = (u, b) => json(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) });
  let [hs, h] = await json('/api/health');
  assert.strictEqual(hs, 200); assert.strictEqual(h.quota.available, false); assert(/no ElevenLabs key/.test(h.quota.reason));
  assert(h.missing.count >= 0 && Array.isArray(h.pending) && h.target.id === '61'); assert.strictEqual(calls, 0, 'no key: no request');
  const [, vo] = await json('/api/settings/voices'); assert(!vo.available && vo.voices.length === 1);
  const [, t1] = await post('/api/settings/test', { service: 'claude' }); assert(!t1.ok && /no Anthropic key/.test(t1.detail));
  // with a (fake) key the quota is read through the swapped fetch, and a failure falls back safely
  process.env.ELEVENLABS_API_KEY = 'test-not-a-key';
  SV.setFetch(async (url, o) => { calls++; assert(/\/v1\/user\/subscription$/.test(url) && o.headers['xi-api-key']); return { ok: true, json: async () => ({ character_count: 2500, character_limit: 10000, next_character_count_reset_unix: 1767225600, tier: 'starter' }) }; });
  [, h] = await json('/api/health?fresh=1'); assert.deepStrictEqual([h.quota.available, h.quota.left, h.quota.limit], [true, 7500, 10000]);
  const [, t2] = await post('/api/settings/test', { service: 'elevenlabs' }); assert(t2.ok && /7,500 of 10,000/.test(t2.detail));
  SV.setFetch(async () => ({ ok: false, status: 401, json: async () => ({ detail: { message: 'invalid api key' } }) }));
  [, h] = await json('/api/health?fresh=1'); assert(!h.quota.available && /invalid api key/.test(h.quota.reason));
  delete process.env.ELEVENLABS_API_KEY; SV.setFetch(async () => { throw new Error('network is off in tests'); });
  ok('health & quota: no key → fallback, mocked subscription → characters left, API error → safe fallback (0 real requests)');

  // settings: saved to the scratch config, bad values dropped, the gate follows the length target
  const G = require('../pipeline/lib/gate');
  let [ss, st1] = await put('/api/settings', { voiceId: 'AbCdEf1234567890', voiceName: 'Test', tempo: 1.07, target: '50' });
  assert.strictEqual(ss, 200); assert.deepStrictEqual([st1.config.voiceId, st1.config.tempo, st1.config.target], ['AbCdEf1234567890', 1.07, '50']);
  assert.deepStrictEqual(G.WORDS, { min: 150, max: 171 }, 'an unmeasured voice: the generic ~50 s window (140-160), scaled by tempo 1.07');
  [, st1] = await put('/api/settings', { tempo: 9, target: '99', voiceId: 'bad id!', apiKey: 'sk-should-never-be-stored' });
  assert.deepStrictEqual([st1.config.tempo, st1.config.target, st1.config.voiceId], [1.07, '50', 'AbCdEf1234567890']);
  assert(!/sk-should/.test(fs.readFileSync(process.env.ANIMATE_CONFIG, 'utf8')), 'no key is ever written');
  await put('/api/settings', { target: '61', tempo: 1, voiceId: null });
  assert.deepStrictEqual(G.WORDS, { min: 135, max: 155 }, 'the default voice (Elliot, eleven_v3) reads ~2.05 words/s: its own window');
  await put('/api/settings', { voiceId: 'AbCdEf1234567890' });
  assert.deepStrictEqual(G.WORDS, { min: 180, max: 205 });
  await put('/api/settings', { voiceId: null });
  ok('settings: voice / tempo / length target saved (studio.config.json), bad values and keys dropped, gate follows the target and the voice profile');

  // publishing tracker: TikTok / Shorts toggles persist in episodes/publish-state.json
  const PUB = path.join(S.EPISODES, 'publish-state.json'), pubKeep = fs.existsSync(PUB) ? fs.readFileSync(PUB) : null;
  try {
    let [ps, pr1] = await put(`/api/episodes/${ep.slug}/publish`, { platform: 'tiktok', on: true });
    assert.strictEqual(ps, 200); assert(pr1.publish.tiktok > 0 && !pr1.publish.shorts);
    const [, sum] = await json(`/api/episodes/${ep.slug}`); assert(sum.posted && sum.publish.tiktok);
    [, pr1] = await put(`/api/episodes/${ep.slug}/publish`, { platform: 'tiktok', on: false }); assert(!pr1.publish.tiktok);
    [ps] = await put(`/api/episodes/${ep.slug}/publish`, { platform: 'myspace', on: true }); assert.strictEqual(ps, 400);
  } finally { if (pubKeep) fs.writeFileSync(PUB, pubKeep); else fs.rmSync(PUB, { force: true }); }
  ok('publish tracking: TikTok ✓ / Shorts ✓ saved per episode, unknown platform → 400');

  // post.txt edits: PUT /post → post.json + a rebuilt post.txt; episode.json untouched, no stage goes stale
  const PD = path.join(S.EPISODES, 'zz-test-post');
  fs.mkdirSync(PD, { recursive: true });
  try {
    fs.writeFileSync(path.join(PD, 'idea.json'), JSON.stringify({ slug: 'zz-test-post', title: 'Post test', hook: 'old hook' }));
    fs.writeFileSync(path.join(PD, 'episode.json'), JSON.stringify({ title: 'Post test', post: { caption: 'from the script', hashtags: ['#old'] } }));
    const st0 = S.stages('zz-test-post').map((x) => x.status).join();
    const epBefore = fs.readFileSync(path.join(PD, 'episode.json'), 'utf8');
    let [ps, pr] = await put('/api/episodes/zz-test-post/post', { caption: '  my new caption 💀 ', hashtags: ['storytime', '#relatable'] });
    assert.strictEqual(ps, 200); assert.strictEqual(pr.caption, 'my new caption 💀\n\n#storytime #relatable');
    const txt = fs.readFileSync(path.join(PD, 'post.txt'), 'utf8');
    assert(/^CAPTION: my new caption 💀$/m.test(txt) && /^HASHTAGS: #storytime #relatable$/m.test(txt));
    assert.strictEqual(fs.readFileSync(path.join(PD, 'episode.json'), 'utf8'), epBefore, 'episode.json untouched');
    assert.strictEqual(S.stages('zz-test-post').map((x) => x.status).join(), st0, 'no stage goes stale');
    // a later post stage keeps the edit
    require('../pipeline/lib/post').build({ root: S.ROOT, slug: 'zz-test-post', file: (...q) => path.join(PD, ...q) });
    assert(/^CAPTION: my new caption 💀$/m.test(fs.readFileSync(path.join(PD, 'post.txt'), 'utf8')));
    for (const bad of [{ caption: '' }, { caption: 'x'.repeat(2201) }, { caption: 'ok', hashtags: 'nope' }, { caption: 'ok', hashtags: ['#a b'] }, { caption: 'ok', hashtags: Array(31).fill('#a') }]) {
      [ps] = await put('/api/episodes/zz-test-post/post', bad); assert.strictEqual(ps, 400, JSON.stringify(bad).slice(0, 40));
    }
    [ps] = await put('/api/episodes/zz-no-such-ep/post', { caption: 'x' }); assert.strictEqual(ps, 404);
  } finally { fs.rmSync(PD, { recursive: true, force: true }); }
  ok('post.txt edits: saved to post.json + rebuilt post.txt, episode.json untouched (no stale stages), kept by the post stage, bad input → 400');

  // candidates: edit hook + twist (chosen → idea.json), 5 more needs a confirmation (402), voice locks the idea
  const CD = path.join(S.EPISODES, 'zz-test-cands');
  fs.mkdirSync(CD, { recursive: true });
  try {
    const cands = [0, 1, 2].map((i) => ({ title: `Idea ${i}`, premise: `p${i}`, hook: `h${i}`, twist: `t${i}`, scores: { hook: 8, fit: 8, escalation: 8, loop: 8 }, total: 32, valid: true, chosen: i === 1 }));
    fs.writeFileSync(path.join(CD, 'ideas-candidates.json'), JSON.stringify({ slug: 'zz-test-cands', candidates: cands }));
    fs.writeFileSync(path.join(CD, 'idea.json'), JSON.stringify({ slug: 'zz-test-cands', title: 'Idea 1', premise: 'p1', hook: 'h1', twist: 't1' }));
    let [cs, ce] = await put('/api/episodes/zz-test-cands/candidates/1', { hook: '  New   hook  ', twist: 'New twist' });
    assert.strictEqual(cs, 200); assert.strictEqual(ce.candidate.hook, 'New hook');
    const idea = JSON.parse(fs.readFileSync(path.join(CD, 'idea.json'), 'utf8')); assert.deepStrictEqual([idea.hook, idea.twist], ['New hook', 'New twist']);
    [cs] = await put('/api/episodes/zz-test-cands/candidates/0', { hook: 'other' }); assert.strictEqual(cs, 200);
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(CD, 'idea.json'), 'utf8')).hook, 'New hook', 'an unchosen edit leaves idea.json');
    [cs] = await put('/api/episodes/zz-test-cands/candidates/0', { hook: '   ' }); assert.strictEqual(cs, 400);
    [cs] = await put('/api/episodes/zz-test-cands/candidates/9', { hook: 'x' }); assert.strictEqual(cs, 404);
    const [ms, mb] = await post('/api/episodes/zz-test-cands/candidates/more', {}); assert.strictEqual(ms, 402); assert(/confirm/.test(mb.error));
    assert(!J.list().some((x) => x.kind === 'more'), 'nothing was queued');
    fs.mkdirSync(path.join(CD, 'voice'));
    [cs] = await put('/api/episodes/zz-test-cands/candidates/1', { hook: 'late' }); assert.strictEqual(cs, 409);
  } finally { fs.rmSync(CD, { recursive: true, force: true }); }
  ok('candidates: hook/twist edits (chosen → idea.json), empty → 400, “5 more” needs confirm (402), a voice locks the idea');

  {
  // Episode Studio: live validation of an unsaved script and the live canvas from it (both free, nothing saved)
  assert(cfg.catalog.props.length && cfg.catalog.sfx.includes('whoosh'), 'props + sfx in the catalogue for the dropdowns');
  const vs = S.list().find((e) => fs.existsSync(path.join(S.dirOf(e.slug), 'voice', 'words.json')) && fs.existsSync(path.join(S.dirOf(e.slug), 'episode.json')));
  assert(vs, 'a voiced episode exists');
  const EPF = path.join(S.dirOf(vs.slug), 'episode.json'), orig = fs.readFileSync(EPF, 'utf8');
  const draftEp = JSON.parse(orig);
  let [vst, v] = await post(`/api/episodes/${vs.slug}/validate`, draftEp);
  assert.strictEqual(vst, 200); assert(v.words > 0 && v.range.min && v.estSeconds > 0 && typeof v.inWindow === 'boolean');
  const broken = JSON.parse(orig), sh0 = broken.beats[1].shot || broken.beats[1].shots[0]; sh0.mood = 'zzz-mood';
  [vst, v] = await post(`/api/episodes/${vs.slug}/validate`, broken);
  const hit = v.errors.find((e) => /zzz-mood/.test(e.msg));
  assert(!v.ok && hit && hit.beat === 1, 'the error is mapped to its beat');
  [vst] = await post(`/api/episodes/${vs.slug}/validate`, { title: 'x' }); assert.strictEqual(vst, 400);
  const [ls, lv] = await post(`/api/episodes/${vs.slug}/live`, draftEp);
  assert.strictEqual(ls, 200); assert(lv.page.includes('/build/live/build/index.html') && lv.beats.length && lv.DURATION > 0 && Array.isArray(lv.MUSIC));
  assert.strictEqual((await get(lv.page)).status, 200); assert.strictEqual((await get(lv.page.replace(/index\.html.*$/, 'score.js'))).status, 200);
  const [ls2] = await post(`/api/episodes/${vs.slug}/live`, { beats: 'nope' }); assert.strictEqual(ls2, 422);
  assert.strictEqual(fs.readFileSync(EPF, 'utf8'), orig, 'validate and live never write episode.json');
  fs.rmSync(path.join(S.dirOf(vs.slug), 'build', 'live'), { recursive: true, force: true });
  const [pp] = await post(`/api/episodes/${vs.slug}/produce`, { from: 'voice', to: 'voice', redo: true }); assert.strictEqual(pp, 402, 'a fresh take needs paid: true');
  ok(`episode studio: validate (${v.errors.length} beat-mapped issues on a broken draft, 400 without beats), live canvas page (422 on a bad draft), nothing saved`);
  }
  // Audio Manager on a temp copy of assets/audio: upload → normalized (44.1 kHz, silence trimmed, -1 dBFS peak) +
  // SOURCES.md row, list sources, serve the file, revert to synth; bad names / types / bytes refused
  {
    const { execFileSync } = require('child_process'), os = require('os');
    const T = fs.mkdtempSync(path.join(os.tmpdir(), 'audio-test-')), AD = path.join(T, 'audio');
    fs.mkdirSync(path.join(AD, 'sfx'), { recursive: true }); fs.mkdirSync(path.join(AD, 'music'));
    fs.copyFileSync(path.join(S.ROOT, 'assets/audio/SOURCES.md'), path.join(AD, 'SOURCES.md'));
    fs.copyFileSync(path.join(S.ROOT, 'assets/audio/sfx/pop.wav'), path.join(AD, 'sfx/pop.wav'));
    const keepDir = process.env.ANIMATE_AUDIO_DIR; process.env.ANIMATE_AUDIO_DIR = AD;
    const AU = require('./audio');
    try {
      const tone = path.join(T, 'tone.wav'); // 0.5 s of silence, then a 1 s sine at -10 dB, 48 kHz
      execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono:d=0.5', '-f', 'lavfi', '-i', 'sine=f=440:d=1:sample_rate=48000', '-filter_complex', '[1]volume=-10dB[s];[0][s]concat=n=2:v=0:a=1', tone]);
      const up = (kind, name, buf, fn) => json(`/api/audio/${kind}/${name}`, { method: 'PUT', headers: { 'x-filename': encodeURIComponent(fn) }, body: buf });
      let [as, ab] = await json('/api/audio');
      assert.strictEqual(as, 200); assert.strictEqual(ab.music.length, 6); assert.strictEqual(ab.sfx.length, 21);
      assert.strictEqual(ab.sfx.find((x) => x.name === 'pop').source, 'cc0'); assert.strictEqual(ab.sfx.find((x) => x.name === 'boing').source, 'synth');
      let [us, ub] = await up('sfx', 'boing', fs.readFileSync(tone), 'my boing.wav');
      assert.strictEqual(us, 200, JSON.stringify(ub));
      const pr = AU.probe(path.join(AD, 'sfx/boing.wav'));
      assert.strictEqual(pr.rate, 44100); assert(Math.abs(pr.duration - 1) < 0.05, `leading silence trimmed (${pr.duration} s)`);
      assert(Math.abs(AU.peak(path.join(AD, 'sfx/boing.wav')) + 1) <= 0.3, 'peak at -1 dBFS');
      assert(/\| `sfx\/boing\.wav` \| my boing\.wav \|/.test(fs.readFileSync(path.join(AD, 'SOURCES.md'), 'utf8')), 'SOURCES.md row');
      [us] = await up('music', 'tense', fs.readFileSync(tone), 't.wav'); assert.strictEqual(us, 200);
      assert(fs.existsSync(path.join(AD, 'music/tense.mp3')) && AU.probe(path.join(AD, 'music/tense.mp3')).codec === 'mp3', 'music → mp3');
      [, ab] = await json('/api/audio'); assert.strictEqual(ab.sfx.find((x) => x.name === 'boing').source, 'custom');
      assert.strictEqual((await get('/api/audio/sfx/boing/file')).status, 200); assert.strictEqual((await get('/api/audio/sfx/zap/file')).status, 404);
      [us] = await up('sfx', 'nope', fs.readFileSync(tone), 'a.wav'); assert.strictEqual(us, 400);
      [us] = await up('sfx', 'zap', fs.readFileSync(tone), 'a.ogg'); assert.strictEqual(us, 415);
      [us] = await up('sfx', 'zap', Buffer.from('not audio at all'), 'a.wav'); assert.strictEqual(us, 422);
      assert(!fs.existsSync(path.join(AD, 'sfx/zap.wav')), 'a refused upload leaves nothing');
      let [rs] = await json('/api/audio/sfx/boing', { method: 'DELETE' }); assert.strictEqual(rs, 200);
      assert(!fs.existsSync(path.join(AD, 'sfx/boing.wav')) && !/sfx\/boing/.test(fs.readFileSync(path.join(AD, 'SOURCES.md'), 'utf8')), 'file and row gone');
      [rs] = await json('/api/audio/sfx/boing', { method: 'DELETE' }); assert.strictEqual(rs, 404);
    } finally { if (keepDir) process.env.ANIMATE_AUDIO_DIR = keepDir; else delete process.env.ANIMATE_AUDIO_DIR; fs.rmSync(T, { recursive: true, force: true }); }
    ok('audio manager: upload normalized (44.1 kHz, silence trimmed, −1 dBFS, music → mp3) + SOURCES.md, revert to synth, 400/415/422 refused');
  }
  assert.strictEqual(calls, 2, 'only the two mocked quota reads');

  server.close(); console.log('all good'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
