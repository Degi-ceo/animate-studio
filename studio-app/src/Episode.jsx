import { useEffect, useState } from 'react';
import { api, useData, useEvents, STAGE_PL, STATUS_PL, ago } from './api.js';
import Preview from './Preview.jsx';
import Script from './Script.jsx';

const GATE_PL = { script: 'Scenariusz', voice: 'Lektor', storyboard: 'Storyboard', publish: 'Publikacja' };
const GATE_TAB = { script: 'script', voice: 'preview', storyboard: 'preview', publish: 'film' };

export function Stages({ stages, small, job }) {
  return (
    <div className={`stages ${small ? 'small' : ''}`}>
      {stages.map((s) => {
        const live = job && job.stage === s.id && job.status === 'running';
        return (
          <div key={s.id} className={`stage ${s.status} ${live ? 'live' : ''}`} title={`${STAGE_PL[s.id]}: ${STATUS_PL[s.status]}`}>
            <span>{STAGE_PL[s.id]}</span>
            {!small && live && job.progress && <i style={{ width: `${(100 * job.progress.done) / job.progress.total}%` }} />}
            {s.gate && <em className="gate" title="bramka po tym etapie">◆</em>}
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
  if (!ep) return <main className="muted">Ładuję…</main>;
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
          {running ? <button className="ghost" onClick={() => act(() => api.post(`/api/jobs/${job.id}/cancel`))}>Zatrzymaj</button>
            : firstTodo ? <button onClick={() => run(firstTodo.id)}>{ep.stages[0].status === 'todo' ? 'Zacznij' : `Dalej od: ${STAGE_PL[firstTodo.id]}`}</button>
              : <button className="ghost" onClick={() => run('score')}>Przebuduj od montażu</button>}
        </div>
      </div>

      <Stages stages={ep.stages} job={job} />
      {running && <div className="status">{job.status === 'queued' ? 'W kolejce…' : `${STAGE_PL[job.stage] || ''}${job.progress ? `: ${job.progress.done}/${job.progress.total} klatek` : '…'}`} <span className="muted small">{log[log.length - 1]}</span></div>}

      {p && !running && (
        <div className={`banner ${p.kind === 'gate' ? 'gate' : 'warn'}`}>
          {p.kind === 'gate' && p.gate !== 'publish' && <div><b>⏸ Bramka: {GATE_PL[p.gate]}</b>. Sprawdź {p.gate === 'script' ? 'scenariusz' : p.gate === 'voice' ? 'lektora w podglądzie' : 'podgląd na żywo'}, potem idź dalej albo popraw z notatką.</div>}
          {p.kind === 'gate' && p.gate === 'publish' && <div><b>✓ Film gotowy, QA bez problemów.</b> Obejrzyj i zatwierdź do publikacji.</div>}
          {p.kind === 'problems' && <div><b>⚠ Zatrzymane po etapie {STAGE_PL[p.stage]}: wykryte problemy</b><ul>{p.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul></div>}
          {p.kind === 'error' && <div><b>✗ Etap {STAGE_PL[p.stage]} się nie udał</b><ul>{p.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul></div>}
          <div className="row">
            {p.kind !== 'error' && <button onClick={() => act(() => api.post(`/api/episodes/${slug}/approve`))}>{p.next ? `Zatwierdź i dalej (${STAGE_PL[p.next]})` : 'Zatwierdź do publikacji'}</button>}
            {['write', 'plan'].includes(p.stage) || p.gate === 'storyboard' || p.gate === 'script' ? (
              <>
                <input placeholder="Notatka do poprawki, np. „mocniejszy hook, więcej kota”" value={note} onChange={(e) => setNote(e.target.value)} />
                <button className="ghost" disabled={!note.trim()} onClick={() => { const from = p.gate === 'script' || p.stage === 'write' ? 'write' : 'plan'; run(from, 'qa', { redo: true, notes: note }); setNote(''); }}>Popraw z notatką</button>
              </>
            ) : <button className="ghost" onClick={() => run(p.stage, 'qa', { redo: p.stage === 'voice' })}>Powtórz etap</button>}
          </div>
        </div>
      )}
      {err && <div className="err">{err}</div>}

      <nav className="tabs">
        {[['preview', 'Podgląd'], ['script', 'Scenariusz'], ['plan', 'Reżyseria'], ['film', 'Film i QA'], ['log', 'Log'], ['settings', 'Ustawienia']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </nav>

      {tab === 'preview' && (ep.previewable ? <Preview slug={slug} audio={ep.audio} key={ep.stages.find((s) => s.id === 'score').at} /> : <div className="card muted">Podgląd pojawi się po etapie „Montaż” (potrzebny scenariusz i lektor).</div>)}
      {tab === 'script' && (ep.episode ? <Script ep={ep} cfg={cfg} onSaved={reload} run={run} /> : <div className="card muted">Scenariusza jeszcze nie ma.{ep.idea && <pre>{JSON.stringify(ep.idea, null, 2)}</pre>}</div>)}
      {tab === 'plan' && <div className="card"><Md text={ep.plan || 'Brak planu reżyserskiego (etap pominięty albo jeszcze nie zrobiony).'} />{ep.shotlist && <details><summary>Lista ujęć sekunda po sekundzie</summary><Md text={ep.shotlist} /></details>}</div>}
      {tab === 'film' && (
        <div className="film">
          {ep.video ? <video className="final" src={`${ep.video}?v=${ep.stages.find((s) => s.id === 'render').at}`} controls /> : <div className="card muted">Filmu jeszcze nie ma.</div>}
          <div className="card">
            <h3>Raport QA</h3>
            {ep.qa ? <pre className="qa">{ep.qa}</pre> : <p className="muted">Brak.</p>}
            {ep.video && <p><a href={ep.video} download>Pobierz MP4</a></p>}
            {ep.post && <><h3>Opis do posta</h3><pre className="qa">{ep.post}</pre></>}
            {ep.review && <><h3>Recenzja</h3><Md text={ep.review} /></>}
            {ep.sheet && <><h3>Arkusz klatek</h3><img src={ep.sheet} className="sheet" /></>}
          </div>
        </div>
      )}
      {tab === 'log' && <pre className="log">{log.join('\n') || 'Brak zadań w tej sesji serwera.'}</pre>}
      {tab === 'settings' && <Settings ep={ep} onSaved={reload} run={run} cfg={cfg} />}
    </main>
  );
}

function Settings({ ep, onSaved, run, cfg }) {
  const s = ep.settings;
  const save = (patch) => api.put(`/api/episodes/${ep.slug}/settings`, patch).then(onSaved);
  return (
    <div className="card">
      <h3>Bramki (gdzie autopilot ma się zatrzymać)</h3>
      {Object.keys(GATE_PL).map((g) => <label key={g} className="block"><input type="checkbox" checked={!!s.gates[g]} onChange={(e) => save({ gates: { [g]: e.target.checked } })} /> {GATE_PL[g]}</label>)}
      <p className="muted small">Autopilot zawsze zatrzymuje się, gdy wykryje problem: błędy w scenariuszu, glitch animacji, zła głośność, błąd etapu.</p>
      <label className="block"><input type="checkbox" checked={!!s.draft} onChange={(e) => save({ draft: e.target.checked })} /> Render szkicowy (pół rozdzielczości, ~4× szybciej)</label>
      <h3>Uruchom ręcznie</h3>
      <div className="row wrap">{(cfg ? cfg.stages : []).map((st) => <button key={st} className="ghost small" onClick={() => run(st, st)}>{STAGE_PL[st]}</button>)}</div>
      <div className="row wrap"><button className="ghost small" onClick={() => run('voice', 'qa', { redo: true })}>Nagraj lektora od nowa</button><button className="ghost small" onClick={() => run('plan', 'qa', { redo: true })}>Nowa reżyseria</button><button className="ghost small" onClick={() => run('write', 'qa', { redo: true })}>Nowy scenariusz</button></div>
      <p className="muted small">Ostatnia zmiana: {ago(ep.updated)}</p>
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
