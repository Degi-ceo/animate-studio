import { useState } from 'react';
import { api } from './api.js';

// The script as beats (what the narrator says) and shots (what we see). Edits are validated by the server
// against the same catalogue the writer and director use.
export default function Script({ ep, cfg, onSaved, run }) {
  const [draft, setDraft] = useState(() => JSON.parse(JSON.stringify(ep.episode)));
  const [dirty, setDirty] = useState(false), [sayChanged, setSayChanged] = useState(false), [err, setErr] = useState(null), [ok, setOk] = useState(null);
  const C = (cfg && cfg.catalog) || {};
  const shotsOf = (b) => b.shots || (b.shot ? [b.shot] : []);
  const edit = (fn, say) => { const d = JSON.parse(JSON.stringify(draft)); fn(d); setDraft(d); setDirty(true); setOk(null); if (say) setSayChanged(true); };
  const save = async (andRun) => {
    setErr(null);
    try {
      await api.put(`/api/episodes/${ep.slug}/episode`, draft);
      setDirty(false); onSaved();
      if (andRun) await run(sayChanged ? 'voice' : 'score', 'qa', { redo: sayChanged });
      setOk(andRun ? 'Zapisane, przebudowuję.' : 'Zapisane.'); setSayChanged(false);
    } catch (e) { setErr(e.message); }
  };
  const Sel = ({ value, list, onChange, empty }) => (
    <select value={value || ''} onChange={(e) => onChange(e.target.value || undefined)}>
      {empty && <option value="">{empty}</option>}
      {(list || []).map((x) => <option key={x} value={x}>{x}</option>)}
      {value && !(list || []).includes(value) && <option value={value}>{value}</option>}
    </select>
  );

  return (
    <div className="script">
      <div className="bar">
        <span className="muted small">{draft.beats.length} beatów · {draft.beats.reduce((n, b) => n + shotsOf(b).length, 0)} ujęć{draft.voice ? ` · głos ${typeof draft.voice === 'object' ? draft.voice.name || draft.voice.id || '' : draft.voice}` : ''}</span>
        {err && <span className="err small">{err}</span>}{ok && <span className="ok small">{ok}</span>}
        <button className="ghost" disabled={!dirty} onClick={() => save(false)}>Zapisz</button>
        <button disabled={!dirty} onClick={() => save(true)}>{sayChanged ? 'Zapisz i nagraj lektora od nowa' : 'Zapisz i przebuduj'}</button>
      </div>
      {draft.beats.map((b, i) => (
        <div key={i} className="beat card">
          <div className="say">
            <span className="mono muted">{i + 1}</span>
            <textarea rows={2} value={b.say} onChange={(e) => edit((d) => { d.beats[i].say = e.target.value; }, true)} />
            <Sel value={b.music} list={C.music} empty="muzyka" onChange={(v) => edit((d) => { if (v) d.beats[i].music = v; else delete d.beats[i].music; })} />
          </div>
          {shotsOf(b).map((s, j) => {
            const set = (k) => (v) => edit((d) => { const sh = d.beats[i].shots ? d.beats[i].shots[j] : d.beats[i].shot; if (v === undefined) delete sh[k]; else sh[k] = v; });
            return (
              <div key={j} className="shotrow">
                <span className="small muted">{j === 0 ? 'start' : `na „${s.at}”`}</span>
                <Sel value={s.scene} list={C.scenes} onChange={set('scene')} />
                <Sel value={s.mood} list={C.moods} onChange={set('mood')} empty="mood" />
                <Sel value={s.action} list={C.actions} onChange={set('action')} empty="akcja" />
                <Sel value={s.motion} list={C.motions} onChange={set('motion')} empty="ruch" />
                <Sel value={s.cam} list={C.cams} onChange={set('cam')} empty="kadr" />
                <Sel value={s.camMove} list={C.camMoves} onChange={set('camMove')} empty="kamera" />
                <Sel value={s.in} list={C.transitions} onChange={set('in')} empty="przejście" />
                <Sel value={s.time} list={C.times} onChange={set('time')} empty="pora" />
                <input className="fx" placeholder="efekty, np. stars, sweat" value={(s.fx || []).join(', ')} onChange={(e) => set('fx')(e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} />
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
