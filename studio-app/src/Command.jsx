// Command Center: the autopilot, studio health (keys, ElevenLabs quota, missing assets), drafts waiting for a
// candidate pick, and every episode as a clean tile: hover preview, copy the post, publishing tracker, filters
import { useMemo, useRef, useState } from 'react';
import { api, useData, useEvents, mmss, ACTIVE, ago, openSettings } from './api.js';
import Modal from './Modal.jsx';
import { Blocked } from './Jobs.jsx';
import { NewEpisode, Ideas } from './Home.jsx';

export const STATUS = { draft: ['Draft', 'info'], blocked: ['Blocked', 'bad'], working: ['In production', 'warn'], ready: ['Ready', 'ok'] };
export const QA = { pass: ['QA PASS', 'ok'], warn: ['QA WARN', 'warn'], fail: ['QA FAIL', 'bad'] };
const CHARS_PER_EPISODE = 1350; // the voice estimate in pipeline/lib/costs.js
const short = (s, n = 24) => (s.length > n ? `${s.slice(0, n)}…` : s);

export default function Command({ jobs }) {
  const [eps, reload] = useData('/api/episodes');
  const [health, reloadHealth, , setHealth] = useData('/api/health');
  useEvents((t) => { if (t === 'episode' || t === 'episodes' || t === 'job') { reload(); if (t !== 'job') reloadHealth(); } });
  const busy = new Set(jobs.filter(ACTIVE).map((j) => j.slug).filter(Boolean));
  const [cands, setCands] = useState(null);
  return (
    <main className="page command">
      <header className="page-head">
        <div><h1>Command Center</h1><span className="muted">from idea to finished MP4 · {(eps || []).length} episodes</span></div>
        {health && <KeyPills keys={health.keys} />}
      </header>
      {health && health.pending.length > 0 && (
        <div className="notice">
          <span className="badge info">{health.pending.length} pending</span>
          <span>{health.pending.length === 1 ? <><b>{health.pending[0].title}</b> is</> : <><b>{health.pending.length} drafts</b> are</>} waiting for a candidate pick before the script.</span>
          <span className="grow" />
          {health.pending.slice(0, 3).map((p) => <button key={p.slug} className="btn ghost small" onClick={() => setCands(p.slug)}>Review {health.pending.length > 1 ? `“${short(p.title)}”` : 'candidates'}</button>)}
        </div>
      )}
      <div className="cc-top">
        <Autopilot running={jobs.some((j) => j.kind === 'autopilot' && ACTIVE(j))} />
        <Health h={health} onRefresh={() => api.get('/api/health?fresh=1').then(setHealth)} />
      </div>
      <details className="manual">
        <summary>Manual: new episode from your own idea · brainstorm</summary>
        <div className="grid2"><NewEpisode onMade={(d) => { location.hash = `#/ep/${d.slug}`; }} /><IdeasBox /></div>
      </details>
      <Episodes eps={eps} busy={busy} onCands={setCands} onChange={reload} />
      {cands && <Candidates slug={cands} onClose={() => setCands(null)} onChange={() => { reload(); reloadHealth(); }} busy={busy.has(cands)} />}
    </main>
  );
}

export function KeyPills({ keys }) {
  return (
    <div className="keys">
      <button className={`chip ${keys.anthropic ? 'ok' : 'bad'}`} onClick={openSettings} title="Settings: test the connection">Claude {keys.anthropic ? 'connected' : 'no key'}</button>
      <button className={`chip ${keys.elevenlabs ? 'ok' : 'bad'}`} onClick={openSettings} title="Settings: voice, tempo, length target">ElevenLabs {keys.elevenlabs ? 'connected' : 'no key'}</button>
    </div>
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
  const off = running || (!auto && !topic.trim());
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
      <div className="cta slim">
        <button className="sbtn claude" disabled={off} onClick={() => open('draft')}>
          <span className="sbtn-main"><b>Generate draft</b><small>idea → script → gate · no ElevenLabs</small></span>
          <span className="cost-tag claude">PAID · Claude only</span>
        </button>
        <button className="sbtn full" disabled={off} onClick={() => open('auto')}>
          <span className="sbtn-main"><b>Full episode</b><small>+ voice, render, QA, post.txt</small></span>
          <span className="cost-tag full">PAID · Full</span>
        </button>
      </div>
      {err && <div className="err small">{err}</div>}
      {ask && (
        <Modal title={ask.mode === 'auto' ? 'Full episode: confirm costs' : 'Draft: confirm Claude calls'} tone="paid" onClose={() => setAsk(null)}
          actions={<><button className="ghost" onClick={() => setAsk(null)}>Cancel</button><button className="btn paid" disabled={sending} onClick={start}>{ask.mode === 'auto' ? 'Yes, run (PAID)' : 'Yes, generate draft (PAID · Claude)'}</button></>}>
          <CostPlan plan={ask} what={`${count} × ${ask.mode === 'auto' ? 'full episode' : 'draft'}`} topic={auto || !topic.trim() ? 'Auto-idea' : topic.trim()} />
          <p className="muted small">The gate before the voice is hard: a script that fails it ends with blocked.json and spends no ElevenLabs credits.</p>
        </Modal>
      )}
    </section>
  );
}

export function CostPlan({ plan, what, topic }) {
  return (
    <>
      <p>{what}{topic ? <> · topic: <b>{topic}</b></> : null}</p>
      <div className="estimate">
        <div><span className="muted small">Claude</span><b>{plan.estimate.claude.calls.min}–{plan.estimate.claude.calls.max} calls</b></div>
        <div><span className="muted small">ElevenLabs</span><b>{plan.estimate.elevenlabs.ttsChars ? `≤ ${plan.estimate.elevenlabs.ttsChars} TTS chars + ≤ ${plan.estimate.elevenlabs.sttSeconds} s STT` : 'none'}</b></div>
      </div>
      <ol className="steps-list">{plan.steps.map((s) => <li key={s.id} className={s.paid ? 'paid' : 'free'}><span className="badge">{s.paid ? 'PAID' : 'FREE'}</span> <b>{s.id}</b> <span className="muted small">{s.what}</span></li>)}</ol>
    </>
  );
}

// keys, quota, missing assets, length target: what the studio can do right now
function Health({ h, onRefresh }) {
  if (!h) return <section className="card health"><div className="section-head"><h2>Studio Health & Quota</h2></div><div className="muted">Loading…</div></section>;
  const q = h.quota, pct = q.available && q.limit ? Math.min(100, (100 * q.used) / q.limit) : 0;
  return (
    <section className="card health">
      <div className="section-head"><h2>Studio Health & Quota</h2><span className="grow" /><button className="icon" title="Refresh the quota" onClick={onRefresh}>↻</button></div>
      <div className="hgrid">
        <div className="hcell">
          <span className="hlabel">API keys</span>
          <div className="hkeys">
            <button className={`kpill ${h.keys.anthropic ? 'ok' : 'bad'}`} onClick={openSettings}><i />Claude</button>
            <button className={`kpill ${h.keys.elevenlabs ? 'ok' : 'bad'}`} onClick={openSettings}><i />ElevenLabs</button>
          </div>
          <span className="muted small">{h.keys.anthropic && h.keys.elevenlabs ? 'both keys in .env' : 'missing keys: edit, render and QA still work'}</span>
        </div>
        <div className="hcell">
          <span className="hlabel">ElevenLabs characters</span>
          {q.available ? (
            <>
              <b className="hbig">{q.left.toLocaleString('en')}<small> left</small></b>
              <div className="meter"><i style={{ width: `${pct}%` }} className={pct > 85 ? 'bad' : pct > 65 ? 'warn' : ''} /></div>
              <span className="muted small">≈ {Math.floor(q.left / CHARS_PER_EPISODE)} episodes · {q.used.toLocaleString('en')} / {q.limit.toLocaleString('en')}{q.resetAt ? ` · resets ${new Date(q.resetAt).toLocaleDateString('en-GB')}` : ''}</span>
            </>
          ) : <><b className="hbig dim">—</b><span className="muted small">{q.reason}</span></>}
        </div>
        <a className="hcell link" href="#/assets">
          <span className="hlabel">Missing assets</span>
          <b className="hbig">{h.missing.count}<small> props · {h.missing.uses} asks</small></b>
          <span className="muted small ellipsis">{h.missing.top[0] ? `top: ${h.missing.top[0].name}` : 'every story fits the catalogue'}</span>
        </a>
        <button className="hcell link" onClick={openSettings}>
          <span className="hlabel">Length target</span>
          <b className="hbig">{h.target.id === '61' ? '61 s+' : '~50 s'}<small> · {h.target.words.min}–{h.target.words.max} words</small></b>
          <span className="muted small">{h.episodes.ready} ready · {h.episodes.posted} posted · {h.episodes.total} in all</span>
        </button>
      </div>
    </section>
  );
}

// the grid: filters, search, sort, then one tile per episode
const FILTERS = [['all', 'All'], ['draft', 'Draft'], ['ready', 'Ready'], ['posted', 'Posted']];
const SORTS = [['date', 'Newest'], ['length', 'Length'], ['qa', 'QA']];
const QA_RANK = { pass: 0, warn: 1, fail: 2 };
function match(e, f) {
  if (f === 'draft') return e.status !== 'ready';
  if (f === 'ready') return e.status === 'ready' && !e.posted;
  if (f === 'posted') return e.posted;
  return true;
}
function Episodes({ eps, busy, onCands, onChange }) {
  const [filter, setFilter] = useState('all'), [q, setQ] = useState(''), [sort, setSort] = useState('date');
  const all = eps || [];
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const l = all.filter((e) => match(e, filter) && (!s || `${e.title} ${e.slug} ${e.premise}`.toLowerCase().includes(s)));
    if (sort === 'length') l.sort((a, b) => (b.duration || 0) - (a.duration || 0));
    else if (sort === 'qa') l.sort((a, b) => (QA_RANK[a.qa] ?? 9) - (QA_RANK[b.qa] ?? 9) || b.updated - a.updated);
    else l.sort((a, b) => b.updated - a.updated);
    return l;
  }, [all, filter, q, sort]);
  return (
    <section>
      <div className="section-head toolbar">
        <h2>Episodes</h2>
        <div className="seg">{FILTERS.map(([k, l]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}<span className="n">{all.filter((e) => match(e, k)).length}</span></button>)}</div>
        <span className="grow" />
        <input className="search" placeholder="Search episodes…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={sort} onChange={(e) => setSort(e.target.value)} title="Sort">{SORTS.map(([k, l]) => <option key={k} value={k}>Sort: {l}</option>)}</select>
      </div>
      <div className="tiles">
        {list.map((e) => <Tile key={e.slug} e={e} busy={busy.has(e.slug)} onCands={onCands} onChange={onChange} />)}
        {eps && !list.length && <div className="empty card">{all.length ? 'No episode matches this filter.' : 'Nothing here yet: generate your first draft with Autopilot.'}</div>}
      </div>
    </section>
  );
}

function Tile({ e, busy, onCands, onChange }) {
  const [ask, setAsk] = useState(null), [err, setErr] = useState(null), [copied, setCopied] = useState(false), [hover, setHover] = useState(false);
  const vid = useRef(null);
  const [label, tone] = STATUS[e.status] || ['?', 'info'];
  const run = async (from, to, paid) => { setErr(null); try { await api.post(`/api/episodes/${e.slug}/produce`, { from, to, paid }); setAsk(null); } catch (x) { setErr(x.message); } };
  const mp4 = e.video && !/-draft\.mp4$/.test(e.video) ? e.video : null;
  const copy = async () => { try { await navigator.clipboard.writeText(e.caption); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch (x) { setErr('copy failed: the browser blocked the clipboard'); } };
  const pub = async (platform) => { setErr(null); try { await api.put(`/api/episodes/${e.slug}/publish`, { platform, on: !e.publish[platform] }); onChange(); } catch (x) { setErr(x.message); } };
  const enter = () => { setHover(true); requestAnimationFrame(() => { const v = vid.current; if (v) { v.currentTime = 1.5; v.play().catch(() => {}); } }); };
  const leave = () => { setHover(false); const v = vid.current; if (v) v.pause(); };
  return (
    <article className={`tile st-${e.status}`}>
      <a className={`thumb ${hover && e.video ? 'playing' : ''}`} href={`#/ep/${e.slug}`} style={e.thumb ? { backgroundImage: `url(${e.thumb})` } : null} onMouseEnter={enter} onMouseLeave={leave}>
        {!e.thumb && <span>{e.title}</span>}
        {e.video && hover && <video ref={vid} src={e.video} muted loop playsInline />}
      </a>
      <div className="tile-foot">
        <span className={`badge ${tone}`}>{label}</span>
        {e.qa && <span className={`badge ${QA[e.qa][1]}`}>{QA[e.qa][0]}</span>}
        {busy && <span className="badge info">● queued</span>}
        <span className="grow" />
        {e.caption && <button className={`copybtn ${copied ? 'done' : ''}`} onClick={copy} title="Copy Post: caption and hashtags from post.txt">{copied ? '✓ Copied' : '⧉ Copy Post'}</button>}
      </div>
      <div className="tile-body">
        <a href={`#/ep/${e.slug}`} className="tile-title">{e.title}</a>
        <div className="facts strong">
          <span title="length"><i>⏱</i>{mmss(e.duration)}</span>
          <span title="loudness"><i>♪</i>{e.lufs != null ? `${e.lufs} LUFS` : '–'}</span>
          <span title="spoken words"><i>✎</i>{e.words || 0} words</span>
        </div>
        {e.status === 'ready' && (
          <div className="pubrow">
            <span className="muted small">Posted on</span>
            {[['tiktok', 'TikTok'], ['shorts', 'Shorts']].map(([k, l]) => (
              <button key={k} className={`ptoggle ${e.publish[k] ? 'on' : ''}`} onClick={() => pub(k)} title={e.publish[k] ? `posted ${new Date(e.publish[k]).toLocaleDateString('en-GB')}: click to undo` : `mark as posted on ${l}`}>{l} {e.publish[k] ? '✓' : '+'}</button>
            ))}
            <span className="grow" /><span className="muted small">{ago(e.updated)}</span>
          </div>
        )}
        {err && <div className="err small">{err}</div>}
        <div className="actions">
          <a className="btn ghost small" href={`#/ep/${e.slug}`}>Open</a>
          {e.candidates && !e.voiced && <button className="btn ghost small" onClick={() => onCands(e.slug)}>Candidates</button>}
          {e.status !== 'ready' && !mp4 && <button className="btn paid small" disabled={busy || e.status === 'blocked'} onClick={() => setAsk('voice')} title="voice → plan → render → QA → shotsheet → post">Finish from voice</button>}
          <button className="btn free small" disabled={busy || !e.voiced} onClick={() => run('score', 'post', false)} title="score → sound → render → QA → shotsheet → post: zero paid calls">Free rerender</button>
          {mp4 && <a className="btn ghost small" href={mp4} download>Download MP4</a>}
        </div>
      </div>
      {ask && (
        <Modal title="Finish from voice (PAID)" tone="paid" onClose={() => setAsk(null)}
          actions={<><button className="ghost" onClick={() => setAsk(null)}>Cancel</button><button className="btn paid" onClick={() => run('voice', 'post', true)}>Yes, run (PAID)</button></>}>
          <p><b>{e.title}</b>: voice → plan → score → sound → render → QA → shotsheet → post.</p>
          <p className="small">{e.voiced ? 'A take already exists: it is reused (no ElevenLabs cost) and the plan is not redone.' : `ElevenLabs reads ~${e.words} words (TTS + STT), and Claude plans the shots once.`}</p>
          <p className="muted small">The gate checks the script again before the voice. If it fails, blocked.json is written and nothing is spent.</p>
        </Modal>
      )}
    </article>
  );
}

// the scored ideas of a draft: edit the hook and twist (free), pick one (free), or ask for 5 more (PAID, confirmed)
export function Candidates({ slug, onClose, onChange, busy: jobBusy, inline }) {
  const [list, reloadList] = useData(`/api/episodes/${slug}/candidates`, [slug]);
  const [err, setErr] = useState(null), [busy, setBusy] = useState(false), [edit, setEdit] = useState(null), [more, setMore] = useState(false);
  const act = async (fn) => { setBusy(true); setErr(null); try { await fn(); reloadList(); if (onChange) onChange(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  const pick = (i) => act(() => api.post(`/api/episodes/${slug}/candidates/${i}/select`));
  const save = () => act(async () => { await api.put(`/api/episodes/${slug}/candidates/${edit.i}`, { hook: edit.hook, twist: edit.twist }); setEdit(null); });
  const regen = () => act(async () => { await api.post(`/api/episodes/${slug}/candidates/more`, { confirm: true }); setMore(false); });
  const body = (
    <>
      {err && <div className="err small">{err}</div>}
      <div className="cands">
        {(list && list.candidates || []).map((c, i) => {
          const sc = c.scores || {}, total = c.total ?? ['hook', 'fit', 'escalation', 'loop'].reduce((a, k) => a + (+sc[k] || 0), 0);
          const ed = edit && edit.i === i;
          return (
            <div key={i} className={`cand ${c.chosen ? 'on' : ''} ${c.valid === false ? 'invalid' : ''}`}>
              <div className="cand-head"><b>{c.title}</b>{c.edited && <span className="badge info">edited</span>}<span className="grow" /><span className="score">{total}<small>/40</small></span></div>
              <p className="small">{c.premise}</p>
              <div className="bars">{['hook', 'fit', 'escalation', 'loop'].map((k) => <div key={k} className="bar"><span>{k}</span><i><b style={{ width: `${(+sc[k] || 0) * 10}%` }} /></i><em>{sc[k] ?? '–'}</em></div>)}</div>
              {ed ? (
                <div className="cand-edit">
                  <label className="small">Hook<input value={edit.hook} onChange={(e) => setEdit({ ...edit, hook: e.target.value })} /></label>
                  <label className="small">Twist<textarea rows={2} value={edit.twist} onChange={(e) => setEdit({ ...edit, twist: e.target.value })} /></label>
                  <div className="row"><button className="btn free small" disabled={busy || !edit.hook.trim() || !edit.twist.trim()} onClick={save}>Save{c.chosen ? ' to idea.json' : ''}</button><button className="ghost small" onClick={() => setEdit(null)}>Cancel</button></div>
                </div>
              ) : (
                <>
                  {c.hook && <div className="small"><span className="muted">Hook:</span> “{c.hook}”</div>}
                  {c.twist && <div className="small"><span className="muted">Twist:</span> {c.twist}</div>}
                  {c.valid === false && c.rejected_reason && <div className="muted small">Rejected: {c.rejected_reason}</div>}
                  <div className="row">
                    {c.chosen ? <span className="badge ok">chosen</span> : <button className="btn free small" disabled={busy || jobBusy} onClick={() => pick(i)}>Pick</button>}
                    <button className="ghost small" disabled={busy || jobBusy} onClick={() => setEdit({ i, hook: c.hook || '', twist: c.twist || '' })}>✎ Edit hook & twist</button>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
      <Blocked slug={slug} />
      <div className="row between">
        <p className="muted small">Pick replaces idea.json and drops the old script. Edits and picks are free; only “Regenerate” calls Claude.</p>
        <button className="sbtn claude compact" disabled={busy || jobBusy} onClick={() => setMore(true)}><span className="sbtn-main"><b>Regenerate 5 more</b></span><span className="cost-tag claude">PAID · Claude</span></button>
      </div>
      {more && (
        <Modal title="5 more candidates: confirm the Claude call" tone="paid" onClose={() => setMore(false)}
          actions={<><button className="ghost" onClick={() => setMore(false)}>Cancel</button><button className="btn paid" disabled={busy} onClick={regen}>Yes, ask Claude (PAID)</button></>}>
          <div className="estimate"><div><span className="muted small">Claude</span><b>1–2 calls</b></div><div><span className="muted small">ElevenLabs</span><b>none</b></div></div>
          <p className="small">Claude proposes 5 new ideas for <b>{slug}</b>, judged against the series (no repeats). The current pick and idea.json stay as they are.</p>
        </Modal>
      )}
    </>
  );
  if (inline) return <div className="cands-inline">{body}</div>;
  return <Modal title={`Episode candidates${list ? ` · ${list.candidates.length}` : ''}`} onClose={onClose} wide>{body}</Modal>;
}

function IdeasBox() {
  const [ideas, reload] = useData('/api/ideas');
  useEvents((t) => { if (t === 'ideas') reload(); });
  return <Ideas ideas={ideas} busy={false} />;
}
