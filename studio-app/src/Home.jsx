import { useState } from 'react';
import { api, useData, useEvents, STAGE_PL, ago } from './api.js';
import { Stages } from './Episode.jsx';

const GATE_PL = { script: 'po scenariuszu', voice: 'po lektorze', storyboard: 'po storyboardzie (podgląd)', publish: 'przed publikacją' };

export default function Home() {
  const [eps, reload] = useData('/api/episodes');
  const [ideas, reloadIdeas] = useData('/api/ideas');
  const [cfg] = useData('/api/config');
  const [jobs, reloadJobs] = useData('/api/jobs');
  useEvents((t) => { if (t === 'episode' || t === 'job') { reload(); reloadJobs(); } if (t === 'ideas') reloadIdeas(); });
  const busy = (jobs || []).filter((j) => j.status === 'running' || j.status === 'queued');

  return (
    <main className="home">
      {cfg && (!cfg.keys.anthropic || !cfg.keys.elevenlabs) && (
        <div className="banner warn">
          Brak kluczy w <code>.env</code>: {!cfg.keys.anthropic && <b>ANTHROPIC_API_KEY</b>} {!cfg.keys.elevenlabs && <b>ELEVENLABS_API_KEY</b>}. Bez nich nie zadziała pisanie scenariusza i lektor; montaż, render i QA działają.
        </div>
      )}
      <section className="grid2">
        <NewEpisode onMade={(d) => { location.hash = `#/ep/${d.slug}`; }} />
        <Ideas ideas={ideas} busy={busy.some((j) => j.kind === 'ideas')} />
      </section>
      {busy.length > 0 && <section className="card"><h3>Kolejka</h3>{busy.map((j) => <div key={j.id} className="row">#{j.id} {j.kind === 'ideas' ? 'pomysły' : <a href={`#/ep/${j.slug}`}>{j.slug}</a>} · {j.status === 'queued' ? 'czeka' : `${STAGE_PL[j.stage] || ''}${j.progress ? ` ${Math.round((100 * j.progress.done) / j.progress.total)}%` : '…'}`}</div>)}</section>}
      <section>
        <h2>Odcinki</h2>
        <div className="eps">
          {(eps || []).map((e) => (
            <a key={e.slug} className="ep card" href={`#/ep/${e.slug}`}>
              {e.video ? <video src={e.video + '#t=2'} muted preload="metadata" /> : <div className="ph">{e.title}</div>}
              <div className="meta">
                <b>{e.title}</b>
                <span className="muted small">{e.premise}</span>
                <Stages stages={e.stages} small />
                <span className="muted small">{e.paused ? (e.paused.kind === 'gate' ? `⏸ czeka: ${({ script: 'scenariusz', voice: 'lektor', storyboard: 'storyboard', publish: 'publikacja' })[e.paused.gate] || e.paused.gate}` : e.paused.kind === 'error' ? '✗ błąd' : '⚠ problemy') : ''} {ago(e.updated)}</span>
              </div>
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}

  function NewEpisode({ onMade }) {
    const [premise, setPremise] = useState(''), [title, setTitle] = useState('');
    const [gates, setGates] = useState({ script: true, voice: false, storyboard: true, publish: true });
    const [draft, setDraft] = useState(false), [err, setErr] = useState(null), [sending, setSending] = useState(false);
    const make = async (start) => {
      setSending(true); setErr(null);
      try { onMade(await api.post('/api/episodes', { premise, title, gates, draft, start })); } catch (e) { setErr(e.message); } finally { setSending(false); }
    };
    return (
      <div className="card">
        <h3>Nowy odcinek</h3>
        <input placeholder="Tytuł (opcjonalnie)" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea rows={4} placeholder="Pomysł: o czym jest historia, w 1–3 zdaniach. Np. „Obiecujesz sobie, że jutro wstaniesz o 6 na siłownię…”" value={premise} onChange={(e) => setPremise(e.target.value)} />
        <div className="gates">
          <span className="muted small">Zatrzymaj się:</span>
          {Object.keys(GATE_PL).map((g) => <label key={g}><input type="checkbox" checked={gates[g]} onChange={(e) => setGates({ ...gates, [g]: e.target.checked })} /> {GATE_PL[g]}</label>)}
          <label><input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} /> szkic (pół rozdzielczości)</label>
        </div>
        <p className="muted small">Bez zaznaczonych bramek działa autopilot: idzie do końca i zatrzymuje się tylko, gdy wykryje problem.</p>
        {err && <div className="err">{err}</div>}
        <div className="row"><button disabled={!premise.trim() || sending} onClick={() => make(true)}>Utwórz i zacznij</button><button className="ghost" disabled={!premise.trim() || sending} onClick={() => make(false)}>Tylko utwórz</button></div>
      </div>
    );
  }

  function Ideas({ ideas, busy }) {
    const [theme, setTheme] = useState('');
    const fresh = (ideas || []).filter((x) => !x.used).slice(-12).reverse();
    return (
      <div className="card">
        <h3>Pomysły</h3>
        <div className="row"><input placeholder="Temat (opcjonalnie), np. praca zdalna" value={theme} onChange={(e) => setTheme(e.target.value)} /><button disabled={busy} onClick={() => api.post('/api/ideas', { n: 10, theme })}>{busy ? 'Myślę…' : 'Wymyśl 10'}</button></div>
        <ul className="ideas">
          {fresh.map((x, i) => (
            <li key={i}><b>{x.title}</b> <span className="muted small">{x.premise}</span>
              <button className="ghost small" onClick={async () => { const d = await api.post('/api/episodes', { premise: x.premise, title: x.title, hook: x.hook, twist: x.twist, ending: x.ending, start: false }); location.hash = `#/ep/${d.slug}`; }}>Zrób z tego odcinek</button></li>
          ))}
          {!fresh.length && <li className="muted small">Brak nowych pomysłów.</li>}
        </ul>
      </div>
    );
  }
