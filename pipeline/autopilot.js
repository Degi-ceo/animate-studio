// AUTOPILOT: episodes from nothing. For each of --count episodes (each one sees the ones before it):
//   draft: ideate → write (+auto-repair) → check                                       (0 ElevenLabs)
//   auto:  ideate → write → check → voice → plan → score → sound → render → shotsheet → qa → post.txt
// The check is the hard gate: a script that still breaks a rule after its repairs never reaches the voice.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const costs = require('./lib/costs');
const G = require('./lib/gate');

function printPlan(p, log = console.log) {
  log(`autopilot ${p.mode} × ${p.count}`);
  p.steps.forEach((s, i) => log(`  ${String(i + 1).padStart(2)}. ${s.id.padEnd(9)} ${s.paid ? `PAID (${s.cost})` : 'FREE'.padEnd(4)}  ${s.what}`));
  const e = p.estimate;
  log(`estimated usage: Claude ${e.claude.calls.min}-${e.claude.calls.max} call(s); ElevenLabs ${e.elevenlabs.ttsChars ? `≤${e.elevenlabs.ttsChars} characters TTS + ≤${e.elevenlabs.sttSeconds} s STT` : 'none'}`);
}

function shotsheet(ctx) {
  const r = spawnSync(process.execPath, [path.join(ctx.root, 'pipeline/tools/shotsheet.js'), ctx.slug, '--out', ctx.file('shotsheet.jpg')], { encoding: 'utf8', cwd: ctx.root });
  if (r.status) throw new Error(`shotsheet failed: ${(r.stderr || r.stdout || '').slice(-400)}`);
  ctx.log(`shot sheet → ${path.relative(ctx.root, ctx.file('shotsheet.jpg'))}`);
}

// one episode; returns a result row (never throws: the series goes on)
async function one({ root, mode, topic, reserved, context, runStages, opts, log }) {
  const row = { slug: null, title: null, mode, ok: false, stage: 'ideate' };
  try {
    const { slug, idea } = await require('./stages/ideate').run({ root, topic, reserved, log });
    reserved.push(slug);
    Object.assign(row, { slug, title: idea.title });
    const ctx = context(slug, Object.assign({}, opts, { draft: false }), root);
    row.stage = 'write';
    await require('./stages/write').run(ctx);
    row.stage = 'check';
    const ep = JSON.parse(fs.readFileSync(ctx.file('episode.json'), 'utf8'));
    const errs = G.script(ep);
    if (errs.length) throw G.block(ctx, 'check', errs, 0);
    ctx.log(`✓ check: ${ep.beats.length} beats, ${G.wordCount(ep)} words, rules OK`);
    if (mode === 'auto') {
      row.stage = 'voice→render';
      await runStages(ctx, 'voice', 'render', { plan: true });
      row.stage = 'shotsheet'; shotsheet(ctx);
      row.stage = 'qa'; await runStages(ctx, 'qa', 'qa');
      row.stage = 'post';
      const p = require('./lib/post').build(ctx);
      Object.assign(row, { video: p.video, post: p.file, qa: p.qa.status });
    }
    row.ok = true; row.stage = 'done';
  } catch (e) {
    row.error = e.message;
    if (e.name === 'GateError') { row.blocked = e.file; row.errors = e.errors; }
    log(`✗ ${row.slug || 'idea'} stopped at ${row.stage}: ${e.message}`);
    if (e.name === 'GateError') log(`  nothing was sent to ElevenLabs. Report: ${e.file}`);
  }
  return row;
}

async function run({ root, mode = 'draft', topic = '', count = 1, dryRun = false, context, runStages, opts = {}, log = console.log }) {
  const p = costs.plan(mode, count);
  printPlan(p, log);
  if (dryRun) { log('dry run: nothing was called.'); return { plan: p, results: [] }; }
  const reserved = [], results = [];
  for (let k = 0; k < p.count; k++) {
    log(`\n══ episode ${k + 1}/${p.count} ══`);
    results.push(await one({ root, mode: p.mode, topic, reserved, context, runStages, opts, log }));
  }
  log('\n── autopilot summary ──');
  results.forEach((r) => log(`${r.ok ? '✓' : '✗'} ${r.slug || '(no idea)'}${r.title ? ` "${r.title}"` : ''}: ${r.ok ? (r.video ? `${path.relative(root, r.video)} · QA ${r.qa}` : 'script ready (draft)') : `stopped at ${r.stage}`}`));
  return { plan: p, results };
}

module.exports = { run, printPlan };
