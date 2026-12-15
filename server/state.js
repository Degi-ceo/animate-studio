// What an episode folder says about itself: which stages are done, stale or still to do, its studio
// settings (gates, autopilot) and whether it is paused at a gate. The folder is the only state.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const EPISODES = path.join(ROOT, 'episodes');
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
    for (const l of qa.split('\n')) if (l.includes('⚠') || /✗/.test(l)) out.push(l.trim());
    const m = /loudness: (-?[\d.]+) LUFS/.exec(qa);
    if (m && Math.abs(+m[1] + 14) > 1.5) out.push(`loudness ${m[1]} LUFS is far from -14`);
  }
  return out;
}

function summary(slug) {
  const dir = dirOf(slug);
  if (!fs.existsSync(dir)) return null;
  const idea = readJSON(path.join(dir, 'idea.json'), {});
  const ep = readJSON(path.join(dir, 'episode.json'));
  const st = stages(slug), s = settings(slug);
  const video = st.find((x) => x.id === 'render');
  return {
    slug, title: (ep && ep.title) || idea.title || slug, premise: idea.premise || (ep && ep.logline) || '',
    stages: st, settings: s, paused: s.paused || null, blocked: readJSON(path.join(dir, 'blocked.json')),
    candidates: fs.existsSync(path.join(dir, 'ideas-candidates.json')),
    beats: ep && ep.beats ? ep.beats.length : 0,
    video: video.status !== 'todo' ? `/ep/${slug}/${video.file}` : null,
    updated: Math.max(...st.map((x) => x.at || 0), mtime(path.join(dir, 'idea.json'))),
  };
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

module.exports = { ROOT, EPISODES, STAGES, GATES, OUTPUT, dirOf, settings, saveSettings, stages, problems, summary, list, detail, readJSON };
