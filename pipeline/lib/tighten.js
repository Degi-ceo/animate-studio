// Tighten a voiceover without re-recording it: shorten the silent pauses between words, then speed the
// whole read up (ffmpeg atempo: same pitch). Word times are moved with the exact same time map, so captions,
// lip-sync and cuts on words stay on the voice.
//
// It always works FROM the original take (voice/vo.raw.mp3 + words.raw.json) to vo.mp3 + words.json, so
// running it twice gives the same result: it can never speed the voice up twice.
const { spawnSync } = require('child_process');

const SR = 44100;
const DEFAULTS = { tempo: 1.0, gaps: { inBeat: 0.15, between: 0.2, pause: 0.4, lead: 0.05 } };
const WIN = 0.01; // RMS window, seconds
const GUARD = 0.02; // never cut closer than this to a sound
const FADE = 0.008; // tiny fade on both sides of each joint (no clicks)

function options(voice) {
  const v = voice || {};
  return { tempo: v.tempo ?? require('./config').read().tempo ?? DEFAULTS.tempo, gaps: Object.assign({}, DEFAULTS.gaps, v.gaps || {}) };
}

// quiet[k]: window k (WIN seconds) is below the threshold, relative to the loudest window of the take
function quietMap(pcm, db = -40) {
  const w = Math.round(WIN * SR), n = Math.floor(pcm.length / w), rms = new Float32Array(n);
  let top = 0;
  for (let k = 0; k < n; k++) { let s = 0; for (let i = k * w; i < (k + 1) * w; i++) s += pcm[i] * pcm[i]; rms[k] = Math.sqrt(s / w); top = Math.max(top, rms[k]); }
  const thr = top * Math.pow(10, db / 20);
  return Uint8Array.from(rms, (r) => (r < thr ? 1 : 0));
}

// cuts: [[a, b]] seconds of the ORIGINAL take to remove. limitAt(i): the longest pause allowed before word i.
// STT word edges are only roughly right (a word's "end" often runs on into the silence after it), so the
// cut is placed in the audio's own silence: the longest quiet run near the gap. A second, looser threshold
// also takes breaths, but only strictly between the STT words.
function planCuts(pcm, words, limitAt) {
  const strict = quietMap(pcm, -40), loose = quietMap(pcm, -30), cuts = [];
  const longest = (quiet, a, b) => {
    let best = null, run = null;
    for (let t = a; t < b; t += WIN) {
      const k = Math.min(quiet.length - 1, Math.max(0, Math.floor(t / WIN)));
      if (quiet[k]) { run = run || [t, t]; run[1] = t + WIN; } else run = null;
      if (run && (!best || run[1] - run[0] > best[1] - best[0])) best = run.slice();
    }
    return best;
  };
  const spanOf = (quiet, a, b) => { // first to last quiet window inside [a, b]
    let f = null, l = null;
    for (let t = a; t < b; t += WIN) if (quiet[Math.min(quiet.length - 1, Math.floor(t / WIN))]) { if (f == null) f = t; l = t + WIN; }
    return f == null ? null : [f, l];
  };
  for (let i = 0; i < words.length; i++) {
    const a = i === 0 ? 0 : words[i - 1].end, b = words[i].start, keep = limitAt(i);
    const from = i === 0 ? 0 : Math.max(words[i - 1].start + 0.12, a - 0.5);
    const runs = [longest(strict, from, b), b - a > 0.1 ? longest(loose, a + 0.03, b - 0.03) : null].filter(Boolean);
    if (!runs.length) continue;
    let best = runs.sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]))[0];
    const pause = Math.max(b - a, best[1] - best[0]);
    // a long pause with a breath in it (silence, breath, silence): take the breath out with it
    if (pause - (best[1] - best[0] - 2 * GUARD) > keep + 0.1 && b - a > 0.5) {
      const span = spanOf(strict, Math.max(a, from), b);
      if (span && span[1] - span[0] > best[1] - best[0]) best = span;
    }
    if (pause <= keep + 0.01) continue;
    const lo = best[0] + GUARD, hi = Math.min(best[1], b) - GUARD;
    const remove = Math.min(pause - keep, hi - lo);
    if (remove < 0.02) continue;
    const c0 = i === 0 ? hi - remove : (lo + hi) / 2 - remove / 2; // before the first word: cut from the front
    if (cuts.length && c0 < cuts[cuts.length - 1][1]) continue;
    cuts.push([c0, c0 + remove]);
  }
  return cuts;
}

// time in the original take -> time after the cuts (a time inside a cut lands on the joint)
function mapper(cuts) {
  return (t) => { let off = 0; for (const [a, b] of cuts) { if (t >= b) off += b - a; else if (t > a) { off += t - a; break; } else break; } return t - off; };
}

function applyCuts(pcm, cuts) {
  const keep = []; let p = 0;
  for (const [a, b] of cuts) { keep.push([p, Math.round(a * SR)]); p = Math.round(b * SR); }
  keep.push([p, pcm.length]);
  const out = new Float32Array(keep.reduce((s, [a, b]) => s + Math.max(0, b - a), 0));
  const f = Math.round(FADE * SR); let o = 0;
  keep.forEach(([a, b], k) => {
    for (let i = a; i < b; i++, o++) {
      let g = 1;
      if (k > 0 && i - a < f) g = (i - a) / f;
      if (k < keep.length - 1 && b - i <= f) g = Math.min(g, (b - i) / f);
      out[o] = pcm[i] * g;
    }
  });
  return out;
}

// STT word starts are only roughly right. Late (after a breathy "h" or a whispered lead-in): a cut planned up to
// that start would clip the soft sound. Early (inside the silence before the word): the pause before it cannot
// be cut. Each start moves to where the word's own sound begins, minus a safety margin:
//   sound = a 10 ms window at or above BOTH the word's peak -30 dB (relative to the word, so a whisper counts
//           like a shout) and the take's floor (-45 dB under its loudest window, so room noise never counts)
//   STT start on sound  -> walk back while it is still sound (the run that reaches it) and start there
//   STT start in quiet  -> walk forward to the first sound inside the word and start there
// then start = onset - 0.08 s, never before the previous word's end, and only when the move is at least 0.05 s.
const ONSET = { db: -30, floor: -45, margin: 0.08, min: 0.05, back: 0.35 };
function snapOnsets(pcm, words) {
  const w = Math.round(WIN * SR), n = Math.floor(pcm.length / w), R = new Float32Array(n);
  let top = 0;
  for (let k = 0; k < n; k++) { let s = 0; for (let i = k * w; i < (k + 1) * w; i++) s += pcm[i] * pcm[i]; R[k] = Math.sqrt(s / w); top = Math.max(top, R[k]); }
  const rms = (k) => (k < 0 || k >= n ? 0 : R[k]), floor = top * Math.pow(10, ONSET.floor / 20);
  let moved = 0, later = 0;
  const out = words.map((x, i) => {
    const prevEnd = i ? words[i - 1].end : 0, k0 = Math.floor(x.start / WIN + 1e-6), k1 = Math.max(k0 + 1, Math.ceil(x.end / WIN));
    let peak = 0; for (let k = k0; k < k1; k++) peak = Math.max(peak, rms(k));
    if (!peak) return x;
    const thr = Math.max(floor, peak * Math.pow(10, ONSET.db / 20)), sound = (k) => rms(k) >= thr;
    let k = k0;
    if (sound(k0)) {
      const lo = Math.max(Math.ceil(prevEnd / WIN), Math.floor((x.start - ONSET.back) / WIN));
      while (k - 1 >= lo && sound(k - 1)) k--;
      if (k === k0) return x; // the STT start is on the onset already: leave it (no extra silence before every word)
    } else {
      while (k < k1 && !sound(k)) k++;
      if (k >= k1) return x;
    }
    const start = Math.max(prevEnd, k * WIN - ONSET.margin), fwd = k > k0;
    if (fwd ? start - x.start < ONSET.min : x.start - start < ONSET.min) return x; // forward only ever later, back only earlier
    moved++; if (start > x.start) later++;
    return Object.assign({}, x, { start: Math.round(start * 1000) / 1000 });
  });
  return { words: out, moved, later };
}

// beats: per beat { words: [first, last], pause } in the order of the take
function tighten(pcm, words0, beats, opt) {
  const { gaps, tempo } = opt;
  const snap = opt.snap === false ? { words: words0, moved: 0 } : snapOnsets(pcm, words0), words = snap.words;
  const startsBeat = new Map();
  beats.forEach((b, bi) => { if (bi > 0 && b.words) startsBeat.set(b.words[0], b.pause ? gaps.pause : gaps.between); });
  const limitAt = (i) => (i === 0 ? gaps.lead : startsBeat.has(i) ? startsBeat.get(i) : gaps.inBeat);
  const cuts = planCuts(pcm, words, limitAt);
  const map = mapper(cuts);
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const out = words.map((w) => Object.assign({}, w, { start: r3(map(w.start) / tempo), end: r3(map(w.end) / tempo) }));
  return { pcm: applyCuts(pcm, cuts), words: out, cuts, removed: cuts.reduce((s, [a, b]) => s + b - a, 0), snapped: snap.moved };
}

const FF = () => process.env.FFMPEG || 'ffmpeg';
function decode(file) {
  const r = spawnSync(FF(), ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(SR), '-'], { maxBuffer: 2 ** 31 });
  if (r.status !== 0) throw new Error(`could not decode ${file}: ${String(r.stderr).trim()}`);
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length));
}
function encode(pcm, file, tempo) {
  const af = tempo !== 1 ? ['-af', `atempo=${tempo}`] : [];
  const r = spawnSync(FF(), ['-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', String(SR), '-i', '-', ...af, '-ar', String(SR), '-b:a', '192k', file], { input: Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength), maxBuffer: 2 ** 31 });
  if (r.status !== 0) throw new Error(`could not write ${file}: ${String(r.stderr).trim()}`);
}

module.exports = { tighten, planCuts, snapOnsets, mapper, applyCuts, options, decode, encode, SR, DEFAULTS, ONSET };
