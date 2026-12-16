// the production line on screen: a stepper per job, the live log, and the gate report when a script is refused
import { useEffect, useRef, useState } from 'react';
import { api, useData, useEvents, STEP_LABEL, PAID_STEPS, ACTIVE, ago } from './api.js';
import { Dot, Icon } from './ui.jsx';

export function useJobs() {
  const [jobs, reload, , setJobs] = useData('/api/jobs');
  useEvents((t, d) => {
    if (t === 'job') setJobs((cur) => { const l = (cur || []).slice(); const i = l.findIndex((x) => x.id === d.id); if (i >= 0) l[i] = d; else l.push(d); return l; });
    if (t === 'log') setJobs((cur) => (cur || []).map((x) => (x.id === d.id ? { ...x, log: [...x.log.slice(-399), d.line], progress: d.progress || x.progress } : x)));
  });
  return [jobs || [], reload];
}

export function Stepper({ job }) {
  const done = new Set(job.done || []);
  return (
    <ol className="stepper">
      {(job.steps || []).map((st) => {
        const live = job.stage === st && ACTIVE(job), failed = job.stage === st && job.status === 'failed';
        const state = done.has(st) && !live ? 'done' : live ? 'live' : failed ? 'failed' : 'todo';
        const pct = live && job.progress && job.progress.total ? Math.round((100 * job.progress.done) / job.progress.total) : null;
        return (
          <li key={st} className={`step ${state}`} title={`${STEP_LABEL[st] || st}${PAID_STEPS.has(st) ? ' · paid' : ''}`}>
            <Dot tone={state === 'done' ? 'ok' : state === 'live' ? 'live' : state === 'failed' ? 'bad' : 'muted'} />
            {STEP_LABEL[st] || st}{pct != null ? ` ${pct}%` : ''}
          </li>
        );
      })}
    </ol>
  );
}

// what the gate said (blocked.json): the stage, the attempts and every violation
export function Blocked({ slug }) {
  const [d] = useData(slug ? `/api/episodes/${slug}` : null, [slug]);
  if (!d || !d.blocked) return null;
  const b = d.blocked;
  return (
    <div className="blocked">
      <div className="row"><Dot tone="bad" /><b>Blocked by the gate</b><span className="muted small">{d.title} · {b.stage}{b.attempts ? ` · ${b.attempts} attempts` : ''} · nothing sent to ElevenLabs</span></div>
      <ul>{(b.errors || []).slice(0, 12).map((e, i) => <li key={i}>{e}</li>)}</ul>
      {(b.errors || []).length > 12 && <div className="muted small">…and {(b.errors || []).length - 12} more in blocked.json</div>}
    </div>
  );
}

const TITLE = (j) => (j.kind === 'autopilot' ? `Autopilot ${(j.steps || []).includes('voice') ? 'full' : 'draft'}${j.episode ? ` · episode ${j.episode.n}/${j.episode.of}` : ''}` : j.kind === 'ideas' ? 'Brainstorm' : j.kind === 'more' ? `${j.slug} · 5 more candidates` : `${j.slug} · ${j.from} → ${j.to}`);
const STATUS = { queued: 'queued', running: 'running', done: 'done', paused: 'paused', failed: 'failed', cancelled: 'cancelled' };
const fmt = (s) => (s == null ? '' : s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);

// what the CLI printed, read back: each stage with its time ("── st ──" … "(21.8 s)") and the numbers QA reports
export function digest(lines) {
  const stages = [], res = {};
  let cur = null;
  for (const raw of lines) {
    const l = raw.replace(/^\[[a-z0-9-]+\]\s*/, '');
    let m;
    if ((m = /^── ([a-z]+) ──$/.exec(l.trim()))) { cur = { id: m[1], secs: null, warn: 0, fail: false }; stages.push(cur); continue; }
    if ((m = /^\((\d+(?:\.\d+)?) s\)$/.exec(l.trim())) && cur) { cur.secs = +m[1]; continue; }
    if (cur && /⚠/.test(l)) cur.warn++;
    if (cur && /^✗/.test(l.trim())) cur.fail = true;
    if ((m = /loudness: (-?[\d.]+) LUFS integrated, true peak (-?[\d.]+)/.exec(l))) { res.lufs = +m[1]; res.peak = +m[2]; }
    if ((m = /shots: (\d+), average ([\d.]+) s/.exec(l))) { res.shots = +m[1]; res.avg = +m[2]; }
    if ((m = /file: \S+\.mp4 ([\d.]+) s, ([\d.]+) MB/.exec(l))) { res.length = +m[1]; res.mb = +m[2]; }
    if ((m = /rules: (.+)$/.exec(l))) res.rules = /^OK/.test(m[1]) ? 'OK' : m[1];
    if ((m = /loop: ([\d.]+) s from the last word/.exec(l))) res.loop = +m[1];
    if ((m = /⚠ length: ([\d.]+) s/.exec(l))) res.lengthWarn = +m[1];
    if ((m = /QA: (PASS[^)]*|FAIL[^)]*)/.exec(l))) res.verdict = m[1];
  }
  return { stages, res };
}

function Log({ lines, tall }) {
  const ref = useRef(null), [stick, setStick] = useState(true);
  useEffect(() => { if (stick && ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [lines, stick]);
  return (
    <pre ref={ref} className={`log ${tall ? 'tall' : ''}`} onScroll={(e) => { const el = e.currentTarget; setStick(el.scrollHeight - el.scrollTop - el.clientHeight < 30); }}>
      {lines.map((l, i) => <div key={i} className={/^✗/.test(l.trim()) ? 'l-bad' : /⚠/.test(l) ? 'l-warn' : /^✓|✓ /.test(l.trim()) ? 'l-ok' : /^── /.test(l) ? 'l-step' : ''}>{l}</div>)}
    </pre>
  );
}

// stage times as one thin segmented line, then the results as a flat metrics strip; the raw console in a fold
function Summary({ job }) {
  const { stages, res } = digest(job.log || []);
  const total = stages.reduce((n, s) => n + (s.secs || 0), 0);
  const tiles = [
    res.length != null && ['Length', fmt(res.length), res.lengthWarn != null ? 'warn' : 'ok', res.lengthWarn != null ? 'under the target' : 'on target'],
    res.lufs != null && ['Loudness', `${res.lufs} LUFS`, Math.abs(res.lufs + 14) <= 1 ? 'ok' : 'warn', `true peak ${res.peak} dBFS`],
    res.shots != null && ['Shots', String(res.shots), 'ok', `avg ${res.avg} s`],
    res.rules && ['Rules', res.rules === 'OK' ? 'OK' : 'FAIL', res.rules === 'OK' ? 'ok' : 'bad', res.rules === 'OK' ? 'clock, catalogue, min shot' : res.rules],
    res.loop != null && ['Loop', `${res.loop} s`, res.loop <= 0.2 ? 'ok' : 'warn', 'after the last word'],
    res.verdict && ['Post pack', res.verdict.split(' ')[0], /FAIL/.test(res.verdict) ? 'bad' : /warn/.test(res.verdict) ? 'warn' : 'ok', res.verdict],
    total > 0 && ['Total time', fmt(total), null, `${stages.length} stages`],
  ].filter(Boolean);
  if (!stages.length && !tiles.length) return null;
  const w = (s, live) => (total && s.secs ? Math.max(2, (100 * s.secs) / total) : live ? 8 : 2);
  return (
    <div className="summary">
      {stages.length > 0 && (
        <>
          <div className="stagebar">
            {stages.map((s, i) => { const live = ACTIVE(job) && i === stages.length - 1 && s.secs == null; return <i key={i} className={s.fail ? 'bad' : live ? 'live' : s.warn ? 'warn' : ''} style={{ flex: w(s, live) }} title={`${STEP_LABEL[s.id] || s.id}: ${live ? 'running' : s.secs != null ? fmt(s.secs) : '–'}${s.warn ? ` · ${s.warn} warnings` : ''}`} />; })}
          </div>
          <div className="stage-names">
            {stages.map((s, i) => { const live = ACTIVE(job) && i === stages.length - 1 && s.secs == null; return <span key={i} style={{ flex: w(s, live) }} title={`${STEP_LABEL[s.id] || s.id} ${s.secs != null ? fmt(s.secs) : ''}`}>{STEP_LABEL[s.id] || s.id} {live ? '…' : s.secs != null ? fmt(s.secs) : ''}</span>; })}
          </div>
        </>
      )}
      {tiles.length > 0 && (
        <div className="metrics">
          {tiles.map(([k, v, tone, sub]) => <div key={k} className="metric"><span className="k">{tone && <Dot tone={tone} />}{k}</span><b>{v}</b><small className="ellipsis" title={sub}>{sub}</small></div>)}
        </div>
      )}
    </div>
  );
}

export function JobCard({ job, tall, rawOpen }) {
  const slugs = job.kind === 'autopilot' ? job.slugs || [] : job.slug ? [job.slug] : [];
  return (
    <div className="job">
      <div className="job-head">
        <Dot tone={toneOf(job)} />
        <b className="ellipsis">#{job.id} {TITLE(job)}</b>
        <span className="muted small">{STATUS[job.status] || job.status} · {ago(job.created)}</span>
        <span className="grow" />
        {ACTIVE(job) && <button className="btn small" onClick={() => api.post(`/api/jobs/${job.id}/cancel`)}>Stop</button>}
      </div>
      {job.steps && job.steps.length > 0 && <Stepper job={job} />}
      {job.error && <div className="err" style={{ marginBottom: 12 }}>{job.error}</div>}
      {!ACTIVE(job) && slugs.map((s) => <Blocked key={s} slug={s} />)}
      <Summary job={job} />
      <details className="fold" open={rawOpen}>
        <summary>Raw log <span className="faint small">{(job.log || []).length} lines</span></summary>
        <Log lines={job.log || []} tall={tall} />
      </details>
    </div>
  );
}
const toneOf = (j) => (ACTIVE(j) ? 'live' : j.status === 'failed' ? 'bad' : j.status === 'done' ? 'ok' : j.status === 'paused' ? 'warn' : 'muted');

// render ETA from the frame counter: the rate since the render began
function useEta(job) {
  const t0 = useRef(null);
  const p = job && job.progress;
  if (!p || !ACTIVE(job) || !p.total) { t0.current = null; return null; }
  const now = Date.now();
  if (!t0.current || t0.current.id !== job.id || t0.current.stage !== p.stage || p.done < t0.current.done) t0.current = { id: job.id, stage: p.stage, at: now, done: p.done };
  const dd = p.done - t0.current.done, dt = (now - t0.current.at) / 1000;
  if (dd < 5 || dt < 2) return null;
  return ((p.total - p.done) * dt) / dd;
}

// the bar at the bottom: only while a job is queued or running, or after a failure (until dismissed);
// finished jobs live in Queue / Logs
export function JobDock({ jobs }) {
  const [open, setOpen] = useState(false), [dismissed, setDismissed] = useState(null);
  const active = jobs.filter(ACTIVE), lastJob = jobs[jobs.length - 1];
  const last = active[0] || (lastJob && lastJob.status === 'failed' && lastJob.id !== dismissed ? lastJob : null);
  const eta = useEta(last);
  if (!last) return null;
  const queued = jobs.filter((j) => j.status === 'queued').length;
  const steps = last.steps || [], done = (last.done || []).length;
  const p = last.progress && ACTIVE(last) && last.progress.total ? last.progress.done / last.progress.total : 0;
  const pct = steps.length ? Math.min(100, (100 * (done + (ACTIVE(last) ? p : 0))) / steps.length) : 0;
  const stage = last.stage ? STEP_LABEL[last.stage] || last.stage : null;
  return (
    <aside className="dock">
      <div className="dock-bar">
        <Dot tone={toneOf(last)} />
        <button className="btn quiet small" style={{ padding: 0, color: 'var(--text)' }} onClick={() => setOpen(!open)} aria-expanded={open}><b className="ellipsis" style={{ fontWeight: 500 }}>{TITLE(last)}</b></button>
        <span className={`meter ${last.status === 'failed' ? 'bad' : ''}`}><i style={{ width: `${pct}%` }} /></span>
        <span className="muted small">{ACTIVE(last) ? <>{last.status === 'queued' ? 'queued' : stage || 'starting'}{last.progress && last.progress.total ? ` ${Math.round(100 * p)}%` : ''} · step {Math.min(done + 1, steps.length || 1)}/{steps.length || 1}</> : `failed${stage ? ` at ${stage}` : ''}`}</span>
        {eta != null && <span className="muted small num">ETA {fmt(eta)}</span>}
        <span className="grow" />
        {queued > 0 && <span className="muted small">+{queued} queued</span>}
        <button className="btn small quiet" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Details'}</button>
        {!ACTIVE(last) && <button className="x" title="Dismiss" onClick={() => { setDismissed(last.id); setOpen(false); }}><Icon name="X" /></button>}
      </div>
      {open && <div className="dock-body"><JobCard job={last} /></div>}
    </aside>
  );
}

export function QueuePage({ jobs }) {
  const [sel, setSel] = useState(null);
  const list = jobs.slice().reverse(), cur = list.find((j) => j.id === sel) || list[0];
  return (
    <main className="queue">
      <header className="topbar"><h1>Queue &amp; logs</h1><span className="muted small">{jobs.filter(ACTIVE).length} active · {jobs.length} in this session</span></header>
      {!list.length ? <div className="empty">No jobs yet.</div> : (
        <div className="queue-grid">
          <ul className="joblist">
            {list.map((j) => (
              <li key={j.id}><button className={`jobrow ${cur && cur.id === j.id ? 'on' : ''}`} onClick={() => setSel(j.id)}>
                <Dot tone={toneOf(j)} /><span className="t">#{j.id} {TITLE(j)}</span><span className="faint small">{STATUS[j.status]}</span>
              </button></li>
            ))}
          </ul>
          {cur && <JobCard job={cur} tall key={cur.id} />}
        </div>
      )}
    </main>
  );
}
