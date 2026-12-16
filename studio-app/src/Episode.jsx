import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, useData, useEvents, STAGE_LABEL, STATUS_LABEL, ago, FORMATS } from './api.js';
import Modal from './Modal.jsx';
import StudioPreview, { SAFE, beatSpans } from './StudioPreview.jsx';
import BeatsEditor from './BeatsEditor.jsx';
import { Candidates } from './Command.jsx';
import { Dot, PaidTag, Tabs, Menu, MenuItem, MenuSep, Icon } from './ui.jsx';

// Episode Studio: one top bar (title, word target, save, run a stage, the main action), three tabs on the left
// (Beats with an inspector, Shotsheet, Publish & QA) and the pinned 9:16 preview on the right. Edits are checked
// live by the pipeline's own gate and drawn live from the unsaved script; nothing paid runs without a confirmation.
const GATE_LABEL = { script: 'Script', voice: 'Voiceover', storyboard: 'Storyboard', publish: 'Publish' };
const BAR = ['check', 'write', 'voice', 'plan', 'score', 'sound', 'render', 'qa', 'shotsheet', 'post'];
const BAR_LABEL = { check: 'Check', write: 'Write', voice: 'Voice', plan: 'Plan', score: 'Score', sound: 'Sound', render: 'Render', qa: 'QA', shotsheet: 'Shotsheet', post: 'Post' };
const PAID = { write: 'Claude', voice: 'ElevenLabs', plan: 'Claude' };
const MORE = { cands: 'Candidates', plan: 'Direction', log: 'Log', settings: 'Episode settings' };
const clone = (x) => JSON.parse(JSON.stringify(x));

export default function Episode({ slug }) {
  const [ep, reload, error] = useData(`/api/episodes/${slug}`);
  const [cfg] = useData('/api/config');
  const [settings] = useData('/api/settings');
  const [job, setJob] = useState(null), [log, setLog] = useState([]);
  const [tab, setTab] = useState('beats'), [note, setNote] = useState(''), [err, setErr] = useState(null), [toast, setToast] = useState(null);
  const [draft, setDraft] = useState(null), [dirty, setDirty] = useState(false), [sayChanged, setSayChanged] = useState(false);
  const [check, setCheck] = useState(null), [live, setLive] = useState(null), [liveMsg, setLiveMsg] = useState(null), [savedTl, setSavedTl] = useState(null);
  const [mode, setMode] = useState(null), [safe, setSafe] = useState('off'), [beat, setBeat] = useState(0), [ask, setAsk] = useState(null), [saving, setSaving] = useState(false);
  const pv = useRef(null), liveTimer = useRef(0), checkTimer = useRef(0), liveSeq = useRef(0);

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

  const validate = useCallback((d) => api.post(`/api/episodes/${slug}/validate`, d).then(setCheck, (e) => setCheck({ ok: false, errors: [{ beat: null, msg: e.message }], words: 0 })), [slug]);
  const relive = useCallback((d) => {
    const n = ++liveSeq.current; setLiveMsg('Updating the live canvas…');
    return api.post(`/api/episodes/${slug}/live`, d).then((r) => { if (n === liveSeq.current) { setLive(r); setLiveMsg(null); } }, (e) => { if (n === liveSeq.current) setLiveMsg(e.message.startsWith('no voice') ? null : `Live paused: ${e.message.split('\n')[0]}`); });
  }, [slug]);
  // first look: validate the saved script, build the live page
  useEffect(() => { if (!draft || check) return; validate(draft); if (ep.voiced) relive(draft); }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps

  const jumpRef = useRef(null);
  const edit = (fn, field) => {
    const d = clone(draft); fn(d); setDraft(d);
    clearTimeout(checkTimer.current); checkTimer.current = setTimeout(() => validate(d), 300);
    if (ep.voiced) { clearTimeout(liveTimer.current); liveTimer.current = setTimeout(() => relive(d).then(() => { if (field !== 'say') setTimeout(() => jumpRef.current(beatRef.current), 0); }), field === 'say' ? 900 : 250); }
    setDirty(true); if (field === 'say') setSayChanged(true);
    if (field !== 'say' && mode === 'final' && ep.voiced) setMode('live'); // a visual change: show it live
  };

  const spans = useMemo(() => (live ? live.beats : savedTl ? beatSpans(savedTl.SHOTS) : []), [live, savedTl]);
  const savedView = useMemo(() => savedTl && { ...savedTl, beats: beatSpans(savedTl.SHOTS) }, [savedTl]);
  const tlFor = mode === 'final' || !live ? savedView : { DURATION: live.DURATION, MUSIC: live.MUSIC, SFX: live.SFX, SHOTS: live.SHOTS, beats: live.beats };
  const beatRef = useRef(0); beatRef.current = beat;
  const jumpTo = (i, quiet) => { setBeat(i); if (quiet) return; const sp = (mode === 'final' && savedTl ? beatSpans(savedTl.SHOTS) : spans)[i]; if (sp && pv.current) { pv.current.pause(); pv.current.seek(sp.at + Math.min(0.35, (sp.end - sp.at) / 2)); } };
  jumpRef.current = jumpTo;

  const flash = (m) => { setToast(m); setTimeout(() => setToast(null), 2500); };
  const save = async (then) => {
    if (!draft) return; setSaving(true); setErr(null);
    try {
      await api.put(`/api/episodes/${slug}/episode`, draft);
      setDirty(false); setSayChanged(false); validate(draft); reload();
      flash('Saved episode.json');
      if (then) await then();
    } catch (e) { setErr(e.message); } finally { setSaving(false); }
  };
  const produce = (from, to, paid) => api.post(`/api/episodes/${slug}/produce`, { from, to, ...(paid ? { paid: true, redo: true } : {}) }).then(() => reload(), (e) => setErr(e.message));
  const runStage = (st) => {
    if (st === 'check') return validate(draft || ep.episode).then(() => { setTab('beats'); flash('Checked against the gate: schema, rules, word window'); });
    if (PAID[st]) return setAsk({ st, through: true });
    return produce(st, st);
  };

  // shortcuts: Space play/pause, ←/→ beats, S safe zones, Ctrl/Cmd+S save + validate
  useEffect(() => {
    const k = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
      const n = (draft && draft.beats.length) || spans.length;
      if (e.code === 'Space') { e.preventDefault(); pv.current && pv.current.toggle(); }
      else if (e.code === 'ArrowLeft') { e.preventDefault(); jumpTo(Math.max(0, beat - 1)); }
      else if (e.code === 'ArrowRight') { e.preventDefault(); jumpTo(Math.min(n - 1, beat + 1)); }
      else if (e.key === 's' || e.key === 'S') setSafe((s) => SAFE[(SAFE.indexOf(s) + 1) % SAFE.length]);
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });

  if (error) return <main className="page"><div className="err">{error}</div></main>;
  if (!ep) return <main className="page muted">Loading…</main>;
  const running = job && (job.status === 'running' || job.status === 'queued');
  const act = async (fn) => { setErr(null); try { await fn(); reload(); } catch (e) { setErr(e.message); } };
  const run = (from, to = 'qa', extra = {}) => act(() => api.post(`/api/episodes/${slug}/run`, { from, to, ...extra }));
  const p = ep.paused;
  const target = settings && settings.targets && settings.config ? settings.targets[settings.config.target] : null;
  const land = (draft && draft.format === '16:9') || (savedTl && savedTl.format === '16:9');
  const more = { ...MORE, ...(ep.blocked ? { cands: ep.candidates ? 'Candidates & gate report' : 'Gate report' } : {}) };
  if (!ep.candidates && !ep.blocked) delete more.cands;
  const pct = running && job.progress && job.progress.total ? (100 * job.progress.done) / job.progress.total : null;

  // the one main action: a free rebuild, or a paid re-record once the spoken words changed
  const primary = !draft ? null
    : ep.voiced && !sayChanged ? <button className="btn primary" disabled={saving || running} onClick={() => save(() => produce('score', 'post'))} title="Save, then score → sound → render → QA → shotsheet → post. No paid calls.">Rebuild</button>
      : <button className="btn primary" disabled={saving || running} onClick={() => setAsk({ st: 'voice', through: true, save: true })} title="Save, then record a new ElevenLabs take">{ep.voiced ? 'Save & re-record' : 'Save & record voice'} <PaidTag /></button>;

  return (
    <main className="studio">
      <header className="topbar">
        <a href="#/" className="back" title="Back to episodes"><Icon name="ArrowLeft" /><span className="t ellipsis">{ep.title}</span></a>
        <WordsPill check={check} target={target} />
        <span className="grow" />
        {running && <span className="jobline"><Dot tone="live" />{job.status === 'queued' ? 'Queued' : `${BAR_LABEL[job.stage] || job.stage || 'Starting'}${pct != null ? ` ${Math.round(pct)}%` : '…'}`}<button className="btn small quiet" onClick={() => act(() => api.post(`/api/jobs/${job.id}/cancel`))}>Stop</button></span>}
        {dirty && <span className="stat" title="Ctrl/Cmd+S saves"><Dot tone="warn" />Unsaved</span>}
        <button className="btn" disabled={!dirty || saving} onClick={() => save()} title="Ctrl/Cmd+S">Save</button>
        <RunStage ep={ep} check={check} job={job} running={running} onRun={runStage} />
        {primary}
      </header>
      {running && <div className={`progress ${pct == null ? 'indet' : ''}`}><i style={pct != null ? { width: `${pct}%` } : null} /></div>}

      {p && !running && (
        <div className="notice">
          <Dot tone={p.kind === 'error' ? 'bad' : p.kind === 'problems' ? 'warn' : p.gate === 'publish' ? 'ok' : 'warn'} />
          <div className="msg">
            {p.kind === 'gate' && p.gate !== 'publish' && <><b>Paused at the {GATE_LABEL[p.gate].toLowerCase()} gate.</b> <span className="muted">Check {p.gate === 'script' ? 'the script' : p.gate === 'voice' ? 'the voiceover' : 'the preview'}, then continue or fix it with a note.</span></>}
            {p.kind === 'gate' && p.gate === 'publish' && <><b>Film ready, QA passed.</b> <span className="muted">Watch it and approve it for publishing.</span></>}
            {p.kind === 'problems' && <><b>Stopped after {STAGE_LABEL[p.stage]}: problems found</b><ul>{p.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul></>}
            {p.kind === 'error' && <><b>{STAGE_LABEL[p.stage]} failed</b><ul>{p.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul></>}
          </div>
          {['write', 'plan'].includes(p.stage) || p.gate === 'storyboard' || p.gate === 'script' ? (
            <>
              <input placeholder="Note for a fix, e.g. stronger hook" value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="btn" disabled={!note.trim()} onClick={() => { const from = p.gate === 'script' || p.stage === 'write' ? 'write' : 'plan'; run(from, 'qa', { redo: true, notes: note }); setNote(''); }}>Fix with note</button>
            </>
          ) : <button className="btn" onClick={() => run(p.stage, 'qa', { redo: p.stage === 'voice' })}>Redo stage</button>}
          {p.kind !== 'error' && <button className="btn" onClick={() => act(() => api.post(`/api/episodes/${slug}/approve`))}>{p.next ? `Approve · ${STAGE_LABEL[p.next]}` : 'Approve for publishing'}</button>}
        </div>
      )}
      {err && <div className="err ep-err">{err}</div>}
      {toast && <div className="toast">{toast}</div>}

      <div className="studio-cols">
        <section className="studio-left">
          <div className="tabbar">
            <Tabs items={[['beats', 'Beats'], ['sheet', 'Shotsheet'], ['publish', 'Publish & QA']]} value={tab} onChange={setTab} />
            <Menu label={<>{more[tab] || 'More'}<Icon name="ChevronDown" size={14} /></>} align="left" className={`small quiet ${more[tab] ? 'open' : ''}`}>
              {Object.entries(more).map(([k, l]) => <MenuItem key={k} on={tab === k} onClick={() => setTab(k)}>{l}</MenuItem>)}
            </Menu>
            <span className="grow" />
            {draft && <span className="muted small">{draft.beats.length} beats</span>}
          </div>
          <div className="tab-body">
            {tab === 'beats' && (draft
              ? <BeatsEditor draft={draft} edit={edit} cat={cfg && cfg.catalog} check={check} activeBeat={beat} onBeat={(i) => jumpTo(i)} spans={spans} />
              : <div className="muted">No script yet.{ep.idea && <pre className="qa" style={{ marginTop: 12 }}>{JSON.stringify(ep.idea, null, 2)}</pre>}</div>)}
            {tab === 'sheet' && <Shotsheet ep={ep} tl={savedTl} beat={beat} onShot={(s) => { setBeat(s.beat); if (pv.current) { pv.current.pause(); pv.current.seek(s.at + Math.min(0.3, (s.end - s.at) / 2)); } }} onMake={() => produce('shotsheet', 'shotsheet')} running={running} />}
            {tab === 'publish' && <Publish ep={ep} onChange={reload} onRun={(st) => produce(st, st)} running={running} />}
            {tab === 'cands' && (
              <div className="narrow">
                {ep.blocked && <BlockedReport b={ep.blocked} />}
                {ep.candidates && <Candidates slug={slug} inline onChange={reload} busy={running} />}
              </div>
            )}
            {tab === 'plan' && <div className="narrow"><Md text={ep.plan || 'No director’s plan yet.'} />{ep.shotlist && <details className="fold" style={{ marginTop: 16 }}><summary>Shot list, second by second</summary><Md text={ep.shotlist} /></details>}</div>}
            {tab === 'log' && <pre className="log tall">{log.join('\n') || 'No jobs in this server session.'}</pre>}
            {tab === 'settings' && <EpisodeSettings ep={ep} onSaved={reload} run={run} cfg={cfg} />}
          </div>
        </section>

        <aside className="studio-right">
          <div className="sticky">
            <StudioPreview ref={pv} slug={slug} page={live && live.page} audio={ep.audio} video={ep.video && `${ep.video}?v=${ep.stages.find((s) => s.id === 'render').at}`} tl={tlFor}
              mode={mode || 'live'} setMode={setMode} safe={safe} setSafe={setSafe} activeBeat={beat} onBeat={(i, quiet) => jumpTo(i, quiet)} status={liveMsg} land={land} check={check} />
          </div>
        </aside>
      </div>

      {ask && <PaidAsk ask={ask} ep={ep} draft={draft} cfg={cfg} onClose={() => setAsk(null)} onRun={async (through) => {
        const st = ask.st; setAsk(null);
        const go = () => produce(st, through ? 'post' : st, true);
        if (ask.save) await save(go); else await go();
      }} />}
    </main>
  );
}

// 141/180–205w · ~49s, with a 2 px meter: the window shaded, the count filled
function WordsPill({ check, target }) {
  const c = check || {}, r = c.range || (target && target.words) || { min: 180, max: 205 }, w = c.words || 0;
  const hi = Math.max(r.max * 1.15, w + 5), pos = (x) => `${Math.min(100, (100 * x) / hi)}%`;
  const state = !check ? 'idle' : c.inWindow ? 'good' : w < r.min ? 'under' : 'over';
  const hint = state === 'good' ? 'in the word window' : state === 'under' ? `add ${r.min - w} words` : state === 'over' ? `cut ${w - r.max} words` : 'checking…';
  return (
    <span className={`wpill ${state}`} title={`${target ? `${target.label} · ` : ''}${hint} · counted live from the draft (~2.86 words/s after tightening)`}>
      <span className="top"><b>{w}</b>/{r.min}–{r.max}w · ~{c.estSeconds != null ? Math.round(c.estSeconds) : '–'}s</span>
      <span className="meter"><span className="win" style={{ left: pos(r.min), width: `calc(${pos(r.max)} - ${pos(r.min)})` }} /><i style={{ width: pos(w) }} /></span>
    </span>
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
    <Menu label={<><Icon name="Play" size={14} />Run stage<Icon name="ChevronDown" size={14} /></>} width={250}>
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
  const cost = ask.st === 'voice' ? `≈ ${chars} TTS chars + ≈ ${Math.round(chars / 15 + 10)} s STT` : '1–3 calls (auto-repair up to 2)';
  const replaces = { write: 'episode.json', voice: 'vo.raw.mp3 + words.raw.json', plan: 'plan.json' }[ask.st];
  return (
    <Modal title={`${BAR_LABEL[ask.st]} · confirm the paid call`} onClose={onClose}
      actions={<><button onClick={onClose}>Cancel</button><button className="primary" onClick={() => onRun(through)}>Run {BAR_LABEL[ask.st]} <PaidTag /></button></>}>
      {ask.save && <p>{ep.voiced ? 'The spoken words changed, so the take no longer matches the script. This saves and records a new take.' : 'This saves the script and records the first take.'}</p>}
      <div className="facts"><div><span className="label">{PAID[ask.st]}</span><b>{cost}</b></div><div><span className="label">Replaces</span><b>{replaces}</b></div></div>
      {what.what && <p className="note">{what.what}</p>}
      {ask.st === 'voice' && ep.blocked && <p className="err">blocked.json exists: the gate refuses the voice take until the script passes.</p>}
      <label className="check" style={{ marginTop: 12 }}><input type="checkbox" checked={through} onChange={(e) => setThrough(e.target.checked)} />Then run the free stages to post.txt</label>
    </Modal>
  );
}

// one cell per shot from shotsheet.jpg (8 columns; a cell = the frame + 6 px wide, + 40 px tall for its label)
function Shotsheet({ ep, tl, beat, onShot, onMake, running }) {
  const [W, setW] = useState(0);
  useEffect(() => { if (!ep.shotsheet) return; const im = new Image(); im.onload = () => setW(im.naturalWidth); im.src = ep.shotsheet; }, [ep.shotsheet]);
  if (!ep.shotsheet || !tl) return <div className="empty">No shotsheet yet.<div style={{ marginTop: 12 }}><button className="btn" disabled={running} onClick={onMake}>Make shotsheet</button></div></div>;
  const land = tl.format === '16:9', cellW = Math.floor(W / 8), cw = cellW - 6, ch = Math.round(land ? (cw * 9) / 16 : (cw * 16) / 9), cellH = ch + 40;
  const show = land ? 200 : 118, k = W ? show / cw : 0;
  return (
    <div className="shotsheet">
      <div className="row"><span className="muted small grow">{tl.SHOTS.length} shots · click one to seek</span><a className="btn small quiet" href={ep.shotsheet} target="_blank" rel="noreferrer">Open full sheet<Icon name="ExternalLink" size={14} /></a></div>
      <div className="ss-grid" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${show}px, 1fr))` }}>
        {tl.SHOTS.map((s, i) => (
          <button key={i} className={`ss-cell ${s.beat === beat ? 'on' : ''}`} onClick={() => onShot(s)} title={`${s.scene} · ${s.mood} · ${s.action}`}>
            <div className="ss-img" style={W ? { width: show, height: ch * k, backgroundImage: `url(${ep.shotsheet})`, backgroundSize: `${W * k}px auto`, backgroundPosition: `-${((i % 8) * cellW + 3) * k}px -${(Math.floor(i / 8) * cellH + 37) * k}px` } : { width: show, height: show * (land ? 9 / 16 : 16 / 9) }} />
            <div className="ss-meta"><b>{i + 1}</b><span>beat {s.beat + 1}</span><span>{s.at.toFixed(1)}s</span></div>
          </button>
        ))}
      </div>
    </div>
  );
}

function BlockedReport({ b }) {
  return (
    <div className="blocked" style={{ borderTop: 0, paddingTop: 0, marginBottom: 24 }}>
      <div className="row"><Dot tone="bad" /><b>Blocked by the gate{b.stage ? ` at ${b.stage}` : ''}</b>{b.attempts ? <span className="muted small">· {b.attempts} attempts</span> : null}</div>
      <p className="muted small" style={{ marginTop: 4 }}>blocked.json stops the voice take until the script passes. Fix the script in Beats.</p>
      <ul>{(b.errors || b.reasons || []).map((e, i) => <li key={i}>{typeof e === 'string' ? e : JSON.stringify(e)}</li>)}</ul>
    </div>
  );
}

// metrics from qa.txt, the post pack, the MP4
export function qaFacts(qa) {
  if (!qa) return null;
  const g = (re) => { const m = re.exec(qa); return m ? m[1] : null; };
  return {
    duration: g(/\.mp4 ([\d.]+) s/), size: g(/s, ([\d.]+ MB)/), lufs: g(/loudness: (-?[\d.]+) LUFS/), peak: g(/true peak (-?[\d.]+) dB/),
    loop: g(/loop: ([\d.]+) s/), shots: g(/shots: (\d+)/), rules: /rules: OK/.test(qa) ? 'OK' : /rules:/.test(qa) ? 'errors' : null,
    lengthWarn: /⚠ length:/.test(qa), glitch: /⚠ \d+ glitch/.test(qa),
  };
}

// Publish & QA: the numbers in one flat strip, the caption, the MP4, where it is posted, the full report
function Publish({ ep, onChange, onRun, running }) {
  const f = qaFacts(ep.qa), [copied, setCopied] = useState(false), [err, setErr] = useState(null);
  const copy = async () => { try { await navigator.clipboard.writeText(ep.caption || ''); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch (e) { setErr('Copy failed: the browser blocked the clipboard'); } };
  const pub = async (platform) => { setErr(null); try { await api.put(`/api/episodes/${ep.slug}/publish`, { platform, on: !(ep.publish || {})[platform] }); onChange(); } catch (x) { setErr(x.message); } };
  const mp4 = ep.video && !/-draft\.mp4$/.test(ep.video) ? ep.video : null;
  const m = (k, v, ok, hint) => <div className="metric"><span className="k">{ok != null && <Dot tone={ok ? 'ok' : 'warn'} />}{k}</span><b className="num">{v ?? '–'}</b><small>{hint}</small></div>;
  return (
    <div className="page-narrow">
      {f ? (
        <div className="metrics">
          {m('Duration', f.duration ? `${f.duration} s` : null, f.duration ? +f.duration >= 61 : null, f.lengthWarn ? 'under 61 s' : 'target 61 s+')}
          {m('Loudness', f.lufs ? `${f.lufs} LUFS` : null, f.lufs ? Math.abs(+f.lufs + 14) <= 1 : null, 'target −14')}
          {m('True peak', f.peak ? `${f.peak} dB` : null, f.peak ? +f.peak <= -1.5 : null, '≤ −1.5 dBTP')}
          {m('Loop', f.loop ? `${f.loop} s` : null, f.loop ? +f.loop <= 0.2 : null, 'after last word')}
          {m('Rules', f.rules, f.rules ? f.rules === 'OK' : null, f.glitch ? 'glitches found' : f.shots ? `${f.shots} shots` : '')}
        </div>
      ) : <div className="row"><span className="muted grow">No QA report yet.</span><button className="btn small" disabled={running || !ep.video} onClick={() => onRun('qa')}>Run QA</button></div>}

      <div className="sec">
        <div className="sec-head">
          <h3>Post caption</h3>
          <button className="btn small" disabled={!ep.caption} onClick={copy}><Icon name={copied ? 'Check' : 'Copy'} />{copied ? 'Copied' : 'Copy caption'}</button>
          {mp4 ? <a className="btn small" href={mp4} download><Icon name="Download" />Download MP4</a> : <button className="btn small" disabled><Icon name="Download" />Download MP4</button>}
        </div>
        {ep.caption ? <pre className="caption">{ep.caption}</pre> : <div className="row"><span className="muted grow">No post.txt yet.</span><button className="btn small" disabled={running || !ep.video} onClick={() => onRun('post')}>Make post pack</button></div>}
      </div>

      <div className="sec">
        <div className="sec-head"><h3>Posted on</h3></div>
        <div className="row">
          {[['tiktok', 'TikTok'], ['shorts', 'YouTube Shorts']].map(([k, l]) => {
            const on = (ep.publish || {})[k];
            return <button key={k} className={`ptoggle ${on ? 'on' : ''}`} style={{ height: 30, padding: '0 12px', fontSize: 12 }} onClick={() => pub(k)} title={on ? 'click to undo' : `mark as posted on ${l}`}>{on && <Icon name="Check" size={13} />}{on ? `${l} · ${new Date(on).toLocaleDateString('en-GB')}` : l}</button>;
          })}
        </div>
        {err && <div className="err" style={{ marginTop: 8 }}>{err}</div>}
      </div>

      {ep.qa && <QaReport text={ep.qa} />}
    </div>
  );
}

// qa.txt as key–value rows (⚠ = warning, ✗ = failure); the raw text stays one click away
export function parseQa(text) {
  return String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const tone = /^✗/.test(l) ? 'bad' : /^⚠/.test(l) ? 'warn' : 'ok';
    const t = l.replace(/^[⚠✗✓]\s*/, ''), i = t.indexOf(': ');
    return i > 0 && i < 60 ? { k: t.slice(0, i), v: t.slice(i + 2), tone } : { k: t, v: '', tone };
  });
}
function QaReport({ text }) {
  const rows = parseQa(text), [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked */ } };
  return (
    <div className="sec">
      <div className="sec-head"><h3>QA report</h3><button className="btn small quiet" onClick={copy}><Icon name={copied ? 'Check' : 'Copy'} />{copied ? 'Copied' : 'Copy raw'}</button></div>
      {rows.length ? <div className="qa-rows">{rows.map((r, i) => <div key={i} className={`qa-row ${r.tone}`}><Dot tone={r.tone} /><span className="qk">{r.k}</span><span className="qv num">{r.v}</span></div>)}</div> : null}
      <details className="fold"><summary>Raw qa.txt</summary><pre className="qa">{text}</pre></details>
    </div>
  );
}

function EpisodeSettings({ ep, onSaved, run, cfg }) {
  const s = ep.settings, fmt = (ep.episode && ep.episode.format) || (ep.idea && ep.idea.format) || '9:16';
  const save = (patch) => api.put(`/api/episodes/${ep.slug}/settings`, patch).then(onSaved);
  return (
    <div className="settings-list narrow">
      <div className="set"><span className="label" title="The camera re-frames every shot; changing it rebuilds from the Edit stage">Frame</span>
        {FORMATS.map(([f, l]) => <label key={f} className="check"><input type="radio" name="fmt" checked={fmt === f} onChange={() => save({ format: f })} />{l}</label>)}</div>
      <div className="set"><span className="label" title="The autopilot always stops on a problem too">Stop at gates</span>
        {Object.keys(GATE_LABEL).map((g) => <label key={g} className="check"><input type="checkbox" checked={!!s.gates[g]} onChange={(e) => save({ gates: { [g]: e.target.checked } })} />{GATE_LABEL[g]}</label>)}</div>
      <div className="set"><span className="label">Render</span><label className="check"><input type="checkbox" checked={!!s.draft} onChange={(e) => save({ draft: e.target.checked })} />Draft (half resolution, ~4× faster)</label></div>
      <div className="set"><span className="label" title="Paid stages keep their existing take here; a fresh take goes through Run stage and its confirmation">Rerun, keep takes</span>
        <div className="row wrap">{(cfg ? cfg.stages : []).map((st) => <button key={st} className="btn small" onClick={() => run(st, st)}>{STAGE_LABEL[st]}</button>)}</div></div>
      <p className="muted small" style={{ marginTop: 12 }}>Last change {ago(ep.updated)}</p>
    </div>
  );
}

// tiny markdown: headings, tables, lists, bold. Enough for plan.md / shotlist.md
export function Md({ text }) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const inl = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>');
  const out = []; const lines = String(text).split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\|/.test(l)) {
      const rows = []; while (i < lines.length && /^\|/.test(lines[i])) { if (!/^\|[\s:|-]+\|$/.test(lines[i])) rows.push(lines[i]); i++; } i--;
      out.push('<table>' + rows.map((r, k) => '<tr>' + r.split('|').slice(1, -1).map((c) => `<${k ? 'td' : 'th'}>${inl(c.trim())}</${k ? 'td' : 'th'}>`).join('') + '</tr>').join('') + '</table>');
    } else if (/^#{1,4} /.test(l)) { const n = l.match(/^#+/)[0].length; out.push(`<h${n + 2}>${inl(l.slice(n + 1))}</h${n + 2}>`); }
    else if (/^\s*[-*] /.test(l)) out.push(`<div class="li">• ${inl(l.replace(/^\s*[-*] /, ''))}</div>`);
    else if (l.trim()) out.push(`<p>${inl(l)}</p>`);
  }
  return <div className="md" dangerouslySetInnerHTML={{ __html: out.join('') }} />;
}
