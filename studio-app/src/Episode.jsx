import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, useData, useEvents, STAGE_LABEL, STATUS_LABEL, ago, FORMATS } from './api.js';
import Modal from './Modal.jsx';
import StudioPreview, { SAFE, beatSpans } from './StudioPreview.jsx';
import BeatsEditor, { WordsBar } from './BeatsEditor.jsx';
import { Candidates } from './Command.jsx';

// Episode Studio: the script on the left (beats, shotsheet, candidates), the pinned phone preview on the right.
// Edits are checked live by the pipeline's own gate and drawn live from the unsaved script; nothing paid runs
// without a confirmation.
const GATE_LABEL = { script: 'Script', voice: 'Voiceover', storyboard: 'Storyboard', publish: 'Publish' };
const BAR = ['check', 'write', 'voice', 'plan', 'score', 'sound', 'render', 'qa', 'shotsheet', 'post'];
const BAR_LABEL = { check: 'Check', write: 'Write', voice: 'Voice', plan: 'Plan', score: 'Score', sound: 'Sound', render: 'Render', qa: 'QA', shotsheet: 'Shotsheet', post: 'Post' };
const PAID = { write: 'Claude', voice: 'ElevenLabs', plan: 'Claude' };
const clone = (x) => JSON.parse(JSON.stringify(x));

export function Stages({ stages, small, job }) {
  return (
    <div className={`stages ${small ? 'small' : ''}`}>
      {stages.map((s) => {
        const live = job && job.stage === s.id && job.status === 'running';
        return (
          <div key={s.id} className={`stage ${s.status} ${live ? 'live' : ''}`} title={`${STAGE_LABEL[s.id]}: ${STATUS_LABEL[s.status]}`}>
            <span>{STAGE_LABEL[s.id]}</span>
            {!small && live && job.progress && <i style={{ width: `${(100 * job.progress.done) / job.progress.total}%` }} />}
            {s.gate && <em className="gate" title="gate after this stage">◆</em>}
          </div>
        );
      })}
    </div>
  );
}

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
  const save = async (then) => {
    if (!draft) return; setSaving(true); setErr(null);
    try {
      await api.put(`/api/episodes/${slug}/episode`, draft);
      setDirty(false); setSayChanged(false); validate(draft); reload();
      setToast('Saved: episode.json'); setTimeout(() => setToast(null), 2500);
      if (then) await then();
    } catch (e) { setErr(e.message); } finally { setSaving(false); }
  };
  const produce = (from, to, paid) => api.post(`/api/episodes/${slug}/produce`, { from, to, ...(paid ? { paid: true, redo: true } : {}) }).then(() => { reload(); setTab((t) => t); }, (e) => setErr(e.message));
  const runStage = (st) => {
    if (st === 'check') return validate(draft || ep.episode).then(() => { setTab('beats'); setToast('Checked against the gate (schema + rules + word window)'); setTimeout(() => setToast(null), 2500); });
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

  if (error) return <main><div className="err">{error}</div></main>;
  if (!ep) return <main className="muted">Loading…</main>;
  const running = job && (job.status === 'running' || job.status === 'queued');
  const act = async (fn) => { setErr(null); try { await fn(); reload(); } catch (e) { setErr(e.message); } };
  const run = (from, to = 'qa', extra = {}) => act(() => api.post(`/api/episodes/${slug}/run`, { from, to, ...extra }));
  const p = ep.paused;
  const target = settings && settings.targets && settings.config ? settings.targets[settings.config.target] : null;
  const TABS = [['beats', 'Beats Editor'], ['sheet', 'Shotsheet'], ...(ep.candidates || ep.blocked ? [['cands', ep.blocked ? 'Candidates / Blocked' : 'Candidates']] : []), ['plan', 'Direction'], ['log', 'Log'], ['settings', 'Episode settings']];
  const land = (draft && draft.format === '16:9') || (savedTl && savedTl.format === '16:9');

  return (
    <main className="episode studio">
      <div className="ep-head">
        <div className="grow"><a href="#/" className="small muted">← Episodes</a><h1>{ep.title}</h1><p className="muted">{ep.premise}</p></div>
        <div className="actions">
          {dirty && <span className="badge warn">unsaved</span>}
          {running ? <button className="ghost" onClick={() => act(() => api.post(`/api/jobs/${job.id}/cancel`))}>Stop job</button> : null}
          <button className="ghost" disabled={!dirty || saving} onClick={() => save()} title="Ctrl/Cmd+S">Save</button>
          {sayChanged && ep.voiced
            ? <button className="btn paid" disabled={saving || running} onClick={() => setAsk({ st: 'voice', through: true, save: true })}>Save &amp; re-record <span className="cost-tag claude">PAID</span></button>
            : <button className="btn free" disabled={saving || running || !ep.voiced} onClick={() => save(() => produce('score', 'post'))} title="score → sound → render → qa → shotsheet → post">Save &amp; rebuild <span className="cost-tag free">FREE</span></button>}
        </div>
      </div>

      <StageBar ep={ep} job={job} check={check} onRun={runStage} disabled={running} />
      {running && <div className="status small">{job.status === 'queued' ? 'Queued…' : `${BAR_LABEL[job.stage] || job.stage || ''}${job.progress ? `: ${job.progress.done}/${job.progress.total} frames` : '…'}`} <span className="muted">{log[log.length - 1]}</span></div>}

      {p && !running && (
        <div className={`banner ${p.kind === 'gate' ? 'gate' : 'warn'}`}>
          {p.kind === 'gate' && p.gate !== 'publish' && <div><b>⏸ Gate: {GATE_LABEL[p.gate]}</b>. Check {p.gate === 'script' ? 'the script' : p.gate === 'voice' ? 'the voiceover in the preview' : 'the live preview'}, then continue or fix it with a note.</div>}
          {p.kind === 'gate' && p.gate === 'publish' && <div><b>✓ Film ready, QA passed.</b> Watch it and approve it for publishing.</div>}
          {p.kind === 'problems' && <div><b>⚠ Stopped after {STAGE_LABEL[p.stage]}: problems found</b><ul>{p.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul></div>}
          {p.kind === 'error' && <div><b>✗ {STAGE_LABEL[p.stage]} failed</b><ul>{p.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul></div>}
          <div className="row">
            {p.kind !== 'error' && <button onClick={() => act(() => api.post(`/api/episodes/${slug}/approve`))}>{p.next ? `Approve and continue (${STAGE_LABEL[p.next]})` : 'Approve for publishing'}</button>}
            {['write', 'plan'].includes(p.stage) || p.gate === 'storyboard' || p.gate === 'script' ? (
              <>
                <input placeholder="Note for the fix, e.g. “stronger hook, more cat”" value={note} onChange={(e) => setNote(e.target.value)} />
                <button className="ghost" disabled={!note.trim()} onClick={() => { const from = p.gate === 'script' || p.stage === 'write' ? 'write' : 'plan'; run(from, 'qa', { redo: true, notes: note }); setNote(''); }}>Fix with note</button>
              </>
            ) : <button className="ghost" onClick={() => run(p.stage, 'qa', { redo: p.stage === 'voice' })}>Redo stage</button>}
          </div>
        </div>
      )}
      {err && <div className="err">{err}</div>}
      {toast && <div className="toast">{toast}</div>}

      <div className="studio-cols">
        <section className="studio-left">
          <nav className="tabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</nav>
          {tab === 'beats' && (draft
            ? <>
                <WordsBar check={check} settingsTarget={target} />
                <div className={`check-line ${check ? (check.ok ? 'ok' : 'bad') : ''}`}>
                  {!check ? 'Checking…' : check.ok ? '✓ Gate passes: schema, rules, word window' : `✗ ${check.errors.length} issue${check.errors.length > 1 ? 's' : ''} from the gate (lib/gate.js): fix them before a voice take`}
                  <span className="grow" /><span className="muted small">{draft.beats.length} beats · Ctrl/Cmd+S saves</span>
                </div>
                <BeatsEditor draft={draft} edit={edit} cat={cfg && cfg.catalog} check={check} activeBeat={beat} onBeat={(i) => jumpTo(i)} spans={spans} />
              </>
            : <div className="card muted">No script yet.{ep.idea && <pre>{JSON.stringify(ep.idea, null, 2)}</pre>}</div>)}
          {tab === 'sheet' && <Shotsheet ep={ep} tl={savedTl} beat={beat} onShot={(s) => { setBeat(s.beat); if (pv.current) { pv.current.pause(); pv.current.seek(s.at + Math.min(0.3, (s.end - s.at) / 2)); } }} onMake={() => produce('shotsheet', 'shotsheet')} running={running} />}
          {tab === 'cands' && (
            <div className="cands-tab">
              {ep.blocked && <Blocked b={ep.blocked} />}
              {ep.candidates && <div className="card"><h3>Idea candidates</h3><Candidates slug={slug} inline onChange={reload} busy={running} /></div>}
            </div>
          )}
          {tab === 'plan' && <div className="card"><Md text={ep.plan || 'No director’s plan (stage skipped or not run yet).'} />{ep.shotlist && <details><summary>Shot list, second by second</summary><Md text={ep.shotlist} /></details>}</div>}
          {tab === 'log' && <pre className="log">{log.join('\n') || 'No jobs in this server session.'}</pre>}
          {tab === 'settings' && <EpisodeSettings ep={ep} onSaved={reload} run={run} cfg={cfg} />}
        </section>

        <aside className="studio-right">
          <StudioPreview ref={pv} slug={slug} page={live && live.page} audio={ep.audio} video={ep.video && `${ep.video}?v=${ep.stages.find((s) => s.id === 'render').at}`} tl={tlFor}
            mode={mode || 'live'} setMode={setMode} safe={safe} setSafe={setSafe} activeBeat={beat} onBeat={(i, quiet) => jumpTo(i, quiet)} status={liveMsg} land={land} />
          <QaPack ep={ep} />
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

// the line, stage by stage: FREE runs on a click, PAID asks first (and sends paid: true)
function StageBar({ ep, job, check, onRun, disabled }) {
  const st = Object.fromEntries(ep.stages.map((s) => [s.id, s.status]));
  st.check = check ? (check.ok ? 'done' : 'bad') : 'todo';
  st.shotsheet = ep.shotsheet ? 'done' : 'todo';
  st.post = ep.post ? 'done' : 'todo';
  return (
    <div className="stagebar">
      {BAR.map((id) => {
        const paid = PAID[id], live = job && job.status === 'running' && job.stage === id;
        return (
          <button key={id} className={`sb ${st[id] || 'todo'} ${paid ? 'paid' : 'free'} ${live ? 'live' : ''}`} disabled={disabled && id !== 'check'} onClick={() => onRun(id)}
            title={`${BAR_LABEL[id]}: ${STATUS_LABEL[st[id]] || (st[id] === 'bad' ? 'gate fails' : st[id])} · ${paid ? `PAID (${paid}): asks first` : 'FREE: runs now'}`}>
            <span className="sb-name">{BAR_LABEL[id]}</span>
            <span className={`sb-cost ${paid ? 'paid' : 'free'}`}>{paid ? 'PAID' : 'FREE'}</span>
            {live && job.progress && <i style={{ width: `${(100 * job.progress.done) / job.progress.total}%` }} />}
          </button>
        );
      })}
    </div>
  );
}

function PaidAsk({ ask, ep, draft, cfg, onClose, onRun }) {
  const [through, setThrough] = useState(ask.through);
  const chars = draft ? draft.beats.reduce((n, b) => n + String(b.say || '').replace(/\[[^\]]*\]/g, '').length + 1, 0) : 0;
  const what = (cfg && cfg.costs ? cfg.costs.find((c) => c.id === ask.st) : null) || {};
  const cost = ask.st === 'voice' ? `ElevenLabs: ≈ ${chars} TTS characters + ≈ ${Math.round(chars / 15 + 10)} s speech-to-text` : 'Claude: 1–3 calls (auto-repair up to 2)';
  const replaces = { write: 'episode.json (a fresh script)', voice: 'voice/vo.raw.mp3 + words.raw.json (a fresh take)', plan: 'plan.json (a fresh second-by-second plan)' }[ask.st];
  return (
    <Modal title={`${BAR_LABEL[ask.st]}: confirm the paid call`} tone="paid" onClose={onClose}
      actions={<><button className="ghost" onClick={onClose}>Cancel</button><button className="btn paid" onClick={() => onRun(through)}>Yes, run {BAR_LABEL[ask.st]} (PAID)</button></>}>
      {ask.save && <p>Your edits change the spoken words, so the take no longer matches the script. Saving and re-recording makes a new take.</p>}
      <div className="estimate"><div><span className="muted small">Calls</span><b>{cost}</b></div><div><span className="muted small">Replaces</span><b>{replaces}</b></div></div>
      <p className="muted small">{what.what}</p>
      {ask.st === 'voice' && ep.blocked && <p className="err small">blocked.json exists: the gate will refuse the voice take until the script passes.</p>}
      <label className="block"><input type="checkbox" checked={through} onChange={(e) => setThrough(e.target.checked)} /> then continue through the FREE stages to post.txt (score, sound, render, qa, shotsheet, post)</label>
    </Modal>
  );
}

// one cell per shot from shotsheet.jpg (8 columns; a cell = the frame + 6 px wide, + 40 px tall for its label)
function Shotsheet({ ep, tl, beat, onShot, onMake, running }) {
  const [W, setW] = useState(0);
  useEffect(() => { if (!ep.shotsheet) return; const im = new Image(); im.onload = () => setW(im.naturalWidth); im.src = ep.shotsheet; }, [ep.shotsheet]);
  if (!ep.shotsheet || !tl) return <div className="card muted">No shotsheet yet. <button className="btn free small" disabled={running} onClick={onMake}>Make shotsheet <span className="cost-tag free">FREE</span></button></div>;
  const land = tl.format === '16:9', cellW = Math.floor(W / 8), cw = cellW - 6, ch = Math.round(land ? (cw * 9) / 16 : (cw * 16) / 9), cellH = ch + 40;
  const show = land ? 200 : 118, k = W ? show / cw : 0;
  return (
    <div className="shotsheet">
      <div className="small muted">{tl.SHOTS.length} shots · click a frame to seek the preview and select its beat · <a href={ep.shotsheet} target="_blank" rel="noreferrer">open full sheet</a></div>
      <div className="ss-grid" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${show}px, 1fr))` }}>
        {tl.SHOTS.map((s, i) => (
          <button key={i} className={`ss-cell ${s.beat === beat ? 'on' : ''}`} onClick={() => onShot(s)} title={`${s.scene} · ${s.mood} · ${s.action}`}>
            <div className="ss-img" style={W ? { width: show, height: ch * k, backgroundImage: `url(${ep.shotsheet})`, backgroundSize: `${W * k}px auto`, backgroundPosition: `-${((i % 8) * cellW + 3) * k}px -${(Math.floor(i / 8) * cellH + 37) * k}px` } : { width: show, height: show * (land ? 9 / 16 : 16 / 9) }} />
            <div className="ss-meta"><b>#{i + 1}</b><span>beat {s.beat + 1}</span><span className="mono">{s.at.toFixed(1)} s</span></div>
          </button>
        ))}
      </div>
    </div>
  );
}

function Blocked({ b }) {
  return (
    <div className="card blocked-card">
      <h3>⛔ Blocked by the gate{b.stage ? ` at ${b.stage}` : ''}</h3>
      <p className="muted small">blocked.json stops the voice take until the script passes. Fix the script in the Beats Editor (never delete the file by hand).{b.attempts ? ` ${b.attempts} attempts.` : ''}</p>
      <ul>{(b.errors || b.reasons || []).map((e, i) => <li key={i} className="small">{typeof e === 'string' ? e : JSON.stringify(e)}</li>)}</ul>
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
function QaPack({ ep }) {
  const f = qaFacts(ep.qa), [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(ep.caption || ''); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch (e) { setCopied(false); } };
  const tile = (l, v, ok, hint) => <div className={`qa-tile ${ok === true ? 'ok' : ok === false ? 'warn' : ''}`}><span className="hlabel">{l}</span><b>{v ?? '–'}</b>{hint && <small>{hint}</small>}</div>;
  return (
    <div className="card qa-pack">
      <div className="section-head"><h3>QA &amp; Publish Pack</h3><span className="grow" />{ep.video && <a className="btn ghost small" href={ep.video} download>⬇ Download MP4</a>}</div>
      {f ? (
        <div className="qa-tiles">
          {tile('Duration', f.duration ? `${f.duration} s` : null, f.duration ? +f.duration >= 61 : null, f.lengthWarn ? 'under 61 s (warn)' : '61 s+')}
          {tile('Loudness', f.lufs ? `${f.lufs} LUFS` : null, f.lufs ? Math.abs(+f.lufs + 14) <= 1 : null, 'target −14')}
          {tile('True peak', f.peak ? `${f.peak} dB` : null, f.peak ? +f.peak <= -1.5 : null, '≤ −1.5 dBTP')}
          {tile('Loop', f.loop ? `${f.loop} s` : null, f.loop ? +f.loop <= 0.2 : null, '≤ 0.2 s after last word')}
          {tile('Rules', f.rules, f.rules ? f.rules === 'OK' : null, f.glitch ? 'glitches found' : f.shots ? `${f.shots} shots` : '')}
        </div>
      ) : <p className="muted small">No qa.txt yet: run QA (FREE).</p>}
      <div className="post-prev">
        <div className="section-head"><span className="hlabel">post.txt</span><span className="grow" /><button className="ghost small" disabled={!ep.caption} onClick={copy}>{copied ? '✓ Copied' : '⧉ Copy caption & hashtags'}</button></div>
        {ep.caption ? <pre className="caption">{ep.caption}</pre> : <p className="muted small">No post.txt yet: run Post (FREE).</p>}
      </div>
    </div>
  );
}

function EpisodeSettings({ ep, onSaved, run, cfg }) {
  const s = ep.settings, fmt = (ep.episode && ep.episode.format) || (ep.idea && ep.idea.format) || '9:16';
  const save = (patch) => api.put(`/api/episodes/${ep.slug}/settings`, patch).then(onSaved);
  return (
    <div className="card">
      <h3>Frame</h3>
      {FORMATS.map(([f, l]) => <label key={f} className="block"><input type="radio" name="fmt" checked={fmt === f} onChange={() => save({ format: f })} /> {l}</label>)}
      <p className="muted small">The same script renders in either frame: the camera re-frames every shot. Changing it rebuilds from the Edit stage.</p>
      <h3>Gates (where the autopilot stops)</h3>
      {Object.keys(GATE_LABEL).map((g) => <label key={g} className="block"><input type="checkbox" checked={!!s.gates[g]} onChange={(e) => save({ gates: { [g]: e.target.checked } })} /> {GATE_LABEL[g]}</label>)}
      <p className="muted small">The autopilot always stops when it finds a problem: script errors, an animation glitch, wrong loudness, a failed stage.</p>
      <label className="block"><input type="checkbox" checked={!!s.draft} onChange={(e) => save({ draft: e.target.checked })} /> Draft render (half resolution, ~4× faster)</label>
      <h3>Run manually</h3>
      <div className="row wrap">{(cfg ? cfg.stages : []).map((st) => <button key={st} className="ghost small" onClick={() => run(st, st)}>{STAGE_LABEL[st]}</button>)}</div>
      <p className="muted small">Paid stages (Script, Voiceover, Direction) keep their existing take here; a fresh take goes through the stage bar and its confirmation.</p>
      <p className="muted small">Last change: {ago(ep.updated)}</p>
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
