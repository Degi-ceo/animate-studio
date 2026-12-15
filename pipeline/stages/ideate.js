// IDEATE (stage 0): an idea from nothing. Reads the catalogue and every existing episode (titles, premises,
// hooks, twists, loop lines, HUD counters, scenes) so topics and punchlines never repeat. Claude invents 5
// candidates and scores them (hook 0-2 s, catalogue fit, escalation, loop/comment potential); this file
// re-checks them locally (catalogue-only sets, no near-duplicates of the past or of each other), picks the
// best valid one and writes:
//   episodes/<slug>/idea.json              { slug, title, premise, hook, twist, loop, hud_idea, sets_used, language, format, scores }
//   episodes/<slug>/ideas-candidates.json  all 5, scored, with why each was or was not chosen (the UI can pick another)
// The slug is always new: an existing episode folder is never touched.
const fs = require('fs');
const path = require('path');
const C = require('../catalog');
const E = require('../lib/episode');
const { repairLoop } = require('../lib/repair');
const { catalogue } = require('./write');

const CRITERIA = ['hook', 'fit', 'escalation', 'loop'];
const SIMILAR = 0.5; // Jaccard overlap of content words that counts as "the same idea"
const STOP = new Set('the a an and or but of to in on at for with my your his her its is are was were be been i im me you he she it we they this that just one so very not no yes then than when what who how all from into out up down off over again too can will do does did dont have has had get got'.split(' '));

const words = (s) => new Set(String(s || '').toLowerCase().replace(/[^a-z0-9ąćęłńóśźż' ]+/g, ' ').split(/\s+/).map((w) => w.replace(/'/g, '')).filter((w) => w.length > 2 && !STOP.has(w)));
function jaccard(a, b) {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return n / (A.size + B.size - n);
}

// what the channel has already made: one record per episode folder
function history(root) {
  const dir = path.join(root, 'episodes');
  if (!fs.existsSync(dir)) return [];
  const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
  return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => {
    const ep0 = read(path.join(dir, d.name, 'episode.json')), idea0 = read(path.join(dir, d.name, 'idea.json'));
    if (!ep0 && !idea0) return null; // not an episode (yet)
    const ep = ep0 || {}, idea = idea0 || {};
    const beats = Array.isArray(ep.beats) ? ep.beats : [];
    const shots = beats.flatMap((b) => b.shots || (b.shot ? [b.shot] : []));
    const say = (b) => (b ? E.stripTags(b.say) : '');
    return {
      slug: d.name,
      title: ep.title || idea.title || d.name,
      premise: ep.premise || idea.premise || '',
      hook: idea.hook || say(beats[0]),
      twist: idea.twist || '',
      loop: idea.loop || say(beats[beats.length - 1]),
      huds: [...new Set([...(ep.hud || []).map((h) => h.label), ...shots.flatMap((s) => Object.keys(s.hud || {}))])],
      titles: [...new Set(shots.map((s) => s.title).filter(Boolean))],
      scenes: [...new Set(shots.map((s) => s.scene).filter(Boolean))],
    };
  }).filter((h) => h && h.title);
}

function historyText(h) {
  if (!h.length) return 'none yet';
  return h.map((x) => `- "${x.title}": ${x.premise}${x.hook ? ` | hook: "${x.hook}"` : ''}${x.twist ? ` | twist: ${x.twist}` : ''}${x.loop ? ` | loop: "${x.loop}"` : ''}${x.huds.length ? ` | HUD: ${x.huds.join(' / ')}` : ''}${x.titles.length ? ` | on-screen titles: ${x.titles.join(', ')}` : ''}${x.scenes.length ? ` | sets: ${x.scenes.join(', ')}` : ''}`).join('\n');
}

// the same idea as something already made, or as a better-scored candidate?
function duplicateOf(c, past) {
  for (const p of past) {
    if (E.slugify(c.title) === E.slugify(p.title)) return `same title as "${p.title}"`;
    const pairs = [['title', 'title'], ['premise', 'premise'], ['hook', 'hook'], ['twist', 'twist'], ['loop', 'loop'], ['hook', 'loop'], ['loop', 'hook']];
    for (const [a, b] of pairs) {
      const s = jaccard(c[a], p[b]);
      if (s >= SIMILAR) return `${a} repeats the ${b} of "${p.title}" (${Math.round(s * 100)}% the same words)`;
    }
  }
  return null;
}

const clamp = (v) => Math.max(0, Math.min(10, Number(v) || 0));

// score + validate every candidate; returns them sorted best first, each with valid / rejected_reason
function judge(list, past) {
  const scenes = Object.keys(C.SCENES);
  const out = (Array.isArray(list) ? list : []).map((c, i) => {
    const x = Object.assign({}, c, { index: i });
    x.scores = Object.fromEntries(CRITERIA.map((k) => [k, clamp(c.scores && c.scores[k])]));
    const bad = (x.sets_used || []).filter((s) => !scenes.includes(s));
    const problems = [];
    for (const k of ['title', 'premise', 'hook', 'twist', 'loop']) if (!String(x[k] || '').trim()) problems.push(`missing "${k}"`);
    if (!Array.isArray(x.sets_used) || !x.sets_used.length) problems.push('"sets_used" is empty');
    if (bad.length) { x.scores.fit = 0; problems.push(`sets not in the catalogue: ${bad.join(', ')}`); }
    x.total = CRITERIA.reduce((a, k) => a + x.scores[k], 0);
    x.problems = problems;
    return x;
  }).sort((a, b) => b.total - a.total || a.index - b.index);
  const accepted = [];
  for (const x of out) {
    const dup = x.problems.length ? null : duplicateOf(x, [...past, ...accepted]);
    x.valid = !x.problems.length && !dup;
    x.rejected_reason = x.problems.length ? x.problems.join('; ') : dup;
    if (x.valid) accepted.push(x);
  }
  return out;
}

// a slug no episode folder has (and none reserved earlier in the same series)
function uniqueSlug(root, title, reserved = []) {
  const base = E.slugify(title).slice(0, 40).replace(/-+$/, '') || 'episode';
  const taken = (s) => fs.existsSync(path.join(root, 'episodes', s)) || reserved.includes(s);
  let slug = base;
  for (let k = 2; taken(slug); k++) slug = `${base}-${k}`;
  return slug;
}

function systemPrompt() {
  return fs.readFileSync(path.join(__dirname, '../prompts/ideate.md'), 'utf8').replace('{{CATALOGUE}}', catalogue());
}

// -> { slug, idea, candidates }
async function run({ root, topic = '', reserved = [], log = console.log, warn = console.warn }) {
  const past = history(root);
  const request = `ALREADY MADE (never repeat any of these):\n${historyText(past)}\n\n${topic ? `TOPIC (required): ${topic}\n\n` : ''}Give the 5 candidates now.`;
  let judged = [];
  const r = await repairLoop({
    system: systemPrompt(), request, maxRetries: 1, label: 'Claude is inventing 5 candidates', log, warn, effort: 'high', maxTokens: 16000,
    check: (json) => {
      const list = json && json.candidates;
      if (!Array.isArray(list) || !list.length) return ['reply with { "candidates": [ ...5 ideas... ] }'];
      judged = judge(list, past);
      if (judged.some((x) => x.valid)) return [];
      return judged.map((x) => `"${x.title}": ${x.rejected_reason}`).concat(['every candidate was rejected: give 5 NEW candidates that avoid these problems and differ from ALREADY MADE']);
    },
  });
  const best = judged.find((x) => x.valid);
  if (!best) throw new Error(`ideate: no usable idea after ${r.attempts} attempt(s): ${r.errors.slice(0, 5).join(' | ')}`);
  const slug = uniqueSlug(root, best.title, reserved);
  const dir = path.join(root, 'episodes', slug);
  fs.mkdirSync(dir, { recursive: false }); // never an existing folder
  const idea = { slug, title: best.title, premise: best.premise, hook: best.hook, twist: best.twist, loop: best.loop, hud_idea: best.hud_idea || '', sets_used: best.sets_used, language: best.language || 'en', format: '9:16', topic: topic || undefined, scores: Object.assign({}, best.scores, { total: best.total }) };
  fs.writeFileSync(path.join(dir, 'idea.json'), JSON.stringify(idea, null, 2));
  const candidates = judged.map((x) => ({ title: x.title, premise: x.premise, hook: x.hook, twist: x.twist, loop: x.loop, hud_idea: x.hud_idea || '', sets_used: x.sets_used || [], language: x.language || 'en', scores: x.scores, total: x.total, why: x.why || '', valid: x.valid, chosen: x === best, rejected_reason: x === best ? null : (x.rejected_reason || 'lower score') }));
  fs.writeFileSync(path.join(dir, 'ideas-candidates.json'), JSON.stringify({ slug, topic: topic || null, created: new Date().toISOString(), candidates }, null, 2));
  log(`idea → ${slug}: "${best.title}" (${best.total}/40) — ${best.premise}`);
  candidates.filter((c) => !c.chosen).forEach((c) => log(`   ${c.valid ? '·' : '✗'} "${c.title}" ${c.total}/40${c.valid ? '' : `: ${c.rejected_reason}`}`));
  return { slug, idea, candidates };
}

// swap idea.json for another candidate (only before any voice exists: nothing paid is thrown away)
function select(root, slug, i) {
  const dir = path.join(root, 'episodes', slug);
  const file = path.join(dir, 'ideas-candidates.json');
  if (!fs.existsSync(file)) throw Object.assign(new Error('no ideas-candidates.json for this episode'), { status: 404 });
  if (fs.existsSync(path.join(dir, 'voice'))) throw Object.assign(new Error('this episode already has a voice: start a new one instead'), { status: 409 });
  const db = JSON.parse(fs.readFileSync(file, 'utf8'));
  const c = db.candidates[+i];
  if (!c) throw Object.assign(new Error('no such candidate'), { status: 404 });
  db.candidates.forEach((x, k) => { x.chosen = k === +i; });
  const idea = { slug, title: c.title, premise: c.premise, hook: c.hook, twist: c.twist, loop: c.loop, hud_idea: c.hud_idea, sets_used: c.sets_used, language: c.language || 'en', format: '9:16', scores: Object.assign({}, c.scores, { total: c.total }), picked: true };
  fs.writeFileSync(path.join(dir, 'idea.json'), JSON.stringify(idea, null, 2));
  fs.writeFileSync(file, JSON.stringify(db, null, 2));
  for (const f of ['episode.json', 'blocked.json', 'post.txt', 'plan.json', 'plan.md', 'episode.before-plan.json']) fs.rmSync(path.join(dir, f), { force: true });
  return idea;
}

module.exports = { run, select, history, judge, jaccard, uniqueSlug, duplicateOf, CRITERIA };
