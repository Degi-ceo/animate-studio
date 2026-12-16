// The production line: a queue of jobs, one running at a time (renders use every core). A job runs the
// pipeline's own CLI one stage at a time, streams its output, and after each stage decides whether to go
// on: it stops at a gate the episode has switched on, and always stops when a stage leaves problems behind.
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const S = require('./state');
const COSTS = require('../pipeline/lib/costs');
const { RUN_STAGES } = require('../pipeline/cli');

const CLI = path.join(S.ROOT, 'pipeline', 'cli.js');
const jobs = [];
const listeners = new Set();
let seq = 0, running = null;

const emit = (type, data) => { for (const fn of listeners) fn(type, data); };
const pub = (j) => ({ id: j.id, kind: j.kind, slug: j.slug, slugs: j.slugs || [], from: j.from, to: j.to, steps: j.steps || [], done: j.doneSteps || [], episode: j.episode || null, stage: j.stage, status: j.status, progress: j.progress, error: j.error, created: j.created, log: j.log.slice(-400) });

// the steps a job walks through, for the stepper in the UI
function stepsOf(j) {
  if (j.kind === 'autopilot') return COSTS.MODES[j.opts.mode === 'auto' ? 'auto' : 'draft'].slice();
  if (j.kind === 'produce') return RUN_STAGES.slice(RUN_STAGES.indexOf(j.from), RUN_STAGES.indexOf(j.to) + 1);
  if (j.kind === 'more') return ['ideate'];
  if (j.kind === 'pipeline') return S.STAGES.slice(S.STAGES.indexOf(j.from), S.STAGES.indexOf(j.to) + 1);
  return [];
}
// where a running job is, read from what the CLI prints: "── voice ──", the writer starting, the check passing
function track(j, t) {
  const go = (st) => { if (!j.steps || !j.steps.includes(st) || j.stage === st) return; if (j.stage && !j.doneSteps.includes(j.stage)) j.doneSteps.push(j.stage); j.stage = st; j.progress = null; return true; };
  let m, seen = false;
  if ((m = /^\[([a-z0-9-]+)\]/.exec(t)) && j.kind === 'autopilot') { j.slugs = j.slugs || []; if (!j.slugs.includes(m[1])) { j.slugs.push(m[1]); seen = true; } }
  if ((m = /══ episode (\d+)\/(\d+) ══/.exec(t))) { j.episode = { n: +m[1], of: +m[2] }; j.doneSteps = []; j.stage = null; go('ideate'); return true; }
  if ((m = /^── ([a-z]+) ──$/.exec(t))) return go(m[1]) || seen;
  if (/Claude is writing the script/.test(t)) return go('write') || seen;
  if (/✓ check:/.test(t)) { const r = go('check'); if (j.opts && j.opts.mode !== 'auto') j.doneSteps.push('check'); return r || seen; }
  return seen;
}

function line(j, text) {
  const t = String(text).replace(/\r/g, '').trimEnd();
  if (!t) return;
  j.log.push(t); if (j.log.length > 2000) j.log.splice(0, j.log.length - 2000);
  const m = /(\d+)\/(\d+) frames/.exec(t);
  if (m) j.progress = { stage: j.stage, done: +m[1], total: +m[2] };
  const moved = j.kind !== 'pipeline' && track(j, t);
  emit('log', { id: j.id, slug: j.slug, line: t, progress: j.progress });
  if (moved) emit('job', pub(j)); // after the line: the snapshot already holds it, so the client never appends it twice
}

// one CLI invocation; resolves with the exit code
function exec(j, args) {
  return new Promise((resolve) => {
    line(j, `$ animate ${args.join(' ')}`);
    const p = spawn(process.execPath, [CLI, ...args], { cwd: S.ROOT, env: process.env, detached: true }); // own process group: Stop ends the renderer's Chrome and ffmpeg too
    j.proc = p;
    let buf = '';
    const feed = (d) => { buf += d; const parts = buf.split(/\n|\r(?!\n)/); buf = parts.pop(); parts.forEach((x) => line(j, x)); };
    p.stdout.on('data', feed); p.stderr.on('data', feed);
    p.on('close', (code) => { if (buf) line(j, buf); j.proc = null; resolve(code); });
  });
}

// per-stage flags: a "redo with a note" asks the stage for a fresh take
function stageArgs(j, st) {
  const a = [];
  const o = j.opts || {};
  if (st === j.from && o.redo) {
    if (st === 'write') a.push('--rewrite');
    if (st === 'voice') a.push('--revoice');
    if (st === 'plan') a.push('--replan');
  }
  if (o.notes && (st === 'write' || st === 'plan')) a.push('--notes', o.notes);
  if (o.draft) a.push('--draft');
  if (st === 'plan' && o.skipPlan) a.push('--skip-plan');
  return a;
}

async function runPipeline(j) {
  const a = S.STAGES.indexOf(j.from), b = S.STAGES.indexOf(j.to);
  S.saveSettings(j.slug, { paused: null });
  for (const st of S.STAGES.slice(a, b + 1)) {
    if (j.cancelled) throw new Error('cancelled');
    j.stage = st; j.progress = null;
    emit('job', pub(j));
    const code = await exec(j, ['run', j.slug, '--from', st, '--to', st, ...stageArgs(j, st)]);
    if (j.cancelled) throw new Error('cancelled');
    if (code !== 0) {
      const last = j.log.slice(-6).find((l) => l.startsWith('✗')) || `stage ${st} failed (exit ${code})`;
      S.saveSettings(j.slug, { paused: { stage: st, kind: 'error', reasons: [last.replace(/^✗\s*/, '')], at: Date.now() } });
      throw new Error(last);
    }
    emit('episode', { slug: j.slug });
    const gate = S.GATES[st], set = S.settings(j.slug), probs = S.problems(j.slug, st);
    const isLast = st === j.to;
    if (probs.length || (gate && set.gates[gate.id] && !(isLast && st !== 'qa'))) {
      // a stage at the end of the requested range doesn't need a gate, unless it is the final one
      S.saveSettings(j.slug, { paused: { stage: st, gate: gate ? gate.id : null, kind: probs.length ? 'problems' : 'gate', reasons: probs, next: S.STAGES[S.STAGES.indexOf(st) + 1] || null, at: Date.now() } });
      line(j, probs.length ? `■ stopped after ${st}: ${probs.length} problem(s)` : `■ gate "${gate.label}": waiting for approval`);
      return 'paused';
    }
  }
  return 'done';
}

async function runIdeas(j) {
  const args = ['ideas', '--n', String(j.opts.n || 10)];
  if (j.opts.theme) args.push('--theme', j.opts.theme);
  const code = await exec(j, args);
  if (code !== 0) throw new Error(j.log.slice(-6).find((l) => l.startsWith('✗')) || 'ideas failed');
  emit('ideas', {});
  return 'done';
}

// autopilot: a whole series in one CLI run (ideate → write → check [→ voice … post.txt])
async function runAutopilot(j) {
  const o = j.opts, args = ['autopilot', o.mode === 'auto' ? '--auto' : '--draft', '--count', String(o.count || 1)];
  if (o.topic) args.push('--topic', o.topic);
  const code = await exec(j, args);
  emit('episodes', {});
  if (code !== 0) throw new Error(j.log.slice(-12).find((l) => l.startsWith('✗')) || 'autopilot stopped (see the log)');
  return 'done';
}

// a stage range in ONE CLI run (as `run <slug> --from a --to b` on the command line): a fresh voice take
// gets its plan, the shot sheet and post.txt come at the end
async function runProduce(j) {
  S.saveSettings(j.slug, { paused: null });
  const redo = j.opts.redo ? ({ write: ['--rewrite'], voice: ['--revoice'], plan: ['--replan'] })[j.from] || [] : []; // a paid fresh take, confirmed in the UI
  const code = await exec(j, ['run', j.slug, '--from', j.from, '--to', j.to, ...(j.opts.draft ? ['--draft'] : []), ...redo]);
  if (j.stage && !j.doneSteps.includes(j.stage) && code === 0) j.doneSteps.push(j.stage);
  emit('episode', { slug: j.slug });
  if (code !== 0) throw new Error(j.log.slice(-8).find((l) => l.startsWith('✗')) || `stopped at ${j.stage || j.from} (exit ${code})`);
  return 'done';
}

// 5 more candidate ideas for a draft (Claude: the route asks for a confirmation first)
async function runMore(j) {
  const code = await exec(j, ['more', j.slug]);
  if (code === 0 && !j.doneSteps.includes('ideate')) j.doneSteps.push('ideate');
  emit('episode', { slug: j.slug });
  if (code !== 0) throw new Error(j.log.slice(-6).find((l) => l.startsWith('✗')) || 'more candidates failed');
  return 'done';
}

async function pump() {
  if (running) return;
  const j = jobs.find((x) => x.status === 'queued');
  if (!j) return;
  running = j; j.status = 'running'; emit('job', pub(j));
  if (j.kind === 'autopilot' || j.kind === 'more') j.stage = 'ideate';
  try { j.status = await (j.kind === 'ideas' ? runIdeas(j) : j.kind === 'autopilot' ? runAutopilot(j) : j.kind === 'produce' ? runProduce(j) : j.kind === 'more' ? runMore(j) : runPipeline(j)); }
  catch (e) { j.status = j.cancelled ? 'cancelled' : 'failed'; j.error = e.message; line(j, `✗ ${e.message}`); }
  j.stage = j.status === 'done' ? null : j.stage;
  running = null;
  emit('job', pub(j)); if (j.slug) emit('episode', { slug: j.slug });
  setImmediate(pump);
}

function enqueue({ kind = 'pipeline', slug = null, from = 'write', to = 'qa', opts = {} }) {
  if (kind === 'produce') {
    if (!RUN_STAGES.includes(from) || !RUN_STAGES.includes(to) || RUN_STAGES.indexOf(from) > RUN_STAGES.indexOf(to)) throw Object.assign(new Error('bad stage range'), { status: 400 });
    if (!fs.existsSync(S.dirOf(slug))) throw Object.assign(new Error('no such episode'), { status: 404 });
    if (jobs.some((x) => x.slug === slug && (x.status === 'queued' || x.status === 'running'))) throw Object.assign(new Error('this episode already has a job in the queue'), { status: 409 });
  }
  if (kind === 'more' && jobs.some((x) => x.slug === slug && (x.status === 'queued' || x.status === 'running'))) throw Object.assign(new Error('this episode already has a job in the queue'), { status: 409 });
  if (kind === 'pipeline') {
    if (!S.STAGES.includes(from) || !S.STAGES.includes(to) || S.STAGES.indexOf(from) > S.STAGES.indexOf(to)) throw Object.assign(new Error('bad stage range'), { status: 400 });
    if (!fs.existsSync(S.dirOf(slug))) throw Object.assign(new Error('no such episode'), { status: 404 });
    if (jobs.some((x) => x.slug === slug && (x.status === 'queued' || x.status === 'running'))) throw Object.assign(new Error('this episode already has a job in the queue'), { status: 409 });
  }
  const j = { id: ++seq, kind, slug, from, to, opts, status: 'queued', stage: null, progress: null, log: [], created: Date.now(), doneSteps: [] };
  j.steps = stepsOf(j);
  jobs.push(j); if (jobs.length > 200) jobs.splice(0, jobs.length - 200);
  emit('job', pub(j));
  setImmediate(pump);
  return pub(j);
}

function cancel(id) {
  const j = jobs.find((x) => x.id === +id);
  if (!j) return null;
  if (j.status === 'queued') { j.status = 'cancelled'; emit('job', pub(j)); }
  else if (j.status === 'running') { j.cancelled = true; if (j.proc) { try { process.kill(-j.proc.pid, 'SIGTERM'); } catch (e) { j.proc.kill('SIGTERM'); } } }
  return pub(j);
}

module.exports = { emit, track, stepsOf, enqueue, cancel, list: () => jobs.map(pub), get: (id) => { const j = jobs.find((x) => x.id === +id); return j ? pub(j) : null; }, on: (fn) => { listeners.add(fn); return () => listeners.delete(fn); } };
