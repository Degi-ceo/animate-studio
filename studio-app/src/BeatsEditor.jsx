import { useEffect, useRef, useState } from 'react';
import { Dot, Icon } from './ui.jsx';

// The script, beat by beat: a calm list (number, the spoken line, a scene · length hint, a red dot on a gate error)
// and an inspector for the selected beat (its line, Scene / Cam / Mood / Action, everything else folded under
// More controls). Validation comes live from the same gate the pipeline uses (lib/gate.js).
export const TAGS = ['excited', 'whispers', 'sighs', 'laughs', 'sarcastic', 'nervous', 'shouts', 'curious', 'deadpan', 'sad'];
const shotsOf = (b) => b.shots || (b.shot ? [b.shot] : []);
const splitTags = (say) => { const tags = []; let rest = String(say || ''); let m; while ((m = /^\s*\[([^\]]+)\]\s*/.exec(rest))) { tags.push(m[1]); rest = rest.slice(m[0].length); } return { tags, text: rest }; };
const joinTags = (tags, text) => tags.map((t) => `[${t}] `).join('') + text;
const MORE_SHOT = ['motion', 'camMove', 'prop', 'in', 'time', 'fx'];
const clean = (msg) => msg.replace(/^beats\[\d+\][.\w[\]]*:?\s*/, '');

// "beats[3].shot.mood: ..." → { beat: 3, shot: 0, field: 'mood' }
export function where(msg) {
  const m = /beats\[(\d+)\](?:\.shots?(?:\[(\d+)\])?)?(?:\.(\w+))?/.exec(msg);
  return m ? { beat: +m[1], shot: m[2] ? +m[2] : 0, field: m[3] || null } : null;
}

export function issuesByBeat(check) {
  const errs = (check && check.errors) || [], by = {};
  for (const e of errs) { const w = where(e.msg); const k = w ? w.beat : e.beat; if (k != null) (by[k] = by[k] || []).push({ ...e, at: w }); }
  return { all: errs, by, general: errs.filter((e) => e.beat == null && !where(e.msg)) };
}

export default function BeatsEditor({ draft, edit, cat, check, activeBeat, onBeat, spans }) {
  const { all, by, general } = issuesByBeat(check);
  const refs = useRef({});
  useEffect(() => { const el = refs.current[activeBeat]; if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [activeBeat]);
  const i = Math.max(0, Math.min(activeBeat, draft.beats.length - 1));

  return (
    <>
      <GateLine check={check} all={all} general={general} onBeat={onBeat} />
      <div className="beats">
        <ol className="blist">
          {draft.beats.map((b, k) => {
            const sp = spans && spans[k], s0 = shotsOf(b)[0] || {}, n = shotsOf(b).length;
            return (
              <li key={k} ref={(el) => { refs.current[k] = el; }} className={`brow ${k === i ? 'on' : ''}`} onClick={() => onBeat(k)}>
                <span className="n">{k + 1}</span>
                <span className="say">{splitTags(b.say).text || <span className="faint">(silent)</span>}</span>
                <span className="tagl">
                  {by[k] && <Dot tone="bad" title={`${by[k].length} issue${by[k].length > 1 ? 's' : ''}`} />}
                  {[s0.scene, n > 1 ? `${n} shots` : null, sp ? `${(sp.end - sp.at).toFixed(1)}s` : null].filter(Boolean).join(' · ')}
                </span>
              </li>
            );
          })}
        </ol>
        {draft.beats[i] && <Inspector key={i} i={i} b={draft.beats[i]} edit={edit} C={cat || {}} issues={by[i] || []} sp={spans && spans[i]} />}
      </div>
    </>
  );
}

// one quiet line: passes, or "n issues" that expands; a beat error selects its beat
function GateLine({ check, all, general, onBeat }) {
  const [open, setOpen] = useState(false);
  if (!check) return <div className="gate"><button disabled><Dot />Checking against the gate…</button></div>;
  if (check.ok) return <div className="gate"><button style={{ cursor: 'default' }}><Dot tone="ok" />Gate passes<span className="faint">· schema, rules, word window</span></button></div>;
  return (
    <div className="gate">
      <button onClick={() => setOpen(!open)} aria-expanded={open}><Dot tone="bad" /><b>{all.length} issue{all.length > 1 ? 's' : ''} from the gate</b><span className="faint">· fix before a voice take</span><span className="grow" /><Icon name={open ? 'ChevronDown' : 'ChevronRight'} className="faint" /></button>
      {open && (
        <ul>
          {general.map((e, k) => <li key={`g${k}`}><span style={{ minWidth: 52, color: 'var(--text)' }}>Script</span>{e.msg}</li>)}
          {all.filter((e) => !general.includes(e)).map((e, k) => { const w = where(e.msg); const b = w ? w.beat : e.beat; return <li key={k}><button onClick={() => onBeat(b)}>Beat {b + 1}</button>{clean(e.msg)}</li>; })}
        </ul>
      )}
    </div>
  );
}

function Inspector({ i, b, edit, C, issues, sp }) {
  const shots = shotsOf(b), [j, setJ] = useState(0), s = shots[Math.min(j, shots.length - 1)] || {};
  const { tags, text } = splitTags(b.say);
  const bad = (f) => issues.some((e) => e.at && e.at.field === f && (e.at.shot || 0) === j);
  const moreBad = issues.some((e) => e.at && (MORE_SHOT.includes(e.at.field) || ['music', 'sfx', 'pause'].includes(e.at.field)));
  const count = MORE_SHOT.filter((k) => (Array.isArray(s[k]) ? s[k].length : s[k])).length + (b.music ? 1 : 0) + ((b.sfx || []).length ? 1 : 0) + (tags.length ? 1 : 0) + (b.pause ? 1 : 0);
  const [more, setMore] = useState(false);
  const setSay = (tg, tx) => edit((d) => { d.beats[i].say = joinTags(tg, tx); }, 'say');
  const set = (k) => (v) => edit((d) => { const sh = d.beats[i].shots ? d.beats[i].shots[j] : d.beats[i].shot; if (v === undefined || (Array.isArray(v) && !v.length)) delete sh[k]; else sh[k] = v; }, k);
  const field = (l, k, list, empty = '–') => <label className={`f ${bad(k) ? 'bad' : ''}`}><span>{l}</span><Sel value={s[k]} list={list} empty={empty} onChange={set(k)} /></label>;

  return (
    <aside className="inspector">
      <div className="ins-head">
        <div className="grow">
          <span className="label">Beat {i + 1}{shots.length > 1 ? ` · Shot ${j + 1}/${shots.length}` : ''}</span>
          <h3 className="ellipsis">{s.scene || 'No scene'}{s.action ? <span className="muted"> · {s.action}</span> : null}</h3>
        </div>
        <span className="ins-time num">{sp ? `${sp.at.toFixed(1)}–${sp.end.toFixed(1)}s` : 'not timed'}</span>
      </div>
      <textarea rows={4} value={text} onChange={(e) => setSay(tags, e.target.value)} className={issues.some((e) => e.at && e.at.field === 'say') ? 'bad' : ''} aria-label="Spoken line" />
      {tags.length > 0 && <div className="ftags">{tags.map((t, k) => <button key={k} className="ftag" title="Remove the emotion tag" onClick={() => setSay(tags.filter((_, x) => x !== k), text)}>[{t}]<Icon name="X" size={12} /></button>)}</div>}
      {issues.length > 0 && <ul className="ins-errs">{issues.map((e, k) => <li key={k}><Dot tone="bad" />{clean(e.msg)}</li>)}</ul>}

      <div className="ins-sec">
        {shots.length > 1 && (
          <div className="seg" style={{ marginBottom: 12 }}>
            {shots.map((x, k) => <button key={k} className={k === j ? 'on' : ''} onClick={() => setJ(k)} title={k ? `cut on “${x.at}”` : 'first shot'}>{k ? `Shot ${k + 1} · “${String(x.at).slice(0, 12)}”` : 'Shot 1'}</button>)}
          </div>
        )}
        <div className="fgrid">
          {field('Scene', 'scene', C.scenes, null)}
          {field('Cam', 'cam', C.cams)}
          {field('Mood', 'mood', C.moods)}
          {field('Action', 'action', C.actions)}
        </div>
      </div>

      <button className="more-toggle" onClick={() => setMore(!more)} aria-expanded={more}>
        <Icon name={more ? 'ChevronDown' : 'ChevronRight'} />More controls{count > 0 && <span className={`n num ${moreBad ? 'bad' : ''}`}>{count}</span>}{moreBad && <span className="err">has an issue</span>}
      </button>
      {more && (
        <div className="fgrid">
          {field('Motion', 'motion', C.motions)}
          {field('Move', 'camMove', C.camMoves)}
          {field('Prop', 'prop', C.props)}
          {field('In', 'in', C.transitions)}
          {field('Time', 'time', C.times)}
          <label className={`f ${bad('music') ? 'bad' : ''}`}><span>Music</span><Sel value={b.music} list={C.music} empty="(keep)" onChange={(v) => edit((d) => { if (v) d.beats[i].music = v; else delete d.beats[i].music; }, 'music')} /></label>
          <div className={`f wide ${bad('fx') ? 'bad' : ''}`}><span>FX</span>
            <div className="chips">
              {(s.fx || []).map((x, k) => <button key={k} className="chip" title="Remove" onClick={() => set('fx')((s.fx || []).filter((_, z) => z !== k))}>{x}<Icon name="X" size={12} /></button>)}
              <Sel value="" list={(C.fx || []).filter((x) => !(s.fx || []).includes(x))} empty="+ fx" onChange={(v) => v && set('fx')([...(s.fx || []), v])} />
            </div>
          </div>
          <div className="f wide"><span>SFX</span>
            <div className="chips">
              {(b.sfx || []).map((x, k) => <button key={k} className="chip" title="Remove" onClick={() => edit((d) => { d.beats[i].sfx.splice(k, 1); if (!d.beats[i].sfx.length) delete d.beats[i].sfx; }, 'sfx')}>{x}<Icon name="X" size={12} /></button>)}
              <Sel value="" list={C.sfx} empty="+ sfx" onChange={(v) => v && edit((d) => { d.beats[i].sfx = [...(d.beats[i].sfx || []), v]; }, 'sfx')} />
            </div>
          </div>
          <label className="f"><span>Emotion tag</span><Sel value="" list={TAGS.filter((t) => !tags.includes(t))} empty="+ add" onChange={(v) => v && setSay([...tags, v], text)} /></label>
          <div className="f"><span>Pause</span><label className="check" style={{ height: 38 }}><input type="checkbox" checked={!!b.pause} onChange={(e) => edit((d) => { if (e.target.checked) d.beats[i].pause = true; else delete d.beats[i].pause; }, 'pause')} />after this beat</label></div>
        </div>
      )}
    </aside>
  );
}

function Sel({ value, list, onChange, empty }) {
  return (
    <select value={value || ''} onChange={(e) => onChange(e.target.value || undefined)}>
      {empty && <option value="">{empty}</option>}
      {!empty && !value && <option value="" disabled>choose…</option>}
      {(list || []).map((x) => <option key={x} value={x}>{x}</option>)}
      {value && !(list || []).includes(value) && <option value={value}>{value} (not in catalogue)</option>}
    </select>
  );
}
