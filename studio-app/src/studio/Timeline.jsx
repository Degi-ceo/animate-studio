import { useEffect, useRef, useState } from 'react';
import { musicStyle, sceneColor } from '../theme.js';
import { SpectrumBars } from '../ui.jsx';
import { shotsOf, mmss1 } from './util.js';

// Tier 2: the full-width multi-track timeline. BEATS (selected = its music gradient, gate issue = rose), MUSIC
// (the real music bed segments) and SFX (the real hits), all placed by time, with the cyan playhead read from the
// player every frame (no React re-render while it moves). Click anywhere to select that beat and seek.
export default function Timeline({ D, spans, draft, music, sfx, active, bad, onPick, pv, playing, est, target = 61 }) {
  const head = useRef(null), area = useRef(null), scroller = useRef(null), [curMusic, setCurMusic] = useState(-1);
  // on a narrow screen the tracks scroll sideways: keep the selected beat in view (horizontally only)
  useEffect(() => {
    const sc = scroller.current, el = sc && sc.querySelector(`[data-tl-beat="${active}"]`);
    if (!sc || !el || sc.scrollWidth <= sc.clientWidth) return;
    const a = el.getBoundingClientRect(), r = sc.getBoundingClientRect();
    if (a.left < r.left || a.right > r.right) sc.scrollTo({ left: sc.scrollLeft + (a.left - r.left) - r.width / 2 + a.width / 2, behavior: 'smooth' });
  }, [active]);
  useEffect(() => {
    let raf = 0, last = -1;
    const loop = () => {
      const t = pv.current ? pv.current.time() : 0;
      if (head.current && Math.abs(t - last) > 0.01) { head.current.style.left = `${Math.min(100, (100 * t) / D)}%`; last = t; setCurMusic(music.findIndex((m) => t >= m.t && t < m.end)); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [D, pv, music]);
  const pct = (x) => `${(100 * x) / D}%`;
  const at = (e) => { const r = area.current.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * D; };
  const pickAt = (x) => { const k = spans.findIndex((b) => x >= b.at && x < b.end); onPick(k >= 0 ? k : spans.length - 1, x); };
  const ticks = [0, 0.25, 0.5, 0.75].map((f) => f * D);
  const ok = D >= target;
  // sfx labels only where there is room for them
  const sfxShown = sfx.map((s, i) => ({ ...s, label: i === sfx.length - 1 || (sfx[i + 1].t - s.t) / D > 0.045 }));

  return (
    <section className="glass-panel rounded-3xl border border-white/[0.10] overflow-hidden">
      <div className="px-5 py-3 border-b border-white/[0.08] bg-white/[0.02] flex flex-wrap items-center justify-between gap-3 font-mono text-[11px]">
        <div className="flex items-center gap-3">
          <span className="text-white font-semibold flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_10px_#22D3EE]" />Multi-Track Timeline</span>
          <span className="text-slate-400">{spans.length} beats{est ? ' · estimated (no voice yet)' : ''}</span>
        </div>
        <div className="flex items-center gap-5 text-[10px] text-slate-400">
          {ticks.map((x, i) => <span key={i} className={i ? 'hidden sm:inline' : ''}>{mmss1(x).replace(/\.\d$/, '')}</span>)}
          <span className="text-cyan-300 font-semibold">{mmss1(D)}</span>
          <span className={`px-2 py-0.5 rounded-full border ${ok ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300' : 'bg-amber-500/15 border-amber-400/40 text-amber-300'}`} title={ok ? 'Long enough for the creator rewards' : `${(target - D).toFixed(1)} s short of ${target} s`}>{target} s+ · creator rewards</span>
        </div>
      </div>

      <div ref={scroller} tabIndex={0} role="region" aria-label="Timeline tracks" className="overflow-x-auto overscroll-x-contain">
      <div className="relative min-w-[1280px] lg:min-w-0 divide-y divide-white/[0.07] font-mono text-[10px] select-none">
        <div className="pointer-events-none absolute top-0 bottom-0 left-[calc(6rem+16px)] right-4 z-20">
          <div ref={head} className="absolute top-0 bottom-0 w-[2px] bg-cyan-400 shadow-[0_0_12px_#22D3EE]" style={{ left: 0 }}>
            <div className="w-2.5 h-2.5 -ml-[4px] -mt-1 rotate-45 bg-cyan-300 shadow-[0_0_10px_#22D3EE]" />
          </div>
        </div>

        <Track label="BEATS" h="py-3.5">
          <div ref={area} className="relative h-10 cursor-pointer" onMouseDown={(e) => pickAt(at(e))}>
            {spans.map((b, i) => {
              const on = i === active, ms = musicStyle(music.find((m) => b.at >= m.t - 0.01 && b.at < m.end)?.mood || 'bouncy');
              const s0 = (draft && draft.beats[i] && shotsOf(draft.beats[i])[0]) || {};
              return (
                <button key={i} data-tl-beat={i} title={`Beat ${i + 1} · ${b.at.toFixed(1)}–${b.end.toFixed(1)} s · ${s0.scene || ''}`} onMouseDown={(e) => { e.stopPropagation(); onPick(i); }}
                  style={{ left: `calc(${pct(b.at)} + 1px)`, width: `calc(${pct(b.end - b.at)} - 3px)`, boxShadow: on ? `0 0 20px ${ms.glow}` : undefined }}
                  className={`absolute top-0 h-10 px-1.5 rounded-xl border text-left transition flex flex-col justify-center overflow-hidden ${on ? `bg-gradient-to-br ${ms.gradient} text-white border-white/60 font-bold z-10` : bad.has(i) ? 'bg-rose-500/[0.18] border-rose-400/50 text-rose-200 hover:bg-rose-500/25' : 'bg-white/[0.05] border-white/[0.08] text-slate-200 hover:bg-white/[0.11] hover:border-white/25'}`}>
                  <span className="flex items-center justify-between gap-1">
                    <span>{String(i + 1).padStart(2, '0')}</span>
                    {bad.has(i) && !on && <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shadow-[0_0_6px_#FB7185] shrink-0" />}
                  </span>
                  <span className={`text-[10px] truncate ${on ? 'text-white/90' : 'text-slate-400'}`}>
                    <span className="inline-block w-1.5 h-1.5 rounded-full mr-1 align-middle" style={{ backgroundColor: sceneColor(s0.scene).dot }} />{s0.scene || '–'}
                  </span>
                </button>
              );
            })}
          </div>
        </Track>

        <Track label="MUSIC">
          <div className="relative h-7">
            {music.map((m, i) => {
              const ms = musicStyle(m.mood), silent = m.mood === 'silence';
              return (
                <button key={i} data-tl-mark onMouseDown={() => pickAt(m.t + 0.01)} title={`${m.mood} · ${m.t.toFixed(1)}–${m.end.toFixed(1)} s`}
                  style={{ left: `calc(${pct(m.t)} + 1px)`, width: `calc(${pct(m.end - m.t)} - 3px)`, background: silent ? 'transparent' : ms.trackBg, borderColor: i === curMusic ? '#FFFFFF' : ms.trackBorder, borderStyle: silent ? 'dashed' : 'solid' }}
                  className="absolute top-0 h-7 px-2 rounded-lg border text-left truncate text-white/90 font-medium hover:brightness-125 transition flex items-center justify-between gap-1">
                  <span className="truncate">{m.mood}</span>
                  {i === curMusic && playing && !silent && <SpectrumBars active color="#FFFFFF" count={3} height={10} />}
                </button>
              );
            })}
            {!music.length && <span className="text-slate-400 leading-7">No music bed yet: it is laid out by the score stage.</span>}
          </div>
        </Track>

        <Track label="SFX">
          <div className="relative h-6">
            {sfxShown.map((s, i) => s.label
              ? <button key={i} data-tl-mark onMouseDown={() => pickAt(s.t)} style={{ left: pct(s.t) }} title={`${s.name} · ${s.t.toFixed(2)} s`} className="absolute top-0.5 -translate-x-1 px-2 py-0.5 rounded-full bg-amber-500/[0.18] border border-amber-400/45 text-[10px] text-amber-200 whitespace-nowrap hover:bg-amber-500/30 shadow-[0_0_10px_rgba(245,158,11,0.2)] transition">◆ {s.name}</button>
              : <button key={i} data-tl-mark onMouseDown={() => pickAt(s.t)} style={{ left: pct(s.t) }} title={`${s.name} · ${s.t.toFixed(2)} s`} aria-label={`SFX ${s.name} at ${s.t.toFixed(2)} s`} className="absolute -top-0.5 w-6 h-6 -translate-x-3 grid place-items-center group"><span className="w-2 h-2 rotate-45 bg-amber-400 shadow-[0_0_6px_#FBBF24] group-hover:scale-150 transition" /></button>)}
            {!sfx.length && <span className="text-slate-400 leading-6">No sound effects placed.</span>}
          </div>
        </Track>
      </div>
      </div>
    </section>
  );
}

function Track({ label, h = 'py-2.5', children }) {
  return (
    <div className="flex items-stretch">
      <div className={`w-24 px-4 ${h} sticky left-0 z-30 bg-[#0D101D] text-slate-400 font-semibold border-r border-white/[0.07] shrink-0 flex items-center`}>{label}</div>
      <div className="flex-1 px-4 py-2.5 min-w-0">{children}</div>
    </div>
  );
}
