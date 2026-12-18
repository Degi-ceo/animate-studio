// SOUND: voiceover + synthesized music bed + sound effects, all placed from timeline.json -> build/out/music.wav
// Music and SFX are made in code (studio/engine/audio). Your own samples win when they exist:
//   assets/audio/music/<mood>.wav|mp3  and  assets/audio/sfx/<name>.wav|mp3  (see assets/audio/README.md)
const fs = require('fs');
const path = require('path');

// how far each bus dips under the voice (gain 1 - depth): music −5.2 dB, sfx −3.7 dB. Fast attack so the
// first syllable is clear; the sfx release is shorter, so a hit right after a word still lands.
const DUCK = {
  music: { depth: 0.45, attack: 0.03, release: 0.35, threshold: 0.05 },
  sfx: { depth: 0.35, attack: 0.01, release: 0.2, threshold: 0.05 },
};
const duckDb = (d) => +(20 * Math.log10(1 - d.depth)).toFixed(1);

// bus gains (the voice is 1.0) and the true-peak ceiling of the master
const GAIN = { sfx: 0.35 };
const CEILING = Math.pow(10, -2.0 / 20);
// the gain that brings a sample's sounding part (10 ms windows within 40 dB of its loudest) to rmsDb dBFS,
// capped so its peak stays at or under 0.98
function levelGain(x, rmsDb) {
  const w = 441, n = Math.floor(x.length / w); if (!n) return 1;
  const r = new Float32Array(n); let top = 0, pk = 0;
  for (let k = 0; k < n; k++) { let s = 0; for (let i = k * w; i < (k + 1) * w; i++) { s += x[i] * x[i]; pk = Math.max(pk, Math.abs(x[i])); } r[k] = Math.sqrt(s / w); top = Math.max(top, r[k]); }
  if (!top) return 1;
  let s = 0, c = 0; for (const v of r) if (v >= top * 0.01) { s += v * v; c++; }
  const rms = Math.sqrt(s / c), want = Math.pow(10, rmsDb / 20);
  return Math.min(want / rms, 0.98 / (pk || 1));
}

function run(ctx) {
  const STUDIO = ctx.studio;
  const { SR, Bus, rng } = require(path.join(STUDIO, 'engine/audio/dsp'));
  const I = require(path.join(STUDIO, 'engine/audio/instruments'));
  const MIX = require(path.join(STUDIO, 'engine/audio/mix'));
  const tl = JSON.parse(fs.readFileSync(ctx.file('timeline.json'), 'utf8'));
  const D = tl.DURATION, N = Math.ceil(D * SR);
  const mus = new Bus(N), sfx = new Bus(N);
  const R = rng(7);
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const m = (n) => { const r = /^([A-G])(b|#)?(-?\d)$/.exec(n); return 12 * (+r[3] + 1) + NOTE[r[1]] + (r[2] === '#' ? 1 : r[2] === 'b' ? -1 : 0); };
  const buf = (sec) => new Float32Array(Math.max(1, Math.ceil(sec * SR)));
  const env = (x, a, r) => { const n = x.length; for (let i = 0; i < n; i++) x[i] *= Math.min(1, i / (a * SR + 1)) * Math.min(1, (n - i) / (r * SR + 1)); return x; };
  // ---------------- your own samples (optional) ----------------
  const ASSETS = path.join(__dirname, '../../assets/audio');
  const sampleFile = (kind, name) => ['wav', 'mp3'].map((x) => path.join(ASSETS, kind, `${name}.${x}`)).find((f) => fs.existsSync(f));
  // Samples are peak-normalized to -1 dBFS, so real tracks sit lower in RMS than the synthesized bed.
  // These gains keep the same balance under the voice (music about 13-15 dB below it).
  const SAMPLE_GAIN = { music: 2.0, sfx: 1.2 };
  // Peak normalising leaves a 12 dB spread in loudness (a click vs a ding): every sample is brought to one RMS
  // per bus first (measured over its sounding part), never past a 0.98 peak
  const SAMPLE_RMS = { music: -18, sfx: -20 };
  const cache = {};
  const sample = (kind, name) => { // mono Float32Array or null
    const k = kind + '/' + name; if (k in cache) return cache[k];
    const f = sampleFile(kind, name); if (!f) return (cache[k] = null);
    const b = MIX.loadAudio(f); const x = new Float32Array(b.n); for (let i = 0; i < b.n; i++) x[i] = (b.L[i] + b.R[i]) / 2;
    const g = levelGain(x, SAMPLE_RMS[kind]); for (let i = 0; i < x.length; i++) x[i] *= g;
    ctx.log(`sample: ${path.relative(path.join(ASSETS, '..', '..'), f)} (${(20 * Math.log10(g)).toFixed(1)} dB to the ${kind} level)`);
    return (cache[k] = x);
  };
  const noise = (sec, lp = 1) => { const x = buf(sec); let y = 0; for (let i = 0; i < x.length; i++) { y += ((R() * 2 - 1) - y) / lp; x[i] = y; } return x; };

  // ---------------- music: one pattern per mood, sections from timeline.MUSIC ----------------
  const BPM = 112, B = 60 / BPM, E = B / 2;
  const bassA = [['F2', 'C3', 'F3', 'C3', 'F2', 'C3', 'A2', 'C3'], ['Bb2', 'F3', 'Bb2', 'F3', 'Bb2', 'F3', 'D3', 'F3'], ['C3', 'G3', 'C3', 'E3', 'C3', 'G3', 'Bb2', 'G2'], ['F2', 'C3', 'F3', 'C3', 'F2', null, 'C2', null]];
  const melA = [['C5', null, 'A4', 'C5', 'F5', null, 'E5', 'C5'], ['D5', null, 'Bb4', 'D5', 'F5', null, 'D5', null], ['E5', 'G5', 'E5', 'C5', 'Bb4', null, 'G4', null], ['A4', 'C5', 'F5', null, 'C5', null, 'A4', null]];
  const box = ['C6', 'A5', 'F5', 'A5', 'G5', 'E5', 'C5', 'E5', 'F5', 'A5', 'G5', 'F5'];
  const sadBox = ['A5', 'G5', 'F5', 'E5', 'D5', 'C5', 'D5', 'A4'];
  const PAT = {
    bouncy(t0, t1) {
      for (let bar = 0, t = t0; t < t1 - 0.01; bar++, t += 8 * E) for (let i = 0; i < 8; i++) {
        const tt = t + i * E; if (tt >= t1) break;
        const bb = bassA[bar % 4][i], mb = melA[bar % 4][i];
        if (bb) mus.addMono(I.bass(m(bb), E * 0.9), tt, 0.5);
        if (mb) mus.addMono(I.pluck(m(mb)), tt, 0.32, 0.15);
        if (i % 2 === 1) mus.addMono(I.hat(), tt, 0.25, -0.2);
        if (i === 0 || i === 4) mus.addMono(I.kick(), tt, 0.35);
      }
    },
    sneaky(t0, t1) {
      const walk = ['D3', 'F3', 'A3', 'Ab3', 'G3', 'F3', 'E3', 'C#3'];
      for (let k = 0, t = t0; t < t1 - 0.01; k++, t += E) {
        if (k % 2 === 0) mus.addMono(I.pizz(m(walk[(k / 2) % 8])), t, 0.6);
        if (k % 4 === 3) mus.addMono(I.woodTick(1.3), t, 0.3);
        if (k % 8 === 6) mus.addMono(I.pizz(m(['D5', 'F5', 'E5', 'A4'][(k / 8 | 0) % 4])), t, 0.35, 0.2);
      }
    },
    tense(t0, t1) {
      mus.addMono(I.padNote(m('D3'), t1 - t0, { attack: Math.min(2, (t1 - t0) * 0.8), release: 0.2 }), t0, 0.5);
      mus.addMono(I.padNote(m('Ab3'), t1 - t0, { attack: Math.min(2, (t1 - t0) * 0.8), release: 0.2 }), t0, 0.35);
      for (let t = t0; t < t1 - 0.05; t += B) { mus.addMono(I.woodTick(1.6), t, 0.5); mus.addMono(I.bass(m('D2'), 0.2), t, 0.3); }
    },
    sleepy(t0, t1) {
      for (let i = 0, t = t0; t < t1 - 0.05; i++, t += B) {
        mus.addMono(I.musicBox(m(box[i % 12])), t, 0.3);
        if (i % 2 === 0) mus.addMono(I.bass(m(['F2', 'D2', 'Bb1', 'C2'][(i / 2 | 0) % 4]), 0.5), t, 0.35);
      }
    },
    sad(t0, t1) {
      mus.addMono(I.padNote(m('D3'), t1 - t0, { attack: 0.6, release: 0.6 }), t0, 0.35);
      mus.addMono(I.padNote(m('F3'), t1 - t0, { attack: 0.6, release: 0.6 }), t0, 0.3);
      for (let i = 0, t = t0; t < t1 - 0.05; i++, t += B * 1.5) mus.addMono(I.musicBox(m(sadBox[i % 8])), t, 0.3);
    },
    heroic(t0, t1) {
      for (const n of ['Bb2', 'F3', 'Bb3', 'D4']) mus.addMono(I.padNote(m(n), t1 - t0, { attack: 0.15, release: 0.4 }), t0, 0.35);
      for (let k = 0, t = t0; t < t1 - 0.05 && k < 16; k++, t += 0.3) mus.addMono(I.timpani(m('Bb1')), t, 0.25 + 0.02 * k);
      mus.addMono(I.brassNote(m('F4'), Math.min(1.2, t1 - t0), {}), t0 + 0.05, 0.3);
    },
    silence() {},
  };
  const playSample = (x, t0, t1) => { // loop or trim a music sample to the section, 0.15 s fades at both ends
    const n = Math.max(1, Math.round((t1 - t0) * SR)), y = new Float32Array(n), f = Math.round(0.15 * SR);
    for (let i = 0; i < n; i++) y[i] = x[i % x.length] * Math.min(1, i / f, (n - i) / f);
    mus.addMono(y, t0, SAMPLE_GAIN.music);
  };
  tl.MUSIC.forEach((s, i) => {
    const t1 = i + 1 < tl.MUSIC.length ? tl.MUSIC[i + 1].t : D - 0.12;
    const own = s.mood !== 'silence' && sample('music', s.mood);
    if (own) playSample(own, s.t, t1); else (PAT[s.mood] || PAT.bouncy)(s.t, t1);
  });

  // ---------------- sound effects ----------------
  const chirp = (f0 = 3000, dur = 0.12) => { const x = buf(dur); let ph = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; ph += (2 * Math.PI * f0 * (1 + 0.6 * Math.sin(Math.PI * t / dur))) / SR; x[i] = Math.sin(ph) * Math.sin(Math.PI * t / dur) ** 2 * 0.3; } return x; };
  const sweep = (dur, f0, f1, g = 0.4) => { const x = buf(dur); let ph = 0; for (let i = 0; i < x.length; i++) { const k = i / x.length; ph += 2 * Math.PI * (f0 * Math.pow(f1 / f0, k)) / SR; x[i] = Math.sin(ph) * (1 - k) * g; } return x; };
  const FX = {
    whoosh: () => { const a = I.noiseSweep(0.36, 300, 6500, { q: 1.1 }), b = I.noiseSweep(0.3, 900, 3000, { q: 2.5 }); for (let i = 0; i < Math.min(a.length, b.length); i++) a[i] += b[i] * 0.6; return [a, 0.45]; },
    pop: () => [I.pop(), 0.7],
    thud: () => { // body + a 55 Hz sub drop + a short click on top
      const x = I.thud(), sub = buf(0.35); let ph = 0;
      for (let i = 0; i < sub.length; i++) { const t = i / SR; ph += 2 * Math.PI * (55 + 50 * Math.exp(-t * 30)) / SR; sub[i] = Math.sin(ph) * Math.exp(-t * 9) * 0.9; }
      const out = buf(Math.max(x.length, sub.length) / SR); for (let i = 0; i < out.length; i++) out[i] = (x[i] || 0) + (sub[i] || 0) * 0.8 + (i < 90 ? (R() * 2 - 1) * (1 - i / 90) * 0.5 : 0);
      return [out, 1.0];
    },
    boing: () => [I.boing(), 0.6],
    click: () => { const x = I.woodTick(2.6); for (let i = 0; i < Math.min(60, x.length); i++) x[i] += (R() * 2 - 1) * (1 - i / 60) * 0.6; return [x, 0.7]; },
    tick: () => [I.woodTick(1.4), 0.5],
    crunch: () => { const x = noise(0.18, 3); for (let i = 0; i < x.length; i++) x[i] *= (R() < 0.12 ? 3 : 0.3) * Math.exp(-i / SR * 14); return [x, 0.8]; },
    ding: () => [I.bell(1568, 0.35), 0.5],
    scratch: () => [I.scratch(0.35), 0.8],
    stab: () => { const out = buf(1.2); for (const n of ['D3', 'F3', 'Ab3', 'B3']) { const s = I.brassNote(m(n), 0.9, { stab: true }); for (let i = 0; i < Math.min(out.length, s.length); i++) out[i] += s[i] * 0.4; } return [out, 0.6]; },
    timpani: () => [I.timpani(m('F2')), 0.6],
    zap: () => [sweep(0.3, 2000, 60, 0.5), 0.8],
    sigh: () => [env(noise(0.9, 25), 0.2, 0.5), 0.25],
    heartbeat: () => [I.heartbeat(), 0.7],
    glass: () => [I.glass(), 0.5],
    fanfare: () => { const out = buf(2); ['C5', 'F5', 'A5', 'C6'].forEach((n, k) => { const s = I.pluck(m(n), { decay: 0.4 }); const o = Math.round(k * 0.1 * SR); for (let i = 0; i < s.length && o + i < out.length; i++) out[o + i] += s[i] * 0.5; }); return [out, 0.6]; },
  };
  const LONG = {
    // a real bedside alarm: bursts of 4 square beeps at 2.8 kHz, 3 bursts a second
    alarm: (t, dur) => {
      const x = buf(Math.max(0.4, dur)), beep = 0.055, gapB = 0.035, burst = 0.33;
      for (let i = 0; i < x.length; i++) {
        const tt = i / SR, inBurst = tt % burst, k = Math.floor(inBurst / (beep + gapB));
        if (k < 4 && inBurst % (beep + gapB) < beep) { const e = Math.min(1, (inBurst % (beep + gapB)) / 0.003, (beep - inBurst % (beep + gapB)) / 0.003); x[i] = Math.sign(Math.sin(2 * Math.PI * 2800 * tt)) * 0.18 * e + Math.sin(2 * Math.PI * 5600 * tt) * 0.05 * e; }
      }
      sfx.addMono(env(x, 0.005, 0.08), t, 0.9);
    },
    chirps: (t, dur) => { for (let k = 0; k * 0.22 < Math.min(dur, 6); k++) sfx.addMono(chirp(2600 + 900 * R(), 0.08 + 0.06 * R()), t + k * 0.22 + 0.05 * R(), 0.7, R() * 1.2 - 0.6); },
    cricket: (t, dur) => { for (let k = 0; k * 0.45 < Math.min(dur, 4); k++) for (let j = 0; j < 3; j++) sfx.addMono(sweep(0.025, 4300, 4300, 0.08), t + k * 0.45 + j * 0.04, 1); },
    hum: (t, dur) => { const x = buf(Math.max(0.3, dur)); for (let i = 0; i < x.length; i++) { const tt = i / SR; x[i] = (Math.sin(2 * Math.PI * 60 * tt) * 0.5 + Math.sin(2 * Math.PI * 120 * tt) * 0.3) * 0.25; } sfx.addMono(env(x, 0.1, 0.1), t, 0.6); },
    rewind: (t, dur) => { const x = buf(dur); let ph = 0; for (let i = 0; i < x.length; i++) { const tt = i / SR; ph += 2 * Math.PI * (900 * Math.exp(-tt * 1.5) + 300 * Math.sin(2 * Math.PI * 30 * tt) ** 2) / SR; x[i] = Math.sign(Math.sin(ph)) * 0.12 + (R() * 2 - 1) * 0.1; } sfx.addMono(env(x, 0.03, 0.05), t, 0.8); },
  };
  for (const e of tl.SFX) {
    const own = sample('sfx', e.name);
    if (own) { const n = e.dur ? Math.min(own.length, Math.round(e.dur * SR)) : own.length; sfx.addMono(own.subarray(0, n), e.t, SAMPLE_GAIN.sfx * (e.gain ?? 1)); continue; }
    if (LONG[e.name]) { LONG[e.name](e.t, e.dur || 1.2); continue; }
    const f = FX[e.name]; if (!f) { ctx.warn(`unknown sound effect "${e.name}"`); continue; }
    const [x, g] = f(); sfx.addMono(x, e.t, g * (e.gain ?? 1));
  }

  // ---------------- voice + mix ----------------
  const vo = MIX.loadAudio(ctx.file('voice/vo.mp3'), { length: D });
  let pk = 0; for (let i = 0; i < vo.n; i++) pk = Math.max(pk, Math.abs(vo.L[i]), Math.abs(vo.R[i]));
  const vg = 0.8 / (pk || 1); for (let i = 0; i < vo.n; i++) { vo.L[i] *= vg; vo.R[i] *= vg; }
  // sidechain: the music bed and the sound effects (notification dings, the alarm) dip under every spoken word
  MIX.duck([mus], vo, DUCK.music);
  MIX.duck([sfx], vo, DUCK.sfx);
  const out = MIX.mixdown({ vo, mus, sfx }, { vo: 1.0, mus: 0.24, sfx: GAIN.sfx });
  MIX.highpass(out, 30);
  MIX.fadeOut(out, D - 0.12, D);
  MIX.master(out, 0.8, CEILING, { lufs: ctx.lufs ?? -14 }); // -2.0 dBTP: the AAC in the MP4 stays under -1.5
  for (const ch of [out.L, out.R]) for (let i = 0; i < ch.length; i++) if (!Number.isFinite(ch[i])) throw new Error(`sound: the mix has a broken sample at ${(i / SR).toFixed(2)} s`);
  MIX.writeWav(ctx.file('build/out/music.wav'), out);
  ctx.log(`sound: ${tl.SFX.length} effects, music ${tl.MUSIC.map((s) => s.mood).join(' → ')}, ${D.toFixed(2)} s → build/out/music.wav`);
}

module.exports = { run, DUCK, duckDb, levelGain, GAIN, CEILING };
