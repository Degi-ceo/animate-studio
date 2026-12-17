// the production line on screen: a stepper per job, the live log, and the gate report when a script is refused
import { useEffect, useRef, useState } from 'react';
import { api, useData, useEvents, STEP_LABEL, PAID_STEPS, ACTIVE, ago, openNew } from './api.js';
import { Dot, Icon } from './ui.jsx';

export function useJobs() {
  const [jobs, reload, , setJobs] = useData('/api/jobs');
  useEvents((t, d) => {
    if (t === 'job') setJobs((cur) => { const l = (cur || []).slice(); const i = l.findIndex((x) => x.id === d.id); if (i >= 0) l[i] = d; else l.push(d); return l; });
    if (t === 'log') setJobs((cur) => (cur || []).map((x) => (x.id === d.id ? { ...x, log: [...x.log.slice(-399), d.line], progress: d.progress || x.progress } : x)));
  });
  return [jobs || [], reload];
}

export const TITLE = (j) => (j.kind === 'autopilot' ? `Autopilot ${(j.steps || []).includes('voice') ? 'full' : 'draft'}${j.episode ? ` · episode ${j.episode.n}/${j.episode.of}` : ''}` : j.kind === 'ideas' ? 'Brainstorm' : j.kind === 'more' ? `${j.slug} · 5 more candidates` : `${j.slug} · ${j.from} → ${j.to}`);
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


export function Stepper({ job }) {
  const done = new Set(job.done || []);
  return (
    <ol className="flex flex-wrap gap-1.5 mb-4">
      {(job.steps || []).map((st) => {
        const live = job.stage === st && ACTIVE(job), failed = job.stage === st && job.status === 'failed';
        const state = done.has(st) && !live ? 'done' : live ? 'live' : failed ? 'failed' : 'todo';
        const pct = live && job.progress && job.progress.total ? Math.round((100 * job.progress.done) / job.progress.total) : null;
        const cls = { done: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200', live: 'bg-cyan-500/15 border-cyan-400/50 text-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.25)]', failed: 'bg-rose-500/18 border-rose-400/50 text-rose-200', todo: 'bg-[#080A14] border-white/[0.08] text-slate-400' }[state];
        return (
          <li key={st} className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] flex items-center gap-1.5 ${cls}`} title={`${STEP_LABEL[st] || st}${PAID_STEPS.has(st) ? ' · paid' : ''}`}>
            <Dot tone={state === 'done' ? 'ok' : state === 'live' ? 'live' : state === 'failed' ? 'bad' : 'faint'} />
            {STEP_LABEL[st] || st}{pct != null ? ` ${pct}%` : ''}{PAID_STEPS.has(st) && <span className="text-amber-300/80 text-[10px]">$</span>}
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
  return <BlockedReport b={d.blocked} title={d.title} />;
}
export function BlockedReport({ b, title }) {
  const errs = b.errors || b.reasons || [];
  return (
    <div className="mt-4 px-4 py-3 rounded-2xl bg-gradient-to-r from-rose-500/[0.16] via-pink-500/10 to-transparent border border-rose-400/40 shadow-[0_0_24px_rgba(244,63,94,0.14)]">
      <div className="flex items-center gap-2 text-xs"><Icon name="AlertTriangle" size={15} className="text-rose-400" /><b className="text-rose-100">Blocked by the gate{b.stage ? ` at ${b.stage}` : ''}</b><span className="text-slate-400">{title ? `${title} · ` : ''}{b.attempts ? `${b.attempts} attempts · ` : ''}nothing sent to ElevenLabs</span></div>
      <ul className="mt-2 space-y-1 text-[11.5px] text-rose-200/90 list-disc pl-5">{errs.slice(0, 12).map((e, i) => <li key={i}>{typeof e === 'string' ? e : JSON.stringify(e)}</li>)}</ul>
      {errs.length > 12 && <div className="text-[11px] text-slate-400 mt-1">…and {errs.length - 12} more in blocked.json</div>}
    </div>
  );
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
export { Log };

// stage times as one gradient segmented line, then the results as metric tiles; the raw console in a fold
const TONE_TXT = { ok: 'text-emerald-300', warn: 'text-amber-300', bad: 'text-rose-400' };
const TONE_BRD = { ok: 'border-emerald-500/25', warn: 'border-amber-500/30', bad: 'border-rose-500/35' };
function Summary({ job }) {
  const { stages, res } = digest(job.log || []);
  const total = stages.reduce((n, s) => n + (s.secs || 0), 0);
  const tiles = [
    res.length != null && ['Length', fmt(res.length), res.lengthWarn != null ? 'warn' : 'ok', res.lengthWarn != null ? 'under the target' : 'on target'],
    res.lufs != null && ['Loudness', `${res.lufs} LUFS`, Math.abs(res.lufs + 14) <= 1 ? 'ok' : 'warn', `true peak ${res.peak} dBFS`],
    res.shots != null && ['Shots', String(res.shots), 'ok', `avg ${res.avg} s`],
    res.rules && ['Rules', res.rules === 'OK' ? 'PASS' : 'FAIL', res.rules === 'OK' ? 'ok' : 'bad', res.rules === 'OK' ? 'clock, catalogue, min shot' : res.rules],
    res.loop != null && ['Loop gap', `${res.loop} s`, res.loop <= 0.2 ? 'ok' : 'warn', 'after the last word'],
    res.verdict && ['Post pack', res.verdict.split(' ')[0], /FAIL/.test(res.verdict) ? 'bad' : /warn/.test(res.verdict) ? 'warn' : 'ok', res.verdict],
    total > 0 && ['Total time', fmt(total), null, `${stages.length} stages`],
  ].filter(Boolean);
  if (!stages.length && !tiles.length) return null;
  const w = (s, live) => (total && s.secs ? Math.max(2, (100 * s.secs) / total) : live ? 8 : 2);
  const grad = ['from-indigo-500 to-violet-500', 'from-violet-500 to-fuchsia-500', 'from-sky-400 to-cyan-400', 'from-cyan-400 to-teal-400', 'from-teal-400 to-emerald-400'];
  return (
    <div className="space-y-4 mb-4">
      {stages.length > 0 && (
        <div>
          <div className="flex gap-1 h-2.5">
            {stages.map((s, i) => {
              const live = ACTIVE(job) && i === stages.length - 1 && s.secs == null;
              const c = s.fail ? 'from-rose-500 to-pink-500' : live ? 'from-cyan-400 to-sky-400 animate-pulse' : s.warn ? 'from-amber-400 to-orange-500' : grad[i % grad.length];
              return <i key={i} className={`rounded-full bg-gradient-to-r ${c}`} style={{ flex: w(s, live) }} title={`${STEP_LABEL[s.id] || s.id}: ${live ? 'running' : s.secs != null ? fmt(s.secs) : '–'}${s.warn ? ` · ${s.warn} warnings` : ''}`} />;
            })}
          </div>
          <div className="flex gap-1 mt-1.5 font-mono text-[10px] text-slate-400">
            {stages.map((s, i) => { const live = ACTIVE(job) && i === stages.length - 1 && s.secs == null; return <span key={i} className="truncate" style={{ flex: w(s, live) }} title={`${STEP_LABEL[s.id] || s.id} ${s.secs != null ? fmt(s.secs) : ''}`}>{STEP_LABEL[s.id] || s.id} {live ? '…' : s.secs != null ? fmt(s.secs) : ''}</span>; })}
          </div>
        </div>
      )}
      {tiles.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          {tiles.map(([k, v, tone, sub]) => (
            <div key={k} className={`p-3.5 rounded-2xl bg-[#080A14]/85 border ${TONE_BRD[tone] || 'border-white/[0.08]'}`}>
              <div className="text-[10px] text-slate-400 uppercase">{k}</div>
              <div className={`text-base font-bold mt-1 ${TONE_TXT[tone] || 'text-white'}`}>{v}</div>
              <div className="text-[10px] text-slate-400 truncate" title={sub}>{sub}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export const toneOf = (j) => (ACTIVE(j) ? 'live' : j.status === 'failed' ? 'bad' : j.status === 'done' ? 'ok' : j.status === 'paused' ? 'warn' : 'muted');

export function JobCard({ job, tall, rawOpen }) {
  const slugs = job.kind === 'autopilot' ? job.slugs || [] : job.slug ? [job.slug] : [];
  return (
    <div className="glass-panel rounded-3xl border border-white/[0.10] p-6">
      <div className="flex items-center gap-2.5 mb-4">
        <Dot tone={toneOf(job)} />
        <b className="text-sm text-white truncate">#{job.id} {TITLE(job)}</b>
        <span className="font-mono text-[11px] text-slate-400">{STATUS[job.status] || job.status} · {ago(job.created)}</span>
        <span className="grow" />
        {job.slug && <a className="btn small" href={`#/ep/${job.slug}`}>Open episode</a>}
        {ACTIVE(job) && <button className="btn small danger" onClick={() => api.post(`/api/jobs/${job.id}/cancel`)}>Stop</button>}
      </div>
      {job.steps && job.steps.length > 0 && <Stepper job={job} />}
      {job.error && <div className="err mb-3">{job.error}</div>}
      {!ACTIVE(job) && slugs.map((s) => <Blocked key={s} slug={s} />)}
      <div className="mt-4"><Summary job={job} /></div>
      <details className="fold" open={rawOpen}>
        <summary>Raw log <span className="font-mono text-slate-400">{(job.log || []).length} lines</span></summary>
        <div className="mt-2"><Log lines={job.log || []} tall={tall} /></div>
      </details>
    </div>
  );
}

export function QueuePage({ jobs }) {
  const [sel, setSel] = useState(null);
  const list = jobs.slice().reverse(), cur = list.find((j) => j.id === sel) || list[0];
  return (
    <div className="max-w-[1240px] 2xl:max-w-[1480px] mx-auto px-4 sm:px-6 pt-8 pb-40 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight bg-gradient-to-r from-white via-cyan-100 to-violet-200 bg-clip-text text-transparent">Queue &amp; Logs</h1>
        <p className="text-xs text-slate-400 mt-0.5">{jobs.filter(ACTIVE).length} active · {jobs.length} in this server session · live over SSE</p>
      </div>
      {!list.length ? (
        <div data-empty className="glass-panel rounded-3xl border border-white/[0.10] p-10 flex flex-col items-center text-center gap-3">
          <span className="w-11 h-11 rounded-2xl bg-cyan-400/10 border border-cyan-400/30 grid place-items-center text-cyan-300"><Icon name="ListOrdered" size={20} /></span>
          <p className="text-sm font-semibold text-white">No jobs in this session</p>
          <p className="text-xs text-slate-400 max-w-sm">Rebuilds and stage runs from the Studio, Autopilot runs and brainstorms appear here with their live log.</p>
          <div className="flex flex-wrap justify-center gap-2 mt-1">
            <a href="#/" className="btn">Go to Episodes</a>
            <button className="btn primary" onClick={() => openNew()}><Icon name="Plus" size={14} />New episode</button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5 items-start">
          <ul className="glass-panel rounded-3xl border border-white/[0.10] overflow-hidden divide-y divide-white/[0.06]">
            {list.map((j) => {
              const on = cur && cur.id === j.id;
              return (
                <li key={j.id}>
                  <button onClick={() => setSel(j.id)} className={`relative w-full px-5 py-3.5 flex items-center gap-3 text-left transition ${on ? 'bg-gradient-to-r from-violet-500/15 via-indigo-500/8 to-transparent' : 'hover:bg-white/[0.03]'}`}>
                    {on && <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-gradient-to-b from-indigo-500 via-violet-500 to-fuchsia-500" />}
                    <Dot tone={toneOf(j)} />
                    <span className="flex-1 min-w-0"><span className={`block text-[13px] truncate ${on ? 'text-white font-semibold' : 'text-slate-200'}`}>#{j.id} {TITLE(j)}</span><span className="font-mono text-[10px] text-slate-400">{STATUS[j.status]} · {ago(j.created)}</span></span>
                  </button>
                </li>
              );
            })}
          </ul>
          {cur && <JobCard job={cur} tall key={cur.id} />}
        </div>
      )}
    </div>
  );
}
