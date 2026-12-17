import { useEffect, useRef, useState } from 'react';
import { musicStyle, sceneColor, moodColor, SCENE_ICON } from '../theme.js';
import { Icon } from '../ui.jsx';
import { TAGS, shotsOf, splitTags, joinTags, clean, issueCode } from './util.js';

// Tier 1, right: the focused beat. Header (BEAT 04, real time span, music pill), the gate's own issues for this beat
// (Fix jumps to the field it names), the spoken line, the shot switcher, colour-coded Scene / Camera / Mood / Action
// pills from the real catalogue, and More controls. Every change goes through edit() → live gate + live canvas.
const MORE_FIELDS = ['motion', 'camMove', 'prop', 'in', 'time', 'fx', 'music', 'sfx', 'pause'];
const off = 'bg-[#080A14]/75 border-white/[0.08] text-slate-300 hover:text-white hover:border-white/25';
const offSm = 'bg-[#080A14] border-white/[0.08] text-slate-400 hover:text-white';

export default function BeatControls({ i, b, n, edit, C, issues, sp, music, focus, onFocused }) {
  const shots = shotsOf(b), [j, setJ] = useState(0), s = shots[Math.min(j, shots.length - 1)] || {};
  const { tags, text } = splitTags(b.say);
  const [more, setMore] = useState(false), [q, setQ] = useState('');
  // a quick filter for the big catalogue: the chosen option always stays visible
  const big = (C.scenes || []).length + (C.actions || []).length > 24, ql = q.trim().toLowerCase();
  const vis = (list, cur) => (ql ? (list || []).filter((x) => x.toLowerCase().includes(ql) || x === cur) : list || []);
  const none = (list, cur) => ql && !(list || []).some((x) => x !== cur && x.toLowerCase().includes(ql));
  const say = useRef(null), root = useRef(null);
  const ms = musicStyle(music);
  const bad = (f) => issues.some((e) => e.at && e.at.field === f && (e.at.shot || 0) === j);
  const moreBad = issues.some((e) => e.at && MORE_FIELDS.includes(e.at.field));

  // Fix (here or in the script list): open what the issue names and put the cursor there
  const jump = (f, shot) => {
    if (shot != null && shot < shots.length) setJ(shot);
    if (f && MORE_FIELDS.includes(f)) setMore(true);
    setTimeout(() => {
      const el = f && f !== 'say' && root.current && root.current.querySelector(`[data-field="${f}"]`);
      if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('ring-2', 'ring-rose-400/70'); setTimeout(() => el.classList.remove('ring-2', 'ring-rose-400/70'), 1600); }
      else if (say.current) { say.current.focus(); say.current.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    }, 60);
  };
  useEffect(() => { if (focus && focus.beat === i) { jump(focus.field, focus.shot); onFocused(); } }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  const setSay = (tg, tx) => edit((d) => { d.beats[i].say = joinTags(tg, tx); }, 'say');
  const set = (k) => (v) => edit((d) => { const sh = d.beats[i].shots ? d.beats[i].shots[j] : d.beats[i].shot; if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) delete sh[k]; else sh[k] = v; }, k);
  const toggleFx = (x) => { const cur = s.fx || []; set('fx')(cur.includes(x) ? cur.filter((y) => y !== x) : [...cur, x]); };
  const toggleSfx = (x) => edit((d) => { const cur = d.beats[i].sfx || []; const nx = cur.includes(x) ? cur.filter((y) => y !== x) : [...cur, x]; if (nx.length) d.beats[i].sfx = nx; else delete d.beats[i].sfx; }, 'sfx');
  const setMusic = (m) => edit((d) => { if (m && m !== b.music) d.beats[i].music = m; else delete d.beats[i].music; }, 'music');
  const L = ({ children, f, tight }) => <label className={`text-[11px] font-semibold uppercase tracking-wider block ${tight ? '' : 'mb-2'} ${f && bad(f) ? 'text-rose-300' : 'text-slate-400'}`}>{children}{f && bad(f) && <span className="ml-1.5 normal-case tracking-normal font-mono text-rose-400">· issue</span>}</label>;

  return (
    <div ref={root} className="p-6 flex flex-col justify-between gap-5 min-w-0">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-2.5">
            <span data-active-beat={i} className={`font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-gradient-to-r ${ms.gradient} text-white shadow-md`}>BEAT {String(i + 1).padStart(2, '0')}</span>
            <span className="font-mono text-xs text-slate-300">{sp ? `${sp.at.toFixed(1)}s – ${sp.end.toFixed(1)}s${sp.est ? ' (est.)' : ''}` : 'not timed'}</span>
            <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] border ${ms.pill}`} title={b.music ? 'set on this beat' : 'carried over from an earlier beat'}>♪ {music}</span>
            <span className="font-mono text-[10px] text-slate-400">{i + 1}/{n}</span>
          </div>
          <span className="text-[11px] text-slate-400 font-mono hidden sm:inline">Space play · ←/→ step · S safe zones</span>
        </div>

        {issues.map((e, k) => (
          <div key={k} className="px-4 py-3 rounded-2xl bg-gradient-to-r from-rose-500/[0.18] via-pink-500/[0.12] to-transparent border border-rose-400/40 shadow-[0_0_24px_rgba(244,63,94,0.16)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-rose-100 min-w-0">
              <Icon name="AlertTriangle" size={16} className="text-rose-400 mt-0.5" />
              <span><strong className="font-mono text-[11px] text-rose-300 mr-1.5">{issueCode(e)}:</strong>{clean(e.msg)}</span>
            </div>
            <button onClick={() => jump(e.at && e.at.field, e.at && e.at.shot)} title="Jump to the field this issue points at; the gate re-checks as you type"
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 hover:brightness-110 text-white text-xs font-semibold flex items-center gap-1.5 shadow-[0_0_16px_rgba(244,63,94,0.4)] transition shrink-0">
              <Icon name="Wrench" size={14} /> Fix
            </button>
          </div>
        ))}

        <div>
          <L f="say">Spoken Line</L>
          <textarea ref={say} rows={2} value={text} onChange={(e) => setSay(tags, e.target.value)} aria-label="Spoken line"
            className={`w-full !rounded-2xl !bg-[#070912]/80 !px-4 !py-3 !text-sm resize-none ${bad('say') ? '!border-rose-400/60' : ''}`} />
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {tags.map((t, k) => <button key={k} title="Remove the emotion tag" onClick={() => setSay(tags.filter((_, x) => x !== k), text)} className="chip !text-violet-200 !border-violet-400/40 !bg-violet-500/15">[{t}]<Icon name="X" size={11} /></button>)}
            </div>
          )}
        </div>

        {shots.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {shots.map((x, k) => (
              <button key={k} onClick={() => setJ(k)} title={k ? `cut on “${x.at}”` : 'first shot'}
                className={`px-3 py-1 rounded-xl text-[11px] font-mono border transition ${k === j ? 'bg-gradient-to-r from-cyan-400 to-sky-400 text-[#07080F] border-transparent font-bold shadow-[0_0_14px_rgba(34,211,238,0.4)]' : offSm}`}>
                {k ? `Shot ${k + 1} · “${String(x.at).slice(0, 14)}”` : 'Shot 1'}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-7" data-field="scene">
            <div className="flex items-center justify-between gap-3 mb-2">
              <L f="scene" tight>Scene</L>
              {big && (
                <label className="relative flex items-center">
                  <Icon name="Search" size={12} className="absolute left-2.5 text-slate-400 pointer-events-none" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && q) { e.stopPropagation(); setQ(''); } }}
                    aria-label="Filter catalogue" title="Filters scenes, moods and actions" placeholder="filter…" className="!h-7 !w-[150px] !pl-7 !pr-6 !py-0 !rounded-lg !text-[11px] font-mono" />
                  {q && <button onClick={() => setQ('')} aria-label="Clear filter" className="absolute right-1.5 text-slate-400 hover:text-white"><Icon name="X" size={12} /></button>}
                </label>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {vis(C.scenes, s.scene).map((sc) => {
                const on = s.scene === sc, col = sceneColor(sc);
                return (
                  <button key={sc} onClick={() => set('scene')(sc)} className={`px-3 py-1.5 rounded-xl text-xs border flex items-center gap-1.5 transition ${on ? `${col.active} font-semibold` : off}`}>
                    <Icon name={SCENE_ICON[sc] || 'Clapperboard'} size={14} style={{ color: on ? undefined : col.dot }} /><span>{sc}</span>
                  </button>
                );
              })}
              {none(C.scenes, s.scene) && <span className="px-2 py-1.5 font-mono text-[11px] text-slate-400">no match</span>}
              {s.scene && !(C.scenes || []).includes(s.scene) && <span className="px-3 py-1.5 rounded-xl text-xs border border-rose-400/50 text-rose-200">{s.scene} (not in catalogue)</span>}
            </div>
          </div>
          <div className="md:col-span-5" data-field="cam">
            <L f="cam">Camera</L>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#080A14]/85 border border-white/[0.09]">
              {(C.cams || []).map((c) => (
                <button key={c} onClick={() => set('cam')(s.cam === c ? undefined : c)} className={`py-1.5 rounded-lg text-xs font-semibold transition ${s.cam === c ? 'bg-gradient-to-r from-cyan-400 to-sky-400 text-[#07080F] shadow-[0_0_14px_rgba(34,211,238,0.4)]' : 'text-slate-400 hover:text-white'}`}>{c}</button>
              ))}
            </div>
            <p className="font-mono text-[10px] text-slate-400 mt-2">{s.cam ? 'click again for automatic framing' : 'automatic framing'}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div data-field="mood">
            <L f="mood">Mood</L>
            <div className="flex flex-wrap gap-1.5">
              {vis(C.moods, s.mood).map((m) => {
                const mc = moodColor(m), on = s.mood === m;
                return <button key={m} onClick={() => set('mood')(m)} className={`px-2.5 py-1.5 rounded-xl text-xs border flex items-center gap-1.5 transition ${on ? `${mc.active} font-semibold` : off}`}><span className="w-2 h-2 rounded-full" style={{ backgroundColor: mc.dot }} /><span>{m}</span></button>;
              })}
              {none(C.moods, s.mood) && <span className="px-2 py-1.5 font-mono text-[11px] text-slate-400">no match</span>}
            </div>
          </div>
          <div data-field="action">
            <L f="action">Action</L>
            <div className="flex flex-wrap gap-1.5">
              {vis(C.actions, s.action).map((a) => (
                <button key={a} onClick={() => set('action')(a)} className={`px-2.5 py-1.5 rounded-xl font-mono text-[11px] border transition ${s.action === a ? 'bg-gradient-to-r from-indigo-500/30 to-violet-500/30 border-violet-400 text-white font-semibold shadow-[0_0_12px_rgba(139,92,246,0.3)]' : off}`}>{a}</button>
              ))}
              {none(C.actions, s.action) && <span className="px-2 py-1.5 font-mono text-[11px] text-slate-400">no match</span>}
            </div>
          </div>
        </div>
      </div>

      <div className="pt-3.5 border-t border-white/[0.08]">
        <button onClick={() => setMore(!more)} aria-expanded={more} className="w-full flex items-center justify-between text-xs text-slate-300 hover:text-white transition">
          <span className="flex items-center gap-2 min-w-0">
            <Icon name="SlidersHorizontal" size={14} className="text-violet-400" />
            <span className="truncate">More controls · <span className="text-sky-300">{s.in || 'cut'}</span> · <span className="text-violet-300">{music}</span> · sfx: <span className="text-amber-300">{(b.sfx || []).join(', ') || 'none'}</span>{(s.fx || []).length > 0 && <> · fx: <span className="text-fuchsia-300">{s.fx.join(', ')}</span></>}</span>
            {moreBad && <span className="font-mono text-[10px] text-rose-400">· has an issue</span>}
          </span>
          <Icon name="ChevronDown" size={16} className={`transition-transform ${more ? 'rotate-180' : ''}`} />
        </button>
        {more && (
          <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div data-field="in" className="rounded-xl">
              <span className="flabel">TRANSITION IN</span>
              <div className="flex flex-wrap gap-1">{(C.transitions || []).map((t) => <button key={t} onClick={() => set('in')(s.in === t ? undefined : t)} className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border transition ${(s.in || 'cut') === t ? 'bg-sky-500/25 border-sky-400 text-sky-100' : offSm}`}>{t}</button>)}</div>
            </div>
            <div data-field="music" className="rounded-xl">
              <span className="flabel">MUSIC MOOD {b.music ? '' : '(carried over)'}</span>
              <div className="flex flex-wrap gap-1">{(C.music || []).map((m) => <button key={m} onClick={() => setMusic(m)} className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border transition ${b.music === m ? musicStyle(m).pill : music === m ? 'border-dashed border-white/25 text-slate-300 bg-[#080A14]' : offSm}`}>{m}</button>)}</div>
            </div>
            <div data-field="sfx" className="rounded-xl">
              <span className="flabel">SFX (on this beat)</span>
              <div className="flex flex-wrap gap-1">{(C.sfx || []).map((x) => <button key={x} onClick={() => toggleSfx(x)} className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border transition ${(b.sfx || []).includes(x) ? 'bg-amber-500/25 border-amber-400 text-amber-100' : offSm}`}>{x}</button>)}</div>
            </div>
            <div data-field="fx" className="rounded-xl">
              <span className="flabel">FX (this shot)</span>
              <div className="flex flex-wrap gap-1">{(C.fx || []).map((x) => <button key={x} onClick={() => toggleFx(x)} className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border transition ${(s.fx || []).includes(x) ? 'bg-fuchsia-500/25 border-fuchsia-400 text-fuchsia-100' : offSm}`}>{x}</button>)}</div>
            </div>
            {[['PROP', 'prop', C.props], ['MOTION', 'motion', C.motions], ['CAMERA MOVE', 'camMove', C.camMoves], ['TIME OF DAY', 'time', C.times]].map(([l, k, list]) => (
              <div key={k} data-field={k} className="rounded-xl">
                <span className={`flabel ${bad(k) ? '!text-rose-300' : ''}`}>{l}</span>
                <select aria-label={l.toLowerCase()} className="w-full" value={s[k] || ''} onChange={(e) => set(k)(e.target.value || undefined)}>
                  <option value="">–</option>
                  {(list || []).map((x) => <option key={x} value={x}>{x}</option>)}
                  {s[k] && !(list || []).includes(s[k]) && <option value={s[k]}>{s[k]} (not in catalogue)</option>}
                </select>
              </div>
            ))}
            <div className="rounded-xl sm:col-span-2">
              <span className="flabel">EMOTION TAG (voice)</span>
              <div className="flex flex-wrap gap-1">{TAGS.map((t) => <button key={t} onClick={() => setSay(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t], text)} className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border transition ${tags.includes(t) ? 'bg-violet-500/25 border-violet-400 text-violet-100' : offSm}`}>[{t}]</button>)}</div>
            </div>
            <div data-field="pause" className="rounded-xl">
              <span className="flabel">PAUSE</span>
              <label className="check"><input type="checkbox" checked={!!b.pause} onChange={(e) => edit((d) => { if (e.target.checked) d.beats[i].pause = true; else delete d.beats[i].pause; }, 'pause')} />a beat of silence after this line</label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
