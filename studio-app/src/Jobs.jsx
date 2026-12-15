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

const TITLE = (j) => (j.kind === 'autopilot' ? `Autopilot ${j.from === 'auto' ? '' : ''}${(j.steps || []).includes('voice') ? 'full' : 'draft'}${j.episode ? ` · episode ${j.episode.n}/${j.episode.of}` : ''}` : j.kind === 'ideas' ? 'Brainstorm' : `${j.slug} · ${j.from} → ${j.to}`);
const STATUS = { queued: 'queued', running: 'running', done: 'done', paused: 'paused', failed: 'failed', cancelled: 'cancelled' };

function Log({ lines, tall }) {
  const ref = useRef(null), [stick, setStick] = useState(true);
  useEffect(() => { if (stick && ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [lines, stick]);
  return (
    <pre ref={ref} className={`log ${tall ? 'tall' : ''}`} onScroll={(e) => { const el = e.currentTarget; setStick(el.scrollHeight - el.scrollTop - el.clientHeight < 30); }}>
      {lines.map((l, i) => <div key={i} className={/^✗/.test(l.trim()) ? 'l-bad' : /⚠/.test(l) ? 'l-warn' : /^✓|✓ /.test(l.trim()) ? 'l-ok' : /^── /.test(l) ? 'l-step' : ''}>{l}</div>)}
    </pre>
  );
}

export function JobCard({ job, tall }) {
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
      <Log lines={job.log || []} tall={tall} />
    </div>
  );
}

// the drawer at the bottom of every screen: the running job (or the last one), opens to its live log
export function JobDock({ jobs }) {
  const [open, setOpen] = useState(false);
  const active = jobs.filter(ACTIVE), last = active[0] || jobs[jobs.length - 1];
  useEffect(() => { if (active.length) setOpen((o) => o); }, [active.length]);
  if (!last) return null;
  const queued = jobs.filter((j) => j.status === 'queued').length;
  return (
    <aside className={`dock ${open ? 'open' : ''}`}>
      <button className="dock-bar" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className={`pulse ${ACTIVE(last) ? 'on' : ''}`} />
        <b>{TITLE(last)}</b>
        <Stepper job={last} compact />
        <span className="grow" />
        {queued > 0 && <span className="badge info">+{queued} queued</span>}
        <span className="muted small">{open ? '▾ collapse' : '▴ logs'}</span>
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
      <header className="page-head"><h1>Queue & logs</h1><span className="muted">one job at a time · live logs (SSE)</span></header>
      {!list.length ? <div className="empty card">No jobs. Start Autopilot or a free rerender in the Command Center.</div> : (
        <div className="queue-grid">
          <ul className="joblist">
            {list.map((j) => (
              <li key={j.id}><button className={`jobrow ${cur && cur.id === j.id ? 'on' : ''}`} onClick={() => setSel(j.id)}>
                <span className={`pulse ${ACTIVE(j) ? 'on' : ''}`} /><span className="t">#{j.id} {TITLE(j)}</span><span className="muted small">{STATUS[j.status]}</span>
              </button></li>
            ))}
          </ul>
          {cur && <JobCard job={cur} tall />}
        </div>
      )}
    </main>
  );
}
