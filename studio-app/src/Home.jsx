// The "Manual idea" side of the New Episode drawer: an episode from your own premise, and the brainstorm list.
import { useState } from 'react';
import { api, FORMATS } from './api.js';
import { Seg, PaidTag } from './ui.jsx';

const GATE_LABEL = { script: 'after the script', voice: 'after the voiceover', storyboard: 'after the storyboard', publish: 'before publishing' };

export function NewEpisode({ onMade }) {
  const [premise, setPremise] = useState(''), [title, setTitle] = useState('');
  const [gates, setGates] = useState({ script: true, voice: false, storyboard: true, publish: true });
  const [format, setFormat] = useState('9:16'), [draft, setDraft] = useState(false), [err, setErr] = useState(null), [sending, setSending] = useState(false);
  const make = async (start) => {
    setSending(true); setErr(null);
    try { onMade(await api.post('/api/episodes', { premise, title, gates, draft, format, start })); } catch (e) { setErr(e.message); } finally { setSending(false); }
  };
  return (
    <div className="manual">
      <div className="field"><span className="label">Title</span><input placeholder="Optional" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
      <div className="field"><span className="label">Idea</span><textarea rows={4} placeholder="What the story is about, in 1–3 sentences. “You swear you’ll hit the gym at 6 AM tomorrow…”" value={premise} onChange={(e) => setPremise(e.target.value)} /></div>
      <div className="field"><span className="label">Frame</span><Seg items={FORMATS.map(([f, l]) => [f, f, false, l])} value={format} onChange={setFormat} label="Frame" /></div>
      <div className="field">
        <span className="label" title="With nothing ticked it runs to the end and stops only on a problem">Stop for review</span>
        <div className="optrow">
          {Object.keys(GATE_LABEL).map((g) => <label key={g} className="check"><input type="checkbox" checked={gates[g]} onChange={(e) => setGates({ ...gates, [g]: e.target.checked })} />{GATE_LABEL[g]}</label>)}
          <label className="check"><input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} />half-resolution draft</label>
        </div>
      </div>
      {err && <div className="err">{err}</div>}
      <div className="row"><button className="btn" disabled={!premise.trim() || sending} onClick={() => make(true)}>Create and start</button><button className="btn quiet" disabled={!premise.trim() || sending} onClick={() => make(false)}>Create only</button></div>
    </div>
  );
}

export function Ideas({ ideas, busy }) {
  const [theme, setTheme] = useState('');
  const fresh = (ideas || []).filter((x) => !x.used).slice(-12).reverse();
  const make = async (x) => { const d = await api.post('/api/episodes', { premise: x.premise, title: x.title, hook: x.hook, twist: x.twist, ending: x.ending, start: false }); location.hash = `#/ep/${d.slug}`; };
  return (
    <div className="field">
      <span className="label">Brainstorm</span>
      <div className="row"><input className="grow" placeholder="Theme (optional), e.g. working from home" value={theme} onChange={(e) => setTheme(e.target.value)} /><button className="btn" disabled={busy} onClick={() => api.post('/api/ideas', { n: 10, theme })}>{busy ? 'Thinking…' : 'Brainstorm 10'}<PaidTag title="Asks Claude for 10 ideas" /></button></div>
      <ul className="ideas">
        {fresh.map((x, i) => <li key={i}><div><b>{x.title}</b><span>{x.premise}</span></div><button className="btn small" onClick={() => make(x)}>Use</button></li>)}
        {!fresh.length && <li className="muted small">No unused ideas yet.</li>}
      </ul>
    </div>
  );
}
