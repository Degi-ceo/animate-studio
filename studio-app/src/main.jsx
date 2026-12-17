import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import Episodes from './Episodes.jsx';
import Studio from './studio/Studio.jsx';
import Assets from './Assets.jsx';
import SettingsDrawer from './Settings.jsx';
import NewEpisodeDrawer from './NewEpisodeDrawer.jsx';
import { useJobs, QueuePage, TITLE } from './Jobs.jsx';
import { api, ACTIVE, STEP_LABEL, openSettings, openNew, useOnline } from './api.js';
import { musicStyle } from './theme.js';
import { Icon } from './ui.jsx';
import '@fontsource-variable/inter';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './index.css';

// hash routes: #/ (Episodes), #/ep/<slug> (Studio), #/assets (#/library too), #/queue. One floating dock.

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const f = () => setHash(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const [mood, setMood] = useState('bouncy'), [nw, setNw] = useState(false);
  useEffect(() => {
    const a = (e) => setMood(e.detail || 'bouncy'), n = () => setNw(true);
    addEventListener('aurora', a); addEventListener('open-new', n);
    return () => { removeEventListener('aurora', a); removeEventListener('open-new', n); };
  }, []);
  const [jobs] = useJobs();
  const online = useOnline();
  const ep = /^#\/ep\/([a-z0-9-]+)/.exec(hash), assets = /^#\/(assets|library)/.test(hash), queue = /^#\/queue/.test(hash);
  const view = ep ? 'studio' : assets ? 'audio' : queue ? 'queue' : 'episodes';
  useEffect(() => { if (ep) localStorage.setItem('lastEp', ep[1]); else setMood('bouncy'); }, [ep && ep[1]]);
  useEffect(() => { if (!ep) document.title = `${{ episodes: 'Episodes', audio: 'Audio & Assets', queue: 'Queue & Logs' }[view]} · Animate Studio`; }, [view]); // eslint-disable-line react-hooks/exhaustive-deps // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="min-h-screen w-full bg-[#07080F] text-[#F5F7FF] relative overflow-x-hidden">
      <div className="fixed inset-0 pointer-events-none transition-all duration-700 ease-out z-0" style={{ background: musicStyle(mood).ambient }} />
      {!online && (
        <div role="status" data-offline className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] max-w-[calc(100vw-24px)] px-4 py-2 rounded-full bg-rose-950/90 border border-rose-400/50 text-rose-100 text-xs font-semibold shadow-[0_0_24px_rgba(244,63,94,0.3)] backdrop-blur-md flex items-center gap-2">
          <Icon name="WifiOff" size={14} className="text-rose-300 shrink-0" /><span>Studio server offline · reconnecting…</span>
        </div>
      )}
      <main id="main" className="relative z-10">
        {ep ? <Studio slug={ep[1]} key={ep[1]} jobs={jobs} /> : assets ? <Assets /> : queue ? <QueuePage jobs={jobs} /> : <Episodes jobs={jobs} />}
      </main>
      <Dock view={view} jobs={jobs} />
      {nw && <NewEpisodeDrawer onClose={() => setNw(false)} jobs={jobs} />}
      <SettingsDrawer />
    </div>
  );
}

// the single floating dock: views, the live job pill, + New, Settings
function Dock({ view, jobs }) {
  const [dismissed, setDismissed] = useState(null);
  const active = jobs.filter(ACTIVE), lastJob = jobs[jobs.length - 1];
  const job = active[0] || (lastJob && lastJob.status === 'failed' && lastJob.id !== dismissed ? lastJob : null);
  const studio = async () => {
    const last = localStorage.getItem('lastEp');
    if (last) { location.hash = `#/ep/${last}`; return; }
    const eps = await api.get('/api/episodes').catch(() => []);
    const top = eps.slice().sort((a, b) => b.updated - a.updated)[0];
    location.hash = top ? `#/ep/${top.slug}` : '#/';
  };
  const NAV = [['episodes', 'Episodes', 'LayoutGrid', () => { location.hash = '#/'; }], ['studio', 'Studio', 'Film', studio], ['audio', 'Audio', 'Music', () => { location.hash = '#/assets'; }], ['queue', 'Queue', 'ListOrdered', () => { location.hash = '#/queue'; }]];
  const pct = job && ACTIVE(job) && job.progress && job.progress.total ? Math.round((100 * job.progress.done) / job.progress.total) : null;
  const failed = job && job.status === 'failed';
  return (
    <div data-dock className="fixed left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-16px)]" style={{ bottom: 'max(20px, calc(env(safe-area-inset-bottom) + 8px))' }}>
      <nav aria-label="Main" className="px-1.5 sm:px-2.5 py-1.5 sm:py-2 rounded-full bg-[#111528]/90 backdrop-blur-2xl border border-white/[0.14] shadow-[0_18px_50px_rgba(0,0,0,0.85),0_0_30px_rgba(99,102,241,0.18)] flex items-center gap-0.5 sm:gap-1.5">
        {NAV.map(([id, label, icon, go]) => {
          const on = view === id, n = id === 'queue' ? active.length : 0, q = id === 'queue' && job;
          // phones have no room for the job pill: the Queue button carries the job (42% / ! when it failed)
          const name = q ? `${label}: ${failed ? 'last job failed' : `${n} running${pct != null ? `, ${pct}%` : ''}`}` : label;
          return (
            <button key={id} onClick={go} aria-label={name} title={q ? TITLE(job) : undefined} aria-current={on ? 'page' : undefined}
              className={`dock-btn px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition ${on ? 'bg-white/[0.14] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]' : 'text-slate-400 hover:text-white'}`}>
              <Icon name={icon} size={14} className={on ? 'text-cyan-300' : ''} /><span className="hidden sm:inline">{label}</span>
              {n > 0 && <span className={`font-mono text-[10px] px-1.5 rounded-full bg-cyan-400/20 text-cyan-200 ${q && pct != null ? 'min-[360px]:hidden sm:inline' : ''}`}>{n}</span>}
              {q && !failed && pct != null && <span className="hidden min-[360px]:inline sm:hidden font-mono text-[10px] px-1.5 rounded-full bg-cyan-400/20 text-cyan-200 animate-pulse">{pct}%</span>}
              {q && failed && <span className="sm:hidden font-mono text-[10px] font-bold px-1.5 rounded-full bg-rose-500/25 text-rose-200">!</span>}
            </button>
          );
        })}
        {job && (
          <>
            <div className="hidden sm:block w-[1px] h-4 bg-white/15 mx-0.5" />
            <div title={TITLE(job)} className={`hidden sm:flex px-3 py-1 rounded-full bg-[#070912] border items-center gap-2 font-mono text-[10.5px] ${failed ? 'border-rose-400/50 shadow-[0_0_14px_rgba(244,63,94,0.25)]' : 'border-cyan-400/45 shadow-[0_0_14px_rgba(34,211,238,0.25)]'}`}>
              <Icon name={failed ? 'AlertTriangle' : 'Activity'} size={14} className={failed ? 'text-rose-400' : 'text-cyan-400 animate-pulse'} />
              <a href="#/queue" className="text-white font-semibold max-w-[84px] sm:max-w-[220px] truncate">
                {failed ? `Failed${job.stage ? ` at ${STEP_LABEL[job.stage] || job.stage}` : ''}` : job.status === 'queued' ? 'Queued' : `${STEP_LABEL[job.stage] || job.stage || 'Starting'}${pct != null ? ` ${pct}%` : '…'}`}
              </a>
              {job.slug && <span className="text-slate-400 hidden md:inline max-w-[140px] truncate">{job.slug}</span>}
              {failed && <button onClick={() => setDismissed(job.id)} className="text-slate-400 hover:text-white" aria-label="Dismiss"><Icon name="X" size={12} /></button>}
            </div>
          </>
        )}
        <div className="w-[1px] h-4 bg-white/15 mx-0.5" />
        <button onClick={() => openNew()} className="dock-btn shimmer-btn px-3 sm:px-4 py-1.5 rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-[0_0_20px_rgba(139,92,246,0.5)] hover:brightness-110 transition">
          <Icon name="Plus" size={14} /><span>New</span>
        </button>
        <button onClick={openSettings} title="Settings" aria-label="Settings" className="dock-btn w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.10] transition"><Icon name="Settings" size={15} /></button>
      </nav>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
