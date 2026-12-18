#!/usr/bin/env node
// Contact sheet, one frame per shot: renders the middle of every shot in headless Chrome (no video render)
// and tiles them with a label (shot number, time, scene, camera). Quick visual check before a full render.
//   node pipeline/tools/shotsheet.js <slug> [--out sheet.png] [--cols 8] [--at 0.5]   (--at: where in each shot, 0..1)
//   node pipeline/tools/shotsheet.js --pair before.png after.png --out pair.png         (side by side, labelled)
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const root = path.join(__dirname, '..', '..');
const FONT = path.join(root, 'studio/engine/fonts/Inter-800.ttf');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const ff = (args) => { const r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-y', ...args], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); };
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, '’').replace(/%/g, '\\%');

if (argv[0] === '--pair') {
  const [a, b] = [argv[1], argv[2]], out = opt('out', 'pair.png');
  const lab = (l) => `pad=iw:ih+90:0:90:color=0x111111,drawtext=fontfile=${FONT}:text='${l}':x=30:y=22:fontsize=54:fontcolor=white`;
  ff(['-i', a, '-i', b, '-filter_complex', `[0]${lab('BEFORE')}[x];[1]${lab('AFTER')}[y];[x][y]hstack=inputs=2`, out]);
  console.log(`→ ${out}`); process.exit(0);
}

const slug = argv.find((a) => !a.startsWith('--') && !/^[\d.]+$/.test(a));
if (!slug) { console.error('usage: shotsheet.js <slug> [--out file] [--cols 8] [--at 0.5]'); process.exit(2); }
const ep = path.join(require('../lib/paths').episodes(root), slug);
const tl = JSON.parse(fs.readFileSync(path.join(ep, 'timeline.json'), 'utf8'));
const at = +opt('at', 0.5), cols = +opt('cols', 8), out = path.resolve(opt('out', path.join(ep, 'shotsheet.png')));
const shots = tl.SHOTS.map((s, i) => ({ i, s, t: +(s.at + (s.end - s.at) * at).toFixed(2) }));
const sd = path.join(ep, 'build/out/stills');
fs.rmSync(sd, { recursive: true, force: true });
const r = spawnSync(process.execPath, [path.join(root, 'pipeline/cli.js'), 'stills', slug, ...shots.map((x) => x.t.toFixed(2))], { encoding: 'utf8' });
if (r.status) { console.error(r.stderr || r.stdout); process.exit(1); }
const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'shotsheet-'));
const [cw, chh] = tl.format === '16:9' ? [480, 270] : [270, 480];
shots.forEach(({ i, s, t }, k) => {
  const f = path.join(sd, `t_${t.toFixed(2).padStart(6, '0')}.png`);
  const label = `#${i + 1}  ${t.toFixed(1)}s  ${s.scene} ${s.cam || ''}`;
  ff(['-i', f, '-vf', `scale=${cw}:${chh},pad=iw+6:ih+40:3:37:color=0x111111,drawtext=fontfile=${FONT}:text='${esc(label)}':x=6:y=9:fontsize=19:fontcolor=white`, path.join(tmp, `f${String(k).padStart(3, '0')}.png`)]);
});
const rows = Math.ceil(shots.length / cols);
ff(['-framerate', '1', '-i', path.join(tmp, 'f%03d.png'), '-vf', `tile=${cols}x${rows}:color=0x111111`, '-frames:v', '1', out]);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${slug}: ${shots.length} shots → ${out}`);
