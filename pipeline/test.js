// Unit tests for the pipeline's pure parts: voice tightening and the story rules.  node pipeline/test.js
process.env.ANIMATE_CONFIG = require('path').join(require('os').tmpdir(), `animate-test-config-${process.pid}.json`); // a local Settings choice never changes what the tests check
const assert = require('assert');
const T = require('./lib/tighten');
const R = require('./lib/rules');
const ok = (m) => console.log('✓', m);

// ---- tighten: a synthetic take: tone "words" with silences between them ----
const SR = T.SR;
const segs = [[0.10, 0.50], [0.60, 1.00], [2.00, 2.40], [2.55, 2.90], [4.40, 4.80]]; // words (s)
const pcm = new Float32Array(Math.round(5.2 * SR));
for (const [a, b] of segs) for (let i = Math.round(a * SR); i < Math.round(b * SR); i++) pcm[i] = 0.5 * Math.sin(2 * Math.PI * 220 * i / SR);
const words = segs.map(([start, end], k) => ({ text: 'w' + k, start, end }));
const beats = [{ words: [0, 1] }, { words: [2, 3] }, { words: [4, 4], pause: true }]; // beat starts: word 2, word 4 (pause)
const opt = T.options({ tempo: 1.1 });
const r = T.tighten(pcm, words, beats, opt);

const src = T.options({}).tempo; assert.strictEqual(src, 1.0, 'default tempo is 1.0');
for (let i = 1; i < r.words.length; i++) assert(r.words[i].start >= r.words[i - 1].end, 'word times stay in order');
r.words.forEach((w, i) => assert(w.end - w.start > 0, `word ${i} keeps a length`));
// every word keeps its length (only scaled by tempo): nothing was cut out of a word
r.words.forEach((w, i) => assert(Math.abs((w.end - w.start) * 1.1 - (segs[i][1] - segs[i][0])) < 0.002, `word ${i} not cut`));
// the cut audio is exactly as long as the original minus the cuts
assert(Math.abs(r.pcm.length / SR - (pcm.length / SR - r.removed)) < 0.002, 'length = original - cuts');
// pauses after cutting (before tempo): in-beat ≤ 0.15, between beats ≤ 0.2, before a pause beat ≤ 0.4 (+ guard slack)
const gap = (i) => (r.words[i].start - r.words[i - 1].end) * 1.1;
assert(gap(2) <= 0.2 + 0.01 && gap(2) >= 0.15, `between beats ${gap(2).toFixed(3)}`);
assert(gap(4) <= 0.4 + 0.01 && gap(4) >= 0.35, `pause beat ${gap(4).toFixed(3)}`);
assert(gap(1) <= 0.15 + 0.001, 'short in-beat gap untouched');
assert(r.words[0].start * 1.1 <= 0.06, 'lead-in trimmed');
ok(`tighten: ${r.removed.toFixed(2)} s of silence cut, words intact, gaps ${[1, 2, 3, 4].map((i) => gap(i).toFixed(2)).join('/')}`);
// the time map is monotonic
const m = T.mapper(r.cuts); let prev = -1;
for (let t = 0; t < 5.2; t += 0.005) { const y = m(t); assert(y >= prev - 1e-9, 'map is monotonic'); prev = y; }
ok('time map is monotonic');
// idempotent: always from the original, same result
const r2 = T.tighten(pcm, words, beats, opt);
assert.deepStrictEqual(r2.words, r.words); assert.deepStrictEqual(r2.cuts, r.cuts);
ok('same input → same output (vo.mp3 is always rebuilt from vo.raw.mp3: never 1.1 × 1.1)');
// tempo divides every time
const r1 = T.tighten(pcm, words, beats, T.options({ tempo: 1.0 }));
r1.words.forEach((w, i) => assert(Math.abs(w.start / 1.1 - r.words[i].start) < 0.002));
ok('tempo 1.1 scales word times by 1/1.1');

// ---- rules ----
assert.strictEqual(R.partOfDay('6:00 AM'), 'morning');
assert.strictEqual(R.partOfDay('10:00 PM'), 'evening');
assert.strictEqual(R.partOfDay('Midnight'), 'small_hours');
assert.strictEqual(R.partOfDay('2:00 AM'), 'small_hours');
assert.strictEqual(R.partOfDay('6:09'), 'morning');
const shot = (s) => ({ beats: [{ say: 'x', shots: [Object.assign({ scene: 'stand' }, s)] }] });
assert.strictEqual(R.episode(shot({ time: 'evening', clock: '6:00 AM' })).errors.length, 1, '6 AM in the evening refused');
assert.strictEqual(R.episode(shot({ time: 'night', clock: '10:00 PM' })).errors.length, 0, '10 PM at night ok');
assert.strictEqual(R.episode(shot({ time: 'dawn', bedClock: '6:18' })).errors.length, 0, 'bedside 6:18 at dawn ok');
assert.strictEqual(R.episode(shot({ prop: 'dumbbell' })).errors.length, 1, 'unknown prop refused');
assert.strictEqual(R.episode(shot({ scene: 'insert', object: 'gym bag' })).errors.length, 1, 'unknown object refused');
assert.strictEqual(R.episode(shot({ title: 'X', clock: '6:00 AM', time: 'dawn' })).errors.length, 1, 'title + clock refused');
const tl = { SHOTS: [{ at: 0, end: 1, beat: 0 }, { at: 1, end: 1.5, beat: 1 }], SFX: [{ t: 1, name: 'pop' }, { t: 2, name: 'pop' }] };
const tr = R.timeline(tl);
assert.strictEqual(tr.errors.length, 1, 'shot under 0.65 s refused'); assert.strictEqual(tr.warnings.length, 1, 'pop spam warned');
const seq = (shots) => ({ beats: shots.map((x) => ({ say: 'x', shots: [Object.assign({ scene: 'sofa' }, x)] })) });
assert.strictEqual(R.episode(seq([{ time: 'day', clock: '11:58 AM' }, { time: 'evening' }])).errors.length, 1, 'night falls with no clock or jump: refused');
assert.strictEqual(R.episode(seq([{ time: 'day', clock: '11:58 AM' }, { time: 'evening', in: 'whip' }])).errors.length, 0, 'a whip is a time jump');
assert.strictEqual(R.episode(seq([{ time: 'dawn', bedClock: '6:00' }, { time: 'night', timeJump: true }])).errors.length, 0, 'timeJump: true is deliberate');
ok('rules: clock vs time, time continuity, catalogue, title+clock, min shot, pop spam');

// ---- camera director: punch-ins rationed, push/drift alternate, the opening eases in, explicit moves kept ----
const D = require('./lib/direct');
{
  const W = [['so', 0.5], ['BOOM', 1.2], ['and', 2.0], ['BOOM', 2.4], ['then', 4.0], ['BOOM', 6.5], ['BOOM', 9.8]].map(([text, start]) => ({ text, start, end: start + 0.3 }));
  const S = [{ at: 0, end: 2, cam: 'close', fx: [], stamps: [] }, { at: 2, end: 4.5, cam: 'close', fx: [], stamps: [] }, { at: 4.5, end: 7, cam: 'medium', fx: [], stamps: [] },
    { at: 7, end: 9.5, cam: 'wide', fx: [], stamps: [] }, { at: 9.5, end: 11, camMove: 'crash', fx: [], stamps: [] }];
  D.direct(S, W, new Set(['boom']));
  assert.strictEqual(S[0].camMove, 'open', 'the first shot eases in');
  assert.deepStrictEqual(S[0].punchIns, [1.2], 'a punch word gets a punch-in');
  assert.strictEqual(S[1].punchIns, undefined, 'none within 2.5 s of the last one');
  assert.notStrictEqual(S[1].camMove, S[2].camMove, 'no move twice in a row');
  assert.strictEqual(S[3].camMove, 'drift', 'a wide shot drifts, never pushes');
  assert.strictEqual(S[4].camMove, 'crash', "the writer's move is kept");
  assert.strictEqual(S[4].punchIns, undefined, 'no punch-in on top of a crash');
  const all = S.flatMap((x) => x.punchIns || []); for (let i = 1; i < all.length; i++) assert(all[i] - all[i - 1] >= D.PUNCH_GAP, 'punch-ins 2.5 s apart');
  ok('director: opening ease-in, rationed punch-ins, push/drift alternation, explicit moves kept');
}

// ---- phone kinds: chat / story validated (bubble length, who, words, story scene) ----
{
  const V = require('./lib/episode');
  const ep = (phone, extra) => ({ title: 'T', slug: 't', cast: { hero: 'me' }, beats: [{ say: 'Sam texts me back.', shots: [Object.assign({ scene: 'sofa', action: 'phone', phone }, extra)] }] });
  const errs = (phone, extra) => V.validate(ep(phone, extra)).filter((e) => /phone|turn|idle/.test(e));
  assert.deepStrictEqual(errs({ kind: 'chat', name: 'Sam', msgs: [{ who: 'them', text: 'hey!!', at: 'texts' }], seen: true, seenAt: 'back' }), [], 'a good chat passes');
  assert.strictEqual(errs({ kind: 'chat', msgs: [{ who: 'bob', text: 'x'.repeat(41), at: 'pizza' }] }).length, 3, 'bad who, long bubble, foreign word');
  assert.strictEqual(errs({ kind: 'chat', msgs: [] }).length, 1, 'a chat needs messages');
  assert.strictEqual(errs({ kind: 'story', name: 'Sam', scene: 'moon' }).length, 1, 'unknown story scene');
  assert.strictEqual(errs({ kind: 'hologram' }).length, 1, 'unknown kind');
  assert.strictEqual(errs({ app: 'Alarm', big: '7:00' }).length, 0, 'the classic card still passes');
  assert.strictEqual(errs(null, { turn: 2, idle: 'moonwalk' }).length, 2, 'turn out of range, unknown idle');
  ok('phone kinds: chat / story validation, turn and idle fields');
}
console.log('pipeline: all good');
