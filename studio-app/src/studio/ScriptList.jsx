import { useEffect, useRef, useState } from 'react';
import { musicStyle, moodColor, musicOf } from '../theme.js';
import { Icon } from '../ui.jsx';
import { shotsOf, splitTags, clean, issueCode } from './util.js';

// Tier 3: Script & Beats. One row per beat (number, start, the line, its gate issue inline, scene · cam, mood),
// click = select + seek, Fix = select and jump to the field. A toggle swaps in the interactive Shotsheet.
export default function ScriptList({ draft, spans, active, by, general, check, onPick, onFix, ep, tl, onShot, onMakeSheet, running }) {
  const [view, setView] = useState('beats');
  const rows = useRef({});
  // keep the selected row visible inside the list's own scroll box (xl+); never scroll the page itself,
  // which used to jump a phone down to the list as soon as the Studio opened
  const box = useRef(null);
  useEffect(() => {
    const el = rows.current[active], sc = box.current;
    if (!el || !sc || view !== 'beats' || sc.scrollHeight <= sc.clientHeight) return;
    const a = el.getBoundingClientRect(), r = sc.getBoundingClientRect();
    if (a.top < r.top || a.bottom > r.bottom) sc.scrollTo({ top: sc.scrollTop + (a.top - r.top) - r.height / 2 + a.height / 2, behavior: 'smooth' });
  }, [active, view]);
  const n = Object.values(by).reduce((a, l) => a + l.length, 0) + general.length;
  return (
    <section className="glass-panel rounded-3xl border border-white/[0.10] overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-bold text-white">{view === 'beats' ? 'Script & Beats' : 'Interactive Shotsheet'}</h2>
          <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-300">{view === 'beats' ? `${draft.beats.length} rows` : `${tl ? tl.SHOTS.length : 0} shots`}</span>
          <div className="flex p-0.5 rounded-xl bg-black/50 border border-white/[0.10] text-[11px]">
            {[['beats', 'Beats'], ['sheet', 'Shotsheet']].map(([k, l]) => <button key={k} onClick={() => setView(k)} className={`px-2.5 py-1 rounded-lg transition ${view === k ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white font-medium' : 'text-slate-400 hover:text-white'}`}>{l}</button>)}
          </div>
        </div>
        {!check ? <span className="font-mono text-[11px] px-3 py-1 rounded-full bg-white/[0.06] text-slate-400">checking against the gate…</span>
          : n > 0 ? <span className="font-mono text-[11px] px-3 py-1 rounded-full bg-rose-500/[0.18] border border-rose-400/40 text-rose-200 shadow-[0_0_14px_rgba(244,63,94,0.2)]" title="schema, rules, word window, missing assets: fix before a voice take">{n} gate issue{n > 1 ? 's' : ''}</span>
            : <span className="font-mono text-[11px] px-3 py-1 rounded-full bg-emerald-500/[0.18] border border-emerald-400/40 text-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.2)]">All rules PASS</span>}
      </div>

      {view === 'beats' ? (
        <div ref={box} data-script-scroll tabIndex={0} role="region" aria-label="Beats" className="divide-y divide-white/[0.06] xl:max-h-[68vh] xl:overflow-y-auto overscroll-contain">
          {general.map((e, k) => (
            <div key={`g${k}`} className="px-6 py-3 flex items-center gap-3 bg-rose-500/[0.06] text-xs text-rose-200"><Icon name="AlertTriangle" size={14} className="text-rose-400" /><span className="font-mono text-[11px] text-rose-300">script:</span>{e.msg}</div>
          ))}
          {draft.beats.map((b, k) => {
            const on = k === active, iss = by[k] || [], s0 = shotsOf(b)[0] || {}, sp = spans[k];
            const ms = musicStyle(musicOf(draft.beats, k)), mc = moodColor(s0.mood);
            const text = splitTags(b.say).text;
            return (
              <div key={k} data-beat={k} data-issues={iss.length || undefined} ref={(el) => { rows.current[k] = el; }} onClick={() => onPick(k)}
                className={`relative px-4 sm:px-6 py-3.5 flex items-center gap-3 sm:gap-4 cursor-pointer transition ${on ? 'bg-gradient-to-r from-violet-500/15 via-indigo-500/[0.08] to-transparent' : 'hover:bg-white/[0.03]'}`}>
                {on && <span className={`absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-gradient-to-b ${ms.gradient}`} />}
                <span className={`font-mono text-xs w-7 shrink-0 ${on ? 'text-cyan-300 font-bold' : 'text-slate-400'}`}>{String(k + 1).padStart(2, '0')}</span>
                <span className="font-mono text-[11px] text-slate-400 w-12 shrink-0 hidden sm:inline">{sp ? `${sp.at.toFixed(1)}s` : '–'}</span>
                <div className="flex-1 min-w-0">
                  <div className={`text-[13.5px] truncate ${on ? 'text-white font-semibold' : 'text-slate-200'}`}>{text || <span className="text-slate-400 italic">(silent)</span>}</div>
                  <div className="md:hidden font-mono text-[11px] text-slate-400 truncate mt-0.5">{[s0.scene, s0.cam || 'auto', s0.mood, shotsOf(b).length > 1 ? `${shotsOf(b).length} shots` : null].filter(Boolean).join(' · ')}</div>
                  {iss[0] && <div className="text-[11px] text-rose-300 mt-0.5 truncate">{issueCode(iss[0])}: {clean(iss[0].msg)}{iss.length > 1 ? ` · +${iss.length - 1} more` : ''}</div>}
                </div>
                <div className="hidden md:flex items-center gap-2 font-mono text-[11px] shrink-0">
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#080A14]/90 border border-white/[0.08] text-slate-300 max-w-[180px] truncate">{s0.scene || '–'} · {s0.cam || 'auto'}{shotsOf(b).length > 1 ? ` · ${shotsOf(b).length} shots` : ''}</span>
                  <span className="px-2 py-0.5 rounded-lg bg-[#080A14]/70 border border-white/[0.06] text-slate-300 flex items-center gap-1.5 w-24 justify-center"><span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: mc.dot }} />{s0.mood || '–'}</span>
                </div>
                {iss.length ? (
                  <button onClick={(e) => { e.stopPropagation(); onFix(k, iss[0].at); }} className="px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/45 text-rose-200 text-[11px] font-semibold shrink-0 transition">Fix</button>
                ) : <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34D399] shrink-0" />}
              </div>
            );
          })}
        </div>
      ) : <Shotsheet ep={ep} tl={tl} beat={active} onShot={onShot} onMake={onMakeSheet} running={running} />}
    </section>
  );
}

// one cell per shot from shotsheet.jpg (8 columns; a cell = the frame + 6 px wide, + 40 px tall for its label)
function Shotsheet({ ep, tl, beat, onShot, onMake, running }) {
  const [W, setW] = useState(0);
  useEffect(() => { if (!ep.shotsheet) return; const im = new Image(); im.onload = () => setW(im.naturalWidth); im.src = ep.shotsheet; }, [ep.shotsheet]);
  if (!ep.shotsheet || !tl) return (
    <div className="p-10 text-center text-sm text-slate-400">No shotsheet yet: one frame per shot, made after a render.
      <div className="mt-4"><button className="btn" disabled={running || !ep.video} onClick={onMake}><Icon name="LayoutGrid" size={14} />Make shotsheet</button></div>
    </div>
  );
  const land = tl.format === '16:9', cellW = Math.floor(W / 8), cw = cellW - 6, ch = Math.round(land ? (cw * 9) / 16 : (cw * 16) / 9), cellH = ch + 40;
  const show = land ? 200 : 112, k = W ? show / cw : 0;
  return (
    <div className="p-5">
      <div className="flex items-center justify-between mb-3"><span className="font-mono text-[11px] text-slate-400">click a shot to seek · the selected beat glows</span><a className="btn small quiet" href={ep.shotsheet} target="_blank" rel="noreferrer">Open full sheet<Icon name="ExternalLink" size={13} /></a></div>
      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fill, ${show + 14}px)` }}>
        {tl.SHOTS.map((s, i) => {
          const on = s.beat === beat;
          return (
            <button key={i} data-sheet-cell={i} onClick={() => onShot(s)} title={`${s.scene} · ${s.mood} · ${s.action}`} className={`text-left rounded-2xl p-1.5 border transition ${on ? 'border-cyan-400/70 bg-cyan-500/10 shadow-[0_0_18px_rgba(34,211,238,0.3)]' : 'border-white/[0.08] bg-[#080A14]/70 hover:border-white/25'}`}>
              <div className="rounded-xl bg-black bg-no-repeat" style={W ? { width: show, height: ch * k, backgroundImage: `url(${ep.shotsheet})`, backgroundSize: `${W * k}px auto`, backgroundPosition: `-${((i % 8) * cellW + 3) * k}px -${(Math.floor(i / 8) * cellH + 37) * k}px` } : { width: show, height: show * (land ? 9 / 16 : 16 / 9) }} />
              <div className="flex justify-between gap-1 mt-1.5 px-0.5 font-mono text-[10px]"><b className={on ? 'text-cyan-300' : 'text-white'}>{i + 1}</b><span className="text-slate-400">b{s.beat + 1}</span><span className="text-slate-400">{s.at.toFixed(1)}s</span></div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
