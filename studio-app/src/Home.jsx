import { useState } from 'react';
import { api, useData, useEvents, STAGE_LABEL, ago, FORMATS } from './api.js';
import { Stages } from './Episode.jsx';

const GATE_LABEL = { script: 'after the script', voice: 'after the voiceover', storyboard: 'after the storyboard (preview)', publish: 'before publishing' };

export default function Home() {
  const [eps, reload] = useData('/api/episodes');
  const [ideas, reloadIdeas] = useData('/api/ideas');
  const [cfg] = useData('/api/config');
  const [jobs, reloadJobs] = useData('/api/jobs');
  useEvents((t) => { if (t === 'episode' || t === 'job') { reload(); reloadJobs(); } if (t === 'ideas') reloadIdeas(); });
  const busy = (jobs || []).filter((j) => j.status === 'running' || j.status === 'queued');

  return (
    <main className="home">
      {cfg && (!cfg.keys.anthropic || !cfg.keys.elevenlabs) && (
        <div className="banner warn">
          Missing keys in <code>.env</code>: {!cfg.keys.anthropic && <b>ANTHROPIC_API_KEY</b>} {!cfg.keys.elevenlabs && <b>ELEVENLABS_API_KEY</b>}. Without them the script and voiceover stages won’t run; edit, render and QA still work.
        </div>
      )}
      <section className="grid2">
        <NewEpisode onMade={(d) => { location.hash = `#/ep/${d.slug}`; }} />
        <Ideas ideas={ideas} busy={busy.some((j) => j.kind === 'ideas')} />
      </section>
      {busy.length > 0 && <section className="card"><h3>Queue</h3>{busy.map((j) => <div key={j.id} className="row">#{j.id} {j.kind === 'ideas' ? 'ideas' : <a href={`#/ep/${j.slug}`}>{j.slug}</a>} · {j.status === 'queued' ? 'queued' : `${STAGE_LABEL[j.stage] || ''}${j.progress ? ` ${Math.round((100 * j.progress.done) / j.progress.total)}%` : '…'}`}</div>)}</section>}
      <section>
        <h2>Episodes</h2>
        <div className="eps">
          {(eps || []).map((e) => (
            <a key={e.slug} className="ep card" href={`#/ep/${e.slug}`}>
              {e.video ? <video src={e.video + '#t=2'} muted preload="metadata" /> : <div className="ph">{e.title}</div>}
              <div className="meta">
                <b>{e.title}</b>
                <span className="muted small">{e.premise}</span>
                <Stages stages={e.stages} small />
                <span className="muted small">{e.paused ? (e.paused.kind === 'gate' ? `⏸ waiting: ${({ script: 'script', voice: 'voiceover', storyboard: 'storyboard', publish: 'publish' })[e.paused.gate] || e.paused.gate}` : e.paused.kind === 'error' ? '✗ error' : '⚠ problems') : ''} {ago(e.updated)}</span>
              </div>
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}

  export function NewEpisode({ onMade }) {
    const [premise, setPremise] = useState(''), [title, setTitle] = useState('');
    const [gates, setGates] = useState({ script: true, voice: false, storyboard: true, publish: true });
    const [format, setFormat] = useState('9:16'), [draft, setDraft] = useState(false), [err, setErr] = useState(null), [sending, setSending] = useState(false);
    const make = async (start) => {
      setSending(true); setErr(null);
      try { onMade(await api.post('/api/episodes', { premise, title, gates, draft, format, start })); } catch (e) { setErr(e.message); } finally { setSending(false); }
    };
    return (
      <div className="card">
        <h3>New episode</h3>
        <input placeholder="Title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea rows={4} placeholder="Idea: what the story is about, in 1–3 sentences. E.g. “You swear you’ll hit the gym at 6 AM tomorrow…”" value={premise} onChange={(e) => setPremise(e.target.value)} />
        <div className="gates">
          <span className="muted small">Frame:</span>
          {FORMATS.map(([f, l]) => <label key={f}><input type="radio" name="fmt" checked={format === f} onChange={() => setFormat(f)} /> {l}</label>)}
        </div>
        <div className="gates">
          <span className="muted small">Stop:</span>
          {Object.keys(GATE_LABEL).map((g) => <label key={g}><input type="checkbox" checked={gates[g]} onChange={(e) => setGates({ ...gates, [g]: e.target.checked })} /> {GATE_LABEL[g]}</label>)}
          <label><input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} /> draft (half resolution)</label>
        </div>
        <p className="muted small">With no gates ticked it runs on autopilot: all the way to the end, stopping only when it finds a problem.</p>
        {err && <div className="err">{err}</div>}
        <div className="row"><button disabled={!premise.trim() || sending} onClick={() => make(true)}>Create and start</button><button className="ghost" disabled={!premise.trim() || sending} onClick={() => make(false)}>Create only</button></div>
      </div>
    );
  }

  export function Ideas({ ideas, busy }) {
    const [theme, setTheme] = useState('');
    const fresh = (ideas || []).filter((x) => !x.used).slice(-12).reverse();
    return (
      <div className="card">
        <h3>Ideas</h3>
        <div className="row"><input placeholder="Theme (optional), e.g. working from home" value={theme} onChange={(e) => setTheme(e.target.value)} /><button disabled={busy} onClick={() => api.post('/api/ideas', { n: 10, theme })}>{busy ? 'Thinking…' : 'Brainstorm 10'}</button></div>
        <ul className="ideas">
          {fresh.map((x, i) => (
            <li key={i}><b>{x.title}</b> <span className="muted small">{x.premise}</span>
              <button className="ghost small" onClick={async () => { const d = await api.post('/api/episodes', { premise: x.premise, title: x.title, hook: x.hook, twist: x.twist, ending: x.ending, start: false }); location.hash = `#/ep/${d.slug}`; }}>Make an episode</button></li>
          ))}
          {!fresh.length && <li className="muted small">No new ideas.</li>}
        </ul>
      </div>
    );
  }
