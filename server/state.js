// What an episode folder says about itself: which stages are done, stale or still to do, its studio
// settings (gates, autopilot) and whether it is paused at a gate. The folder is the only state.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const EPISODES = require('../pipeline/lib/paths').episodes(ROOT); // ANIMATE_EPISODES: test:ui runs on a temp copy
const COSTS = require('../pipeline/lib/costs');
const STAGES = COSTS.PIPELINE;

// the file each stage leaves behind
const OUTPUT = {
  write: () => 'episode.json',
  voice: () => 'voice/words.json',
  plan: () => 'plan.json',
  score: () => 'timeline.json',
  sound: () => 'build/out/music.wav',
  // the full-size film, or the draft if that is newer
  render: (slug) => { const d = path.join(EPISODES, slug); const a = `${slug}.mp4`, b = `${slug}-draft.mp4`; return mtime(path.join(d, b)) > mtime(path.join(d, a)) ? b : a; },
  qa: () => 'qa.txt',
};

// the gate that can stop the line after a stage, and what you check there
const GATES = {
  write: { id: 'script', label: 'Script', what: 'read the script and the shots' },
  voice: { id: 'voice', label: 'Voiceover', what: 'listen to the voiceover' },
  score: { id: 'storyboard', label: 'Storyboard', what: 'watch the live preview' },
  qa: { id: 'publish', label: 'Publish', what: 'watch the finished film and the QA report' },
};
const DEFAULT_SETTINGS = { gates: { script: true, voice: false, storyboard: true, publish: true }, draft: false, notes: '' };

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const dirOf = (slug) => {
  if (!SLUG_RE.test(slug)) throw Object.assign(new Error('bad slug'), { status: 400 });
  return path.join(EPISODES, slug);
};
const readJSON = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const mtime = (f) => { try { return fs.statSync(f).mtimeMs; } catch (e) { return 0; } };

function settings(slug) {
  const s = readJSON(path.join(dirOf(slug), 'studio.json'), {});
  return Object.assign({}, DEFAULT_SETTINGS, s, { gates: Object.assign({}, DEFAULT_SETTINGS.gates, s.gates || {}) });
}
function saveSettings(slug, patch) {
  const cur = settings(slug);
  const next = Object.assign({}, cur, patch, { gates: Object.assign({}, cur.gates, (patch && patch.gates) || {}) });
  fs.writeFileSync(path.join(dirOf(slug), 'studio.json'), JSON.stringify(next, null, 2));
  return next;
}

// done | stale (an earlier stage changed after it) | skipped (plan, when the storyboard was kept) | todo
function stages(slug) {
  const dir = dirOf(slug);
  let newest = mtime(path.join(dir, 'idea.json'));
  const out = [];
  for (const st of STAGES) {
    const f = path.join(dir, OUTPUT[st](slug)), m = mtime(f);
    let status = m ? (m + 1000 < newest ? 'stale' : 'done') : 'todo';
    // the director rewrites episode.json after the voice, so the voice is judged by its words, not dates
    if (st === 'voice' && m) status = voiceMatches(dir) ? 'done' : 'stale';
    if (st === 'plan' && !m && mtime(path.join(dir, OUTPUT.score(slug)))) status = 'skipped';
    const c = COSTS.describe(st);
    out.push({ id: st, status, file: OUTPUT[st](slug), at: m || null, gate: GATES[st] || null, cost: c.cost, paid: c.paid });
    if (m) newest = Math.max(newest, m);
  }
  return out;
}

// does the recorded voice still say the script? (word overlap, order-free, >= 90%)
function voiceMatches(dir) {
  const ep = readJSON(path.join(dir, 'episode.json')), words = readJSON(path.join(dir, 'voice/words.json'));
  if (!ep || !Array.isArray(words)) return false;
  const { tokens } = require('../pipeline/lib/align'), { narration } = require('../pipeline/lib/episode');
  const a = narration(ep, { tags: false }).split(/\s+/).flatMap(tokens), b = words.flatMap((w) => tokens(w.text));
  const bag = new Map(); for (const w of b) bag.set(w, (bag.get(w) || 0) + 1);
  let hit = 0; for (const w of a) if (bag.get(w)) { hit++; bag.set(w, bag.get(w) - 1); }
  return hit / Math.max(a.length, b.length, 1) >= 0.9;
}

// problems that stop the autopilot even when no gate is set
function problems(slug, stage) {
  const dir = dirOf(slug), out = [];
  if (stage === 'write') {
    const ep = readJSON(path.join(dir, 'episode.json'));
    if (!ep) out.push('episode.json is missing or not valid JSON');
    else { const errs = require('../pipeline/lib/episode').validate(ep); out.push(...errs.slice(0, 8)); }
  }
  if (stage === 'qa') {
    const qa = fs.existsSync(path.join(dir, 'qa.txt')) ? fs.readFileSync(path.join(dir, 'qa.txt'), 'utf8') : '';
    for (const l of qa.split('\n')) if ((l.includes('⚠') && !/⚠ length:/.test(l)) || /✗/.test(l)) out.push(l.trim()); // the length warning is a WARN only: it never stops a run
    const m = /loudness: (-?[\d.]+) LUFS/.exec(qa);
    if (m && Math.abs(+m[1] + 14) > 1.5) out.push(`loudness ${m[1]} LUFS is far from -14`);
  }
  return out;
}

// the grid's poster: one cell of shotsheet.jpg (the first shot with a title: the hook), else a frame of the film.
// Cached as build/thumb.jpg (build/ is not in git), remade when its source changes.
function thumb(slug) {
  const dir = dirOf(slug), out = path.join(dir, 'build', 'thumb.jpg'), sheet = path.join(dir, 'shotsheet.jpg');
  const film = [path.join(dir, `${slug}.mp4`), path.join(dir, `${slug}-draft.mp4`)].find((f) => fs.existsSync(f));
  const src = fs.existsSync(sheet) ? sheet : film;
  if (!src) return null;
  if (mtime(out) > mtime(src)) return out;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const { spawnSync } = require('child_process'), FF = process.env.FFMPEG || 'ffmpeg';
  let vf, input = ['-i', src];
  if (src === sheet) { // shotsheet.js: 8 columns, each cell = the frame + 6 px wide, + 40 px tall (label strip on top)
    const p = spawnSync(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-show_entries', 'stream=width', '-of', 'csv=p=0', sheet], { encoding: 'utf8' });
    const W = +p.stdout.trim(), cellW = Math.floor(W / 8), cw = cellW - 6, land = (readJSON(path.join(dir, 'episode.json'), {}) || {}).format === '16:9';
    const chh = Math.round(land ? (cw * 9) / 16 : (cw * 16) / 9), cellH = chh + 40;
    const shots = (readJSON(path.join(dir, 'timeline.json'), {}) || {}).SHOTS || [];
    const k = Math.max(0, shots.findIndex((s) => s.title)) || Math.min(1, shots.length - 1);
    vf = `crop=${cw}:${chh}:${(k % 8) * cellW + 3}:${Math.floor(k / 8) * cellH + 37},scale=360:-2`;
  } else { input = ['-ss', '2', '-i', src]; vf = 'scale=360:-2'; }
  const r = spawnSync(FF, ['-v', 'error', '-y', ...input, '-frames:v', '1', '-vf', vf, '-q:v', '4', out]);
  return r.status === 0 && fs.existsSync(out) ? out : null;
}

// what qa.txt says: length, loudness and a verdict (pass | warn | fail)
function facts(dir) {
  const qa = fs.existsSync(path.join(dir, 'qa.txt')) ? fs.readFileSync(path.join(dir, 'qa.txt'), 'utf8') : '';
  if (!qa) return { duration: null, lufs: null, qa: null };
  const d = /\.mp4 ([\d.]+) s/.exec(qa), l = /loudness: (-?[\d.]+) LUFS/.exec(qa);
  return { duration: d ? +d[1] : null, lufs: l ? +l[1] : null, qa: /✗/.test(qa) ? 'fail' : /⚠/.test(qa) ? 'warn' : 'pass' };
}
// one word for the grid: blocked (the gate refused it) | draft (a script, no voice yet) | working | ready (a film)
function phase(s) {
  if (s.blocked) return 'blocked';
  if (s.video && s.qa && s.qa !== 'fail') return 'ready';
  if (!s.voiced) return 'draft';
  return 'working';
}

// where each film went out: episodes/publish-state.json { slug: { tiktok: ms|null, shorts: ms|null } } (kept in git)
const PUBLISH = path.join(EPISODES, 'publish-state.json');
const PLATFORMS = ['tiktok', 'shorts'];
function publishOf(slug) { const all = readJSON(PUBLISH, {}) || {}; const p = all[slug] || {}; return { tiktok: p.tiktok || null, shorts: p.shorts || null }; }
function setPublished(slug, platform, on) {
  dirOf(slug);
  if (!PLATFORMS.includes(platform)) throw Object.assign(new Error(`platform: ${PLATFORMS.join(' or ')}`), { status: 400 });
  if (!fs.existsSync(dirOf(slug))) throw Object.assign(new Error('no such episode'), { status: 404 });
  const all = readJSON(PUBLISH, {}) || {};
  all[slug] = Object.assign({ tiktok: null, shorts: null }, all[slug] || {}, { [platform]: on ? Date.now() : null });
  fs.writeFileSync(PUBLISH, JSON.stringify(all, null, 2) + '\n');
  return all[slug];
}
// post.txt's paste block (caption + hashtags), for the one-click copy
function caption(dir) {
  const f = path.join(dir, 'post.txt');
  if (!fs.existsSync(f)) return null;
  const t = fs.readFileSync(f, 'utf8'), i = t.indexOf('--- copy & paste ---');
  if (i >= 0) return t.slice(i + 20).trim();
  const c = /^CAPTION: (.*)$/m.exec(t), h = /^HASHTAGS: (.*)$/m.exec(t);
  return [c && c[1], h && h[1]].filter(Boolean).join('\n\n') || null;
}

function summary(slug) {
  const dir = dirOf(slug);
  if (!fs.existsSync(dir)) return null;
  const idea = readJSON(path.join(dir, 'idea.json'), {});
  const ep = readJSON(path.join(dir, 'episode.json'));
  const st = stages(slug), s = settings(slug);
  const video = st.find((x) => x.id === 'render');
  const out = {
    slug, title: (ep && ep.title) || idea.title || slug, premise: idea.premise || (ep && ep.logline) || '',
    stages: st, settings: s, paused: s.paused || null, blocked: readJSON(path.join(dir, 'blocked.json')),
    candidates: fs.existsSync(path.join(dir, 'ideas-candidates.json')),
    beats: ep && ep.beats ? ep.beats.length : 0,
    words: ep && ep.beats ? require('../pipeline/lib/gate').wordCount(ep) : 0,
    video: video.status !== 'todo' ? `/ep/${slug}/${video.file}` : null,
    shotsheet: fs.existsSync(path.join(dir, 'shotsheet.jpg')) ? `/ep/${slug}/shotsheet.jpg?v=${Math.round(mtime(path.join(dir, 'shotsheet.jpg')))}` : null,
    thumb: fs.existsSync(path.join(dir, 'shotsheet.jpg')) || video.status !== 'todo' ? `/api/episodes/${slug}/thumb.jpg?v=${Math.round(Math.max(mtime(path.join(dir, 'shotsheet.jpg')), video.at || 0))}` : null,
    voiced: fs.existsSync(path.join(dir, 'voice', 'vo.raw.mp3')) || fs.existsSync(path.join(dir, 'voice', 'vo.mp3')),
    ...facts(dir),
    publish: publishOf(slug), caption: caption(dir),
    shots: ((readJSON(path.join(dir, 'timeline.json'), {}) || {}).SHOTS || []).length,
    updated: Math.max(...st.map((x) => x.at || 0), mtime(path.join(dir, 'idea.json'))),
  };
  out.status = phase(out);
  out.posted = !!(out.publish.tiktok || out.publish.shorts);
  return out;
}

function list() {
  if (!fs.existsSync(EPISODES)) return [];
  return fs.readdirSync(EPISODES, { withFileTypes: true }).filter((d) => d.isDirectory() && SLUG_RE.test(d.name)).map((d) => summary(d.name)).filter(Boolean).sort((a, b) => b.updated - a.updated);
}

function detail(slug) {
  const dir = dirOf(slug), s = summary(slug);
  if (!s) return null;
  const txt = (f) => (fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : null);
  return Object.assign(s, {
    idea: readJSON(path.join(dir, 'idea.json')),
    episode: readJSON(path.join(dir, 'episode.json')),
    plan: txt('plan.md'), shotlist: txt('shotlist.md'), qa: txt('qa.txt'), post: txt('post.txt'), review: txt('review.md'),
    audio: fs.existsSync(path.join(dir, 'build/out/music.wav')) ? `/ep/${slug}/build/out/music.wav` : fs.existsSync(path.join(dir, 'voice/vo.mp3')) ? `/ep/${slug}/voice/vo.mp3` : null,
    sheet: fs.existsSync(path.join(dir, 'build/out/sheet.png')) ? `/ep/${slug}/build/out/sheet.png` : null,
    previewable: fs.existsSync(path.join(dir, 'build/score.js')),
  });
}

module.exports = { setPublished, publishOf, PLATFORMS, caption, thumb, ROOT, EPISODES, STAGES, GATES, OUTPUT, dirOf, settings, saveSettings, stages, problems, summary, list, detail, readJSON };
