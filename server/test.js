// Smoke test of the studio server: API shape, stage states, file serving with ranges, path safety,
// validation of hand edits, and a real (fast) job through the queue: the qa stage of an example episode.
//   node server/test.js
const assert = require('assert');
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

  server.close(); console.log('all good'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
