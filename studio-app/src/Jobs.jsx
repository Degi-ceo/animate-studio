// the production line on screen: a stepper per job, the live log, and the gate report when a script is refused
import { useEffect, useRef, useState } from 'react';
import { api, useData, useEvents, STEP_LABEL, PAID_STEPS, ACTIVE, ago } from './api.js';

export function useJobs() {
  const [jobs, reload, , setJobs] = useData('/api/jobs');
  useEvents((t, d) => {
    if (t === 'job') setJobs((cur) => { const l = (cur || []).slice(); const i = l.findIndex((x) => x.id === d.id); if (i >= 0) l[i] = d; else l.push(d); return l; });
    if (t === 'log') setJobs((cur) => (cur || []).map((x) => (x.id === d.id ? { ...x, log: [...x.log.slice(-399), d.line], progress: d.progress || x.progress } : x)));
  });
  return [jobs || [], reload];
}

export function Stepper({ job, compact }) {
  const done = new Set(job.done || []);
  return (
    <ol className={`stepper ${compact ? 'compact' : ''}`}>
      {(job.steps || []).map((st) => {
        const live = job.stage === st && ACTIVE(job), failed = job.stage === st && job.status === 'failed';
        const state = done.has(st) && !live ? 'done' : live ? 'live' : failed ? 'failed' : 'todo';
        const pct = live && job.progress && job.progress.total ? Math.round((100 * job.progress.done) / job.progress.total) : null;
        return (
          <li key={st} className={`step ${state} ${PAID_STEPS.has(st) ? 'paid' : 'free'}`} title={`${STEP_LABEL[st] || st}: ${PAID_STEPS.has(st) ? 'PAID' : 'FREE'}`}>
            <span className="dot">{state === 'done' ? '✓' : state === 'failed' ? '✗' : ''}</span>
            <span className="lbl">{STEP_LABEL[st] || st}{pct != null ? ` ${pct}%` : ''}</span>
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
      <div className="blocked-head"><span className="badge bad">BLOCKED</span> <b>{d.title}</b> <span className="muted">· gate: {b.stage}{b.attempts ? ` · ${b.attempts} attempts` : ''} · nothing was sent to ElevenLabs</span></div>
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

// tier 1: every stage with its time, then result tiles; tier 2: the raw console in an accordion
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
  ].filter(Boolean);
  if (!stages.length && !tiles.length) return null;
  return (
    <div className="summary">
      {stages.length > 0 && (
        <div className="stagetimes">
          {stages.map((s, i) => {
            const live = ACTIVE(job) && i === stages.length - 1 && s.secs == null;
            return (
              <div key={i} className={`stt ${s.fail ? 'bad' : live ? 'live' : s.warn ? 'warn' : 'ok'} ${PAID_STEPS.has(s.id) ? 'paid' : 'free'}`}>
                <span className="stt-name">{STEP_LABEL[s.id] || s.id}</span>
                <b>{live ? '…' : s.secs != null ? fmt(s.secs) : '–'}</b>
                {s.warn > 0 && <span className="small">⚠ {s.warn}</span>}
                <i style={{ width: total && s.secs ? `${Math.max(4, (100 * s.secs) / total)}%` : live ? '30%' : '4%' }} />
              </div>
            );
          })}
          {total > 0 && <div className="stt total"><span className="stt-name">Total</span><b>{fmt(total)}</b></div>}
        </div>
      )}
      {tiles.length > 0 && <div className="rtiles">{tiles.map(([k, v, tone, sub]) => <div key={k} className={`rtile ${tone}`}><span className="hlabel">{k}</span><b>{v}</b><span className="muted small">{sub}</span></div>)}</div>}
    </div>
  );
}

export function JobCard({ job, tall, rawOpen }) {
  const slugs = job.kind === 'autopilot' ? job.slugs || [] : job.slug ? [job.slug] : [];
  return (
    <div className={`jobcard st-${job.status}`}>
      <div className="jobcard-head">
        <span className={`pulse ${ACTIVE(job) ? 'on' : ''}`} />
        <b>#{job.id} {TITLE(job)}</b>
        <span className={`badge ${job.status === 'failed' ? 'bad' : job.status === 'done' ? 'ok' : job.status === 'paused' ? 'warn' : 'info'}`}>{STATUS[job.status] || job.status}</span>
        <span className="grow" />
        <span className="muted small">{ago(job.created)}</span>
        {ACTIVE(job) && <button className="ghost small" onClick={() => api.post(`/api/jobs/${job.id}/cancel`)}>Stop</button>}
      </div>
      {job.steps && job.steps.length > 0 && <Stepper job={job} />}
      {job.error && <div className="err small">{job.error}</div>}
      {!ACTIVE(job) && slugs.map((s) => <Blocked key={s} slug={s} />)}
      <Summary job={job} />
      <details className="rawlog" open={rawOpen}>
        <summary>Raw log <span className="muted small">{(job.log || []).length} lines</span></summary>
        <Log lines={job.log || []} tall={tall} />
      </details>
    </div>
  );
}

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

// the bar at the bottom of every screen: one 40 px line (progress, stage, ETA); the full card only on click
export function JobDock({ jobs }) {
  const [open, setOpen] = useState(false);
  const active = jobs.filter(ACTIVE), last = active[0] || jobs[jobs.length - 1];
  const eta = useEta(last);
  if (!last) return null;
  const queued = jobs.filter((j) => j.status === 'queued').length;
  const steps = last.steps || [], done = (last.done || []).length;
  const p = last.progress && ACTIVE(last) && last.progress.total ? last.progress.done / last.progress.total : 0;
  const pct = steps.length ? Math.min(100, (100 * (done + (ACTIVE(last) ? p : 0))) / steps.length) : last.status === 'done' ? 100 : 0;
  const stage = last.stage ? STEP_LABEL[last.stage] || last.stage : null;
  return (
    <aside className={`dock ${open ? 'open' : ''}`}>
      <button className="dock-bar" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className={`pulse ${ACTIVE(last) ? 'on' : ''}`} />
        <b className="ellipsis">{TITLE(last)}</b>
        <span className={`badge ${last.status === 'failed' ? 'bad' : last.status === 'done' ? 'ok' : last.status === 'paused' ? 'warn' : 'info'}`}>{STATUS[last.status]}</span>
        <span className="dock-progress"><i style={{ width: `${last.status === 'done' ? 100 : pct}%` }} className={last.status === 'failed' ? 'bad' : ''} /></span>
        <span className="small dock-stage">{ACTIVE(last) ? <>{stage || 'starting'}{last.progress && last.progress.total ? ` ${Math.round(100 * p)}%` : ''} · step {Math.min(done + 1, steps.length || 1)}/{steps.length || 1}</> : last.status === 'done' ? `${steps.length} steps done` : last.error ? 'see the log' : ''}</span>
        {eta != null && <span className="small mono">ETA {fmt(eta)}</span>}
        <span className="grow" />
        {queued > 0 && <span className="badge info">+{queued} queued</span>}
        <span className="muted small">{open ? '▾ collapse' : '▴ details'}</span>
      </button>
      {open && <div className="dock-body"><JobCard job={last} /></div>}
    </aside>
  );
}

export function QueuePage({ jobs }) {
  const [sel, setSel] = useState(null);
  const list = jobs.slice().reverse(), cur = list.find((j) => j.id === sel) || list[0];
  return (
    <main className="page queue">
      <header className="page-head"><div><h1>Queue & logs</h1><span className="muted">one job at a time · stage times and results first, the raw console below</span></div></header>
      {!list.length ? <div className="empty card">No jobs yet. Start Autopilot or a free rerender in the Command Center.</div> : (
        <div className="queue-grid">
          <ul className="joblist">
            {list.map((j) => (
              <li key={j.id}><button className={`jobrow ${cur && cur.id === j.id ? 'on' : ''}`} onClick={() => setSel(j.id)}>
                <span className={`pulse ${ACTIVE(j) ? 'on' : ''}`} /><span className="t">#{j.id} {TITLE(j)}</span><span className="muted small">{STATUS[j.status]}</span>
              </button></li>
            ))}
          </ul>
          {cur && <JobCard job={cur} tall key={cur.id} />}
        </div>
      )}
    </main>
  );
}
