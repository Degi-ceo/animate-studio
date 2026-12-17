// + New (the dock): Autopilot (Auto-Idea or a custom topic, batch 1–3, Generate Draft or Full Episode, both behind
// the PAID confirmation with the server's own plan and estimate) or a manual idea / brainstorm.
import { useState } from 'react';
import { api, useData, useEvents, ACTIVE, openSettings } from './api.js';
import Modal from './Modal.jsx';
import PaidConfirm, { planTiles } from './PaidConfirm.jsx';
import { NewEpisode, Ideas } from './Home.jsx';
import { Icon, Pills } from './ui.jsx';

export const CHARS_PER_EPISODE = 1350; // the voice estimate in pipeline/lib/costs.js

// one hook for both entry points (the drawer and the Quick Autopilot card): plan → confirm → start
export function useAutopilot(onStarted) {
  const [ask, setAsk] = useState(null), [err, setErr] = useState(null), [sending, setSending] = useState(false);
  const open = async (mode, count, topic) => {
    setErr(null);
    try { const plan = await api.get(`/api/autopilot/plan?mode=${mode}&count=${count}`); setAsk({ plan, mode, count, topic: (topic || '').trim() }); } catch (e) { setErr(e.message); }
  };
  const start = async () => {
    setSending(true); setErr(null);
    try { await api.post('/api/autopilot', { mode: ask.mode, count: ask.count, topic: ask.topic, confirm: true }); setAsk(null); if (onStarted) onStarted(); } catch (e) { setErr(e.message); } finally { setSending(false); }
  };
  const modal = ask && (
    <PaidConfirm title={ask.mode === 'auto' ? `Full Episode ×${ask.count}` : `Generate ${ask.count}× Draft`} {...planTiles(ask.plan)} busy={sending} err={err}
      onCancel={() => { setAsk(null); setErr(null); }} onConfirm={start}>
      <p>Topic: <b className="text-white">{ask.topic || 'Auto-idea (Claude picks one the series hasn’t used)'}</b></p>
      <p className="text-slate-400">The gate before the voice is hard: a script that fails it stops with blocked.json and spends no ElevenLabs credits.</p>
    </PaidConfirm>
  );
  return { open, modal, err };
}

export default function NewEpisodeDrawer({ onClose, jobs }) {
  const [tab, setTab] = useState('auto');
  const [topic, setTopic] = useState(''), [mode, setMode] = useState('auto'), [count, setCount] = useState(1);
  const [ideas, reloadIdeas] = useData('/api/ideas');
  const [h] = useData('/api/health');
  useEvents((t) => { if (t === 'ideas') reloadIdeas(); });
  const running = jobs.some((j) => j.kind === 'autopilot' && ACTIVE(j)), ideasBusy = jobs.some((j) => j.kind === 'ideas' && ACTIVE(j));
  const ap = useAutopilot(onClose);
  const off = running || (mode === 'custom' && !topic.trim());
  const t = mode === 'custom' ? topic : '';
  return (
    <Modal drawer title="New Episode" icon="Sparkles" sub="Autopilot with series dedup & hard gate" onClose={onClose}
      actions={<div className="flex items-center gap-2 text-[11px] text-slate-300 w-full"><Icon name="ShieldCheck" size={16} className="text-emerald-400" /><span className="flex-1">Hard gate stops failing scripts before spending ElevenLabs credits.</span><button className="btn small quiet" onClick={openSettings} title="Settings"><Icon name="Settings" size={14} /></button></div>}>
      <Pills className="mb-6" items={[['auto', 'Autopilot'], ['manual', 'Manual idea']]} value={tab} onChange={setTab} />
      {tab === 'auto' ? (
        <div className="space-y-6">
          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-2">Topic</label>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#070912] border border-white/[0.10] text-xs">
              {[['auto', 'Auto-Idea'], ['custom', 'Custom Topic']].map(([m, l]) => (
                <button key={m} onClick={() => setMode(m)} className={`py-1.5 rounded-lg font-semibold transition ${mode === m ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white' : 'text-slate-400 hover:text-white'}`}>{l}</button>
              ))}
            </div>
            {mode === 'custom'
              ? <input autoFocus aria-label="Topic" className="w-full mt-3" placeholder="e.g. Working from home in pajamas..." value={topic} onChange={(e) => setTopic(e.target.value)} />
              : <p className="text-[11px] text-slate-400 mt-2">Claude picks a topic the series hasn’t used (dedup against every episode).</p>}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-300 font-medium">Batch size</span>
            <div className="flex gap-1.5">
              {[1, 2, 3].map((n) => <button key={n} onClick={() => setCount(n)} className={`w-9 h-8 rounded-lg font-mono text-xs border transition ${count === n ? 'bg-gradient-to-r from-cyan-400 to-sky-400 text-[#07080F] border-transparent font-bold' : 'bg-[#070912] border-white/[0.10] text-slate-400 hover:text-white'}`}>{n}</button>)}
            </div>
          </div>
          <div className="space-y-3 pt-2">
            <button disabled={off} onClick={() => ap.open('draft', count, t)} className="w-full p-4 rounded-2xl bg-[#070912]/90 hover:bg-white/[0.05] border border-white/[0.10] hover:border-violet-400/50 text-left transition flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none">
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-2">Generate Draft<span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/35">Claude · PAID</span></div>
                <p className="text-[11px] text-slate-400 mt-1">5 scored candidates + script + gate check · 0 ElevenLabs</p>
              </div>
              <Icon name="ChevronRight" size={16} className="text-slate-400" />
            </button>
            <button disabled={off} onClick={() => ap.open('auto', count, t)} className="w-full p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 to-orange-500/10 hover:from-amber-500/25 border border-amber-400/45 text-left transition flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none">
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-2">Full Episode<span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-400/25 text-amber-200">Full · PAID</span></div>
                <p className="text-[11px] text-amber-100/80 mt-1">Idea, voice, render, QA, shotsheet &amp; post.txt</p>
              </div>
              <Icon name="Zap" size={16} className="text-amber-400" />
            </button>
          </div>
          {h && (
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
              <div className="tilecard"><div className="text-[10px] text-slate-400">LENGTH TARGET</div><div className="text-white font-bold mt-1">{h.target.id === '61' ? '61 s+' : '~50 s'} · {h.target.words.min}–{h.target.words.max}w</div></div>
              <div className="tilecard"><div className="text-[10px] text-slate-400">ELEVENLABS</div><div className="text-cyan-300 font-bold mt-1">{h.quota.available ? `${h.quota.left.toLocaleString('en')} chars` : h.keys.elevenlabs ? 'quota n/a' : 'no key'}</div></div>
            </div>
          )}
          {running && <p className="text-[11px] text-cyan-300">Autopilot is running. <a className="underline" href="#/queue" onClick={onClose}>See the queue.</a></p>}
          {ap.err && !ap.modal && <div className="err">{ap.err}</div>}
        </div>
      ) : (
        <>
          <NewEpisode onMade={(d) => { onClose(); location.hash = `#/ep/${d.slug}`; }} />
          <div className="h-3" />
          <Ideas ideas={ideas} busy={ideasBusy} />
        </>
      )}
      {ap.modal}
    </Modal>
  );
}
