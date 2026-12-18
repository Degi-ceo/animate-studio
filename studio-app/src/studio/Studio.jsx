import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, useData, useEvents, STAGE_LABEL, STATUS_LABEL, setAurora } from '../api.js';
import { musicStyle, musicOf } from '../theme.js';
import PaidConfirm from '../PaidConfirm.jsx';
import { Icon, Menu, MenuItem, MenuSep, Dot, Toast, useToast } from '../ui.jsx';
import Stage from './Stage.jsx';
import BeatControls from './BeatControls.jsx';
import Timeline from './Timeline.jsx';
import ScriptList from './ScriptList.jsx';
import QaPack from './QaPack.jsx';
import MoreDrawer, { GATE_LABEL } from './MoreDrawer.jsx';
import { SAFE, beatSpans, estimateSpans, issuesByBeat, clone } from './util.js';

// Episode Studio, top to bottom: a frosted top bar; Tier 1 = the 9:16 stage + the focused beat's controls;
// Tier 2 = the multi-track timeline; Tier 3 = Script & Beats (or the Shotsheet) and the QA & Publish pack.
// Edits are checked live by the pipeline's own gate (POST /validate) and drawn live from the unsaved script
// (POST /live). Nothing paid runs without the PAID confirmation; Rebuild is free.
const BAR = ['check', 'write', 'voice', 'plan', 'score', 'sound', 'render', 'qa', 'shotsheet', 'post'];
const BAR_LABEL = { check: 'Check', write: 'Write', voice: 'Voice', plan: 'Plan', score: 'Score', sound: 'Sound', render: 'Render', qa: 'QA', shotsheet: 'Shotsheet', post: 'Post' };
const PAID = { write: 'Claude', voice: 'ElevenLabs', plan: 'Claude' };

export default function Studio({ slug }) {
  const [ep, reload, error] = useData(`/api/episodes/${slug}`);
  useEffect(() => { if (ep && ep.title) document.title = `${ep.title} · Studio · Animate Studio`; }, [ep && ep.title]); // eslint-disable-line react-hooks/exhaustive-deps
  const [cfg] = useData('/api/config');
  const [settings] = useData('/api/settings');
  const [job, setJob] = useState(null), [log, setLog] = useState([]);
  const [note, setNote] = useState(''), [err, setErr] = useState(null), [toast, showToast] = useToast();
  const [draft, setDraft] = useState(null), [dirty, setDirty] = useState(false), [sayChanged, setSayChanged] = useState(false);
  const [check, setCheck] = useState(null), [live, setLive] = useState(null), [liveMsg, setLiveMsg] = useState(null), [savedTl, setSavedTl] = useState(null);
  const [mode, setMode] = useState(null), [safe, setSafe] = useState('off'), [beat, setBeat] = useState(0), [ask, setAsk] = useState(null), [saving, setSaving] = useState(false), [paid, setPaid] = useState(null);
  const [more, setMore] = useState(null), [focus, setFocus] = useState(null), [playing, setPlaying] = useState(false);
  const pv = useRef(null), liveTimer = useRef(0), checkTimer = useRef(0), liveSeq = useRef(0), pack = useRef(null);

  useEffect(() => { api.get('/api/jobs').then((js) => { const j = js.filter((x) => x.slug === slug).pop(); if (j) { setJob(j); setLog(j.log); } }); }, [slug]);
  useEvents((t, d) => {
    if (d.slug !== slug) return;
    if (t === 'job') { setJob(d); setLog(d.log); }
    if (t === 'log') { setLog((l) => l.concat(d.line).slice(-600)); if (d.progress) setJob((j) => (j ? { ...j, progress: d.progress } : j)); }
    if (t === 'episode' || (t === 'job' && d.status !== 'running')) reload();
  });
  const scoreAt = ep && ep.stages.find((s) => s.id === 'score').at;
  useEffect(() => { fetch(`/ep/${slug}/timeline.json?v=${scoreAt || 0}`).then((r) => (r.ok ? r.json() : null)).then(setSavedTl, () => setSavedTl(null)); }, [slug, scoreAt]);

  // the draft follows the saved episode until the user edits it
  useEffect(() => { if (ep && ep.episode && !dirty) setDraft(clone(ep.episode)); }, [ep && ep.episode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ep && !mode) setMode(ep.voiced ? 'live' : ep.video ? 'final' : 'live'); }, [ep, mode]);

  const validate = useCallback((d) => api.post(`/api/episodes/${slug}/validate`, d).then(setCheck, (e) => setCheck((was) => (e.offline ? (was ? { ...was, stale: true } : null) : { ok: false, errors: [{ beat: null, msg: e.message }], words: null }))), [slug]);
  const relive = useCallback((d) => {
    const n = ++liveSeq.current; setLiveMsg('Updating the live canvas…');
    return api.post(`/api/episodes/${slug}/live`, d).then((r) => { if (n === liveSeq.current) { setLive(r); setLiveMsg(null); } }, (e) => { if (n === liveSeq.current) setLiveMsg(e.message.startsWith('no voice') ? null : e.offline ? 'Live paused: the studio server is offline' : `Live paused: ${e.message.split('\n')[0]}`); });
  }, [slug]);
  useEffect(() => { if (!draft || check) return; validate(draft); if (ep.voiced) relive(draft); }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps

  const jumpRef = useRef(null), beatRef = useRef(0); beatRef.current = beat;
  const edit = (fn, field) => {
    const d = clone(draft); fn(d); setDraft(d);
    clearTimeout(checkTimer.current); checkTimer.current = setTimeout(() => validate(d), 300);
    if (ep.voiced) { clearTimeout(liveTimer.current); liveTimer.current = setTimeout(() => relive(d).then(() => { if (field !== 'say') setTimeout(() => jumpRef.current(beatRef.current), 0); }), field === 'say' ? 900 : 250); }
    setDirty(true); if (field === 'say') setSayChanged(true);
    if (field !== 'say' && mode === 'final' && ep.voiced) setMode('live'); // a visual change: show it live
  };

  const savedView = useMemo(() => savedTl && { ...savedTl, beats: beatSpans(savedTl.SHOTS) }, [savedTl]);
  const tlFor = useMemo(() => (mode === 'final' || !live ? savedView : { DURATION: live.DURATION, MUSIC: live.MUSIC, SFX: live.SFX, SHOTS: live.SHOTS, beats: live.beats, format: savedTl && savedTl.format }), [mode, live, savedView, savedTl]);
  const estimated = !tlFor && draft;
  const spans = useMemo(() => (tlFor ? tlFor.beats : draft ? estimateSpans(draft.beats, check && check.wps) : []), [tlFor, draft, check]);
  const D = tlFor ? tlFor.DURATION : spans.length ? spans[spans.length - 1].end : 60;
  const music = useMemo(() => {
    if (tlFor && tlFor.MUSIC && tlFor.MUSIC.length) return tlFor.MUSIC.map((m, i) => ({ ...m, end: i < tlFor.MUSIC.length - 1 ? tlFor.MUSIC[i + 1].t : D }));
    if (!draft) return [];
    const out = []; spans.forEach((sp, i) => { const m = musicOf(draft.beats, i); if (out.length && out[out.length - 1].mood === m) out[out.length - 1].end = sp.end; else out.push({ t: sp.at, end: sp.end, mood: m }); });
    return out;
  }, [tlFor, draft, spans, D]);
  const sfx = useMemo(() => (tlFor && tlFor.SFX ? tlFor.SFX : draft ? draft.beats.flatMap((b, i) => (b.sfx || []).map((name) => ({ t: spans[i] ? spans[i].at : 0, name }))) : []), [tlFor, draft, spans]);

  const jumpTo = (i, quiet) => { setBeat(i); if (quiet) return; const sp = spans[i]; if (sp && pv.current && !sp.est) { pv.current.pause(); pv.current.seek(sp.at + Math.min(0.35, (sp.end - sp.at) / 2)); } };
  jumpRef.current = jumpTo;

  // the aurora follows the selected beat's music
  const curMusic = draft ? musicOf(draft.beats, beat) : 'bouncy', ms = musicStyle(curMusic);
  useEffect(() => { setAurora(curMusic); }, [curMusic]);

  const save = async (then) => {
    if (!draft) return; setSaving(true); setErr(null);
    try {
      await api.put(`/api/episodes/${slug}/episode`, draft);
      setDirty(false); setSayChanged(false); validate(draft); reload();
      showToast('Saved episode.json');
      if (then) await then();
    } catch (e) { setErr(e.message); } finally { setSaving(false); }
  };
  const produce = (from, to, paid) => api.post(`/api/episodes/${slug}/produce`, { from, to, ...(paid ? { paid: true, redo: true } : {}) }).then(() => { reload(); showToast(`Started · ${BAR_LABEL[from] || from} → ${BAR_LABEL[to] || to}`); }, (e) => setErr(e.message));
  const runStage = (st) => {
    if (st === 'check') return validate(draft || ep.episode).then(() => showToast('Checked against the gate: schema, rules, word window'));
    if (PAID[st]) return setAsk({ st, through: true });
    return produce(st, st);
  };

  // shortcuts: Space play/pause, ←/→ beats, S safe zones, Ctrl/Cmd+S save + validate
  useEffect(() => {
    const k = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role=dialog]')) return;
      const n = (draft && draft.beats.length) || spans.length;
      if (e.code === 'Space') { e.preventDefault(); pv.current && pv.current.toggle(); }
      else if (e.code === 'ArrowLeft') { e.preventDefault(); jumpTo(Math.max(0, beat - 1)); }
      else if (e.code === 'ArrowRight') { e.preventDefault(); jumpTo(Math.min(n - 1, beat + 1)); }
      else if (e.key === 's' || e.key === 'S') setSafe((s) => SAFE[(SAFE.indexOf(s) + 1) % SAFE.length]);
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });

  if (error) return <div className="max-w-[1240px] mx-auto px-6 pt-8"><div className="err">{error}</div></div>;
  if (!ep) return <div className="max-w-[1240px] mx-auto px-6 pt-8 text-sm text-slate-400">Loading…</div>;
  const running = job && (job.status === 'running' || job.status === 'queued');
  // a run the server refuses with 402 would spend credits (a redo, a missing take): ask, then send it again with paid: true
  const act = async (fn, label) => {
    setErr(null);
    try { await fn(false); reload(); } catch (e) {
      if (e.status === 402) setPaid({ label, msg: e.message, steps: (e.data && e.data.paid) || [], go: async () => { setPaid(null); try { await fn(true); reload(); } catch (x) { setErr(x.message); } } });
      else setErr(e.message);
    }
  };
  const run = (from, to = 'qa', extra = {}) => act((paid) => api.post(`/api/episodes/${slug}/run`, { from, to, ...extra, ...(paid ? { paid: true } : {}) }), `${STAGE_LABEL[from] || from} → ${STAGE_LABEL[to] || to}`);
  const p = ep.paused;
  const target = settings && settings.targets && settings.config ? settings.targets.find((t) => t.id === settings.config.target) || null : null;
  const land = (draft && draft.format === '16:9') || (savedTl && savedTl.format === '16:9');
  const pct = running && job.progress && job.progress.total ? (100 * job.progress.done) / job.progress.total : null;
  const { by, general, all } = issuesByBeat(check);
  const bad = new Set(Object.keys(by).map(Number));
  const i = draft ? Math.max(0, Math.min(beat, draft.beats.length - 1)) : 0;
  const minLen = target && target.minLength ? target.minLength : 61;

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar ep={ep} draft={draft} check={check} target={target} ms={ms} dirty={dirty} saving={saving} running={running} job={job} pct={pct} sayChanged={sayChanged}
        onSave={() => save()} onRunStage={runStage} onMore={setMore} onPack={() => pack.current && pack.current.scrollIntoView({ behavior: 'smooth' })}
        onRebuild={() => save(() => produce('score', 'post'))} onRevoice={() => setAsk({ st: 'voice', through: true, save: true })}
        onStop={() => act(() => api.post(`/api/jobs/${job.id}/cancel`))} />

      <div className="max-w-[1240px] 2xl:max-w-[1480px] w-full mx-auto px-3 sm:px-6 pt-4 sm:pt-6 pb-40 space-y-6">
        {p && !running && <GateNotice p={p} note={note} setNote={setNote} run={run} approve={() => act((paid) => api.post(`/api/episodes/${slug}/approve`, paid ? { paid: true } : {}), p && p.next ? `Approve · ${STAGE_LABEL[p.next]}` : 'Approve')} />}
        {err && <div className="err">{err}</div>}

        {!draft ? (
          <section className="glass-panel rounded-3xl border border-white/[0.10] p-8">
            <h2 className="text-base font-bold text-white">No script yet</h2>
            <p className="text-xs text-slate-400 mt-1">{ep.candidates ? 'Pick a candidate first (More ▾ → Candidates), then Run stage ▸ Write.' : 'Run stage ▸ Write asks Claude for the script (PAID, confirmed first).'}</p>
            {ep.idea && <pre className="log mt-4">{JSON.stringify(ep.idea, null, 2)}</pre>}
            {ep.candidates && <button className="btn primary mt-4" onClick={() => setMore('cands')}><Icon name="Sparkles" size={14} />Review candidates</button>}
          </section>
        ) : (
          <>
            <section className="glass-panel rounded-3xl border border-white/[0.10] overflow-clip grid grid-cols-1 lg:grid-cols-[400px_1fr] 2xl:grid-cols-[480px_1fr]">
              <Stage ref={pv} page={live && live.page} audio={ep.audio} video={ep.video && `${ep.video}?v=${ep.stages.find((s) => s.id === 'render').at}`} tl={tlFor}
                mode={mode || 'live'} setMode={setMode} safe={safe} setSafe={setSafe} activeBeat={i} onBeat={(k, quiet) => jumpTo(k, quiet)} status={liveMsg} land={land} style={ms} onPlaying={setPlaying}
                onPrev={() => jumpTo(Math.max(0, i - 1))} onNext={() => jumpTo(Math.min(draft.beats.length - 1, i + 1))} />
              <BeatControls key={i} i={i} b={draft.beats[i]} n={draft.beats.length} edit={edit} C={(cfg && cfg.catalog) || {}} issues={by[i] || []} sp={spans[i]} music={curMusic}
                focus={focus} onFocused={() => setFocus(null)} />
            </section>

            <Timeline D={D} spans={spans} draft={draft} music={music} sfx={sfx} active={i} bad={bad} pv={pv} playing={playing} est={!!estimated} target={minLen}
              onPick={(k, at) => { setBeat(k); if (pv.current && !estimated) { pv.current.pause(); pv.current.seek(at != null ? at : spans[k].at + Math.min(0.35, (spans[k].end - spans[k].at) / 2)); } }} />

            <ScriptList draft={draft} spans={spans} active={i} by={by} general={general} check={check} onPick={(k) => jumpTo(k)}
              onFix={(k, at) => { jumpTo(k); setFocus({ beat: k, field: at && at.field, shot: at && at.shot }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              ep={ep} tl={savedTl} running={running} onMakeSheet={() => produce('shotsheet', 'shotsheet')}
              onShot={(s) => { setBeat(s.beat); if (pv.current) { pv.current.pause(); pv.current.seek(s.at + Math.min(0.3, (s.end - s.at) / 2)); } }} />
          </>
        )}

        <QaPack ep={ep} onChange={reload} onRun={(st) => produce(st, st)} running={running} packRef={pack} gateIssues={all.length} />
      </div>

      {more && <MoreDrawer tab={more} setTab={setMore} onClose={() => setMore(null)} ep={ep} log={log} cfg={cfg} run={run} reload={reload} running={running} />}
      {ask && <PaidAsk ask={ask} ep={ep} draft={draft} cfg={cfg} onClose={() => setAsk(null)} onRun={async (through) => {
        const st = ask.st; setAsk(null);
        const go = () => produce(st, through ? 'post' : st, true);
        if (ask.save) await save(go); else await go();
      }} />}
      {paid && <PaidConfirm title={`${paid.label} · paid`} onCancel={() => setPaid(null)} onConfirm={paid.go} steps={paid.steps}
        claude={paid.steps.some((s) => s === 'write' || s === 'plan') ? '1–3 calls (auto-repair up to 2)' : 'none'}
        eleven={paid.steps.includes('voice') ? 'a fresh voice take (TTS + STT)' : '0 chars'}>
        <p>{paid.msg}</p>
        {paid.steps.includes('voice') && <p className="text-slate-400">The gate checks the script first; if it fails, nothing is sent to ElevenLabs.</p>}
      </PaidConfirm>}
      {toast && <Toast {...toast} />}
    </div>
  );
}

function TopBar({ ep, draft, check, target, ms, dirty, saving, running, job, pct, sayChanged, onSave, onRunStage, onMore, onPack, onRebuild, onRevoice, onStop }) {
  const c = check || {}, r = c.range || (target && target.words) || { min: 180, max: 205 }, w = c.words || 0, known = check && c.words != null;
  const good = !!(check && c.inWindow);
  const hint = !check ? 'checking…' : !known ? 'word count unavailable' : good ? 'in the word window' : w < r.min ? `add ${r.min - w} words` : `cut ${w - r.max} words`;
  const voiceFirst = !ep.voiced || sayChanged;
  return (
    <header className="sticky top-0 z-30 bg-[#07080F]/75 backdrop-blur-2xl border-b border-white/[0.08]">
      <div className="min-h-16 px-4 sm:px-6 py-2.5 lg:py-0 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-3 min-w-0 flex-1 lg:flex-none">
          <a href="#/" title="Back to Episodes" aria-label="Back to Episodes" className="w-8 h-8 rounded-xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.08] text-slate-300 hover:text-white flex items-center justify-center transition shrink-0"><Icon name="ArrowLeft" size={16} /></a>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-2.5 h-2.5 rounded-full bg-gradient-to-r ${ms.gradient} shrink-0`} style={{ boxShadow: `0 0 12px ${ms.bar}` }} />
            <h1 className="text-[15px] font-bold tracking-tight text-white truncate">{ep.title}</h1>
          </div>
          <div title={`${target ? `${target.label} · ` : ''}${hint} · counted live from the draft (${c.voice || 'voice'}: ~${c.wps || 2.86} words/s after tightening)`}
            className={`flex items-center gap-2.5 px-3 py-1.5 rounded-full text-[11px] font-mono border backdrop-blur-md transition shrink-0 ${good ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.2)]' : 'bg-[#121629]/80 border-indigo-400/25 text-slate-300'}`}>
            <span className="text-white font-semibold">{known ? w : '–'}/{r.min}–{r.max}w</span>
            <span className="text-white/20">·</span>
            <span className={good ? 'text-emerald-300 font-semibold' : 'text-cyan-300 font-semibold'}>~{c.estSeconds != null ? Math.round(c.estSeconds) : '–'}s</span>
            <span className="hidden sm:block w-14 h-1.5 rounded-full bg-white/10 overflow-hidden"><span className={`block h-full rounded-full transition-all duration-300 ${good ? 'bg-gradient-to-r from-emerald-400 to-teal-300' : 'bg-gradient-to-r from-indigo-400 via-violet-400 to-cyan-400'}`} style={{ width: `${Math.min(100, (w / ((r.min + r.max) / 2)) * 100)}%` }} /></span>
          </div>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center justify-start lg:justify-end gap-2 w-full lg:w-auto lg:shrink-0">
          {running && (
            <span className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-[#070912] border border-cyan-400/45 font-mono text-[10.5px] text-white shadow-[0_0_14px_rgba(34,211,238,0.25)]">
              <Icon name="Activity" size={14} className="text-cyan-400 animate-pulse" />{job.status === 'queued' ? 'Queued' : `${BAR_LABEL[job.stage] || job.stage || 'Starting'}${pct != null ? ` ${Math.round(pct)}%` : '…'}`}
              <button className="text-slate-400 hover:text-rose-300" onClick={onStop} title="Stop the job" aria-label="Stop the job"><Icon name="Square" size={11} fill="currentColor" /></button>
            </span>
          )}
          <button onClick={onPack} className="hidden xl:inline-flex items-center h-[34px] px-3 rounded-xl text-xs text-slate-300 hover:text-white hover:bg-white/[0.07] transition">QA &amp; Export</button>
          {dirty && <span className="hidden lg:flex items-center gap-1.5 text-[11px] text-amber-300" title="Ctrl/Cmd+S saves"><Dot tone="warn" />Unsaved</span>}
          <button onClick={onSave} disabled={!dirty || saving} title="Save episode.json (Ctrl/Cmd+S)" className="btn">Save</button>
          <RunStage ep={ep} check={check} job={job} running={running} onRun={onRunStage} />
          <Menu name="More" label={<><Icon name="MoreHorizontal" size={15} className="xl:hidden" /><span className="hidden xl:inline">More</span><Icon name="ChevronDown" size={14} className="hidden xl:inline" /></>} className="btn quiet" width={210} title="Direction, log, settings, candidates">
            <MenuItem onClick={onPack}><Icon name="CheckCircle2" size={14} />QA &amp; Export</MenuItem>
            <MenuItem onClick={() => onMore('plan')}><Icon name="FileText" size={14} />Direction · plan &amp; shots</MenuItem>
            <MenuItem onClick={() => onMore('log')}><Icon name="ListOrdered" size={14} />Log</MenuItem>
            <MenuItem onClick={() => onMore('settings')}><Icon name="Settings" size={14} />Episode settings</MenuItem>
            {(ep.candidates || ep.blocked) && <MenuItem onClick={() => onMore('cands')}><Icon name="Sparkles" size={14} />{ep.candidates ? 'Candidates' : ''}{ep.candidates && ep.blocked ? ' & ' : ''}{ep.blocked ? 'gate report' : ''}</MenuItem>}
          </Menu>
          {draft && ep.voiced && !sayChanged && (
            <button onClick={onRebuild} disabled={saving || running} title="Save, then score → sound → render → QA → shotsheet → post. No paid calls."
              className="shimmer-btn h-[34px] px-4 rounded-xl border border-transparent bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white text-xs font-semibold shadow-[0_0_24px_rgba(139,92,246,0.45)] hover:brightness-110 transition disabled:opacity-40">Rebuild</button>
          )}
          {draft && (
            <button onClick={onRevoice} disabled={saving || running} title={voiceFirst ? 'Save, then record a new ElevenLabs take' : 'Record a new ElevenLabs take (asks first)'}
              className={`h-[34px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-40 ${voiceFirst ? 'bg-gradient-to-r from-amber-500/25 to-orange-500/15 border-amber-400/60 text-amber-100 shadow-[0_0_22px_rgba(245,158,11,0.3)]' : 'bg-amber-500/[0.12] hover:bg-amber-500/20 border-amber-400/45 text-amber-200 shadow-[0_0_18px_rgba(245,158,11,0.18)]'}`}>
              <Icon name="Zap" size={14} className="text-amber-400" />
              <span>{!ep.voiced ? 'Save & voice' : sayChanged ? 'Save & re-voice' : 'Re-voice'}</span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-200">PAID</span>
            </button>
          )}
        </div>
      </div>
      {running && <div className="h-[2px] bg-white/[0.06] overflow-hidden"><div className={`h-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-violet-500 ${pct == null ? 'w-1/3 indet' : ''}`} style={pct != null ? { width: `${pct}%` } : null} /></div>}
    </header>
  );
}

// every stage in one dropdown: FREE runs on a click, PAID asks first (and sends paid: true)
function RunStage({ ep, check, job, running, onRun }) {
  const st = Object.fromEntries(ep.stages.map((s) => [s.id, s.status]));
  st.check = check ? (check.ok ? 'done' : 'bad') : 'todo';
  st.shotsheet = ep.shotsheet ? 'done' : 'todo';
  st.post = ep.post ? 'done' : 'todo';
  const tone = { done: 'ok', stale: 'warn', bad: 'bad', todo: 'muted', skipped: 'muted' };
  return (
    <Menu name="Run stage" label={<><Icon name="Play" size={13} className="text-cyan-300" /><span className="hidden lg:inline">Run stage</span><Icon name="ChevronDown" size={14} /></>} width={260}>
      <MenuSep label="free · paid stages ask first" />
      {BAR.map((id) => {
        const live = job && job.status === 'running' && job.stage === id;
        return (
          <MenuItem key={id} dot={live ? 'live' : tone[st[id]] || 'muted'} paid={!!PAID[id]} disabled={running && id !== 'check'} onClick={() => onRun(id)}
            hint={!PAID[id] ? (STATUS_LABEL[st[id]] || (st[id] === 'bad' ? 'fails' : '')) : null}
            title={`${BAR_LABEL[id]}: ${PAID[id] ? `calls ${PAID[id]}, asks first` : 'free, runs now'}`}>{BAR_LABEL[id]}</MenuItem>
        );
      })}
    </Menu>
  );
}

function PaidAsk({ ask, ep, draft, cfg, onClose, onRun }) {
  const [through, setThrough] = useState(ask.through);
  const chars = draft ? draft.beats.reduce((n, b) => n + String(b.say || '').replace(/\[[^\]]*\]/g, '').length + 1, 0) : 0;
  const what = (cfg && cfg.costs ? cfg.costs.find((c) => c.id === ask.st) : null) || {};
  const steps = through ? BAR.slice(BAR.indexOf(ask.st)) : [ask.st];
  const replaces = { write: 'episode.json', voice: 'vo.raw.mp3 + words.raw.json', plan: 'plan.json' }[ask.st];
  const claude = ask.st === 'voice' ? (through ? '1–3 calls (plan, after a fresh take)' : 'none') : '1–3 calls (auto-repair up to 2)';
  const eleven = ask.st === 'voice' ? `≈ ${chars.toLocaleString('en')} TTS chars + ≈ ${Math.round(chars / 15 + 10)} s STT` : '0 chars';
  const title = ask.save ? (ep.voiced ? 'Save & re-voice (ElevenLabs + Plan)' : 'Save & record the voice') : `${BAR_LABEL[ask.st]} · paid stage`;
  return (
    <PaidConfirm title={title} claude={claude} eleven={eleven} steps={steps.filter((s) => s !== 'check')} onCancel={onClose} onConfirm={() => onRun(through)}>
      {ask.save && <p>{ep.voiced ? 'The spoken words changed, so the take no longer matches the script. This saves episode.json and records a new take.' : 'This saves the script and records the first take.'}</p>}
      <p>Replaces <code>{replaces}</code>.{what.what ? ` ${what.what}` : ''}</p>
      {ask.st === 'voice' && ep.blocked && <p className="text-rose-300">blocked.json exists: the gate refuses the voice take until the script passes.</p>}
      {ask.st === 'voice' && <p className="text-slate-400">The gate checks the script first; if it fails, nothing is sent to ElevenLabs.</p>}
      <label className="check pt-1"><input type="checkbox" checked={through} onChange={(e) => setThrough(e.target.checked)} />Then run the free stages to post.txt</label>
    </PaidConfirm>
  );
}

function GateNotice({ p, note, setNote, run, approve }) {
  const toneCls = p.kind === 'error' ? 'border-rose-400/45 from-rose-500/[0.16]' : p.gate === 'publish' ? 'border-emerald-400/40 from-emerald-500/[0.14]' : 'border-amber-400/40 from-amber-500/[0.14]';
  const fixable = ['write', 'plan'].includes(p.stage) || p.gate === 'storyboard' || p.gate === 'script';
  return (
    <div className={`px-5 py-4 rounded-2xl bg-gradient-to-r ${toneCls} via-violet-500/[0.08] to-transparent border backdrop-blur-md flex flex-wrap items-center gap-3 text-xs`}>
      <Dot tone={p.kind === 'error' ? 'bad' : p.kind === 'problems' ? 'warn' : p.gate === 'publish' ? 'ok' : 'warn'} />
      <div className="flex-1 min-w-[240px] text-slate-200">
        {p.kind === 'gate' && p.gate !== 'publish' && <><b className="text-white">Paused at the {GATE_LABEL[p.gate].toLowerCase()} gate.</b> <span className="text-slate-400">Check {p.gate === 'script' ? 'the script' : p.gate === 'voice' ? 'the voiceover' : 'the preview'}, then continue or fix it with a note.</span></>}
        {p.kind === 'gate' && p.gate === 'publish' && <><b className="text-white">Film ready, QA passed.</b> <span className="text-slate-400">Watch it and approve it for publishing.</span></>}
        {p.kind === 'problems' && <><b className="text-white">Stopped after {STAGE_LABEL[p.stage]}: problems found</b><ul className="list-disc pl-5 mt-1 text-slate-300">{p.reasons.map((r, k) => <li key={k}>{r}</li>)}</ul></>}
        {p.kind === 'error' && <><b className="text-white">{STAGE_LABEL[p.stage]} failed</b><ul className="list-disc pl-5 mt-1 text-rose-200">{p.reasons.map((r, k) => <li key={k}>{r}</li>)}</ul></>}
      </div>
      {fixable ? (
        <>
          <input aria-label="Note for a fix" className="w-64" placeholder="Note for a fix, e.g. stronger hook" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn paid" disabled={!note.trim()} title="Re-runs a Claude stage with your note" onClick={() => { const from = p.gate === 'script' || p.stage === 'write' ? 'write' : 'plan'; run(from, 'qa', { redo: true, notes: note }); setNote(''); }}>Fix with note <span className="font-mono text-[10px]">PAID</span></button>
        </>
      ) : <button className="btn" onClick={() => run(p.stage, 'qa', { redo: p.stage === 'voice' })}>Redo stage</button>}
      {p.kind !== 'error' && <button className="btn primary" onClick={approve}>{p.next ? `Approve · ${STAGE_LABEL[p.next]}` : 'Approve for publishing'}</button>}
    </div>
  );
}
