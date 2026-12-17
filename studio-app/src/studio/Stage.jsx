import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Icon, SpectrumBars } from '../ui.jsx';
import { SAFE, beatSpans, mmss1 } from './util.js';

// Tier 1, left: the glowing 9:16 stage. Live = the film drawn in the browser by the same code the renderer uses,
// from the UNSAVED script; MP4 = the rendered file. Two iframes swap when a fresh live page is ready, so an edit
// never blanks the screen. The mood halo and the phone glow follow the current beat's music.
const SAFE_LABEL = { off: 'Off', tiktok: 'TT', shorts: 'YT' };
const SAFE_TITLE = { off: 'No overlay', tiktok: 'TikTok UI', shorts: 'YouTube Shorts UI' };

export default function Stage({ ref, page, audio, video, tl, mode, setMode, safe, setSafe, activeBeat, onBeat, onPrev, onNext, status, land, style, onPlaying }) {
  const frames = [useRef(null), useRef(null)], au = useRef(null), vid = useRef(null), raf = useRef(0), lastT = useRef(-1), scale = useRef(0.5);
  const [slots, setSlots] = useState([null, null]), [shown, setShown] = useState(0), [loaded, setLoaded] = useState([false, false]);
  const [ready, setReady] = useState(false), [t, setT] = useState(0), [playing, setPlaying] = useState(false), [err, setErr] = useState(null);
  const want = useRef(0); // the time the screen should show while paused
  useEffect(() => { if (onPlaying) onPlaying(playing); }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps

  // a new page (first load or a live edit) goes into the hidden slot; the loop promotes it once it is READY
  useEffect(() => {
    if (!page) return;
    const target = slots[shown] ? 1 - shown : shown;
    setSlots((s) => { const n = [...s]; n[target] = page; return n; });
    setLoaded((l) => { const n = [...l]; n[target] = false; return n; });
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

  const win = (i) => frames[i].current && frames[i].current.contentWindow;
  const draw = (w, x, sc) => { try { w.renderAt(x, 'none', sc); setErr(null); } catch (e) { setErr(String(e.message || e)); } };

  useEffect(() => {
    if (mode !== 'live') return;
    let alive = true;
    const loop = () => {
      if (!alive) return;
      const other = 1 - shown, wo = win(other);
      if (slots[other] && loaded[other] && wo && wo.READY) { // promote the fresh page
        draw(wo, want.current, 0.5); lastT.current = want.current; setShown(other); setReady(true);
        setSlots((sl) => { const n = [...sl]; n[shown] = null; return n; }); alive = false; return;
      }
      const w = win(shown);
      if (w && w.READY && loaded[shown]) {
        if (!ready) setReady(true);
        const a = au.current, now = a && !a.paused ? a.currentTime : null;
        const x = now != null ? now : want.current;
        if (Math.abs(x - lastT.current) > 0.001) {
          const s = performance.now(); draw(w, x, now != null ? scale.current : Math.max(0.5, scale.current));
          const dt = performance.now() - s;
          scale.current = dt > 70 ? Math.max(0.25, scale.current * 0.85) : dt < 25 ? Math.min(0.6, scale.current * 1.05) : scale.current;
          lastT.current = x;
          if (now != null) { want.current = now; setT(now); }
        }
      }
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(raf.current); };
  }, [slots, loaded, shown, mode, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // MP4: the video element is the clock
  useEffect(() => {
    if (mode !== 'final') return;
    let alive = true;
    const loop = () => { if (!alive) return; const v = vid.current; if (v && !v.paused) { want.current = v.currentTime; setT(v.currentTime); } raf.current = requestAnimationFrame(loop); };
    raf.current = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(raf.current); };
  }, [mode]);

  const D = (tl && tl.DURATION) || 60;
  const beats = tl ? tl.beats || beatSpans(tl.SHOTS) : [];
  const cur = beats.findIndex((b, i) => t >= b.at && (i === beats.length - 1 || t < beats[i + 1].at));
  useEffect(() => { if (cur >= 0 && cur !== activeBeat && playing) onBeat && onBeat(cur, true); }, [cur]); // eslint-disable-line react-hooks/exhaustive-deps

  const pause = () => { if (au.current) au.current.pause(); if (vid.current) vid.current.pause(); setPlaying(false); };
  const seek = (x) => {
    x = Math.max(0, Math.min(D - 0.01, x)); want.current = x; setT(x);
    if (au.current) au.current.currentTime = x;
    if (vid.current) vid.current.currentTime = x;
  };
  const toggle = () => {
    const m = mode === 'final' ? vid.current : au.current;
    if (!m) return;
    if (m.paused) { m.currentTime = want.current; m.play(); setPlaying(true); } else { m.pause(); setPlaying(false); }
  };
  useImperativeHandle(ref, () => ({ seek, toggle, pause, time: () => want.current, duration: () => D }));
  useEffect(() => { pause(); }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasLive = !!page, hasVideo = !!video;
  const canPlay = mode === 'live' ? ready && !!audio : hasVideo;
  const sw = (on) => `px-2.5 py-1 rounded-lg transition disabled:opacity-35 ${on}`;
  return (
    <div className="relative bg-[#070912]/90 stage-dots p-5 border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col items-center justify-start gap-4 overflow-clip">
      {/* the stage and its transport stay in view while the controls column scrolls */}
      <div className="relative z-10 w-full flex flex-col items-center gap-4 lg:sticky lg:top-[84px]">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-72 rounded-full blur-[64px] pointer-events-none transition-all duration-500" style={{ backgroundColor: style.glow }} />

      <div className="relative z-10 w-full flex items-center justify-between gap-2 text-[11px]">
        <div className="flex p-0.5 rounded-xl bg-black/50 border border-white/[0.10]" role="group" aria-label="Source">
          {[['live', 'Live', !hasLive, 'Drawn in the browser from the current (unsaved) script'], ['final', 'MP4', !hasVideo, 'The rendered MP4']].map(([k, l, off, title]) => (
            <button key={k} disabled={off} title={title} onClick={() => setMode(k)} className={sw(`font-medium ${mode === k ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow-sm' : 'text-slate-400 hover:text-white'}`)}>{l}</button>
          ))}
        </div>
        <div className="flex p-0.5 rounded-xl bg-black/50 border border-white/[0.10] font-mono" role="group" aria-label="Safe zones (S)">
          {SAFE.map((z) => <button key={z} title={`${SAFE_TITLE[z]} (S)`} onClick={() => setSafe(z)} className={sw(safe === z ? 'bg-cyan-400 text-[#07080F] font-bold shadow-[0_0_12px_rgba(34,211,238,0.5)]' : 'text-slate-400 hover:text-white')}>{SAFE_LABEL[z]}</button>)}
        </div>
      </div>

      <div className={`relative z-10 ${land ? 'w-full aspect-video rounded-2xl' : 'w-full max-w-[288px] 2xl:max-w-[340px] aspect-[9/16] rounded-[24px]'} overflow-hidden border-2 border-white/15 bg-black transition-shadow duration-500`}
        style={{ boxShadow: `0 24px 60px rgba(0,0,0,0.85), 0 0 36px ${style.glow}` }}>
        {mode === 'live' && slots.map((src, i) => src && <iframe key={i} ref={frames[i]} src={src} title={`live ${i}`} className={`absolute inset-0 w-full h-full border-0 bg-black ${i === shown ? 'opacity-100 z-[1]' : 'opacity-0'}`} onLoad={() => setLoaded((l) => { const n = [...l]; n[i] = true; return n; })} />)}
        {mode === 'final' && hasVideo && <video ref={vid} src={video} playsInline className="absolute inset-0 w-full h-full z-[1] bg-black" onEnded={() => setPlaying(false)} onLoadedMetadata={(e) => { e.target.currentTime = want.current; }} />}
        {mode === 'live' && !hasLive && <div className="absolute inset-0 z-[3] grid place-items-center p-6 text-center text-xs text-slate-400">{status || 'The live canvas needs a recorded voice.'}</div>}
        {mode === 'live' && hasLive && !ready && <div className="absolute inset-0 z-[3] grid place-items-center text-xs text-slate-400">Loading…</div>}
        {safe !== 'off' && <SafeZones kind={safe} />}
        {status && ready && <div className="absolute left-2 right-2 bottom-2 z-[4] px-2 py-1 rounded-lg bg-black/80 text-[10px] text-slate-300">{status}</div>}
      </div>
      {audio && <audio ref={au} src={audio} preload="auto" onEnded={() => setPlaying(false)} />}
      {err && <div className="relative z-10 err w-full">{err}</div>}

      <div className="relative z-10 w-full flex items-center justify-between pt-1">
        <div className="flex items-center gap-2">
          <button onClick={onPrev} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition" title="Previous beat (←)"><Icon name="SkipBack" size={14} /></button>
          <button onClick={toggle} disabled={!canPlay} title="Play / pause (Space)" aria-label={playing ? 'Pause' : 'Play'} data-playing={playing ? 1 : 0}
            className="w-9 h-9 rounded-full bg-gradient-to-br from-cyan-400 to-sky-500 hover:brightness-110 text-[#07080F] flex items-center justify-center shadow-[0_0_20px_rgba(34,211,238,0.55)] transition disabled:opacity-40 disabled:shadow-none">
            {playing ? <Icon name="Pause" size={16} fill="currentColor" /> : <Icon name="Play" size={16} fill="currentColor" className="ml-0.5" />}
          </button>
          <button onClick={onNext} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition" title="Next beat (→)"><Icon name="SkipForward" size={14} /></button>
          <div className="pl-1"><SpectrumBars active={playing} color={style.bar} count={6} height={15} /></div>
        </div>
        <div className="font-mono text-[11px] text-slate-400"><span data-stage-time={t.toFixed(2)} className="text-cyan-300 font-semibold">{mmss1(t)}</span> / {mmss1(D)}</div>
      </div>
      </div>
    </div>
  );
}

// where the platform's own UI covers the video (approximate, 1080×1920): keep faces and text out of the tint
function SafeZones({ kind }) {
  const z = kind === 'tiktok'
    ? { top: 8, bottom: 20, right: 13, rightTop: 38, rightBottom: 20, label: 'TikTok' }
    : { top: 7, bottom: 24, right: 14, rightTop: 46, rightBottom: 24, label: 'YouTube Shorts' };
  const sz = `absolute flex items-center justify-center border border-dashed border-white/40 ${kind === 'tiktok' ? 'bg-rose-500/20' : 'bg-sky-500/20'}`;
  const lbl = 'text-[10px] font-semibold text-white text-center [text-shadow:0_1px_2px_#000]';
  return (
    <div data-safe={kind} className="absolute inset-0 z-[2] pointer-events-none">
      <div className={`${sz} left-0 right-0 top-0 border-t-0`} style={{ height: `${z.top}%` }}><span className={lbl}>{z.label} · status / tabs</span></div>
      <div className={`${sz} left-0 right-0 bottom-0 border-b-0`} style={{ height: `${z.bottom}%` }}><span className={lbl}>caption · @handle · sound</span></div>
      <div className={`${sz} right-0 flex-col justify-evenly border-r-0`} style={{ width: `${z.right}%`, top: `${z.rightTop}%`, bottom: `${z.rightBottom}%` }}>{[0, 1, 2, 3].map((i) => <i key={i} className="w-4 h-4 rounded-full bg-white/40" />)}</div>
    </div>
  );
}
