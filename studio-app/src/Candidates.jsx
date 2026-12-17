// The Candidate Picker: the scored ideas of a draft. Pick one (free), edit its hook and twist (free) or ask for
// 5 more (PAID, confirmed). Shown as a glass modal (Episodes) or inline (the studio's More drawer).
import { useState } from 'react';
import { api, useData } from './api.js';
import Modal from './Modal.jsx';
import PaidConfirm from './PaidConfirm.jsx';
import { Blocked } from './Jobs.jsx';
import { Icon } from './ui.jsx';

const KEYS = ['hook', 'fit', 'escalation', 'loop'];

export default function Candidates({ slug, onClose, onChange, busy: jobBusy, inline }) {
  const [list, reloadList] = useData(`/api/episodes/${slug}/candidates`, [slug]);
  const [err, setErr] = useState(null), [busy, setBusy] = useState(false), [edit, setEdit] = useState(null), [more, setMore] = useState(false);
  const cands = (list && list.candidates) || [];
  const [sel, setSel] = useState(null);
  const chosen = cands.findIndex((c) => c.chosen), cur = sel ?? (chosen >= 0 ? chosen : 0);
  const act = async (fn) => { setBusy(true); setErr(null); try { await fn(); reloadList(); if (onChange) onChange(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  const pick = (i) => act(() => api.post(`/api/episodes/${slug}/candidates/${i}/select`));
  const save = () => act(async () => { await api.put(`/api/episodes/${slug}/candidates/${edit.i}`, { hook: edit.hook, twist: edit.twist }); setEdit(null); });
  const regen = () => act(async () => { await api.post(`/api/episodes/${slug}/candidates/more`, { confirm: true }); setMore(false); });

  const body = (
    <div className="space-y-3">
      {err && <div className="err">{err}</div>}
      {!list && <div className="text-xs text-slate-400">Loading…</div>}
      {cands.map((c, i) => {
        const sc = c.scores || {}, total = c.total ?? KEYS.reduce((a, k) => a + (+sc[k] || 0), 0);
        const on = i === cur, ed = edit && edit.i === i;
        return (
          <div key={i} onClick={() => !ed && setSel(i)}
            className={`p-4 rounded-2xl border cursor-pointer transition ${on ? 'bg-gradient-to-r from-violet-500/20 to-cyan-500/10 border-violet-400 shadow-[0_0_20px_rgba(139,92,246,0.2)]' : 'bg-[#070912]/80 border-white/[0.08] hover:border-white/25'} ${c.valid === false ? 'opacity-60' : ''}`}>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-white truncate">{c.title}</span>
              <span className="flex items-center gap-2 shrink-0">
                {c.chosen && <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-300">PICKED</span>}
                {c.edited && <span className="font-mono text-[10px] text-slate-400">edited</span>}
                <span className="font-mono text-xs font-bold text-cyan-300">{total}/40</span>
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1">{c.premise}</p>
            <div className="mt-2.5 grid grid-cols-4 gap-2">
              {KEYS.map((k) => (
                <div key={k} className="font-mono text-[10px] text-slate-400">
                  <div className="flex justify-between"><span>{k}</span><span className="text-slate-200">{sc[k] ?? '–'}</span></div>
                  <div className="h-1 mt-1 rounded-full bg-white/10 overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-violet-400 to-cyan-400" style={{ width: `${(+sc[k] || 0) * 10}%` }} /></div>
                </div>
              ))}
            </div>
            {ed ? (
              <div className="mt-3 space-y-2" onClick={(e) => e.stopPropagation()}>
                <label className="flabel">Hook</label><input aria-label="Hook" className="w-full" value={edit.hook} onChange={(e) => setEdit({ ...edit, hook: e.target.value })} />
                <label className="flabel">Twist</label><textarea aria-label="Twist" className="w-full" rows={2} value={edit.twist} onChange={(e) => setEdit({ ...edit, twist: e.target.value })} />
                <div className="row"><button className="btn small primary" disabled={busy || !edit.hook.trim() || !edit.twist.trim()} onClick={save}>Save{c.chosen ? ' to idea.json' : ''}</button><button className="btn small quiet" onClick={() => setEdit(null)}>Cancel</button></div>
              </div>
            ) : (
              <>
                {c.hook && <div className="mt-2 font-mono text-[11px] text-violet-300">Hook: “{c.hook}”</div>}
                {c.twist && <div className="mt-1 text-[11px] text-slate-400"><span className="text-slate-400">Twist</span> {c.twist}</div>}
                {c.valid === false && c.rejected_reason && <div className="mt-1 text-[11px] text-rose-300">Rejected: {c.rejected_reason}</div>}
                {on && (
                  <div className="row mt-3" onClick={(e) => e.stopPropagation()}>
                    {!c.chosen && <button className="btn small primary" disabled={busy || jobBusy} onClick={() => pick(i)}>Use this one</button>}
                    <button className="btn small" disabled={busy || jobBusy} onClick={() => setEdit({ i, hook: c.hook || '', twist: c.twist || '' })}><Icon name="PenLine" size={13} />Edit hook &amp; twist</button>
                  </div>
                )}
              </>
            )}
          </div>
        );
      })}
      <Blocked slug={slug} />
      {inline && <div className="row pt-2"><span className="grow text-[11px] text-slate-400">Picking replaces idea.json. Edits and picks are free.</span><button className="btn paid" disabled={busy || jobBusy} onClick={() => setMore(true)}>5 more ideas <span className="font-mono text-[10px]">PAID</span></button></div>}
      {more && (
        <PaidConfirm title="5 more candidates" claude="1–2 calls" eleven="0 chars (Claude only)" steps={['ideate']} busy={busy} onCancel={() => setMore(false)} onConfirm={regen}>
          <p>Claude proposes 5 new ideas for <b className="text-white">{slug}</b>, judged against the series. The current pick and idea.json stay as they are.</p>
        </PaidConfirm>
      )}
    </div>
  );
  if (inline) return body;
  const c = cands[cur];
  return (
    <Modal title="Episode Candidates" sub={`Scored for hook, fit, escalation & loop${cands.length ? ` · ${cands.length} ideas` : ''}`} wide onClose={onClose}
      actions={<>
        <button className="btn paid mr-auto" disabled={busy || jobBusy} onClick={() => setMore(true)}>5 more <span className="font-mono text-[10px]">PAID</span></button>
        <button className="btn" onClick={onClose}>Close</button>
        <button className="btn primary" disabled={busy || jobBusy || !c || c.chosen} onClick={() => pick(cur)}>{c && c.chosen ? 'Picked' : 'Use Selected'}</button>
      </>}>
      {body}
    </Modal>
  );
}
