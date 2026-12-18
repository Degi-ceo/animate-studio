// The "Manual idea" side of the New Episode drawer: an episode from your own premise, and the brainstorm list.
import { useState } from 'react';
import { api, FORMATS } from './api.js';
import { Pills, PaidTag } from './ui.jsx';
import PaidConfirm from './PaidConfirm.jsx';

const GATE_LABEL = { script: 'after the script', voice: 'after the voiceover', storyboard: 'after the storyboard', publish: 'before publishing' };

export function NewEpisode({ onMade }) {
  const [premise, setPremise] = useState(''), [title, setTitle] = useState('');
  const [gates, setGates] = useState({ script: true, voice: false, storyboard: true, publish: true });
  const [format, setFormat] = useState('9:16'), [draft, setDraft] = useState(false), [err, setErr] = useState(null), [sending, setSending] = useState(false), [ask, setAsk] = useState(false);
  // starting runs the write stage (Claude): only the confirmation below sends paid: true
  const make = async (start) => {
    setSending(true); setErr(null); setAsk(false);
    try { onMade(await api.post('/api/episodes', { premise, title, gates, draft, format, start, ...(start ? { paid: true } : {}) })); } catch (e) { setErr(e.message); } finally { setSending(false); }
  };
  return (
    <div>
      <div className="field"><span className="label">Title</span><input aria-label="Title" placeholder="Optional" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
      <div className="field"><span className="label">Idea</span><textarea aria-label="Idea" rows={4} placeholder="What the story is about, in 1–3 sentences. “You swear you’ll hit the gym at 6 AM tomorrow…”" value={premise} onChange={(e) => setPremise(e.target.value)} /></div>
      <div className="field"><span className="label">Frame</span><Pills size="sm" mono items={FORMATS.map(([f, l]) => [f, f, null, false, l])} value={format} onChange={setFormat} /></div>
      <div className="field">
        <span className="label" title="With nothing ticked it runs to the end and stops only on a problem">Stop for review</span>
        <div className="flex flex-col gap-2">
          {Object.keys(GATE_LABEL).map((g) => <label key={g} className="check"><input type="checkbox" checked={gates[g]} onChange={(e) => setGates({ ...gates, [g]: e.target.checked })} />{GATE_LABEL[g]}</label>)}
          <label className="check"><input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} />half-resolution draft</label>
        </div>
      </div>
      {err && <div className="err">{err}</div>}
      <div className="row"><button className="btn primary" disabled={!premise.trim() || sending} onClick={() => setAsk(true)}>Create and start<PaidTag label="Claude · PAID" title="Writes the script with Claude" /></button><button className="btn quiet" disabled={!premise.trim() || sending} onClick={() => make(false)}>Create only</button></div>
      {ask && <PaidConfirm title="Create and start" claude="1–3 calls (script + auto-repair up to 2)" eleven={gates.script ? '0 chars (stops at the script gate)' : 'a voice take after the script'} steps={['write', 'voice']} busy={sending} onCancel={() => setAsk(false)} onConfirm={() => make(true)}>
        <p>Claude writes the script from your idea{gates.script ? ', then it stops for your review before any voice take.' : ', then the voice take runs without a stop.'}</p>
      </PaidConfirm>}
    </div>
  );
}

export function Ideas({ ideas, busy }) {
  const [theme, setTheme] = useState(''), [ask, setAsk] = useState(false);
  const fresh = (ideas || []).filter((x) => !x.used).slice(-12).reverse();
  const make = async (x) => { const d = await api.post('/api/episodes', { premise: x.premise, title: x.title, hook: x.hook, twist: x.twist, ending: x.ending, start: false }); location.hash = `#/ep/${d.slug}`; };
  return (
    <div className="field">
      <span className="label">Brainstorm</span>
      <div className="row"><input aria-label="Theme" className="grow" placeholder="Theme (optional), e.g. working from home" value={theme} onChange={(e) => setTheme(e.target.value)} /><button className="btn" disabled={busy} onClick={() => setAsk(true)}>{busy ? 'Thinking…' : 'Brainstorm 10'}<PaidTag label="Claude · PAID" title="Asks Claude for 10 ideas" /></button></div>
      <ul className="mt-2 space-y-2">
        {fresh.map((x, i) => <li key={i} className="p-3 rounded-2xl bg-[#070912]/80 border border-white/[0.08] flex items-start gap-3"><div className="flex-1 min-w-0"><b className="block text-xs text-white">{x.title}</b><span className="text-[11px] text-slate-400">{x.premise}</span></div><button className="btn small" onClick={() => make(x)}>Use</button></li>)}
        {!fresh.length && <li className="text-[11px] text-slate-400">No unused ideas yet.</li>}
      </ul>
      {ask && <PaidConfirm title="Brainstorm 10 ideas" claude="1 call" eleven="0 chars (Claude only)" onCancel={() => setAsk(false)} onConfirm={() => { setAsk(false); api.post('/api/ideas', { n: 10, theme, confirm: true }); }}><p>Claude writes 10 episode ideas{theme.trim() ? ` about “${theme.trim()}”` : ''}. Nothing is produced until you use one.</p></PaidConfirm>}
    </div>
  );
}
