// SOUND: voiceover + synthesized music bed + sound effects, all placed from timeline.json -> build/out/music.wav
// Music and SFX are made in code (studio/engine/audio): no samples, nothing to license.
const fs = require('fs');
const path = require('path');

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
  tl.MUSIC.forEach((s, i) => { const t1 = i + 1 < tl.MUSIC.length ? tl.MUSIC[i + 1].t : D - 0.2; (PAT[s.mood] || PAT.bouncy)(s.t, t1); });

  // ---------------- sound effects ----------------
  const chirp = (f0 = 3000, dur = 0.12) => { const x = buf(dur); let ph = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; ph += (2 * Math.PI * f0 * (1 + 0.6 * Math.sin(Math.PI * t / dur))) / SR; x[i] = Math.sin(ph) * Math.sin(Math.PI * t / dur) ** 2 * 0.3; } return x; };
  const sweep = (dur, f0, f1, g = 0.4) => { const x = buf(dur); let ph = 0; for (let i = 0; i < x.length; i++) { const k = i / x.length; ph += 2 * Math.PI * (f0 * Math.pow(f1 / f0, k)) / SR; x[i] = Math.sin(ph) * (1 - k) * g; } return x; };
  const FX = {
    whoosh: () => [I.noiseSweep(0.32, 500, 5000, { q: 1.4 }), 0.35],
    pop: () => [I.pop(), 0.7],
    thud: () => [I.thud(), 1.0],
    boing: () => [I.boing(), 0.6],
    click: () => [I.woodTick(2.2), 0.6],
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
    chirps: (t, dur) => { for (let k = 0; k * 0.22 < Math.min(dur, 6); k++) sfx.addMono(chirp(2600 + 900 * R(), 0.08 + 0.06 * R()), t + k * 0.22 + 0.05 * R(), 0.7, R() * 1.2 - 0.6); },
    cricket: (t, dur) => { for (let k = 0; k * 0.45 < Math.min(dur, 4); k++) for (let j = 0; j < 3; j++) sfx.addMono(sweep(0.025, 4300, 4300, 0.08), t + k * 0.45 + j * 0.04, 1); },
    hum: (t, dur) => { const x = buf(Math.max(0.3, dur)); for (let i = 0; i < x.length; i++) { const tt = i / SR; x[i] = (Math.sin(2 * Math.PI * 60 * tt) * 0.5 + Math.sin(2 * Math.PI * 120 * tt) * 0.3) * 0.25; } sfx.addMono(env(x, 0.1, 0.1), t, 0.6); },
    rewind: (t, dur) => { const x = buf(dur); let ph = 0; for (let i = 0; i < x.length; i++) { const tt = i / SR; ph += 2 * Math.PI * (900 * Math.exp(-tt * 1.5) + 300 * Math.sin(2 * Math.PI * 30 * tt) ** 2) / SR; x[i] = Math.sign(Math.sin(ph)) * 0.12 + (R() * 2 - 1) * 0.1; } sfx.addMono(env(x, 0.03, 0.05), t, 0.8); },
  };
  for (const e of tl.SFX) {
    if (LONG[e.name]) { LONG[e.name](e.t, e.dur || 1.2); continue; }
    const f = FX[e.name]; if (!f) { ctx.warn(`unknown sound effect "${e.name}"`); continue; }
    const [x, g] = f(); sfx.addMono(x, e.t, g * (e.gain ?? 1));
  }

  // ---------------- voice + mix ----------------
  const vo = MIX.loadAudio(ctx.file('voice/vo.mp3'), { length: D });
  let pk = 0; for (let i = 0; i < vo.n; i++) pk = Math.max(pk, Math.abs(vo.L[i]), Math.abs(vo.R[i]));
  const vg = 0.8 / (pk || 1); for (let i = 0; i < vo.n; i++) { vo.L[i] *= vg; vo.R[i] *= vg; }
  MIX.duck([mus], vo, { depth: 0.55, attack: 0.03, release: 0.35, threshold: 0.05 });
  const out = MIX.mixdown({ vo, mus, sfx }, { vo: 1.0, mus: 0.24, sfx: 0.55 });
  MIX.highpass(out, 30);
  MIX.fadeOut(out, D - 0.15, D);
  MIX.master(out, 0.8, 0.84, { lufs: ctx.lufs ?? -14 });
  MIX.writeWav(ctx.file('build/out/music.wav'), out);
  ctx.log(`sound: ${tl.SFX.length} effects, music ${tl.MUSIC.map((s) => s.mood).join(' → ')}, ${D.toFixed(2)} s → build/out/music.wav`);
}

module.exports = { run };
