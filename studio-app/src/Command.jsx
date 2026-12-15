// Command Center: the autopilot, the candidate ideas of drafts, and every episode as a tile
import { useState } from 'react';
import { api, useData, useEvents, mmss, ACTIVE } from './api.js';
import Modal from './Modal.jsx';
import { Blocked } from './Jobs.jsx';
import { NewEpisode, Ideas } from './Home.jsx';

const STATUS = { draft: ['Draft', 'info'], blocked: ['Blocked', 'bad'], working: ['W produkcji', 'warn'], ready: ['Ready', 'ok'] };
const QA = { pass: ['QA PASS', 'ok'], warn: ['QA WARN', 'warn'], fail: ['QA FAIL', 'bad'] };

export default function Command({ jobs }) {
  const [eps, reload] = useData('/api/episodes');
  const [cfg] = useData('/api/config');
  useEvents((t) => { if (t === 'episode' || t === 'episodes' || t === 'job') reload(); });
  const busy = new Set(jobs.filter(ACTIVE).map((j) => j.slug).filter(Boolean));
  const drafts = (eps || []).filter((e) => e.candidates && !e.voiced);
  return (
    <main className="page command">
      <header className="page-head">
        <div><h1>Command Center</h1><span className="muted">from idea to finished MP4 · {(eps || []).length} episodes</span></div>
        {cfg && <div className="keys">
          <span className={`chip ${cfg.keys.anthropic ? 'ok' : 'bad'}`}>Claude {cfg.keys.anthropic ? 'connected' : 'no key'}</span>
          <span className={`chip ${cfg.keys.elevenlabs ? 'ok' : 'bad'}`}>ElevenLabs {cfg.keys.elevenlabs ? 'connected' : 'no key'}</span>
        </div>}
      </header>
      <div className="cc-top">
        <Autopilot running={jobs.some((j) => j.kind === 'autopilot' && ACTIVE(j))} />
        <Candidates drafts={drafts} onPicked={reload} />
      </div>
      <details className="manual">
        <summary>Manual: new episode from your own idea · brainstorm</summary>
        <div className="grid2"><NewEpisode onMade={(d) => { location.hash = `#/ep/${d.slug}`; }} /><IdeasBox /></div>
      </details>
      <section>
        <div className="section-head"><h2>Episodes</h2><span className="muted small">thumbnail from shotsheet.jpg · status · length · loudness · QA</span></div>
        <div className="tiles">
          {(eps || []).map((e) => <Tile key={e.slug} e={e} busy={busy.has(e.slug)} />)}
          {eps && !eps.length && <div className="empty card">Nothing here yet: generate your first draft with Autopilot.</div>}
        </div>
      </section>
    </main>
  );
}

function Autopilot({ running }) {
  const [topic, setTopic] = useState(''), [auto, setAuto] = useState(true), [count, setCount] = useState(1);
  const [ask, setAsk] = useState(null), [err, setErr] = useState(null), [sending, setSending] = useState(false);
  const open = async (mode) => { setErr(null); try { setAsk(await api.get(`/api/autopilot/plan?mode=${mode}&count=${count}`)); } catch (e) { setErr(e.message); } };
  const start = async () => {
    setSending(true);
    try { await api.post('/api/autopilot', { mode: ask.mode, count, topic: auto ? '' : topic.trim(), confirm: true }); setAsk(null); } catch (e) { setErr(e.message); } finally { setSending(false); }
  };
  return (
    <section className="card autopilot">
      <div className="section-head"><h2>Autopilot</h2>{running && <span className="badge info">running…</span>}</div>
      <div className="field">
        <label className="switch"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> <span>Auto-idea</span></label>
        <input placeholder={auto ? 'Claude picks the topic (no repeats from the series)' : 'Topic, e.g. working from home, first day at the gym'} value={topic} disabled={auto} onChange={(e) => setTopic(e.target.value)} />
      </div>
      <div className="field">
        <span className="muted small">Episodes</span>
        <div className="seg">{[1, 2, 3].map((n) => <button key={n} className={count === n ? 'on' : ''} onClick={() => setCount(n)}>{n}</button>)}</div>
      </div>
      <div className="cta">
        <button className="btn studio claude" disabled={running || (!auto && !topic.trim())} onClick={() => open('draft')}>
          <span className="cost-tag claude">PAID · Claude only</span>
          Generate draft (no ElevenLabs)<small>idea → script → gate</small>
        </button>
        <button className="btn studio full" disabled={running || (!auto && !topic.trim())} onClick={() => open('auto')}>
          <span className="cost-tag full">PAID · Full</span>
          Full episode<small>+ ElevenLabs voice, render, QA, post.txt</small>
        </button>
      </div>
      {err && <div className="err small">{err}</div>}
      {ask && (
        <Modal title={ask.mode === 'auto' ? 'Full episode: confirm costs' : 'Draft: confirm Claude calls'} tone="paid" onClose={() => setAsk(null)}
          actions={<><button className="ghost" onClick={() => setAsk(null)}>Cancel</button><button className="btn paid" disabled={sending} onClick={start}>{ask.mode === 'auto' ? 'Yes, run (PAID)' : 'Yes, generate draft (PAID · Claude)'}</button></>}>
          <p>{count} × {ask.mode === 'auto' ? 'full episode' : 'draft'} · topic: <b>{auto || !topic.trim() ? 'Auto-idea' : topic.trim()}</b></p>
          <div className="estimate">
            <div><span className="muted small">Claude</span><b>{ask.estimate.claude.calls.min}–{ask.estimate.claude.calls.max} calls</b></div>
            <div><span className="muted small">ElevenLabs</span><b>{ask.estimate.elevenlabs.ttsChars ? `≤ ${ask.estimate.elevenlabs.ttsChars} TTS chars + ≤ ${ask.estimate.elevenlabs.sttSeconds} s STT` : 'none'}</b></div>
          </div>
          <ol className="steps-list">{ask.steps.map((s) => <li key={s.id} className={s.paid ? 'paid' : 'free'}><span className="badge">{s.paid ? 'PAID' : 'FREE'}</span> <b>{s.id}</b> <span className="muted small">{s.what}</span></li>)}</ol>
          <p className="muted small">The gate before the voice is hard: a script that fails it ends with blocked.json and spends no ElevenLabs credits.</p>
        </Modal>
      )}
    </section>
  );
}

// drafts that still have their 5 candidate ideas: compare the scores, switch with one click (before the voice)
function Candidates({ drafts, onPicked }) {
  const [slug, setSlug] = useState(null);
  const [list, reloadList] = useData(slug ? `/api/episodes/${slug}/candidates` : null, [slug]);
  const [err, setErr] = useState(null), [busy, setBusy] = useState(false);
  const pick = async (i) => { setBusy(true); setErr(null); try { await api.post(`/api/episodes/${slug}/candidates/${i}/select`); reloadList(); onPicked(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  return (
    <section className="card candidates">
      <div className="section-head"><h2>Candidates</h2><span className="muted small">drafts before voice · 5 proposals</span></div>
      {!drafts.length ? <div className="empty">No drafts with candidates. Generate a draft and 5 scored ideas will show up here.</div> : (
        <ul className="draftlist">{drafts.map((d) => <li key={d.slug}><button className="ghost" onClick={() => setSlug(d.slug)}><b>{d.title}</b><span className="muted small">{d.slug}</span><span className={`badge ${d.blocked ? 'bad' : 'info'}`}>{d.blocked ? 'Blocked' : 'Draft'}</span></button></li>)}</ul>
      )}
      {slug && (
        <Modal title="Episode candidates" onClose={() => setSlug(null)}>
          {err && <div className="err small">{err}</div>}
          <div className="cands">
            {(list && list.candidates || []).map((c, i) => {
              const sc = c.scores || {}, total = c.total ?? ['hook', 'fit', 'escalation', 'loop'].reduce((a, k) => a + (+sc[k] || 0), 0);
              return (
                <div key={i} className={`cand ${c.chosen ? 'on' : ''}`}>
                  <div className="cand-head"><b>{c.title}</b><span className="score">{total}<small>/40</small></span></div>
                  <p className="small">{c.premise}</p>
                  <div className="bars">{['hook', 'fit', 'escalation', 'loop'].map((k) => <div key={k} className="bar"><span>{k}</span><i><b style={{ width: `${(+sc[k] || 0) * 10}%` }} /></i><em>{sc[k] ?? '–'}</em></div>)}</div>
                  {c.hook && <div className="muted small">Hook: “{c.hook}”</div>}
                  {c.rejected && <div className="muted small">Odrzucony: {c.rejected}</div>}
                  <div className="row">{c.chosen ? <span className="badge ok">chosen</span> : <button className="btn free small" disabled={busy} onClick={() => pick(i)}>Pick</button>}</div>
                </div>
              );
            })}
          </div>
          <Blocked slug={slug} />
          <p className="muted small">Picking replaces idea.json and drops the old script: write a new one from the episode page or with the next Autopilot run.</p>
        </Modal>
      )}
    </section>
  );
}

function Tile({ e, busy }) {
  const [ask, setAsk] = useState(null), [err, setErr] = useState(null);
  const [label, tone] = STATUS[e.status] || ['?', 'info'];
  const run = async (from, to, paid) => { setErr(null); try { await api.post(`/api/episodes/${e.slug}/produce`, { from, to, paid }); setAsk(null); } catch (x) { setErr(x.message); } };
  const mp4 = e.video && !/-draft\.mp4$/.test(e.video) ? e.video : null;
  return (
    <article className={`tile st-${e.status}`}>
      <a className="thumb" href={`#/ep/${e.slug}`} style={e.thumb ? { backgroundImage: `url(${e.thumb})` } : null}>
        {!e.thumb && <span>{e.title}</span>}
        <span className={`badge ${tone} corner`}>{label}</span>
        {busy && <span className="badge info corner2">● queued</span>}
      </a>
      <div className="tile-body">
        <a href={`#/ep/${e.slug}`} className="tile-title">{e.title}</a>
        <div className="facts">
          <span title="length">⏱ {mmss(e.duration)}</span>
          <span title="loudness">🔊 {e.lufs != null ? `${e.lufs} LUFS` : '–'}</span>
          <span title="words">✎ {e.words || 0} words</span>
          {e.qa && <span className={`badge ${QA[e.qa][1]}`}>{QA[e.qa][0]}</span>}
        </div>
        {err && <div className="err small">{err}</div>}
        <div className="actions">
          <a className="btn ghost small" href={`#/ep/${e.slug}`}>Open</a>
          {e.status !== 'ready' && !mp4 && <button className="btn paid small" disabled={busy || e.status === 'blocked'} onClick={() => setAsk('voice')} title="voice → plan → render → QA → shotsheet → post">Finish from voice</button>}
          <button className="btn free small" disabled={busy || !e.voiced} onClick={() => run('score', 'post', false)} title="score → sound → render → QA → shotsheet → post: zero paid calls">Free rerender</button>
          {mp4 && <a className="btn ghost small" href={mp4} download>Download MP4</a>}
        </div>
      </div>
      {ask && (
        <Modal title="Finish from voice (PAID)" tone="paid" onClose={() => setAsk(null)}
          actions={<><button className="ghost" onClick={() => setAsk(null)}>Anuluj</button><button className="btn paid" onClick={() => run('voice', 'post', true)}>Yes, run</button></>}>
          <p><b>{e.title}</b>: voice → plan → score → sound → render → QA → shotsheet → post.</p>
          <p className="small">{e.voiced ? 'A take already exists: it is reused (no ElevenLabs cost) and the plan is not redone.' : `ElevenLabs reads ~${e.words} words (TTS + STT), and Claude plans the shots once.`}</p>
          <p className="muted small">The gate checks the script again before the voice. If it fails, blocked.json is written and nothing is spent.</p>
        </Modal>
      )}
    </article>
  );
}

function IdeasBox() {
  const [ideas, reload] = useData('/api/ideas');
  useEvents((t) => { if (t === 'ideas') reload(); });
  return <Ideas ideas={ideas} busy={false} />;
}
