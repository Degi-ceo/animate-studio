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
  fs.writeFileSync(ctx.file('qa.txt'), report.join('\n') + '\n');
  report.forEach((l) => ctx.log(l));
  return report;
}

module.exports = { run, stills, qa, stageStudio };
