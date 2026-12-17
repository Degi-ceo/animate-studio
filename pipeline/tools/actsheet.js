#!/usr/bin/env node
// Acting sheet: one still per (action × turn) on a synthetic timeline, no episode needed. For reviewing poses,
// 3/4 turns and the resting variants before they go into a film (free: no API calls, no voice).
//   node pipeline/tools/actsheet.js [--actions idle,phone,shrug] [--turns -0.34,0,0.34] [--scene stand]
//                                   [--mood neutral] [--cam medium] [--out actsheet.png]
const fs = require('fs'), path = require('path'), os = require('os'), { spawnSync } = require('child_process');
const root = path.join(__dirname, '..', '..');
const FONT = path.join(root, 'studio/engine/fonts/Inter-800.ttf');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const ff = (args) => { const r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-y', ...args], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); };

const actions = opt('actions', 'idle,hands_hips,hand_hip,hands_pockets,scratch_head,rub_neck,arms_behind,phone,shrug,point_up').split(',');
const turns = opt('turns', '-0.34,0,0.34').split(',').map(Number);
const scene = opt('scene', 'stand'), mood = opt('mood', 'neutral'), cam = opt('cam', 'medium');
const out = path.resolve(opt('out', 'actsheet.png'));
const D = 1.4, HOLD = 1.0; // each cell: a shot of D s, the still taken once the pose has been acted in

const shots = [], cells = [];
for (const action of actions) for (const turn of turns) {
  const at = shots.length * D;
  shots.push({ scene, time: 'evening', mood, action, idle: 'plain', turn, cam, camMove: 'static', fx: [], motion: 'none', in: 'cut', at, end: at + D, stamps: [], beat: shots.length });
  cells.push({ t: +(at + HOLD).toFixed(2), label: `${action}  turn ${turn}` });
}
const DURATION = shots.length * D;
const tl = { title: 'acting sheet', slug: 'actsheet', format: '9:16', fps: 30, DURATION, alignQuality: 1, WORDS: [], PUNCH: [], SHOTS: shots, TITLES: [], TIMES: [], PHONES: [], HUD: [], FLASH: [], REWIND: [], SFX: [], MUSIC: [], markers: {}, EPISODE: { cast: {}, tv: null }, beats: [], late: [] };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'actsheet-'));
const ctx = { slug: 'actsheet', studio: path.join(root, 'studio'), file: (...p) => path.join(dir, ...p) };
const R = require('../stages/render');
R.stageStudio(ctx);
fs.writeFileSync(ctx.file('build/score.js'), require('../stages/score').scoreJs(tl));
R.engine(ctx, ['stills', ...cells.map((c) => String(c.t))], { quiet: true });
const sd = ctx.file('build/out/stills'), tmp = path.join(dir, 'cells');
fs.mkdirSync(tmp);
cells.forEach((c, k) => {
  const f = path.join(sd, `t_${c.t.toFixed(2).padStart(6, '0')}.png`);
  ff(['-i', f, '-vf', `scale=270:480,pad=iw+6:ih+40:3:37:color=0x111111,drawtext=fontfile=${FONT}:text='${c.label}':x=6:y=9:fontsize=17:fontcolor=white`, path.join(tmp, `f${String(k).padStart(3, '0')}.png`)]);
});
const cols = turns.length * Math.max(1, Math.floor(9 / turns.length)), rows = Math.ceil(cells.length / cols);
ff(['-framerate', '1', '-i', path.join(tmp, 'f%03d.png'), '-vf', `tile=${cols}x${rows}:color=0x111111`, '-frames:v', '1', out]);
fs.rmSync(dir, { recursive: true, force: true });
console.log(`acting sheet: ${cells.length} cells → ${out}`);
