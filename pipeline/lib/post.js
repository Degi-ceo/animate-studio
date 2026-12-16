// post.txt: the publishing pack of a finished episode (title, caption, hashtags, duration, loudness, QA,
// paths to the MP4 and the shot sheet). Caption + hashtags come from post.json (edited in the studio) when it
// exists, else from episode.json's post.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const readJSON = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };

function qaStatus(qa) {
  const I = /loudness: (-?[\d.]+) LUFS/.exec(qa), TP = /true peak (-?[\d.]+)/.exec(qa);
  const fails = qa.split('\n').filter((l) => /✗/.test(l)), warns = qa.split('\n').filter((l) => /⚠/.test(l));
  return { lufs: I ? +I[1] : null, tp: TP ? +TP[1] : null, status: !qa ? 'MISSING' : fails.length ? 'FAIL' : warns.length ? 'PASS with warnings' : 'PASS', notes: [...fails, ...warns].map((l) => l.trim()) };
}

function duration(file) {
  const r = spawnSync(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() ? +(+r.stdout.trim()).toFixed(2) : null;
}

function build(ctx) {
  const ep = readJSON(ctx.file('episode.json')) || {}, idea = readJSON(ctx.file('idea.json')) || {};
  const video = [ctx.file(`${ctx.slug}.mp4`), ctx.file(`${ctx.slug}-draft.mp4`)].find((f) => fs.existsSync(f)) || null;
  const sheet = ['shotsheet.jpg', 'shotsheet.png'].map((f) => ctx.file(f)).find((f) => fs.existsSync(f)) || null;
  const qa = fs.existsSync(ctx.file('qa.txt')) ? fs.readFileSync(ctx.file('qa.txt'), 'utf8') : '';
  const q = qaStatus(qa), post = readJSON(ctx.file('post.json')) || ep.post || {}; // post.json: the studio's edit wins
  const tags = (post.hashtags && post.hashtags.length ? post.hashtags : ['#storytime', '#relatable', '#animation']).map((h) => (h.startsWith('#') ? h : '#' + h));
  const caption = post.caption || idea.hook || ep.premise || '';
  const rel = (f) => (f ? path.relative(ctx.root, f) : '(missing)');
  const dur = video ? duration(video) : null;
  const L = [
    `TITLE: ${ep.title || idea.title || ctx.slug}`,
    `CAPTION: ${caption}`,
    `HASHTAGS: ${tags.join(' ')}`,
    `DURATION: ${dur != null ? dur.toFixed(2) + ' s' : '?'}`,
    `LOUDNESS: ${q.lufs != null ? q.lufs + ' LUFS' : '?'}, true peak ${q.tp != null ? q.tp + ' dBTP' : '?'}`,
    `QA: ${q.status}`,
    ...q.notes.map((n) => `  ${n}`),
    `VIDEO: ${rel(video)}`,
    `SHOTSHEET: ${rel(sheet)}`,
    '',
    '--- copy & paste ---',
    `${caption}`,
    '',
    tags.join(' '),
    '',
  ];
  fs.writeFileSync(ctx.file('post.txt'), L.join('\n'));
  return { file: ctx.file('post.txt'), duration: dur, qa: q, video, sheet };
}

module.exports = { build, qaStatus };
