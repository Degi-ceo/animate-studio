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
  assert(d.paused && d.paused.stage === 'qa');
  ok(`job through the queue: qa → ${d.paused.kind}${d.paused.reasons.length ? ` (${d.paused.reasons.join('; ')})` : ''}`);
  fs.writeFileSync(path.join(S.dirOf(ep.slug), 'qa.txt'), keep);
  fs.writeFileSync(path.join(S.dirOf(ep.slug), 'studio.json'), JSON.stringify(before, null, 2));

  server.close(); console.log('all good'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
