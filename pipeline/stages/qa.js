// QA: contact sheet, loudness, pacing, animation glitches, file size and the story-logic rules
// (lib/rules.js) -> qa.txt. Rule errors fail the stage.
const fs = require('fs');
// seconds: just over a minute (TikTok rewards), aim ~65; or the ~50 s target picked in Settings
const TARGET = () => require('../lib/config').target();
const path = require('path');
const { spawnSync } = require('child_process');
const E = require('../lib/episode');
const R = require('../lib/rules');
const { stageStudio, engine, glitches } = require('./render');

// integrated loudness and true peak of a file's audio (ffmpeg ebur128 with true-peak metering)
function loudness(file) {
  const r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-map', 'a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const summary = (r.stderr || '').split('Summary:').pop(), I = /I:\s+(-?[\d.]+) LUFS/.exec(summary), P = /Peak:\s+(-?[\d.]+) dBFS/.exec(summary.split('True peak')[1] || '');
  return { I: I ? +I[1] : null, TP: P ? +P[1] : null };
}

function run(ctx) {
  stageStudio(ctx);
  const tl = JSON.parse(fs.readFileSync(ctx.file('timeline.json'), 'utf8'));
  const n = Math.min(36, Math.max(12, tl.SHOTS.length));
  engine(ctx, ['sheet', '0', String(tl.DURATION), String(n), '6'], { quiet: true });
  fs.copyFileSync(ctx.file('build/out/sheet.png'), ctx.file('sheet.png'));
  const report = [];
  // loudness of what is published: the AAC track of the final MP4 (its encoder adds peaks the WAV does not have);
  // the WAV only when there is no film yet
  const mtime = (f) => (fs.existsSync(f) ? fs.statSync(f).mtimeMs : -1);
  const newest = [ctx.file(`${ctx.slug}.mp4`), ctx.file(`${ctx.slug}-draft.mp4`)].filter((f) => mtime(f) >= 0).sort((x, y) => mtime(y) - mtime(x))[0];
  const src = newest || ctx.file('build/out/music.wav');
  const L = loudness(src);
  const bad = L.I == null || Math.abs(L.I + 14) > 1 || L.TP == null || L.TP > -1.5;
  report.push(`${bad ? '⚠ ' : ''}loudness (${path.basename(src)}): ${L.I ?? '?'} LUFS integrated, true peak ${L.TP ?? '?'} dBTP (target -14 LUFS, true peak ≤ -1.5)`);
  // shot pacing
  const lens = tl.SHOTS.map((s) => s.end - s.at);
  report.push(`shots: ${lens.length}, average ${(lens.reduce((a, b) => a + b, 0) / lens.length).toFixed(2)} s, longest ${Math.max(...lens).toFixed(2)} s (beat ${tl.SHOTS[lens.indexOf(Math.max(...lens))].beat})`);
  const firstCut = tl.SHOTS[1] ? tl.SHOTS[1].at : tl.DURATION;
  report.push(`hook: first cut at ${firstCut.toFixed(2)} s${firstCut > 3 ? '  ⚠ over 3 s: the hook may be slow' : ''}`);
  const long = tl.SHOTS.filter((s) => s.end - s.at > 4.5);
  if (long.length) report.push(`⚠ ${long.length} shot(s) longer than 4.5 s: beats ${long.map((s) => s.beat).join(', ')} (split them with a second shot)`);
  report.push(`script ↔ voice match: ${(tl.alignQuality * 100).toFixed(0)}%`);
  const film0 = [ctx.file(`${ctx.slug}.mp4`), ctx.file(`${ctx.slug}-draft.mp4`)].find((f) => fs.existsSync(f));
  const gl = film0 ? glitches(film0, tl) : null;
  if (gl) report.push(gl.length ? `⚠ ${gl.length} possible animation glitch(es) (sudden jumps mid-shot): ${gl.map((g) => `${g.from.toFixed(2)}${g.to > g.from ? '-' + g.to.toFixed(2) : ''} s`).join(', ')}  → check with: stills <slug> <t>` : 'animation: no unexplained jumps mid-shot');
  // story-logic rules: errors fail the stage
  const ep = E.normalize(JSON.parse(fs.readFileSync(ctx.file('episode.json'), 'utf8')));
  const a = R.episode(ep), b = R.timeline(tl), errors = [...a.errors, ...b.errors], warnings = [...a.warnings, ...b.warnings];
  report.push(errors.length ? `✗ rules: ${errors.length} error(s)` : `rules: OK (clock vs time, catalogue, no shot under ${R.MIN_SHOT} s)`);
  errors.forEach((e) => report.push(`  ✗ ${e}`));
  warnings.forEach((w) => report.push(`  ⚠ ${w}`));
  const film = [ctx.file(`${ctx.slug}.mp4`), ctx.file(`${ctx.slug}-draft.mp4`)].find((f) => fs.existsSync(f));
  if (film) {
    const p = JSON.parse(spawnSync(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size', '-of', 'json', film], { encoding: 'utf8' }).stdout || '{}').format || {};
    report.push(`file: ${path.basename(film)} ${(+p.duration || 0).toFixed(2)} s, ${((+p.size || 0) / 1e6).toFixed(1)} MB`);
    const d = +p.duration || 0;
    const T = TARGET(), MIN_LENGTH = T.minLength;
    report.push(d >= MIN_LENGTH ? `length: ${d.toFixed(1)} s, ${T.id === '61' ? 'over one minute' : `on target (${T.label})`}` : `⚠ length: ${d.toFixed(1)} s, under ${MIN_LENGTH} s (${T.id === '61' ? 'TikTok rewards count only videos over 1 minute' : T.label}): write ${T.words.min}-${T.words.max} words`);
  }
  const last = tl.WORDS.length ? tl.WORDS[tl.WORDS.length - 1][2] : 0;
  report.push(`loop: ${(tl.DURATION - last).toFixed(2)} s from the last word to the end`);
  fs.writeFileSync(ctx.file('qa.txt'), report.join('\n') + '\n');
  report.forEach((l) => ctx.log(l));
  if (errors.length) throw new Error(`qa: ${errors.length} rule error(s), see qa.txt`);
  return report;
}


module.exports = { loudness, run };
