#!/usr/bin/env node
// Regression check for the drawing code: render stills of an episode every 1.1 s and compare them with a
// reference folder (PSNR per frame through ffmpeg).
//   node pipeline/tools/stillsdiff.js <slug> <refDir> [--save]   --save writes the reference instead
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const [slug, ref] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const save = process.argv.includes('--save');
if (!slug || !ref) { console.error('usage: stillsdiff.js <slug> <refDir> [--save]'); process.exit(2); }
const root = path.join(__dirname, '..', '..'), ep = path.join(require('../lib/paths').episodes(root), slug);
const D = JSON.parse(fs.readFileSync(path.join(ep, 'timeline.json'), 'utf8')).DURATION;
const ts = []; for (let t = 0.4; t < D; t += 1.1) ts.push(t.toFixed(2));
fs.rmSync(path.join(ep, 'build/out/stills'), { recursive: true, force: true });
const r = spawnSync(process.execPath, [path.join(root, 'pipeline/cli.js'), 'stills', slug, ...ts], { encoding: 'utf8' });
if (r.status) { console.error(r.stderr); process.exit(1); }
const out = path.join(ep, 'build/out/stills');
if (save) { fs.mkdirSync(ref, { recursive: true }); for (const f of fs.readdirSync(out)) fs.copyFileSync(path.join(out, f), path.join(ref, f)); console.log(`saved ${fs.readdirSync(out).length} stills → ${ref}`); process.exit(0); }
let worst = Infinity, bad = [];
for (const f of fs.readdirSync(ref).sort()) {
  const a = path.join(ref, f), b = path.join(out, f);
  if (!fs.existsSync(b)) { bad.push(`${f}: missing`); continue; }
  const p = spawnSync('ffmpeg', ['-hide_banner', '-i', a, '-i', b, '-lavfi', 'psnr', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /average:(\S+)/.exec(p.stderr); const v = m ? (m[1] === 'inf' ? Infinity : +m[1]) : NaN;
  worst = Math.min(worst, v);
  if (!(v > 45)) bad.push(`${f}: PSNR ${v.toFixed ? v.toFixed(1) : v} dB`);
}
console.log(`${slug}: worst PSNR ${worst === Infinity ? 'identical' : worst.toFixed(1) + ' dB'}${bad.length ? '\n  ' + bad.join('\n  ') : ''}`);
process.exit(bad.length ? 1 : 0);
