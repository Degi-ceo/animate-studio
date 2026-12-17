// Episodes: the bento home. Header (filters, search), the glowing pending-candidate banner, the Hero Spotlight
// (latest render), Quick Autopilot with the real quota, and the 4-column library shelf. Every number is real:
// /api/episodes, /api/health, SSE. Paid actions pass the PAID confirmation first.
import { useMemo, useRef, useState } from 'react';
import { api, useData, useEvents, mmss, ACTIVE, openSettings } from './api.js';
import Candidates from './Candidates.jsx';
import { useAutopilot, CHARS_PER_EPISODE } from './NewEpisodeDrawer.jsx';
import PaidConfirm from './PaidConfirm.jsx';
import { accentFor } from './theme.js';
import { Icon, Menu, MenuItem, MenuSep, Pill, Toast, arrows, useToast, useCopy } from './ui.jsx';

const FILTERS = [['all', 'All'], ['ready', 'Ready'], ['draft', 'Draft'], ['posted', 'Posted']];
function match(e, f) {
  if (f === 'draft') return e.status !== 'ready';
  if (f === 'ready') return e.status === 'ready' && !e.posted;
  if (f === 'posted') return e.posted;
  return true;
}
const QA_TONE = { pass: 'ok', warn: 'warn', fail: 'bad' };
const short = (s, n = 32) => (s.length > n ? `${s.slice(0, n)}…` : s);
const isFinal = (v) => v && !/-draft\.mp4$/.test(v);

export default function Episodes({ jobs }) {
  const [eps, reload] = useData('/api/episodes');
  const [health, reloadHealth] = useData('/api/health');
  useEvents((t) => { if (t === 'episode' || t === 'episodes' || t === 'job') { reload(); if (t !== 'job') reloadHealth(); } });
  const busy = new Set(jobs.filter(ACTIVE).map((j) => j.slug).filter(Boolean));
  const [cands, setCands] = useState(null), [filter, setFilter] = useState('all'), [q, setQ] = useState('');
  const [toast, showToast] = useToast();
  const all = eps || [];
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return all.filter((e) => match(e, filter) && (!s || `${e.title} ${e.slug} ${e.premise}`.toLowerCase().includes(s))).sort((a, b) => b.updated - a.updated);
  }, [all, filter, q]);
  const hero = all.filter((e) => e.thumb && isFinal(e.video)).sort((a, b) => b.updated - a.updated)[0];
  const pending = health ? health.pending : [];

  return (
    <div className="max-w-[1240px] 2xl:max-w-[1480px] mx-auto px-4 sm:px-6 pt-8 pb-40 space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight bg-gradient-to-r from-white via-indigo-100 to-cyan-200 bg-clip-text text-transparent">Episodes</h1>
          <p className="text-xs text-slate-400 mt-0.5">{all.length} episode{all.length === 1 ? '' : 's'} · Hard gate protects ElevenLabs credits</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex p-1 rounded-full bg-[#111528]/90 border border-white/[0.10] text-xs" role="tablist" onKeyDown={arrows}>
            {FILTERS.map(([k, l]) => (
              <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
                className={`px-3.5 py-1 rounded-full transition ${filter === k ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white font-semibold shadow-sm' : 'text-slate-400 hover:text-white'}`}>
                {l}<span className="ml-1 font-mono text-[10px] opacity-60">{all.filter((e) => match(e, k)).length}</span>
              </button>
            ))}
          </div>
          <div className="relative">
            <Icon name="Search" size={14} className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input type="search" aria-label="Search episodes" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search episodes..." className="!pl-9 !pr-3.5 !py-1.5 !rounded-full !bg-[#111528]/90 w-44" />
          </div>
        </div>
      </div>

      {pending.length > 0 && (
        <div className="px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-500/[0.14] via-violet-500/[0.12] to-cyan-500/10 border border-amber-400/35 flex flex-wrap items-center justify-between gap-4 text-xs backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_10px_#FBBF24] animate-pulse shrink-0" />
            {pending.length === 1
              ? <span className="text-slate-300 min-w-0"><b className="font-semibold text-white">{pending[0].title}</b> has scored candidates waiting for a pick.</span>
              : <span className="text-slate-300"><b className="text-white">{pending.length} drafts</b> have scored candidates waiting for a pick.</span>}
          </div>
          <div className="flex gap-2">
            {pending.slice(0, 3).map((p) => (
              <button key={p.slug} onClick={() => setCands(p.slug)} className="px-3.5 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-xs font-semibold text-amber-200 transition shrink-0">
                Review candidates{pending.length > 1 ? ` · ${short(p.title, 18)}` : ''}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Hero e={hero} showToast={showToast} />
        <QuickAutopilot h={health} running={jobs.some((j) => j.kind === 'autopilot' && ACTIVE(j))} showToast={showToast} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-5">
        {list.map((e) => <Card key={e.slug} e={e} busy={busy.has(e.slug)} onCands={setCands} onChange={reload} showToast={showToast} />)}
      </div>
      {eps && !list.length && <div className="glass-panel rounded-3xl border border-white/[0.10] p-10 text-center text-sm text-slate-400">{all.length ? <>No episode matches “{filter}”{q ? ` and “${q}”` : ''}. <button className="text-cyan-300 hover:text-cyan-200 underline underline-offset-2" onClick={() => { setFilter('all'); setQ(''); }}>Clear filters</button></> : 'No episodes yet. Start with + New in the dock.'}</div>}

      {cands && <Candidates slug={cands} onClose={() => setCands(null)} onChange={() => { reload(); reloadHealth(); }} busy={busy.has(cands)} />}
      {toast && <Toast {...toast} />}
    </div>
  );
}

function Hero({ e, showToast }) {
  const [copied, copy] = useCopy();
  if (!e) return (
    <div className="lg:col-span-8 glass-panel rounded-3xl p-6 border border-violet-400/25 flex items-center gap-6 relative overflow-hidden min-h-[260px]">
      <div className="absolute -left-16 -top-16 w-64 h-64 rounded-full bg-violet-600/20 blur-[70px] pointer-events-none" />
      <div className="relative z-10 space-y-2"><span className="font-mono text-[11px] text-violet-200">NO RENDER YET</span><h2 className="text-2xl font-extrabold text-white">Your latest episode shows up here</h2><p className="text-xs text-slate-400">Render an episode (Rebuild in the studio) and it takes the spotlight.</p></div>
    </div>
  );
  return (
    <div className="lg:col-span-8 glass-panel rounded-3xl p-6 border border-violet-400/25 flex flex-col sm:flex-row items-center gap-6 relative overflow-hidden">
      <div className="absolute -left-16 -top-16 w-64 h-64 rounded-full bg-violet-600/20 blur-[70px] pointer-events-none" />
      <div className="absolute -right-10 -bottom-16 w-60 h-60 rounded-full bg-cyan-500/15 blur-[70px] pointer-events-none" />
      <a href={`#/ep/${e.slug}`} aria-label={`Open ${e.title} in Studio`} className="relative z-10 w-36 shrink-0 aspect-[9/16] rounded-2xl overflow-hidden border-2 border-white/15 shadow-[0_20px_50px_rgba(139,92,246,0.3)] -rotate-2 hover:rotate-0 transition duration-300 bg-[#070912]">
        <img src={e.thumb} alt="" className="w-full h-full object-cover" />
      </a>
      <div className="relative z-10 flex-1 min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-violet-500/30 to-fuchsia-500/30 border border-violet-400/40 text-violet-200 font-semibold">LATEST · {e.slug}</span>
          <span className="text-cyan-300">{mmss(e.duration)}</span><span className="text-slate-400">·</span>
          <span className="text-emerald-300">{e.lufs != null ? `${e.lufs} LUFS` : '– LUFS'}</span><span className="text-slate-400">·</span>
          <span className="text-slate-300">{e.words || 0}w</span>
          {e.qa && <Pill tone={QA_TONE[e.qa]}>QA {e.qa}</Pill>}
        </div>
        <h2 className="text-3xl font-extrabold tracking-tight text-white">{e.title}</h2>
        {e.premise && <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">{e.premise}</p>}
        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <a href={`#/ep/${e.slug}`} className="shimmer-btn px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-[0_0_24px_rgba(139,92,246,0.45)] hover:brightness-110 transition">
            Open Studio <Icon name="ArrowRight" size={14} />
          </a>
          <button disabled={!e.caption} onClick={async () => { if (await copy(e.caption)) showToast('Post caption & hashtags copied'); }} title={e.caption ? 'Caption and hashtags from post.txt' : 'No post.txt yet'}
            className="px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-xs font-medium text-white flex items-center gap-1.5 transition disabled:opacity-40">
            <Icon name={copied ? 'Check' : 'Copy'} size={14} className="text-cyan-300" /> {copied ? 'Copied' : 'Copy Post'}
          </button>
          {isFinal(e.video) && <a href={e.video} download className="px-4 py-2.5 rounded-xl text-xs text-slate-300 hover:text-white flex items-center gap-1.5"><Icon name="Download" size={14} />MP4</a>}
        </div>
      </div>
    </div>
  );
}

function QuickAutopilot({ h, running, showToast }) {
  const [topic, setTopic] = useState('');
  const ap = useAutopilot(() => { setTopic(''); showToast('Autopilot started · follow it in the dock'); });
  const q = h && h.quota, keys = h && h.keys;
  const pct = q && q.available && q.limit ? Math.max(2, Math.min(100, (100 * q.left) / q.limit)) : 0;
  return (
    <div className="lg:col-span-4 glass-panel rounded-3xl p-6 border border-cyan-400/20 flex flex-col justify-between gap-5 relative overflow-hidden">
      <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-cyan-500/15 blur-[60px] pointer-events-none" />
      <div className="relative z-10 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-white flex items-center gap-1.5"><Icon name="Sparkles" size={16} className="text-cyan-400" /> Quick Autopilot</span>
          <button onClick={openSettings} className="font-mono text-[10px] text-cyan-300 hover:text-cyan-200" title={q && q.available ? `${q.used.toLocaleString('en')} / ${q.limit.toLocaleString('en')} used · ≈ ${Math.floor(q.left / CHARS_PER_EPISODE)} episodes left` : 'Open Settings'}>
            {!h ? '…' : q.available ? `${q.left.toLocaleString('en')} chars left` : keys.elevenlabs ? 'quota n/a' : 'no ElevenLabs key'}
          </button>
        </div>
        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-violet-500" style={{ width: `${pct}%` }} /></div>
        <div className="flex gap-3 font-mono text-[10px] text-slate-400">
          <span className="flex items-center gap-1"><span className={`w-1.5 h-1.5 rounded-full ${keys && keys.anthropic ? 'bg-emerald-400' : 'bg-rose-400'}`} />Claude</span>
          <span className="flex items-center gap-1"><span className={`w-1.5 h-1.5 rounded-full ${keys && keys.elevenlabs ? 'bg-emerald-400' : 'bg-rose-400'}`} />ElevenLabs</span>
          {q && q.available && <span>≈ {Math.floor(q.left / CHARS_PER_EPISODE)} ep.</span>}
          {h && <a href="#/assets" className="ml-auto hover:text-white">{h.missing.count} missing</a>}
        </div>
        <input aria-label="Quick Autopilot topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Optional topic (blank = Auto-idea)" className="w-full" />
      </div>
      <div className="relative z-10 grid grid-cols-2 gap-2.5">
        <button disabled={running} onClick={() => ap.open('draft', 1, topic)} className="py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-xs font-semibold text-white transition disabled:opacity-40" title="Idea + script + gate. Calls Claude (PAID), no ElevenLabs voice. Asks before it runs.">Draft script · PAID</button>
        <button disabled={running} onClick={() => ap.open('auto', 1, topic)} className="py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-[#07080F] text-xs font-bold shadow-[0_0_20px_rgba(245,158,11,0.35)] transition disabled:opacity-40">Full episode · PAID</button>
      </div>
      {running && <p className="relative z-10 -mt-2 text-[11px] text-cyan-300">Autopilot is running · see Queue</p>}
      {ap.err && !ap.modal && <div className="err relative z-10">{ap.err}</div>}
      {ap.modal}
    </div>
  );
}

function Card({ e, busy, onCands, onChange, showToast }) {
  const [ask, setAsk] = useState(false), [err, setErr] = useState(null), [hover, setHover] = useState(false);
  const vid = useRef(null);
  const mp4 = isFinal(e.video) ? e.video : null;
  const draft = e.status !== 'ready';
  const pickable = e.candidates && !e.voiced;
  const open = () => { if (pickable && !e.words) onCands(e.slug); else location.hash = `#/ep/${e.slug}`; };
  const run = async (from, to, paid) => { setErr(null); try { await api.post(`/api/episodes/${e.slug}/produce`, { from, to, paid }); setAsk(false); showToast(paid ? 'Started · voice → post' : 'Free rerender started'); } catch (x) { setErr(x.message); } };
  const pub = async (platform) => { setErr(null); try { await api.put(`/api/episodes/${e.slug}/publish`, { platform, on: !e.publish[platform] }); onChange(); } catch (x) { setErr(x.message); } };
  const enter = () => { setHover(true); requestAnimationFrame(() => { const v = vid.current; if (v) { v.currentTime = 1.5; v.play().catch(() => {}); } }); };
  const leave = () => { setHover(false); const v = vid.current; if (v) v.pause(); };
  const [pillLabel, pillTone] = busy ? ['WORKING', 'cyan'] : e.posted ? ['POSTED', 'ok'] : e.status === 'blocked' ? ['BLOCKED', 'bad'] : e.status === 'working' ? ['IN PROD', 'warn'] : draft ? ['DRAFT', 'violet'] : e.qa ? [e.qa.toUpperCase(), QA_TONE[e.qa]] : ['READY', 'ok'];
  return (
    <div data-ep={e.slug} onClick={open} className="group glass-panel rounded-3xl border border-white/[0.09] hover:border-violet-400/50 hover:-translate-y-1 transition duration-200 cursor-pointer flex flex-col">
      <div className={`h-[3px] w-full rounded-t-3xl bg-gradient-to-r ${accentFor(e.slug)}`} />
      <div className="p-3 pb-0">
        <div className="relative aspect-[9/12] rounded-2xl overflow-hidden bg-[#070912] border border-white/[0.08]" onMouseEnter={e.thumb ? enter : undefined} onMouseLeave={e.thumb ? leave : undefined}>
          {e.thumb ? (
            <>
              <img src={e.thumb} alt="" className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
              {e.video && hover && <video ref={vid} src={e.video} muted loop playsInline className="absolute inset-0 w-full h-full object-cover" />}
              {e.duration != null && <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-lg bg-black/75 backdrop-blur-md border border-white/15 font-mono text-[10px] text-white">{mmss(e.duration)}</span>}
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center border border-dashed border-violet-400/35 rounded-2xl bg-violet-500/[0.05]">
              <Icon name={pickable ? 'Sparkles' : 'Wand2'} size={24} className="text-violet-400 mb-2" />
              <div className="text-xs font-bold text-white">{e.title}</div>
              <div className="text-[11px] text-violet-200/80 mt-1">{pickable && !e.words ? 'Scored candidates ready' : e.words ? `${e.words} words · no render yet` : 'No script yet'}</div>
            </div>
          )}
        </div>
      </div>
      <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1">
            <h3 className="text-sm font-bold text-white truncate min-w-0" title={e.title}>{e.title}</h3>
            <Pill tone={pillTone}>{pillLabel}</Pill>
          </div>
          <div className="font-mono text-[11px] text-slate-400 mt-1 truncate">
            {e.duration != null || e.words ? `${mmss(e.duration)} · ${e.lufs != null ? `${e.lufs} LUFS` : '– LUFS'} · ${e.words || 0}w` : pickable ? 'waiting for a candidate pick' : 'no script yet'}
          </div>
        </div>
        <div className="pt-2.5 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2" onClick={(x) => x.stopPropagation()}>
          <div className="flex gap-1.5">
            {[['tiktok', 'TT', 'TikTok'], ['shorts', 'YT', 'YouTube Shorts']].map(([k, l, name]) => {
              const on = e.publish && e.publish[k];
              return <button key={k} aria-pressed={!!on} aria-label={`${l} ${name} posted`} disabled={draft} onClick={() => pub(k)} title={on ? `Posted on ${name} ${new Date(on).toLocaleDateString('en-GB')} · click to undo` : draft ? 'Render first' : `Mark as posted on ${name}`}
                className={`px-2.5 py-0.5 rounded-lg font-mono text-[10px] font-semibold border transition disabled:opacity-35 ${on ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 shadow-[0_0_10px_rgba(16,185,129,0.25)]' : 'bg-[#080A14] border-white/[0.09] text-slate-400 hover:text-white'}`}>{l}</button>;
            })}
          </div>
          <div className="flex items-center gap-1">
            <Menu label={<Icon name="MoreHorizontal" size={15} />} className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10" title="More actions" up width={230}>
              <MenuItem disabled={busy || !e.voiced} onClick={() => run('score', 'post', false)} title="score → sound → render → QA → shotsheet → post: no paid calls"><Icon name="RefreshCw" size={14} />Free rerender</MenuItem>
              <MenuItem href={mp4 || undefined} download disabled={!mp4}><Icon name="Download" size={14} />{mp4 ? 'Download MP4' : 'Download MP4 (none yet)'}</MenuItem>
              <MenuItem disabled={!e.caption} onClick={async () => { try { await navigator.clipboard.writeText(e.caption); showToast('Post copied'); } catch { setErr('Clipboard blocked'); } }}><Icon name="Copy" size={14} />Copy post</MenuItem>
              {e.candidates && !e.voiced && <MenuItem onClick={() => onCands(e.slug)}><Icon name="Sparkles" size={14} />Candidates</MenuItem>}
              {draft && !mp4 && <><MenuSep /><MenuItem paid disabled={busy || e.status === 'blocked'} onClick={() => setAsk(true)} title="voice → plan → render → QA → shotsheet → post"><Icon name="Mic" size={14} />Finish from voice</MenuItem></>}
            </Menu>
            <button onClick={open} className="text-xs text-cyan-300 hover:text-cyan-200 font-semibold">{pickable && !e.words ? 'Pick →' : 'Open →'}</button>
          </div>
        </div>
        {err && <div className="err" onClick={(x) => x.stopPropagation()}>{err}</div>}
      </div>
      {ask && (
        <PaidConfirm title={`Finish from voice · ${e.title}`} claude={e.voiced ? 'none (plan kept)' : '1–3 calls (plan)'} eleven={e.voiced ? '0 chars (take reused)' : `≈ ${e.words ? Math.round(e.words * 5.6) : '≤1,350'} TTS chars + STT`}
          steps={['voice', 'plan', 'score', 'sound', 'render', 'qa', 'shotsheet', 'post']} onCancel={() => setAsk(false)} onConfirm={() => run('voice', 'post', true)}>
          <p>The gate checks the script again before the voice; if it fails, nothing is spent.</p>
        </PaidConfirm>
      )}
    </div>
  );
}
