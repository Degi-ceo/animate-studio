#!/usr/bin/env node
// animate-studio: idea -> script -> voice -> animation -> sound -> finished vertical cartoon (9:16 MP4).
//
//   node pipeline/cli.js ideas [--n 10] [--theme "..."]        brainstorm episode ideas      -> ideas.json
//   node pipeline/cli.js make "<idea>" [--slug x] [--draft]     the whole pipeline for one idea
//   node pipeline/cli.js make --from-ideas [--count 3]          the next N unused ideas from ideas.json
//   node pipeline/cli.js run <slug> [--from stage] [--to stage] re-run stages of an episode
//   node pipeline/cli.js doctor [--offline]                     free pre-flight: keys, TTS route, stray files, temp keys
//   node pipeline/cli.js check <slug>                           validate episode.json
//   node pipeline/cli.js stills <slug> [t ...]                  frames for review (default: every shot)
//   node pipeline/cli.js autopilot [--draft|--auto] [--topic "..."] [--count N] [--dry-run]
//                                                               episodes from nothing (see pipeline/autopilot.js)
//   node pipeline/cli.js pick <slug> <i>                        use candidate i of ideas-candidates.json instead
//   node pipeline/cli.js more <slug>                            5 more candidates for a draft (calls Claude: PAID)
//
// stages, in order: write -> voice -> plan -> score -> sound -> render -> qa [-> shotsheet -> post]
//   write  Claude writes episode.json (script + shot list) from the idea          needs ANTHROPIC_API_KEY
//   voice  ElevenLabs reads the script, then transcribes it for word timings     needs ELEVENLABS_API_KEY
//          (or bring your own: --audio vo.mp3 [--words words.json])
//   plan   Claude directs every second (arc, actions, effects, sounds), reworks the shots -> plan.md
//          (--skip-plan to keep the storyboard as written, --replan for a new plan; a re-run of a finished
//          episode never calls Claude on its own: pass --plan to plan one that has no plan.json)
//   score  aligns script and voice, resolves every shot, overlay and sound cue -> timeline.json + shotlist.md
//   sound  music bed + sound effects + voice, mixed to -14 LUFS
//   render every frame in headless Chrome, muxed -> episodes/<slug>/<slug>.mp4
//   qa     contact sheet, loudness, pacing report (+ --review: Claude looks at the sheet)
//   shotsheet, post   only with --to post: shotsheet.jpg (one frame per shot) + post.txt (the publishing pack)
//          e.g. a new episode after its script: run <slug> --from voice --to post  (a fresh voice take plans by itself)
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const STAGES = ['write', 'voice', 'plan', 'score', 'sound', 'render', 'qa'];
// what `run` can do: the stages + the publishing steps after qa (only when asked for with --to shotsheet|post)
const RUN_STAGES = [...STAGES, 'shotsheet', 'post'];

// plan calls Claude (paid). It runs by itself only for a new episode: a run that includes write, or one whose
// voice stage just recorded a new take. Re-running a finished episode needs an explicit --plan or --replan
const planAsked = (ctx, from, force = {}) => !!(force.plan || ctx.opts.plan || ctx.opts.replan || ctx.freshTake || STAGES.indexOf(from) <= STAGES.indexOf('write'));

function parseArgs(argv) {
  const pos = [], o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2); const v = argv[i + 1]; if (v == null || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; } }
    else pos.push(a);
  }
  return { pos, o };
}

function context(slug, o = {}, root = ROOT) {
  const dir = path.join(require('./lib/paths').episodes(root), slug);
  fs.mkdirSync(dir, { recursive: true });
  const ctx = {
    root, studio: path.join(root, 'studio'), dir, slug, draft: !!o.draft, review: !!o.review, opts: o,
    file: (...p) => path.join(dir, ...p),
    log: (...a) => console.log(`[${slug}]`, ...a),
    warn: (...a) => console.warn(`[${slug}] ⚠`, ...a),
  };
  return ctx;
}

async function runStages(ctx, from = 'write', to = 'qa', force = {}) {
  const a = RUN_STAGES.indexOf(from), b = RUN_STAGES.indexOf(to);
  if (a < 0 || b < 0) throw new Error(`stages are: ${RUN_STAGES.join(', ')}`);
  for (const st of RUN_STAGES.slice(a, b + 1)) {
    const t0 = Date.now();
    console.log(`\n── ${st} ──`);
    if (st === 'write') await require('./stages/write').run(ctx);
    if (st === 'voice') await require('./stages/voice').run(ctx);
    if (st === 'plan') {
      // plan calls Claude (paid). It runs by itself only for a new episode (a run that includes write);
      // re-running a finished episode from voice/plan needs an explicit --plan or --replan
      const asked = planAsked(ctx, from, force);
      if (ctx.opts['skip-plan'] || ctx.opts.skipPlan) ctx.log('plan skipped (--skip-plan)');
      else if (!asked && !fs.existsSync(ctx.file('plan.json'))) ctx.log('plan skipped: it calls the Claude API (pass --plan to run it)');
      else await require('./stages/plan').run(ctx);
    }
    if (st === 'score') await require('./stages/score').run(ctx);
    if (st === 'sound') require('./stages/sound').run(ctx);
    if (st === 'render') require('./stages/render').run(ctx);
    if (st === 'qa') { require('./stages/qa').run(ctx); if (ctx.review) await require('./stages/write').review(ctx); }
    if (st === 'shotsheet') require('./autopilot').shotsheet(ctx);
    if (st === 'post') { const p = require('./lib/post').build(ctx); ctx.log(`post.txt → ${path.relative(ctx.root, p.file)} (QA: ${p.qa.status})`); }
    console.log(`   (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
}

async function main() {
  const { pos, o } = parseArgs(process.argv.slice(2));
  const cmd = pos[0];
  const E = require('./lib/episode');
  if (!cmd || cmd === 'help' || o.help) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 24).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); return; }

  if (cmd === 'autopilot') {
    if (o.draft && o.auto) throw new Error('pick one: --draft or --auto');
    const r = await require('./autopilot').run({ root: ROOT, mode: o.auto ? 'auto' : 'draft', topic: typeof o.topic === 'string' ? o.topic : '', count: +(o.count || 1), dryRun: !!o['dry-run'], context, runStages, opts: o });
    if (r.results.some((x) => !x.ok)) process.exitCode = 1;
    return;
  }
  if (cmd === 'more') { const r = await require('./stages/ideate').more({ root: ROOT, slug: pos[1] }); console.log(`✓ ${pos[1]}: ${r.candidates.length} candidates`); return; }
  if (cmd === 'pick') { const idea = require('./stages/ideate').select(ROOT, pos[1], pos[2]); console.log(`✓ ${pos[1]}: now "${idea.title}" (run: node pipeline/cli.js run ${pos[1]} --to write)`); return; }

  if (cmd === 'doctor') { // free pre-flight: keys, TTS route, stray files under episodes/, temp key files (reads only)
    const D = require('./lib/doctor'), list = await D.run({ offline: !!o.offline });
    console.log(D.format(list));
    if (list.some((x) => x.level === 'fail')) process.exitCode = 1;
    return;
  }
  if (cmd === 'ideas') { await require('./stages/write').ideas({ root: ROOT, n: +(o.n || 10), theme: o.theme }); return; }

  if (cmd === 'make') {
    let ideas = [];
    if (o['from-ideas']) {
      const f = path.join(ROOT, 'ideas.json');
      const all = JSON.parse(fs.readFileSync(f, 'utf8'));
      ideas = all.filter((x) => !x.used).slice(0, +(o.count || 1));
      if (!ideas.length) throw new Error('no unused ideas in ideas.json: run `ideas` first');
      for (const x of ideas) { x.used = true; }
      fs.writeFileSync(f, JSON.stringify(all, null, 2));
    } else {
      if (!pos[1]) throw new Error('make "<idea>"');
      ideas = [{ title: o.slug || pos[1], premise: pos[1] }];
    }
    for (const idea of ideas) {
      const slug = o.slug && ideas.length === 1 ? o.slug : E.slugify(idea.title);
      const ctx = context(slug, o);
      fs.writeFileSync(ctx.file('idea.json'), JSON.stringify(idea, null, 2));
      await runStages(ctx, o.from || 'write', o.to || 'qa');
      console.log(`\n✓ ${slug}: ${ctx.file(`${slug}${ctx.draft ? '-draft' : ''}.mp4`)}`);
    }
    return;
  }

  const slug = pos[1];
  if (!slug) throw new Error(`${cmd} <slug>`);
  const ctx = context(slug, o);
  if (cmd === 'run') { await runStages(ctx, o.from || 'write', o.to || 'qa'); return; }
  if (cmd === 'check') {
    const ep = JSON.parse(fs.readFileSync(ctx.file('episode.json'), 'utf8'));
    const errs = E.validate(ep);
    if (!errs.length) {
      const R = require('./lib/rules'), G = require('./lib/gate'), a = R.episode(E.normalize(ep));
      const n = G.wordCount(ep);
      const WW = G.range(ep);
      if (n < WW.min || n > WW.max) console.log(`⚠ ${n} spoken words: a new voice take needs ${WW.min}-${WW.max} for ${require('./lib/config').profile(ep).name} (the gate before ElevenLabs)`);
      const tl = fs.existsSync(ctx.file('timeline.json')) ? R.timeline(JSON.parse(fs.readFileSync(ctx.file('timeline.json'), 'utf8'))) : { errors: [], warnings: [] };
      errs.push(...a.errors, ...tl.errors);
      [...a.warnings, ...tl.warnings].forEach((w) => console.log('⚠ ' + w));
    }
    if (errs.length) { console.log(errs.join('\n')); process.exitCode = 1; } else console.log(`✓ episode.json is valid: ${ep.beats.length} beats, ${E.narration(ep, { tags: false }).split(' ').length} words`);
    return;
  }
  if (cmd === 'stills') { const ts = require('./stages/render').stills(ctx, pos.slice(2).map(Number)); console.log(`stills → ${ctx.file('build/out/stills')} (${ts.length})`); return; }
  throw new Error(`unknown command ${cmd}`);
}

if (require.main === module) main().catch((e) => { console.error('✗', e.message); process.exit(1); });
module.exports = { context, runStages, planAsked, STAGES, RUN_STAGES, ROOT };
