// PLAN: the director's pass. Runs after the voice, so the exact second of every word is known. Claude
// writes the arc (hook / setup / escalation / twist / payoff / loop with energy levels), a second-by-second
// plan (what the viewer sees and hears in each second) and reworks the storyboard to match it: cuts on
// words, effects and sounds where they mean something, nothing static for long. The result is checked by
// building the real timeline (catalogue validity, unchanged narration, no dead air, no long shots) and sent
// back with the problems until it passes.
// Writes plan.json + plan.md, updates episode.json (the previous one is kept as episode.before-plan.json).
const fs = require('fs');
const path = require('path');
const E = require('../lib/episode');
const SL = require('../lib/shotlist');
const { alignBeats } = require('../lib/align');
const { catalogue } = require('./write');
const score = require('./score');
const G = require('../lib/gate');
const M = require('../lib/missing');
const { repairLoop } = require('../lib/repair');
const { MAX_RETRIES } = require('./write');

const MAX_SHOT = 2.6, MAX_STILL = 2.2;

const shotsOf = (b) => (b && (b.shots || (b.shot ? [b.shot] : []))) || [];
const cardText = (c) => ({ big: c.big, sub: c.sub || null });
// what the planner may not touch: the recorded words (tags included), the writer's missing assets, and the
// series-level settings; everything about the picture is its to change
function freeze(before, plan) {
  const beats = plan.beats.map((b, k) => {
    const o = Object.assign({}, b, { say: before.beats[k].say });
    if (before.beats[k].pause) o.pause = true;
    return o;
  });
  const ep = Object.assign({}, before, { beats });
  if (before.missing_assets) ep.missing_assets = before.missing_assets; else delete ep.missing_assets;
  return ep;
}

function timing(ep, words) {
  const al = alignBeats(ep.beats, words, E.stripTags);
  return {
    duration: +(words[words.length - 1].end + 1).toFixed(2),
    beats: ep.beats.map((b, i) => ({ i, say: b.say, start: +al[i].start.toFixed(2), end: +al[i].end.toFixed(2) })),
    words: words.map((w) => `${w.text}@${w.start.toFixed(2)}`).join(' '),
  };
}

// everything wrong with a proposed plan; [] = accept
function problems(before, plan, words) {
  const errs = [];
  if (!plan || !Array.isArray(plan.beats)) return ['missing "beats" array'];
  if (!Array.isArray(plan.arc) || !plan.arc.length) errs.push('missing "arc"');
  const ep = Object.assign({}, before, { beats: plan.beats });
  errs.push(...E.validate(ep));
  if (!errs.length) { const R = require('../lib/rules').episode(E.normalize(JSON.parse(JSON.stringify(ep)))); errs.push(...R.errors, ...R.warnings.map((w) => `warning: ${w}`)); }
  if (plan.beats.length !== before.beats.length) errs.push(`beats: expected exactly ${before.beats.length} beats (the voice is recorded), got ${plan.beats.length}`);
  else plan.beats.forEach((b, i) => { if (E.stripTags(b.say || '').trim() !== E.stripTags(before.beats[i].say).trim()) errs.push(`beats[${i}].say was changed: keep "${before.beats[i].say}"`); });
  // the planner re-stages; it does not re-write: card text stays what the writer put on screen
  if (plan.beats.length === before.beats.length) plan.beats.forEach((b, i) => {
    const was = new Set(shotsOf(before.beats[i]).filter((s) => s.card).map((s) => JSON.stringify(cardText(s.card))));
    if (!was.size) return;
    shotsOf(b).filter((s) => s.card).forEach((s) => { if (!was.has(JSON.stringify(cardText(s.card)))) errs.push(`beats[${i}]: the card text was changed: keep ${[...was].join(' or ')}`); });
  });
  if (errs.length) return errs;
  const tl = score.build(E.normalize(JSON.parse(JSON.stringify(ep))), words);
  const secs = Math.ceil(tl.DURATION);
  if (!Array.isArray(plan.seconds) || plan.seconds.length < secs - 1) errs.push(`"seconds" must have one entry per second (0..${secs - 1}), got ${(plan.seconds || []).length}`);
  tl.SHOTS.forEach((s, i) => { const d = s.end - s.at; if (d > MAX_SHOT) errs.push(`shot ${i + 1} (beat ${s.beat}, ${s.at.toFixed(1)}-${s.end.toFixed(1)} s, ${s.scene}) lasts ${d.toFixed(1)} s: add a second shot at a word of beat ${s.beat}`); });
  errs.push(...require('../lib/rules').timeline(tl).errors);
  SL.deadAir(tl, MAX_STILL).forEach(([a, b]) => errs.push(`nothing changes on screen from ${a.toFixed(1)} to ${b.toFixed(1)} s: add a cut, stamp, overlay or flash in that stretch`));
  return errs;
}

function markdown(ep, plan, t) {
  const L = [`# ${ep.title}: plan reżyserski`, '', '## Łuk', '', '| od | do | część | energia | zamiar |', '|---|---|---|---|---|'];
  for (const a of plan.arc) L.push(`| ${a.from} | ${a.to} | ${a.part} | ${'●'.repeat(a.energy || 0)} | ${a.intent || ''} |`);
  L.push('', '## Sekunda po sekundzie', '', '| s | tekst | co widać | co słychać |', '|---|---|---|---|');
  const words = t.words.split(' ').map((x) => { const k = x.lastIndexOf('@'); return [x.slice(0, k), +x.slice(k + 1)]; });
  for (const s of plan.seconds || []) L.push(`| ${s.t} | ${words.filter(([, a]) => a >= s.t && a < s.t + 1).map(([w]) => w).join(' ')} | ${s.see || ''} | ${s.hear || ''} |`);
  return L.join('\n') + '\n';
}

async function run(ctx) {
  if (ctx.opts['skip-plan']) { ctx.log('plan: skipped (--skip-plan)'); return; }
  const before = JSON.parse(fs.readFileSync(ctx.file('episode.json'), 'utf8'));
  const words = JSON.parse(fs.readFileSync(ctx.file('voice/words.json'), 'utf8'));
  if (fs.existsSync(ctx.file('plan.json')) && !ctx.opts.replan) { ctx.log('plan.json exists: keeping it (pass --replan for a new one)'); return; }
  const t = timing(before, words);
  const system = fs.readFileSync(path.join(__dirname, '../prompts/plan.md'), 'utf8').replace('{{CATALOGUE}}', catalogue());
  const base = `The film is ${t.duration} s long.\n\nBEAT TIMES (seconds):\n${t.beats.map((b) => `${b.i}. ${b.start}-${b.end}  ${b.say}`).join('\n')}\n\nEVERY WORD (word@second):\n${t.words}\n\nSTORYBOARD (episode.json):\n${JSON.stringify(before, null, 1)}${ctx.opts.notes ? `\n\nNotes from the producer: ${ctx.opts.notes}` : ''}`;
  const PACING = (e) => /^shot \d+ .* lasts|^nothing changes|^warning: /.test(e);
  const beatTimes = `BEAT TIMES (seconds):\n${t.beats.map((b) => `${b.i}. ${b.start}-${b.end}`).join('\n')}`;
  const r = await repairLoop({
    system, request: base, check: (p) => problems(before, p, words), maxRetries: MAX_RETRIES, extra: beatTimes,
    label: 'Claude is planning every second', log: ctx.log, warn: ctx.warn,
  });
  const plan = r.json, errs = r.errors;
  if (plan && Array.isArray(plan.missing_assets)) M.record(ctx.root, ctx.slug, plan.missing_assets);
  // only hard errors (catalogue / narration / rules) block; leftover pacing warnings are accepted with a note
  const hard = errs.filter((e) => !PACING(e));
  if (!plan || hard.length) throw G.block(ctx, 'plan', hard.length ? hard : errs, r.attempts);
  G.clear(ctx);
  if (errs.length) ctx.warn(`accepted with ${errs.length} pacing warning(s); see shotlist.md`);
  fs.copyFileSync(ctx.file('episode.json'), ctx.file('episode.before-plan.json'));
  // the voice is already cut with the writer's words and pauses: keep them. What the planner wished it could
  // draw goes to missing-assets.json only: episode.json's missing_assets is the writer's (the gate reads it)
  const ep = freeze(before, plan);
  fs.writeFileSync(ctx.file('episode.json'), JSON.stringify(ep, null, 2));
  fs.writeFileSync(ctx.file('plan.json'), JSON.stringify({ arc: plan.arc, seconds: plan.seconds }, null, 1));
  fs.writeFileSync(ctx.file('plan.md'), markdown(ep, plan, t));
  ctx.log(`plan: ${plan.arc.length} parts, ${(plan.seconds || []).length} seconds planned → plan.md`);
}

module.exports = { run, problems, timing, freeze };
