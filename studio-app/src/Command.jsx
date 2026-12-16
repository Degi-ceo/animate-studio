// Command Center: one 56 px bar (filters, search, sort, studio status, + New Episode) and the episode grid from
// the top. Autopilot and the manual idea live in the New Episode drawer; keys, quota and the length target in
// Settings. Paid actions always pass a cost confirmation first.
import { useMemo, useRef, useState } from 'react';
import { api, useData, useEvents, mmss, ACTIVE, openSettings } from './api.js';
import Modal from './Modal.jsx';
import { Blocked } from './Jobs.jsx';
import { NewEpisode, Ideas } from './Home.jsx';
import { Dot, PaidTag, Tabs, Seg, Menu, MenuItem, MenuSep, Icon } from './ui.jsx';

export const STATUS = { draft: ['Draft', 'muted'], blocked: ['Blocked', 'bad'], working: ['In production', 'warn'], ready: ['Ready', 'ok'] };
export const QA = { pass: ['QA pass', 'ok'], warn: ['QA warn', 'warn'], fail: ['QA fail', 'bad'] };
export const CHARS_PER_EPISODE = 1350; // the voice estimate in pipeline/lib/costs.js
const short = (s, n = 32) => (s.length > n ? `${s.slice(0, n)}…` : s);
const kChars = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));

const FILTERS = [['all', 'All'], ['draft', 'Draft'], ['ready', 'Ready'], ['posted', 'Posted']];
const SORTS = [['date', 'Newest'], ['length', 'Length'], ['qa', 'QA']];
const QA_RANK = { pass: 0, warn: 1, fail: 2 };
function match(e, f) {
  if (f === 'draft') return e.status !== 'ready';
  if (f === 'ready') return e.status === 'ready' && !e.posted;
  if (f === 'posted') return e.posted;
  return true;
}

export default function Command({ jobs }) {
  const [eps, reload] = useData('/api/episodes');
  const [health, reloadHealth] = useData('/api/health');
  useEvents((t) => { if (t === 'episode' || t === 'episodes' || t === 'job') { reload(); if (t !== 'job') reloadHealth(); } });
  const busy = new Set(jobs.filter(ACTIVE).map((j) => j.slug).filter(Boolean));
  const [cands, setCands] = useState(null), [nw, setNw] = useState(false);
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
  const pending = health ? health.pending : [];

  return (
    <main className="command">
      <header className="topbar">
        <h1>Episodes</h1>
        <Tabs items={FILTERS.map(([k, l]) => [k, l, all.filter((e) => match(e, k)).length])} value={filter} onChange={setFilter} />
        <span className="grow" />
        <label className="search"><Icon name="Search" /><input type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select value={sort} onChange={(e) => setSort(e.target.value)} title="Sort">{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <StatusButton h={health} />
        <button className="btn primary" onClick={() => setNw(true)}><Icon name="Plus" />New Episode</button>
      </header>

      {pending.length > 0 && (
        <div className="pending">
          <Dot tone="warn" />
          <span className="ellipsis">{pending.length === 1 ? <><b>{pending[0].title}</b> is waiting for a candidate pick</> : <><b>{pending.length} drafts</b> are waiting for a candidate pick</>}</span>
          {pending.slice(0, 3).map((p) => <button key={p.slug} className="btn small quiet" onClick={() => setCands(p.slug)}>Review{pending.length > 1 ? ` “${short(p.title, 20)}”` : ''}</button>)}
        </div>
      )}

      <div className="page">
        <div className="tiles">
          {list.map((e) => <Tile key={e.slug} e={e} busy={busy.has(e.slug)} onCands={setCands} onChange={reload} />)}
        </div>
        {eps && !list.length && <div className="empty">{all.length ? 'No episode matches this filter.' : 'No episodes yet. Start with + New Episode.'}</div>}
      </div>

      {nw && <NewEpisodeDrawer onClose={() => setNw(false)} health={health} running={jobs.some((j) => j.kind === 'autopilot' && ACTIVE(j))} ideasBusy={jobs.some((j) => j.kind === 'ideas' && ACTIVE(j))} />}
      {cands && <Candidates slug={cands} onClose={() => setCands(null)} onChange={() => { reload(); reloadHealth(); }} busy={busy.has(cands)} />}
    </main>
  );
}

// keys + quota in one quiet button; the details are in Settings
function StatusButton({ h }) {
  if (!h) return <button className="status-btn" onClick={openSettings}><Dot />Status</button>;
  const both = h.keys.anthropic && h.keys.elevenlabs, none = !h.keys.anthropic && !h.keys.elevenlabs;
  const q = h.quota;
  const text = !h.keys.elevenlabs ? 'no ElevenLabs key' : q.available ? `${kChars(q.left)} chars` : 'quota n/a';
  const title = `Claude: ${h.keys.anthropic ? 'key set' : 'no key'} · ElevenLabs: ${h.keys.elevenlabs ? 'key set' : 'no key'}${q.available ? ` · ${q.left.toLocaleString('en')} characters left (≈ ${Math.floor(q.left / CHARS_PER_EPISODE)} episodes)` : ''} · open Settings`;
  return <button className="status-btn" onClick={openSettings} title={title}><Dot tone={both ? 'ok' : none ? 'bad' : 'warn'} /><span className="num">{text}</span><Icon name="Settings" className="faint" /></button>;
}

// + New Episode: Autopilot (auto idea or a topic, 1–3 episodes, draft or full, cost confirmation) or a manual idea
function NewEpisodeDrawer({ onClose, health, running, ideasBusy }) {
  const [tab, setTab] = useState('auto');
  const [topic, setTopic] = useState(''), [auto, setAuto] = useState(true), [count, setCount] = useState(1);
  const [ask, setAsk] = useState(null), [err, setErr] = useState(null), [sending, setSending] = useState(false);
  const [ideas, reloadIdeas] = useData('/api/ideas');
  useEvents((t) => { if (t === 'ideas') reloadIdeas(); });
  const open = async (mode) => { setErr(null); try { setAsk(await api.get(`/api/autopilot/plan?mode=${mode}&count=${count}`)); } catch (e) { setErr(e.message); } };
  const start = async () => {
    setSending(true);
    try { await api.post('/api/autopilot', { mode: ask.mode, count, topic: auto ? '' : topic.trim(), confirm: true }); setAsk(null); onClose(); } catch (e) { setErr(e.message); } finally { setSending(false); }
  };
  const off = running || (!auto && !topic.trim());
  const h = health;
  return (
    <Modal title="New episode" drawer onClose={onClose}
      actions={<div className="drawer-foot grow"><span className="faint small">Paid runs always show their cost first.</span><button className="btn small quiet" onClick={openSettings}><Icon name="Settings" />Settings</button></div>}>
      <Tabs className="under" items={[['auto', 'Autopilot'], ['manual', 'Manual idea']]} value={tab} onChange={setTab} />
      <div style={{ height: 20 }} />
      {tab === 'auto' ? (
        <>
          <div className="field">
            <span className="label">Idea</span>
            <Seg items={[['auto', 'Auto-idea'], ['topic', 'Custom topic']]} value={auto ? 'auto' : 'topic'} onChange={(v) => setAuto(v === 'auto')} label="Idea source" />
            {!auto && <input autoFocus placeholder="e.g. working from home, first day at the gym" value={topic} onChange={(e) => setTopic(e.target.value)} />}
            {auto && <span className="muted small">Claude picks a topic the series hasn’t used.</span>}
          </div>
          <div className="field">
            <span className="label">Episodes</span>
            <Seg items={[1, 2, 3].map((n) => [n, String(n)])} value={count} onChange={setCount} label="Episodes" />
          </div>
          <div className="choice">
            <ChoiceCard icon="PenLine" title="Generate draft" off={off} onClick={() => open('draft')} cta="Generate draft"
              lines={['Idea, script and the gate check', 'Claude only · no voice, no ElevenLabs']} />
            <ChoiceCard icon="Clapperboard" title="Full episode" off={off} onClick={() => open('auto')} cta="Make full episode" strong
              lines={['Draft, voice, render, QA and post pack', 'Claude + ElevenLabs · ~1 voice take']} />
          </div>
          {h && (
            <div className="studio-facts">
              <span className="label">Studio</span>
              <div className="kv-card">
                <span>Length target</span><b className="num">{h.target.id === '61' ? '61 s+' : '~50 s'} · {h.target.words.min}–{h.target.words.max} w</b>
                <span>ElevenLabs</span><b className="num">{h.quota.available ? `${h.quota.left.toLocaleString('en')} chars ≈ ${Math.floor(h.quota.left / CHARS_PER_EPISODE)} ep.` : h.keys.elevenlabs ? 'quota n/a' : 'no key'}</b>
                <span>Claude</span><b>{h.keys.anthropic ? 'key set' : 'no key'}</b>
                <span>Missing assets</span><b><a href="#/assets" onClick={onClose}>{h.missing.count} props</a></b>
              </div>
            </div>
          )}
          {running && <p className="muted small" style={{ marginTop: 12 }}>Autopilot is running. See the queue.</p>}
          {err && <p className="err" style={{ marginTop: 12 }}>{err}</p>}
        </>
      ) : (
        <>
          <NewEpisode onMade={(d) => { onClose(); location.hash = `#/ep/${d.slug}`; }} />
          <div style={{ height: 12 }} />
          <Ideas ideas={ideas} busy={ideasBusy} />
        </>
      )}
      {ask && (
        <Modal title={ask.mode === 'auto' ? 'Full episode · confirm costs' : 'Draft · confirm Claude calls'} onClose={() => setAsk(null)}
          actions={<><button onClick={() => setAsk(null)}>Cancel</button><button className="primary" disabled={sending} onClick={start}>{ask.mode === 'auto' ? 'Run full episode' : 'Generate draft'} <PaidTag /></button></>}>
          <CostPlan plan={ask} what={`${count} × ${ask.mode === 'auto' ? 'full episode' : 'draft'}`} topic={auto || !topic.trim() ? 'Auto-idea' : topic.trim()} />
          <p className="note">The gate before the voice is hard: a script that fails it stops with blocked.json and spends no ElevenLabs credits.</p>
        </Modal>
      )}
    </Modal>
  );
}

function ChoiceCard({ icon, title, lines, cta, off, onClick, strong }) {
  return (
    <div className={`choice-card ${off ? 'off' : ''}`} role="button" tabIndex={off ? -1 : 0} onClick={off ? undefined : onClick} onKeyDown={(e) => !off && e.key === 'Enter' && onClick()}>
      <div className="cc-head"><span className="cc-ico"><Icon name={icon} size={18} /></span><b className="grow">{title}</b><PaidTag /></div>
      {lines.map((l, i) => <p key={i} className={i ? 'faint small' : 'muted small'}>{l}</p>)}
      <button className={`btn ${strong ? 'primary' : ''}`} disabled={off} onClick={(e) => { e.stopPropagation(); onClick(); }}>{cta}<Icon name="ChevronRight" /></button>
    </div>
  );
}

export function CostPlan({ plan, what, topic }) {
  return (
    <>
      <p>{what}{topic ? <span className="muted"> · {topic}</span> : null}</p>
      <div className="facts">
        <div><span className="label">Claude</span><b>{plan.estimate.claude.calls.min}–{plan.estimate.claude.calls.max} calls</b></div>
        <div><span className="label">ElevenLabs</span><b>{plan.estimate.elevenlabs.ttsChars ? `≤ ${plan.estimate.elevenlabs.ttsChars} chars + ≤ ${plan.estimate.elevenlabs.sttSeconds} s STT` : 'none'}</b></div>
      </div>
      <ol className="steps">{plan.steps.map((s) => <li key={s.id}><b>{s.id}</b><span>{s.what}</span>{s.paid && <PaidTag />}</li>)}</ol>
    </>
  );
}

function Tile({ e, busy, onCands, onChange }) {
  const [ask, setAsk] = useState(null), [err, setErr] = useState(null), [copied, setCopied] = useState(false), [hover, setHover] = useState(false);
  const vid = useRef(null);
  const [label, tone] = e.posted ? ['Posted', 'ok'] : STATUS[e.status] || ['?', 'muted'];
  const qa = e.qa && QA[e.qa];
  const dotTone = busy ? 'live' : qa && qa[1] !== 'ok' ? qa[1] : tone;
  const run = async (from, to, paid) => { setErr(null); try { await api.post(`/api/episodes/${e.slug}/produce`, { from, to, paid }); setAsk(null); } catch (x) { setErr(x.message); } };
  const mp4 = e.video && !/-draft\.mp4$/.test(e.video) ? e.video : null;
  const copy = async () => { try { await navigator.clipboard.writeText(e.caption); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch (x) { setErr('Copy failed: the browser blocked the clipboard'); } };
  const pub = async (platform) => { setErr(null); try { await api.put(`/api/episodes/${e.slug}/publish`, { platform, on: !e.publish[platform] }); onChange(); } catch (x) { setErr(x.message); } };
  const enter = () => { setHover(true); requestAnimationFrame(() => { const v = vid.current; if (v) { v.currentTime = 1.5; v.play().catch(() => {}); } }); };
  const leave = () => { setHover(false); const v = vid.current; if (v) v.pause(); };
  const finish = e.status !== 'ready' && !mp4;
  const draftKind = e.candidates && !e.voiced ? 'cands' : 'draft';
  const badge = (busy || e.status !== 'ready' || e.posted || (qa && qa[1] !== 'ok')) && <span className={`tm-status ${busy ? 'live' : e.posted ? 'ok' : qa && e.status === 'ready' ? qa[1] : ''}`}><Dot tone={dotTone} />{busy ? 'Working' : e.posted ? 'Posted' : e.status !== 'ready' ? label : qa[0]}</span>;
  return (
    <article className="tile">
      {e.thumb ? (
        <a className="thumb" href={`#/ep/${e.slug}`} style={{ backgroundImage: `url(${e.thumb})` }} onMouseEnter={enter} onMouseLeave={leave}>
          {e.video && hover && <video ref={vid} src={e.video} muted loop playsInline />}
          {badge}
          {e.duration != null && <span className="len num">{mmss(e.duration)}</span>}
        </a>
      ) : (
        <div className="thumb empty-thumb">
          {badge}
          <span className="et-ico"><Icon name={draftKind === 'cands' ? 'Sparkles' : 'FileText'} size={22} /></span>
          <span className="et-t">{draftKind === 'cands' ? 'Candidates ready' : e.words ? `${e.words} words · no render yet` : 'No script yet'}</span>
          {draftKind === 'cands'
            ? <button className="btn small primary" onClick={() => onCands(e.slug)}><Icon name="Sparkles" />Review candidates</button>
            : <a className="btn small" href={`#/ep/${e.slug}`}><Icon name="FileText" />Open draft</a>}
        </div>
      )}
      <a href={`#/ep/${e.slug}`} className="tile-title">{e.title}</a>
      <div className="tile-meta" title={`${busy ? 'Working: a job is queued or running' : label}${qa ? ` · ${qa[0]}` : ''}`}>
        <Dot tone={dotTone} />
        {e.duration != null || e.words
          ? <span className="ellipsis num">{mmss(e.duration)} · {e.lufs != null ? `${e.lufs} LUFS` : '– LUFS'} · {e.words || 0}w</span>
          : <span className="ellipsis">{draftKind === 'cands' ? 'Waiting for a candidate pick' : 'No script yet'}</span>}
      </div>
      <div className="tile-bar">
        <a className="btn small" href={`#/ep/${e.slug}`}>Open</a>
        <button className="btn small icon" disabled={!e.caption} onClick={copy} title={e.caption ? 'Copy post: caption and hashtags from post.txt' : 'No post.txt yet'}><Icon name={copied ? 'Check' : 'Copy'} /></button>
        <span className="grow" />
        {e.status === 'ready' && [['tiktok', 'TikTok'], ['shorts', 'Shorts']].map(([k, l]) => (
          <button key={k} className={`ptoggle ${e.publish[k] ? 'on' : ''}`} onClick={() => pub(k)} title={e.publish[k] ? `Posted ${new Date(e.publish[k]).toLocaleDateString('en-GB')} · click to undo` : `Mark as posted on ${l}`}>{e.publish[k] && <Icon name="Check" size={13} />}{l}</button>
        ))}
        <Menu label={<Icon name="MoreHorizontal" />} className="small icon quiet" title="More actions">
          <MenuItem disabled={busy || !e.voiced} onClick={() => run('score', 'post', false)} title="score → sound → render → QA → shotsheet → post: no paid calls"><Icon name="RefreshCw" />Free rerender</MenuItem>
          <MenuItem href={mp4 || undefined} download disabled={!mp4}><Icon name="Download" />{mp4 ? 'Download MP4' : 'Download MP4 (none yet)'}</MenuItem>
          {e.candidates && !e.voiced && <MenuItem onClick={() => onCands(e.slug)}><Icon name="Sparkles" />Candidates</MenuItem>}
          {finish && <><MenuSep /><MenuItem paid disabled={busy || e.status === 'blocked'} onClick={() => setAsk('voice')} title="voice → plan → render → QA → shotsheet → post"><Icon name="Mic" />Finish from voice</MenuItem></>}
        </Menu>
      </div>
      {err && <div className="err">{err}</div>}
      {ask && (
        <Modal title="Finish from voice" onClose={() => setAsk(null)}
          actions={<><button onClick={() => setAsk(null)}>Cancel</button><button className="primary" onClick={() => run('voice', 'post', true)}>Run <PaidTag /></button></>}>
          <p><b>{e.title}</b>: voice → plan → score → sound → render → QA → shotsheet → post.</p>
          <p className="note">{e.voiced ? 'A take already exists: it is reused (no ElevenLabs cost) and the plan is not redone.' : `ElevenLabs reads ~${e.words} words (TTS + STT), and Claude plans the shots once.`} The gate checks the script again before the voice; if it fails, nothing is spent.</p>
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
      {err && <div className="err">{err}</div>}
      <div className="cands">
        {(list && list.candidates || []).map((c, i) => {
          const sc = c.scores || {}, total = c.total ?? ['hook', 'fit', 'escalation', 'loop'].reduce((a, k) => a + (+sc[k] || 0), 0);
          const ed = edit && edit.i === i;
          return (
            <div key={i} className={`cand ${c.chosen ? 'on' : ''} ${c.valid === false ? 'invalid' : ''}`}>
              <div className="cand-head"><b className="grow">{c.title}</b>{c.chosen && <span className="stat"><Dot tone="ok" />chosen</span>}{c.edited && <span className="stat">edited</span>}<span className="score">{total}<small>/40</small></span></div>
              <p className="muted small">{c.premise}</p>
              <div className="bars">{['hook', 'fit', 'escalation', 'loop'].map((k) => <div key={k} className="bar"><span>{k} <em>{sc[k] ?? '–'}</em></span><i><b style={{ width: `${(+sc[k] || 0) * 10}%` }} /></i></div>)}</div>
              {ed ? (
                <div className="cand-edit">
                  <label className="small">Hook<input value={edit.hook} onChange={(e) => setEdit({ ...edit, hook: e.target.value })} /></label>
                  <label className="small">Twist<textarea rows={2} value={edit.twist} onChange={(e) => setEdit({ ...edit, twist: e.target.value })} /></label>
                  <div className="row"><button className="btn small" disabled={busy || !edit.hook.trim() || !edit.twist.trim()} onClick={save}>Save{c.chosen ? ' to idea.json' : ''}</button><button className="btn small quiet" onClick={() => setEdit(null)}>Cancel</button></div>
                </div>
              ) : (
                <>
                  {c.hook && <div className="small"><span className="faint">Hook</span> “{c.hook}”</div>}
                  {c.twist && <div className="small"><span className="faint">Twist</span> {c.twist}</div>}
                  {c.valid === false && c.rejected_reason && <div className="muted small">Rejected: {c.rejected_reason}</div>}
                  <div className="row">
                    {!c.chosen && <button className="btn small" disabled={busy || jobBusy} onClick={() => pick(i)}>Pick</button>}
                    <button className="btn small quiet" disabled={busy || jobBusy} onClick={() => setEdit({ i, hook: c.hook || '', twist: c.twist || '' })}>Edit hook & twist</button>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
      <Blocked slug={slug} />
      <div className="row" style={{ marginTop: 16 }}>
        <span className="muted small grow" title="Pick replaces idea.json and drops the old script. Edits and picks are free.">Picking replaces idea.json.</span>
        <button className="btn" disabled={busy || jobBusy} onClick={() => setMore(true)}>5 more ideas <PaidTag /></button>
      </div>
      {more && (
        <Modal title="5 more candidates · confirm" onClose={() => setMore(false)}
          actions={<><button onClick={() => setMore(false)}>Cancel</button><button className="primary" disabled={busy} onClick={regen}>Ask Claude <PaidTag /></button></>}>
          <div className="facts"><div><span className="label">Claude</span><b>1–2 calls</b></div><div><span className="label">ElevenLabs</span><b>none</b></div></div>
          <p className="note">Claude proposes 5 new ideas for <b>{slug}</b>, judged against the series. The current pick and idea.json stay as they are.</p>
        </Modal>
      )}
    </>
  );
  if (inline) return body;
  return <Modal title={`Candidates${list ? ` · ${list.candidates.length}` : ''}`} onClose={onClose} wide>{body}</Modal>;
}
