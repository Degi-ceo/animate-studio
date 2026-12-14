import { useEffect, useState } from 'react';
import { api, useData, useEvents, STAGE_LABEL, STATUS_LABEL, ago, FORMATS } from './api.js';
import Preview from './Preview.jsx';
import Script from './Script.jsx';

const GATE_LABEL = { script: 'Script', voice: 'Voiceover', storyboard: 'Storyboard', publish: 'Publish' };
const GATE_TAB = { script: 'script', voice: 'preview', storyboard: 'preview', publish: 'film' };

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
  const [job, setJob] = useState(null);
  const [log, setLog] = useState([]);
  const [tab, setTab] = useState(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState(null);

  useEffect(() => { api.get('/api/jobs').then((js) => { const j = js.filter((x) => x.slug === slug).pop(); if (j) { setJob(j); setLog(j.log); } }); }, [slug]);
  useEvents((t, d) => {
    if (d.slug !== slug) return;
    if (t === 'job') { setJob(d); setLog(d.log); }
    if (t === 'log') { setLog((l) => l.concat(d.line).slice(-600)); if (d.progress) setJob((j) => (j ? { ...j, progress: d.progress } : j)); }
    if (t === 'episode' || t === 'job') reload();
  });
  useEffect(() => { if (ep && !tab) setTab(ep.paused && ep.paused.gate ? GATE_TAB[ep.paused.gate] : ep.video ? 'film' : ep.previewable ? 'preview' : 'script'); }, [ep, tab]);

  if (error) return <main><div className="err">{error}</div></main>;
  if (!ep) return <main className="muted">Loading…</main>;
  const running = job && (job.status === 'running' || job.status === 'queued');
  const act = async (fn) => { setErr(null); try { await fn(); reload(); } catch (e) { setErr(e.message); } };
  const run = (from, to = 'qa', extra = {}) => act(() => api.post(`/api/episodes/${slug}/run`, { from, to, ...extra }));
  const firstTodo = ep.stages.find((s) => s.status === 'todo' || s.status === 'stale');
  const p = ep.paused;

  return (
    <main className="episode">
      <div className="head">
        <div><h1>{ep.title}</h1><p className="muted">{ep.premise}</p></div>
        <div className="actions">
          {running ? <button className="ghost" onClick={() => act(() => api.post(`/api/jobs/${job.id}/cancel`))}>Stop</button>
            : firstTodo ? <button onClick={() => run(firstTodo.id)}>{ep.stages[0].status === 'todo' ? 'Start' : `Continue from: ${STAGE_LABEL[firstTodo.id]}`}</button>
              : <button className="ghost" onClick={() => run('score')}>Rebuild from edit</button>}
        </div>
      </div>

      <Stages stages={ep.stages} job={job} />
      {running && <div className="status">{job.status === 'queued' ? 'Queued…' : `${STAGE_LABEL[job.stage] || ''}${job.progress ? `: ${job.progress.done}/${job.progress.total} frames` : '…'}`} <span className="muted small">{log[log.length - 1]}</span></div>}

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

      <nav className="tabs">
        {[['preview', 'Preview'], ['script', 'Script'], ['plan', 'Direction'], ['film', 'Film & QA'], ['log', 'Log'], ['settings', 'Settings']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </nav>

      {tab === 'preview' && (ep.previewable ? <Preview slug={slug} audio={ep.audio} key={ep.stages.find((s) => s.id === 'score').at} /> : <div className="card muted">The preview appears after the Edit stage (needs the script and the voiceover).</div>)}
      {tab === 'script' && (ep.episode ? <Script ep={ep} cfg={cfg} onSaved={reload} run={run} /> : <div className="card muted">No script yet.{ep.idea && <pre>{JSON.stringify(ep.idea, null, 2)}</pre>}</div>)}
      {tab === 'plan' && <div className="card"><Md text={ep.plan || 'No director’s plan (stage skipped or not run yet).'} />{ep.shotlist && <details><summary>Shot list, second by second</summary><Md text={ep.shotlist} /></details>}</div>}
      {tab === 'film' && (
        <div className="film">
          {ep.video ? <video className="final" src={`${ep.video}?v=${ep.stages.find((s) => s.id === 'render').at}`} controls /> : <div className="card muted">No film yet.</div>}
          <div className="card">
            <h3>QA report</h3>
            {ep.qa ? <pre className="qa">{ep.qa}</pre> : <p className="muted">None yet.</p>}
            {ep.video && <p><a href={ep.video} download>Download MP4</a></p>}
            {ep.post && <><h3>Post caption</h3><pre className="qa">{ep.post}</pre></>}
            {ep.review && <><h3>Review</h3><Md text={ep.review} /></>}
            {ep.sheet && <><h3>Contact sheet</h3><img src={ep.sheet} className="sheet" /></>}
          </div>
        </div>
      )}
      {tab === 'log' && <pre className="log">{log.join('\n') || 'No jobs in this server session.'}</pre>}
      {tab === 'settings' && <Settings ep={ep} onSaved={reload} run={run} cfg={cfg} />}
    </main>
  );
}

function Settings({ ep, onSaved, run, cfg }) {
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
      <div className="row wrap"><button className="ghost small" onClick={() => run('voice', 'qa', { redo: true })}>Re-record voiceover</button><button className="ghost small" onClick={() => run('plan', 'qa', { redo: true })}>New direction</button><button className="ghost small" onClick={() => run('write', 'qa', { redo: true })}>New script</button></div>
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
