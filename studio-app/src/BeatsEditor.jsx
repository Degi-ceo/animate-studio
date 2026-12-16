import { useEffect, useRef } from 'react';

// The script, beat by beat: the voice line (with ElevenLabs emotion tags), the beat's music and sfx, and every shot's
// dropdowns, all from the catalogue. Validation comes live from the same gate the pipeline uses (lib/gate.js).
export const TAGS = ['excited', 'whispers', 'sighs', 'laughs', 'sarcastic', 'nervous', 'shouts', 'curious', 'deadpan', 'sad'];
const shotsOf = (b) => b.shots || (b.shot ? [b.shot] : []);
const splitTags = (say) => { const tags = []; let rest = String(say || ''); let m; while ((m = /^\s*\[([^\]]+)\]\s*/.exec(rest))) { tags.push(m[1]); rest = rest.slice(m[0].length); } return { tags, text: rest }; };
const joinTags = (tags, text) => tags.map((t) => `[${t}] `).join('') + text;

// "beats[3].shot.mood: ..." → { beat: 3, shot: 0, field: 'mood' }
export function where(msg) {
  const m = /beats\[(\d+)\](?:\.shots?(?:\[(\d+)\])?)?(?:\.(\w+))?/.exec(msg);
  return m ? { beat: +m[1], shot: m[2] ? +m[2] : 0, field: m[3] || null } : null;
}

export function WordsBar({ check, settingsTarget }) {
  const c = check || {}, r = c.range || { min: 180, max: 205 }, w = c.words || 0;
  const hi = Math.max(r.max * 1.15, w + 5), pos = (x) => `${Math.min(100, (100 * x) / hi)}%`;
  const state = !check ? 'idle' : c.inWindow ? 'good' : w < r.min ? 'under' : 'over';
  const minLen = settingsTarget && settingsTarget.minLength;
  return (
    <div className={`words-bar ${state}`}>
      <div className="wb-main">
        <span className="wb-target">{settingsTarget ? settingsTarget.label : '61 s+ target'}</span>
        <b className="wb-count">{w}<small> / {r.min}–{r.max} words</small></b>
        <span className="wb-est">≈ {c.estSeconds != null ? c.estSeconds.toFixed(1) : '–'} s{minLen ? <small> (needs {minLen}+ s)</small> : null}</span>
        <span className="grow" />
        <span className={`badge ${state === 'good' ? 'ok' : state === 'idle' ? 'info' : 'warn'}`}>{state === 'good' ? 'in the window' : state === 'under' ? `add ${r.min - w}` : state === 'over' ? `cut ${w - r.max}` : '…'}</span>
      </div>
      <div className="wb-meter">
        <span className="wb-window" style={{ left: pos(r.min), width: `calc(${pos(r.max)} - ${pos(r.min)})` }} />
        <span className="wb-fill" style={{ width: pos(w) }} />
      </div>
      <div className="wb-foot small muted">Counted live from the draft, before any ElevenLabs credit is spent. ~2.86 spoken words/s after tightening.</div>
    </div>
  );
}

export default function BeatsEditor({ draft, edit, cat, check, activeBeat, onBeat, spans }) {
  const C = cat || {};
  const errs = (check && check.errors) || [];
  const byBeat = {};
  for (const e of errs) { const w = where(e.msg); const k = w ? w.beat : e.beat; if (k != null) (byBeat[k] = byBeat[k] || []).push({ ...e, at: w }); }
  const general = errs.filter((e) => e.beat == null && !where(e.msg));
  const refs = useRef({});
  useEffect(() => { const el = refs.current[activeBeat]; if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [activeBeat]);

  return (
    <div className="beats-editor">
      {general.length > 0 && <div className="be-general">{general.map((e, i) => <div key={i} className="small">⚠ {e.msg}</div>)}</div>}
      {draft.beats.map((b, i) => {
        const on = i === activeBeat, be = byBeat[i] || [], { tags, text } = splitTags(b.say), sp = spans && spans[i];
        const bad = (j, f) => be.some((e) => e.at && e.at.field === f && (e.at.shot || 0) === j);
        const setSay = (tg, tx) => edit((d) => { d.beats[i].say = joinTags(tg, tx); }, 'say');
        return (
          <div key={i} ref={(el) => { refs.current[i] = el; }} className={`beat-card ${on ? 'on' : ''} ${be.length ? 'has-err' : ''}`} onMouseDown={() => !on && onBeat(i)}>
            <div className="bc-head">
              <span className="bc-n">{i + 1}</span>
              {sp ? <span className="mono small muted">{sp.at.toFixed(1)}–{sp.end.toFixed(1)} s</span> : <span className="small muted">not timed yet</span>}
              {tags.map((t, k) => <button key={k} className="tag-chip" title="remove the tag" onClick={(e) => { e.stopPropagation(); setSay(tags.filter((_, x) => x !== k), text); }}>[{t}] ✕</button>)}
              <span className="grow" />
              {be.length > 0 && <span className="badge bad">{be.length} issue{be.length > 1 ? 's' : ''}</span>}
              {b.music && <span className="chip music" title="music changes here">♫ {b.music}</span>}
              {(b.sfx || []).length > 0 && <span className="chip sfx">✦ {(b.sfx || []).length}</span>}
              {b.pause && <span className="chip">pause</span>}
            </div>
            <textarea rows={on ? 2 : 1} value={text} onFocus={() => onBeat(i)} onChange={(e) => setSay(tags, e.target.value)} className={be.some((e) => e.at && e.at.field === 'say') ? 'bad' : ''} />
            {be.length > 0 && <ul className="bc-errs">{be.map((e, k) => <li key={k}>{e.msg.replace(/^beats\[\d+\][.\w[\]]*:?\s*/, '')}</li>)}</ul>}
            {on && (
              <div className="bc-body">
                <div className="bc-line">
                  <label>Emotion tag<Sel value="" list={TAGS.filter((t) => !tags.includes(t))} empty="+ add" onChange={(v) => v && setSay([...tags, v], text)} /></label>
                  <label>Music<Sel value={b.music} list={C.music} empty="(keep)" onChange={(v) => edit((d) => { if (v) d.beats[i].music = v; else delete d.beats[i].music; }, 'music')} /></label>
                  <label className="sfx-pick">SFX
                    <div className="chips">
                      {(b.sfx || []).map((s, k) => <button key={k} className="chip sfx" title="remove" onClick={() => edit((d) => { d.beats[i].sfx.splice(k, 1); if (!d.beats[i].sfx.length) delete d.beats[i].sfx; }, 'sfx')}>{s} ✕</button>)}
                      <Sel value="" list={C.sfx} empty="+ sfx" onChange={(v) => v && edit((d) => { d.beats[i].sfx = [...(d.beats[i].sfx || []), v]; }, 'sfx')} />
                    </div>
                  </label>
                  <label className="chk"><input type="checkbox" checked={!!b.pause} onChange={(e) => edit((d) => { if (e.target.checked) d.beats[i].pause = true; else delete d.beats[i].pause; }, 'pause')} /> pause after</label>
                </div>
                {shotsOf(b).map((s, j) => {
                  const set = (k) => (v) => edit((d) => { const sh = d.beats[i].shots ? d.beats[i].shots[j] : d.beats[i].shot; if (v === undefined || (Array.isArray(v) && !v.length)) delete sh[k]; else sh[k] = v; }, k);
                  return (
                    <div key={j} className="shot-grid">
                      <span className="sg-label small muted">{j === 0 ? 'Shot' : `on “${s.at}”`}</span>
                      <F l="scene" bad={bad(j, 'scene')}><Sel value={s.scene} list={C.scenes} onChange={set('scene')} /></F>
                      <F l="mood" bad={bad(j, 'mood')}><Sel value={s.mood} list={C.moods} empty="–" onChange={set('mood')} /></F>
                      <F l="action" bad={bad(j, 'action')}><Sel value={s.action} list={C.actions} empty="–" onChange={set('action')} /></F>
                      <F l="motion" bad={bad(j, 'motion')}><Sel value={s.motion} list={C.motions} empty="–" onChange={set('motion')} /></F>
                      <F l="cam" bad={bad(j, 'cam')}><Sel value={s.cam} list={C.cams} empty="–" onChange={set('cam')} /></F>
                      <F l="move" bad={bad(j, 'camMove')}><Sel value={s.camMove} list={C.camMoves} empty="–" onChange={set('camMove')} /></F>
                      <F l="prop" bad={bad(j, 'prop')}><Sel value={s.prop} list={C.props} empty="–" onChange={set('prop')} /></F>
                      <F l="in" bad={bad(j, 'in')}><Sel value={s.in} list={C.transitions} empty="–" onChange={set('in')} /></F>
                      <F l="time" bad={bad(j, 'time')}><Sel value={s.time} list={C.times} empty="–" onChange={set('time')} /></F>
                      <F l="fx" bad={bad(j, 'fx')} wide>
                        <div className="chips">
                          {(s.fx || []).map((x, k) => <button key={k} className="chip fx" title="remove" onClick={() => set('fx')((s.fx || []).filter((_, z) => z !== k))}>{x} ✕</button>)}
                          <Sel value="" list={(C.fx || []).filter((x) => !(s.fx || []).includes(x))} empty="+ fx" onChange={(v) => v && set('fx')([...(s.fx || []), v])} />
                        </div>
                      </F>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function F({ l, bad, wide, children }) { return <label className={`f ${bad ? 'bad' : ''} ${wide ? 'wide' : ''}`}><span>{l}</span>{children}</label>; }
function Sel({ value, list, onChange, empty }) {
  return (
    <select value={value || ''} onChange={(e) => onChange(e.target.value || undefined)}>
      {empty && <option value="">{empty}</option>}
      {(list || []).map((x) => <option key={x} value={x}>{x}</option>)}
      {value && !(list || []).includes(value) && <option value={value}>{value} (not in catalogue)</option>}
    </select>
  );
}
