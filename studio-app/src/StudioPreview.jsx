import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Seg, Menu, Icon } from './ui.jsx';
import { issuesByBeat } from './BeatsEditor.jsx';

// The pinned 9:16 phone: Live Canvas (the film drawn in the browser by the same code the renderer uses, from the
// UNSAVED script when the editor changed it) or the Final MP4. Safe-zone overlays and a mini-timeline: smooth
// proportional beat blocks (details in a hover tooltip), with thin music and sfx lanes underneath.
// Two iframes swap when a fresh live page is ready, so an edit never blanks the screen.
export const SAFE = ['off', 'tiktok', 'shorts'];
const SAFE_LABEL = { off: 'Off', tiktok: 'TT', shorts: 'YT' };
const SAFE_TITLE = { off: 'No overlay', tiktok: 'TikTok UI', shorts: 'YouTube Shorts UI' };
const MOOD_HUE = { bouncy: 45, sneaky: 270, tense: 0, sleepy: 220, sad: 205, heroic: 30, silence: 0 };

// per-beat time spans from the timeline's shots (a beat lasts from its first shot to its last shot's end)
export function beatSpans(shots) {
  const out = [];
  for (const s of shots || []) { const b = out[s.beat] || (out[s.beat] = { beat: s.beat, at: s.at, end: s.end }); b.at = Math.min(b.at, s.at); b.end = Math.max(b.end, s.end); }
  return out.filter(Boolean);
}

export default function StudioPreview({ ref, slug, page, audio, video, tl, mode, setMode, safe, setSafe, activeBeat, onBeat, status, land, check }) {
  const [tip, setTip] = useState(null);
  const frames = [useRef(null), useRef(null)], au = useRef(null), vid = useRef(null), raf = useRef(0), lastT = useRef(-1), scale = useRef(0.5);
  const [slots, setSlots] = useState([null, null]), [shown, setShown] = useState(0), [loaded, setLoaded] = useState([false, false]);
  const [ready, setReady] = useState(false), [t, setT] = useState(0), [playing, setPlaying] = useState(false), [err, setErr] = useState(null);
  const want = useRef(0); // the time the screen should show while paused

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

  // final MP4: the video element is the clock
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
  useImperativeHandle(ref, () => ({ seek, toggle, pause, time: () => want.current }));
  useEffect(() => { pause(); }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const music = tl && tl.MUSIC ? tl.MUSIC.map((m, i) => ({ ...m, end: i < tl.MUSIC.length - 1 ? tl.MUSIC[i + 1].t : D })) : [];
  const pct = (x) => `${(100 * x) / D}%`;
  const hasLive = !!page, hasVideo = !!video;
  const bad = new Set(Object.keys(issuesByBeat(check).by).map(Number));
  const tipAt = (e) => { const r = e.currentTarget.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), at = x * D; const k = beats.findIndex((b) => at >= b.at && at < b.end); setTip({ x: x * 100, at, k }); };

  return (
    <div className="studio-preview">
      <div className="pv-bar">
        <Seg label="Source" value={mode} onChange={setMode} items={[['live', 'Canvas', !hasLive, 'Drawn in the browser from the current (unsaved) script'], ['final', 'MP4', !hasVideo, 'The rendered MP4']]} />
        <span className="grow" />
        <span className="label" title="Where the platform UI covers the video (S)">Safe</span>
        <Seg label="Safe zones" value={safe} onChange={setSafe} items={SAFE.map((s) => [s, SAFE_LABEL[s], false, SAFE_TITLE[s]])} />
        <Menu label={<Icon name="Keyboard" />} className="small icon quiet" title="Keyboard shortcuts" width={220}>
          <div className="keys"><kbd>Space</kbd><span>play / pause</span><span><kbd><Icon name="ArrowLeft" size={11} /></kbd> <kbd><Icon name="ArrowRight" size={11} /></kbd></span><span>previous / next beat</span><kbd>S</kbd><span>cycle safe zones</span><kbd>Ctrl/Cmd S</kbd><span>save</span></div>
        </Menu>
      </div>

      <div className={`phone ${land ? 'land' : ''}`}>
        <div className="phone-screen">
          {mode === 'live' && slots.map((src, i) => src && <iframe key={i} ref={frames[i]} src={src} title={`live ${i}`} className={i === shown ? 'on' : ''} onLoad={() => setLoaded((l) => { const n = [...l]; n[i] = true; return n; })} />)}
          {mode === 'final' && hasVideo && <video ref={vid} src={video} playsInline onEnded={() => setPlaying(false)} onLoadedMetadata={(e) => { e.target.currentTime = want.current; }} />}
          {mode === 'live' && !hasLive && <div className="loading">{status || 'The live canvas needs a recorded voice.'}</div>}
          {mode === 'live' && hasLive && !ready && <div className="loading">Loading…</div>}
          {safe !== 'off' && <SafeZones kind={safe} />}
          {status && ready && <div className="sp-status">{status}</div>}
        </div>
      </div>
      {audio && <audio ref={au} src={audio} preload="auto" onEnded={() => setPlaying(false)} />}
      {err && <div className="err" style={{ marginTop: 8 }}>{err}</div>}

      <div className="transport">
        <button className="play" onClick={toggle} disabled={mode === 'live' ? !ready || !audio : !hasVideo} title="Play / pause (Space)">{playing ? <Icon name="Pause" fill="currentColor" /> : <Icon name="Play" fill="currentColor" />}</button>
        <span className="time num">{mmss1(t)} <span>/ {mmss1(D)}</span></span>
        <span className="grow" />
        <span className="muted small">{cur >= 0 ? `Beat ${cur + 1} of ${beats.length}` : ''}</span>
      </div>

      <div className="mini-tl" onMouseMove={tipAt} onMouseLeave={() => setTip(null)}
        onMouseDown={(e) => { const r = e.currentTarget.getBoundingClientRect(), at = ((e.clientX - r.left) / r.width) * D; const k = beats.findIndex((b) => at >= b.at && at < b.end); if (k >= 0 && onBeat) onBeat(k, true); seek(at); }}>
        <div className="tl-beats">
          {beats.map((b, i) => <span key={i} className={`tl-beat ${i === activeBeat ? 'on' : ''} ${i === cur ? 'cur' : ''} ${bad.has(i) ? 'err' : ''}`} style={{ left: pct(b.at), width: pct(b.end - b.at) }} />)}
        </div>
        <div className="tl-lane music">{music.map((m, i) => <span key={i} className={`tl-music ${m.mood}`} style={{ left: pct(m.t), width: pct(m.end - m.t), '--h': MOOD_HUE[m.mood] ?? 200 }} />)}</div>
        <div className="tl-lane sfx">{(tl && tl.SFX ? tl.SFX : []).map((s, i) => <i key={i} className="tl-sfx" style={{ left: pct(s.t) }} />)}</div>
        <div className="tl-head" style={{ left: pct(t) }} />
        {tip && <div className="tl-tip" style={{ left: `${Math.max(12, Math.min(88, tip.x))}%` }}>{tip.k >= 0 ? <>Beat {tip.k + 1} <span>· {beats[tip.k].at.toFixed(1)}–{beats[tip.k].end.toFixed(1)} s</span></> : <span>{tip.at.toFixed(1)} s</span>}{musicAt(music, tip.at) ? <span> · music: {musicAt(music, tip.at)}</span> : null}{sfxNear(tl, tip.at, D) ? <span> · {sfxNear(tl, tip.at, D)}</span> : null}</div>}
      </div>
    </div>
  );
}

const mmss1 = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const musicAt = (music, at) => { const m = music.find((x) => at >= x.t && at < x.end); return m && m.mood !== 'silence' ? m.mood : null; };
const sfxNear = (tl, at, D) => { const s = tl && tl.SFX ? tl.SFX.find((x) => Math.abs(x.t - at) < D / 120) : null; return s ? s.name : null; };

// where the platform's own UI covers the video (approximate, 1080×1920): keep faces and text out of the tint
function SafeZones({ kind }) {
  const z = kind === 'tiktok'
    ? { top: 8, bottom: 20, right: 13, rightTop: 38, rightBottom: 20, label: 'TikTok' }
    : { top: 7, bottom: 24, right: 14, rightTop: 46, rightBottom: 24, label: 'YouTube Shorts' };
  return (
    <div className={`safe ${kind}`}>
      <div className="sz top" style={{ height: `${z.top}%` }}><span>{z.label} · status / tabs</span></div>
      <div className="sz bottom" style={{ height: `${z.bottom}%` }}><span>caption · @handle · sound</span></div>
      <div className="sz right" style={{ width: `${z.right}%`, top: `${z.rightTop}%`, bottom: `${z.rightBottom}%` }}><i /><i /><i /><i /></div>
    </div>
  );
}
