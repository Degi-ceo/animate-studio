// RENDER: assemble build/ (studio files + generated score.js + music.wav), render every frame in headless
// Chrome, mux with the soundtrack -> episodes/<slug>/<slug>.mp4. Also QA: contact sheet, loudness, sync.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

// studio files are hard-linked (fast, no extra disk) into build/: the renderer serves only files inside it
// a render (video/mux) in progress in this build/ (engine/render.js holds out/.render.lock with its pid)
function renderRunning(ctx) {
  try {
    const pid = parseInt(fs.readFileSync(ctx.file('build/out/.render.lock'), 'utf8'), 10);
    if (!pid || pid === process.pid) return false;
    process.kill(pid, 0); return true;
  } catch (e) { return e.code === 'EPERM'; }
}
function stageStudio(ctx) {
  const B = ctx.file('build');
  // restaging swaps the files under a running render's Chrome pages: keep the staged copy until it is done
  if (renderRunning(ctx) && fs.existsSync(path.join(B, 'engine'))) { (ctx.warn || ctx.log)('a render is running in this build/: using the files already staged'); return; }
  fs.mkdirSync(B, { recursive: true });
  for (const f of ['index.html', 'toon.js', 'world.js', 'lib.js']) { const d = path.join(B, f); fs.rmSync(d, { force: true }); link(path.join(ctx.studio, f), d); }
  // the plugin library (studio/library/**) goes in as one script
  const lib = path.join(B, 'library.js'); fs.rmSync(lib, { force: true }); fs.writeFileSync(lib, require('../lib/library').bundle());
  const E = path.join(B, 'engine');
  fs.rmSync(E, { recursive: true, force: true });
  copyTree(path.join(ctx.studio, 'engine'), E);
}
function link(a, b) { try { fs.linkSync(a, b); } catch (e) { fs.copyFileSync(a, b); } }
function copyTree(a, b) { fs.mkdirSync(b, { recursive: true }); for (const e of fs.readdirSync(a, { withFileTypes: true })) { const s = path.join(a, e.name), d = path.join(b, e.name); if (e.isDirectory()) copyTree(s, d); else link(s, d); } }

function engine(ctx, args, opts = {}) {
  const r = spawnSync(process.execPath, ['engine/render.js', ...args], { cwd: ctx.file('build'), stdio: opts.quiet ? 'pipe' : 'inherit', encoding: 'utf8', timeout: opts.timeout, killSignal: 'SIGTERM' });
  if (r.error && r.error.code === 'ETIMEDOUT') throw new Error(`render.js ${args.join(' ')} gave no result within ${Math.round(opts.timeout / 1000)} s and was stopped (its Chrome workers are closed on SIGTERM)`);
  if (r.status !== 0) throw new Error(`render.js ${args.join(' ')} failed${r.stderr ? ': ' + r.stderr.slice(-800) : ''}`);
  return r.stdout || '';
}

function run(ctx) {
  stageStudio(ctx);
  const draft = ctx.draft ? ['--draft'] : [];
  ctx.log('rendering frames (several minutes for a 60 s film)…');
  // never wait forever on a hung Chrome or ffmpeg: 30 s per film second (a normal render takes ~2-7), at least 20 min
  let dur = 90; try { dur = JSON.parse(fs.readFileSync(ctx.file('timeline.json'), 'utf8')).DURATION || dur; } catch (e) { /* default */ }
  engine(ctx, ['video', ...draft], { timeout: Math.max(20 * 60, dur * 30) * 1000 });
  engine(ctx, ['mux', ctx.slug, ...draft], { timeout: 5 * 60 * 1000 });
  const built = fs.readdirSync(ctx.file('build/out')).filter((f) => f.startsWith(ctx.slug) && f.endsWith('.mp4')).map((f) => ctx.file('build/out', f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
  const final = ctx.file(`${ctx.slug}${ctx.draft ? '-draft' : ''}.mp4`);
  fs.copyFileSync(built, final);
  ctx.log(`film → ${path.relative(process.cwd(), final)} (${(fs.statSync(final).size / 1e6).toFixed(1)} MB)`);
  return final;
}

// stills at chosen times (default: the middle of every shot) for review
function stills(ctx, times) {
  stageStudio(ctx);
  const tl = JSON.parse(fs.readFileSync(ctx.file('timeline.json'), 'utf8'));
  const ts = times && times.length ? times : tl.SHOTS.map((s) => +((s.at + s.end) / 2).toFixed(2));
  engine(ctx, ['stills', ...ts.map(String)], { quiet: true });
  return ts;
}

// Animation glitch detector: decode the finished film small and grey, measure how much each frame differs
// from the previous one, and flag sudden jumps in the middle of a shot that no planned event explains
// (a cut, transition, flash, stamp, overlay). Those are pops: a limb snapping, a pose flipping, a flicker.
function glitches(file, tl, fps = 30) {
  // sampled small and grey, in the film's own aspect ratio
  const wide = tl.format === '16:9';
  const W = wide ? 120 : 68, H = wide ? 68 : 120;
  const r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-i', file, '-vf', `fps=${fps},scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 });
  const buf = r.stdout; if (!buf || !buf.length) return null;
  const n = Math.floor(buf.length / (W * H)), d = new Float32Array(Math.max(0, n - 1));
  // the caption band (words pop in on purpose: ~62-80% down a 9:16 frame, ~74-92% down a 16:9 one)
  // is left out of the measure; the band comes from the format's caption line (studio/library/formats.js)
  const band = wide ? [0.74, 0.92] : [0.62, 0.8];
  const c0 = Math.floor(H * band[0]) * W, c1 = Math.ceil(H * band[1]) * W, px = W * H - (c1 - c0);
  for (let i = 1; i < n; i++) { let s = 0; const a = (i - 1) * W * H, b = i * W * H; for (let k = 0; k < W * H; k++) if (k < c0 || k >= c1) s += Math.abs(buf[b + k] - buf[a + k]); d[i - 1] = s / px; }
  return flag(d, tl, fps);
}

// camera effects shake the whole frame on purpose (handheld, shake, crash, speed lines, a punch-in): on those
// frames a jump must be CAM_K times bigger than elsewhere to count, so a real glitch inside them is still caught
const CAM_K = 2.5;
const CAM_MOVES = new Set(['handheld', 'crash', 'dutch']), CAM_FX = new Set(['handheld', 'shake', 'speedLines']);
function camFx(tl) {
  const spans = [];
  for (const s of tl.SHOTS || []) {
    if (CAM_MOVES.has(s.camMove) || (s.fx || []).some((f) => CAM_FX.has(f))) spans.push([s.at, s.end]);
    for (const p of s.punchIns || []) spans.push([p - 0.15, p + 0.5]);
  }
  return (t) => spans.some(([a, b]) => t >= a && t <= b);
}
// d[i]: the mean grey-level change from frame i to frame i+1 -> the unexplained jumps
function flag(d, tl, fps = 30) {
  const ev = require('../lib/shotlist').events(tl), cam = camFx(tl);
  // a camera punch-in must be gentle enough to pass on its own: it explains nothing (it only raises the bar)
  const explained = (t) => ev.some((e) => { if (e.kind === 'punch') return false; const after = e.kind === 'overlay' ? 0.6 : e.kind === 'cut' ? 0.35 : 0.3; return t >= e.t - 0.12 && t <= e.t + after; });
  const out = [];
  for (let i = 0; i < d.length; i++) {
    const win = Array.from(d.slice(Math.max(0, i - 15), Math.min(d.length, i + 16))).sort((x, y) => x - y), med = win[win.length >> 1];
    const t = (i + 1) / fps, onCam = cam(t);
    if (d[i] > Math.max(4, med * 3) * (onCam ? CAM_K : 1) && !explained(t)) {
      const last = out[out.length - 1];
      if (last && t - last.to < 0.15) { last.to = t; last.peak = Math.max(last.peak, d[i]); } else out.push({ from: t, to: t, peak: d[i], camFx: onCam || undefined });
    }
  }
  return out;
}

// qa lives in stages/qa.js (kept here too for older callers)
const qa = (ctx) => require('./qa').run(ctx);

module.exports = { run, stills, qa, stageStudio, glitches, flag, camFx, CAM_K, engine };
