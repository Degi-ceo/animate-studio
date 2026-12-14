// RENDER: assemble build/ (studio files + generated score.js + music.wav), render every frame in headless
// Chrome, mux with the soundtrack -> episodes/<slug>/<slug>.mp4. Also QA: contact sheet, loudness, sync.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

// studio files are hard-linked (fast, no extra disk) into build/: the renderer serves only files inside it
function stageStudio(ctx) {
  const B = ctx.file('build');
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
  const r = spawnSync(process.execPath, ['engine/render.js', ...args], { cwd: ctx.file('build'), stdio: opts.quiet ? 'pipe' : 'inherit', encoding: 'utf8', timeout: opts.timeout });
  if (r.status !== 0) throw new Error(`render.js ${args.join(' ')} failed${r.stderr ? ': ' + r.stderr.slice(-800) : ''}`);
  return r.stdout || '';
}

function run(ctx) {
  stageStudio(ctx);
  const draft = ctx.draft ? ['--draft'] : [];
  ctx.log('rendering frames (several minutes for a 60 s film)…');
  engine(ctx, ['video', ...draft]);
  engine(ctx, ['mux', ctx.slug, ...draft]);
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
  const ev = require('../lib/shotlist').events(tl);
  const explained = (t) => ev.some((e) => { const after = e.kind === 'overlay' ? 0.6 : e.kind === 'cut' ? 0.35 : 0.3; return t >= e.t - 0.12 && t <= e.t + after; });
  const out = [];
  for (let i = 0; i < d.length; i++) {
    const win = Array.from(d.slice(Math.max(0, i - 15), Math.min(d.length, i + 16))).sort((x, y) => x - y), med = win[win.length >> 1];
    const t = (i + 1) / fps;
    if (d[i] > Math.max(4, med * 3) && !explained(t)) {
      const last = out[out.length - 1];
      if (last && t - last.to < 0.15) { last.to = t; last.peak = Math.max(last.peak, d[i]); } else out.push({ from: t, to: t, peak: d[i] });
    }
  }
  return out;
}

function qa(ctx) {
  stageStudio(ctx);
  const tl = JSON.parse(fs.readFileSync(ctx.file('timeline.json'), 'utf8'));
  const n = Math.min(36, Math.max(12, tl.SHOTS.length));
  engine(ctx, ['sheet', '0', String(tl.DURATION), String(n), '6'], { quiet: true });
  fs.copyFileSync(ctx.file('build/out/sheet.png'), ctx.file('sheet.png'));
  const report = [];
  // loudness of the soundtrack
  const r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-hide_banner', '-nostats', '-i', ctx.file('build/out/music.wav'), '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const summary = (r.stderr || '').split('Summary:').pop(), I = /I:\s+(-?[\d.]+) LUFS/.exec(summary), P = /Peak:\s+(-?[\d.]+) dBFS/.exec(summary.split('True peak')[1] || '');
  report.push(`loudness: ${I ? I[1] : '?'} LUFS integrated, true peak ${P ? P[1] : '?'} dBFS (target -14 LUFS)`);
  // shot pacing
  const lens = tl.SHOTS.map((s) => s.end - s.at);
  report.push(`shots: ${lens.length}, average ${(lens.reduce((a, b) => a + b, 0) / lens.length).toFixed(2)} s, longest ${Math.max(...lens).toFixed(2)} s (beat ${tl.SHOTS[lens.indexOf(Math.max(...lens))].beat})`);
  const firstCut = tl.SHOTS[1] ? tl.SHOTS[1].at : tl.DURATION;
  report.push(`hook: first cut at ${firstCut.toFixed(2)} s${firstCut > 3 ? '  ⚠ over 3 s: the hook may be slow' : ''}`);
  const long = tl.SHOTS.filter((s) => s.end - s.at > 4.5);
  if (long.length) report.push(`⚠ ${long.length} shot(s) longer than 4.5 s: beats ${long.map((s) => s.beat).join(', ')} (split them with a second shot)`);
  report.push(`script ↔ voice match: ${(tl.alignQuality * 100).toFixed(0)}%`);
  const film = [ctx.file(`${ctx.slug}.mp4`), ctx.file(`${ctx.slug}-draft.mp4`)].find((f) => fs.existsSync(f));
  const gl = film ? glitches(film, tl) : null;
  if (gl) report.push(gl.length ? `⚠ ${gl.length} possible animation glitch(es) (sudden jumps mid-shot): ${gl.map((g) => `${g.from.toFixed(2)}${g.to > g.from ? '-' + g.to.toFixed(2) : ''} s`).join(', ')}  → check with: stills <slug> <t>` : 'animation: no unexplained jumps mid-shot');
  fs.writeFileSync(ctx.file('qa.txt'), report.join('\n') + '\n');
  report.forEach((l) => ctx.log(l));
  return report;
}

module.exports = { run, stills, qa, stageStudio, glitches };
