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
// onset snap: a whispered word whose soft start the STT missed keeps all of it (no cut may touch it)
{
  const L = 3.2, wp = new Float32Array(Math.round(L * SR)), tone = (a, b, amp) => { for (let i = Math.round(a * SR); i < Math.round(b * SR); i++) wp[i] = amp * Math.sin(2 * Math.PI * 180 * i / SR); };
  tone(0.10, 0.60, 0.5); // a loud word
  tone(1.70, 1.92, 0.004); tone(1.92, 2.40, 0.03); // a whisper (-24 dB under the loud word) with a breathy lead (-42 dB) the STT missed
  const ws = [{ text: 'loud', start: 0.10, end: 0.60 }, { text: 'me', start: 1.92, end: 2.40 }];
  const sn = T.snapOnsets(wp, ws);
  assert.strictEqual(sn.moved, 1); assert.strictEqual(sn.words[0].start, 0.10, 'an accurate start stays');
  assert(sn.words[1].start <= 1.70 - T.ONSET.margin + 0.011 && sn.words[1].start >= 1.70 - T.ONSET.margin - 0.011, `whisper start snapped to its onset - margin (${sn.words[1].start})`);
  const rw = T.tighten(wp, ws, [{ words: [0, 0] }, { words: [1, 1] }], T.options({ tempo: 1.0 }));
  assert(rw.cuts.every(([a, b]) => b <= 1.70 - 0.05 || a >= 2.40), `no cut reaches into the whisper: ${JSON.stringify(rw.cuts)}`);
  const energy = (x, a, b) => { let e = 0; for (let i = Math.round(a * SR); i < Math.round(b * SR); i++) e += x[i] * x[i]; return e; };
  const m2 = T.mapper(rw.cuts), kept = energy(rw.pcm, m2(1.70), m2(2.40)) / energy(wp, 1.70, 2.40);
  assert(kept > 0.98, `the whisper keeps ${(kept * 100).toFixed(1)} % of its energy`);
  const raw = T.tighten(wp, ws, [{ words: [0, 0] }, { words: [1, 1] }], Object.assign(T.options({ tempo: 1.0 }), { snap: false }));
  assert(raw.cuts.some(([, b]) => b > 1.70), 'without the snap the cut would clip the soft lead (the case this guards)');
  const early = T.snapOnsets(wp, [ws[0], { text: 'me', start: 1.20, end: 2.40 }]); // STT starts it 0.5 s early, in the silence
  assert(Math.abs(early.words[1].start - (1.70 - T.ONSET.margin)) < 0.011 && early.later === 1, `an early start moves on to the onset - margin (${early.words[1].start})`);
  ok(`onset snap: a whisper's missed soft start is kept (${(kept * 100).toFixed(1)} % energy), accurate starts untouched`);
}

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
// ---- sceneState: validated, normalised, and the notes it overrides are refused ----
{
  const V = require('./lib/episode');
  const ep = (ss, shots) => ({ title: 'T', slug: 't', sceneState: ss, beats: [{ say: 'I open the fridge again.', shots: shots || [{ scene: 'kitchen', note: ['NO', 'SNACKING', 'AFTER 8'] }] }] });
  assert.deepStrictEqual(V.validate(ep({ kitchen: { fridge: 'empty', note: 'NO SNACKING AFTER 8' } })), [], 'a good sceneState passes (string note)');
  const bad = V.validate(ep({ kitchen: { fridge: 'half', note: ['a', 'b', 'c', 'd'], light: 1 }, garage: {} }));
  assert(bad.some((e) => /sceneState.kitchen.fridge: one of empty\|full/.test(e)) && bad.some((e) => /kitchen.note/.test(e)) && bad.some((e) => /kitchen.light: unknown/.test(e)) && bad.some((e) => /sceneState.garage: unknown/.test(e)), 'bad fridge, 4-line note, unknown field and place');
  assert.deepStrictEqual(V.normalize(ep({ kitchen: { note: 'no more midnight snacks!!' } })).sceneState.kitchen.note, ['NO MORE', 'MIDNIGHT', 'SNACKS!!'], 'a string note is wrapped into fridge-note lines');
  const n = V.normalize(ep({ kitchen: { fridge: 'empty', note: 'NO MORE MIDNIGHT SNACKS!!' } }));
  assert(R.episode(n).errors.some((e) => /note: "NO SNACKING AFTER 8" differs from sceneState.kitchen.note/.test(e)), 'a shot note that contradicts sceneState is an error');
  const loose = V.normalize(ep(undefined, [{ scene: 'kitchen', note: ['NO', 'SNACKING'] }, { scene: 'kitchen', at: 'fridge', note: ['NO MORE', 'SNACKS'] }]));
  assert(R.episode(loose).warnings.some((w) => /the fridge note changes between shots/.test(w)), 'two different notes without sceneState: a warning');
  assert(V.validate(ep(undefined, [{ scene: 'kitchen', companion: 'cat', targetSide: 'up' }])).some((e) => /targetSide/.test(e)), 'targetSide is left|right');
  assert(V.validate(ep(undefined, [{ scene: 'sofa', companion: 'cat' }])).some((e) => /cannot draw a companion/.test(e)), 'companion only in sets that draw one');
  assert.deepStrictEqual(V.validate(ep(undefined, [{ scene: 'kitchen', companion: { who: 'cat', pose: 'judging' } }])), [], 'kitchen companion cat with a pose passes');
  ok('sceneState: schema, note wrapping, contradicting / drifting notes, companion and targetSide');
}

// ---- acting: face follows the voice tag, no double phone, gestures aim at the set's target ----
{
  const A = require('./lib/acting');
  const beats = [{ say: '[deadpan] Maybe something appeared.' }, { say: '[sighs] Fine.' }, { say: 'Buy food.' }, { say: '[deadpan] Still nothing.' }];
  const shots = [
    { beat: 0, scene: 'kitchen', mood: 'dreamy', action: 'reach', turn: 0.5, fx: [] },
    { beat: 1, scene: 'sofa', mood: 'happy', action: 'idle', fx: [] },
    { beat: 2, scene: 'kitchen', mood: 'shocked', action: 'hold', prop: 'phone', phone: { app: 'Reminder', big: 'BUY FOOD' }, fx: [] },
    { beat: 3, scene: 'kitchen', mood: 'happy', contrast: true, action: 'point', targetSide: 'right', fx: [] },
    { beat: 0, scene: 'card', mood: 'happy', fx: [] },
  ];
  A.apply(shots, beats);
  assert.deepStrictEqual([shots[0].mood, shots[0].auto.mood], ['deadpan', 'dreamy'], '[deadpan] turns a dreamy smile into the flat deadpan face');
  assert.deepStrictEqual([shots[0].targetSide, shots[0].turn, shots[0].auto.turn], ['left', -0.5, 0.5], 'kitchen reach aims left and the body turns with it');
  assert.strictEqual(shots[1].mood, 'tired', '[sighs] → tired');
  assert.deepStrictEqual([shots[2].action, shots[2].prop, shots[2].auto.action, shots[2].idle], ['idle', undefined, 'hold', 'plain'], 'a phone overlay drops the phone in his hand and keeps his hands calm');
  assert.deepStrictEqual([shots[3].mood, shots[3].targetSide, shots[3].auto], ['happy', 'right', undefined], 'contrast: true keeps the smile; an explicit targetSide stays');
  assert.strictEqual(shots[4].mood, 'happy', 'a card has no face to correct');
  const R2 = require('./lib/rules'), V = require('./lib/episode');
  const w = R2.episode(V.normalize({ title: 'T', beats: [{ say: '[deadpan] Great.', shot: { scene: 'stand', mood: 'excited' } }] })).warnings;
  assert(w.some((x) => /"excited" on a \[deadpan\] line/.test(x)), 'check warns about the smile on a deadpan line');
  ok('acting: [deadpan]/[sighs] faces, no double phone, reach/point aim + turn, contrast opt-out');
}

// ---- R1 rules: HUD labels and counts, a title that only repeats the caption, a stamp lost in the cut ----
{
  const V = require('./lib/episode');
  const ep = V.normalize({ title: 'T', hud: [{ label: 'EXCUSES', value: '2' }], beats: [
    { say: 'Hook line here.', shot: { scene: 'stand', title: 'HOOK LINE HERE' } },
    { say: 'Plans got cancelled.', shot: { scene: 'stand', title: 'PLANS GOT CANCELLED', hud: { EXCUSES: '3' } } },
    { say: 'One more.', shot: { scene: 'stand', hud: { EXCUSES: '1', MOOD: 'bad' } } },
    { say: 'Loop line.', shot: { scene: 'stand', title: 'LOOP LINE' } },
  ] });
  const r = R.episode(ep);
  assert(r.errors.some((e) => /beats\[2\]\.hud\.MOOD: no such HUD label/.test(e)), 'an unknown HUD label is an error');
  assert(r.warnings.some((w) => /EXCUSES: the count goes down \(3 → 1\)/.test(w)), 'a falling count is a warning');
  assert(r.warnings.some((w) => /beats\[1\]\.title: "PLANS GOT CANCELLED" only repeats the caption/.test(w)), 'a title equal to its caption is a warning');
  assert(!r.warnings.some((w) => /beats\[(0|3)\]\.title/.test(w)), 'the hook and loop titles are exempt');
  const tw = R.timeline({ SHOTS: [{ beat: 0, at: 0, end: 2, stamps: [{ text: 'SWISH', t: 1.8 }, { text: '', t: 1.9 }] }, { beat: 1, at: 2, end: 4, stamps: [{ text: 'OK', t: 2.5 }] }], SFX: [] }).warnings;
  assert.strictEqual(tw.filter((w) => /stamp lands/.test(w)).length, 1); assert(/"SWISH" stamp lands 0\.20 s before the cut/.test(tw.join('\n')));
  ok('rules: HUD label error + falling count, title = caption (hook/loop exempt), stamp in the last 0.4 s of a shot');
}

// ---- plan: the planner re-stages but never re-writes ----
{
  const P = require('./stages/plan');
  const before = { title: 'T', voice: { tempo: 1.1 }, sceneState: { kitchen: { fridge: 'empty' } }, hud: [{ label: 'A', value: '1' }], missing_assets: ['gym bag'],
    beats: [{ say: '[deadpan] One two three.', pause: true, shot: { scene: 'card', card: { big: 'NOPE' } } }, { say: 'Four five.', shot: { scene: 'stand' } }] };
  const plan = { beats: [{ say: 'One two three.', shot: { scene: 'card', card: { big: 'NOPE' }, fx: ['grey'] } }, { say: 'Four five.', shots: [{ scene: 'sofa' }, { at: 'five', scene: 'stand' }] }], missing_assets: ['a lemon'], voice: { tempo: 1.3 }, sceneState: {} };
  const ep = P.freeze(before, plan);
  assert.strictEqual(ep.beats[0].say, '[deadpan] One two three.', 'the tagged words come back exactly'); assert.strictEqual(ep.beats[0].pause, true);
  assert.deepStrictEqual([ep.voice, ep.sceneState, ep.hud, ep.missing_assets], [before.voice, before.sceneState, before.hud, ['gym bag']], 'voice, sceneState, HUD and missing_assets stay the writer\'s');
  assert.deepStrictEqual(ep.beats[0].shot.fx, ['grey'], 'the picture is the planner\'s');
  const changed = JSON.parse(JSON.stringify(plan)); changed.beats[0].shot.card.big = 'YES';
  assert(P.problems(before, changed, [{ text: 'x', start: 0, end: 1 }]).some((e) => /card text was changed/.test(e)), 'a changed card text goes back to Claude');
  ok('plan: say/tags/pause, voice, sceneState, HUD, missing_assets frozen; card text checked; rules warnings go to repair');
}

// ---- the write prompt's reference episode is a passing episode ----
{
  const fs = require('fs'), path = require('path'), V = require('./lib/episode'), ex = JSON.parse(fs.readFileSync(path.join(__dirname, '../examples/reference/episode.json'), 'utf8'));
  assert.deepStrictEqual(V.validate(ex), [], 'schema');
  assert.deepStrictEqual(R.episode(V.normalize(JSON.parse(JSON.stringify(ex)))).errors, [], 'rules');
  const words = ex.beats.reduce((n, b) => n + V.stripTags(b.say).split(/\s+/).filter(Boolean).length, 0);
  assert(words >= 135 && words <= 155, `${words} words: inside the measured voice's window`);
  assert(fs.readFileSync(path.join(__dirname, 'stages/write.js'), 'utf8').includes('examples/reference/episode.json'));
  ok(`write prompt example: a passing episode (${ex.beats.length} beats, ${words} words)`);
}

// ---- voice tempo profile: the word window follows the voice that will read it ----
{
  const CF = require('./lib/config'), G = require('./lib/gate');
  const elliot = { voice: { id: CF.ELLIOT, model: 'eleven_v3' } };
  assert.deepStrictEqual(CF.profile(elliot).words, { min: 135, max: 155 }, 'Elliot on eleven_v3, 61 s+: 135-155 words at 1.0x');
  assert.strictEqual(CF.profile(elliot).wps, 2.05);
  const sec = (n) => n / CF.profile(elliot).wps;
  assert(sec(135) >= 65 && sec(155) <= 76, 'the window reads ≈ 65-75 s');
  assert.deepStrictEqual(CF.profile({ voice: { id: CF.ELLIOT, model: 'eleven_v3', tempo: 1.1 } }).words, { min: 149, max: 171 }, 'tempo 1.1 widens it 10%');
  assert.deepStrictEqual(CF.profile({ voice: { id: 'SomeOtherVoice123', model: 'eleven_v3' } }).words, { min: 180, max: 205 }, 'an unmeasured voice: the generic window');
  assert.deepStrictEqual(CF.profile({ voice: { id: CF.ELLIOT, model: 'eleven_multilingual_v2' } }).words, { min: 180, max: 205 }, 'the profile is per voice AND model');
  const words = (n) => ({ title: 'T', voice: elliot.voice, beats: [{ say: Array(n).fill('word').join(' '), shot: { scene: 'stand' } }] });
  assert(G.script(words(196)).some((e) => /196 spoken words, must be 135-155 for Elliot/.test(e)), 'the gate refuses 196 words for Elliot');
  assert(!G.script(words(145)).some((e) => /spoken words/.test(e)), '145 words pass');
  ok('voice profile: Elliot/eleven_v3 135-155 words (2.05 w/s), tempo scaling, generic fallback, gate message');
}

// ---- sound: SFX and music dip 3-6 dB under the voice ----
{
  const S = require('./stages/sound');
  for (const k of ['music', 'sfx']) { const db = S.duckDb(S.DUCK[k]); assert(db <= -3 && db >= -6, `${k} ducks ${db} dB`); }
  const MIX = require('../studio/engine/audio/mix'), SR = 48000, n = SR * 2;
  const bus = (fill) => { const b = { n, L: new Float32Array(n), R: new Float32Array(n) }; for (let i = 0; i < n; i++) { b.L[i] = b.R[i] = fill(i); } return b; };
  const key = bus((i) => (i > SR ? 0.6 * Math.sin(i / 7) : 0)), sfx = bus((i) => 0.5 * Math.sin(i / 3));
  MIX.duck([sfx], key, S.DUCK.sfx);
  const rms = (a, from, to) => { let s = 0; for (let i = from; i < to; i++) s += a[i] * a[i]; return Math.sqrt(s / (to - from)); };
  const dip = 20 * Math.log10(rms(sfx.L, SR + SR / 2, n) / rms(sfx.L, 0, SR / 2));
  assert(dip < -3 && dip > -6, `sfx under a word: ${dip.toFixed(1)} dB`);
  ok(`sound: music ${S.duckDb(S.DUCK.music)} dB / sfx ${S.duckDb(S.DUCK.sfx)} dB under the voice (measured ${dip.toFixed(1)} dB)`);
}

// ---- QA glitches: camera effects raise the bar on their own frames only ----
{
  const RD = require('./stages/render');
  const d = new Float32Array(300).fill(1); d[100] = 9; d[200] = 9; d[230] = 40;
  const tl = { SHOTS: [{ at: 0, end: 6, camMove: 'static', fx: [] }, { at: 6, end: 10, camMove: 'handheld', fx: ['speedLines'] }], TITLES: [], TIMES: [], PHONES: [], FLASH: [], REWIND: [], HUD: [], SFX: [] };
  const g = RD.flag(d, tl, 30);
  assert.strictEqual(g.length, 2, 'a jump on a plain shot and a big one in a handheld shot');
  assert(Math.abs(g[0].from - 101 / 30) < 1e-6 && !g[0].camFx, 'the plain-shot jump is caught');
  assert(g[1].camFx && g[1].peak === 40, 'a real glitch inside the handheld shot is still caught');
  ok('qa glitches: handheld / speedLines / punch-in frames need a 2.5× bigger jump; real ones still caught');
}

// ---- doctor: no secret ever printed, bad shapes and permissions reported, nothing deleted ----
{
  (async () => {
    const D = require('./lib/doctor'), fs = require('fs'), os = require('os'), path = require('path');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'doctor-')), scratch = path.join(tmp, 'scratchpad');
    fs.mkdirSync(scratch); fs.writeFileSync(path.join(scratch, '.anthropic.env'), 'x', { mode: 0o600 }); fs.writeFileSync(path.join(scratch, 'notes.txt'), 'x');
    const AK = 'sk-ant-api03-' + 'A'.repeat(40), EK = 'sk_' + 'b'.repeat(48);
    const calls = [];
    const fetchFn = async (url) => { calls.push(url); return /elevenlabs/.test(url) ? { ok: false, status: 401, json: async () => ({ detail: { status: 'missing_permissions', message: 'The API key you used is missing the permission user_read' } }) } : { ok: true, status: 200, json: async () => ({ data: [] }) }; };
    const list = await D.run({ root: tmp, env: { ANTHROPIC_API_KEY: AK, ELEVENLABS_API_KEY: EK }, fetchFn, scratch: [scratch], git: false });
    const txt = D.format(list);
    assert(!txt.includes(AK) && !txt.includes(EK) && !/AAAAAAAA|bbbbbbbb/.test(txt), 'no key text is printed');
    assert(/ANTHROPIC_API_KEY: set \(env\), 53 chars, starts sk-ant-: accepted/.test(txt), 'the Claude key: accepted by the free model list');
    assert(/user_read/.test(txt) && list.find((x) => /ELEVENLABS/.test(x.msg)).level === 'warn', 'ElevenLabs without user_read: a warning');
    assert(/voice stage: ElevenLabs API/.test(txt), 'TTS mode: API');
    assert(/\.anthropic\.env \(mode 600\)/.test(txt) && !/notes\.txt/.test(txt), 'the temp key file is named, other files are not');
    assert(fs.existsSync(path.join(scratch, '.anthropic.env')), 'doctor never deletes');
    assert.strictEqual(calls.length, 2, 'only the two free status reads');
    const bad = D.format(await D.run({ root: tmp, env: { ANTHROPIC_API_KEY: 'sk-ant-short key', ELEVENLABS_API_KEY: '' }, offline: true, scratch: [], git: false }));
    assert(/whitespace/.test(bad) && /connector route/.test(bad) && /--audio/.test(bad), 'whitespace in a key; no ElevenLabs key → connector route');
    fs.rmSync(tmp, { recursive: true, force: true });
    ok('doctor: masked keys, free status reads (user_read), TTS route, temp key files named and kept');
    console.log('pipeline: all good');
  })().catch((e) => { console.error(e); process.exit(1); });
}
