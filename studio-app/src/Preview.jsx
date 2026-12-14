import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';

// The film itself, drawn live in the browser by the same code the renderer uses (window.renderAt in the
// episode's build page), kept in sync with the mixed soundtrack. No render needed to watch a cut.
export default function Preview({ slug, audio }) {
  const frame = useRef(null), au = useRef(null), raf = useRef(0), lastT = useRef(-1), scale = useRef(0.5);
  const [page, setPage] = useState(null), [ready, setReady] = useState(false), [err, setErr] = useState(null);
  const [t, setT] = useState(0), [playing, setPlaying] = useState(false), [tl, setTl] = useState(null), [fps, setFps] = useState(0);

  useEffect(() => {
    api.post(`/api/episodes/${slug}/stage`).then((r) => setPage(`${r.page}?v=${Date.now()}`), (e) => setErr(e.message));
    fetch(`/ep/${slug}/timeline.json?v=${Date.now()}`).then((r) => r.json()).then(setTl, () => {});
  }, [slug]);

  // wait for the page's fonts and textures, then draw frames on demand
  useEffect(() => {
    if (!page) return;
    let alive = true, n = 0, t0 = performance.now();
    const loop = () => {
      if (!alive) return;
      const w = frame.current && frame.current.contentWindow;
      if (w && w.READY) {
        if (!ready) setReady(true);
        const a = au.current, now = a && !a.paused ? a.currentTime : null;
        const want = now != null ? now : lastT.current < 0 ? 0 : null;
        if (want != null && Math.abs(want - lastT.current) > 0.001) {
          const s = performance.now();
          try { w.renderAt(want, 'none', scale.current); } catch (e) { setErr(String(e)); }
          const dt = performance.now() - s;
          scale.current = dt > 70 ? Math.max(0.25, scale.current * 0.85) : dt < 25 ? Math.min(0.6, scale.current * 1.05) : scale.current;
          lastT.current = want; n++;
          if (now != null) setT(now);
        }
        if (performance.now() - t0 > 1000) { setFps(n); n = 0; t0 = performance.now(); }
      }
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(raf.current); };
  }, [page, ready]);

  const seek = (x) => {
    const w = frame.current && frame.current.contentWindow;
    setT(x); if (au.current) au.current.currentTime = x;
    if (w && w.READY && au.current && au.current.paused) { w.renderAt(x, 'none', Math.max(scale.current, 0.5)); lastT.current = x; }
  };
  const toggle = () => { const a = au.current; if (!a) return; if (a.paused) { a.play(); setPlaying(true); } else { a.pause(); setPlaying(false); } };
  useEffect(() => {
    const k = (e) => { if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return; if (e.code === 'Space') { e.preventDefault(); toggle(); } if (e.code === 'ArrowLeft') seek(Math.max(0, t - 1)); if (e.code === 'ArrowRight') seek(t + 1); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });

  const D = tl ? tl.DURATION : 60;
  const shots = tl ? tl.SHOTS : [];
  const cur = shots.findIndex((s, i) => t >= s.at && (i === shots.length - 1 || t < shots[i + 1].at));
  const words = tl ? tl.WORDS.filter(([, a, b]) => a <= t + 1.2 && b >= t - 1.2) : [];

  if (err) return <div className="err">{err}</div>;
  return (
    <div className={`preview ${tl && tl.format === '16:9' ? 'land' : ''}`}>
      <div className="screen">
        {page && <iframe ref={frame} src={page} title="preview" />}
        {!ready && <div className="loading">Loading the studio…</div>}
        <audio ref={au} src={audio} preload="auto" onEnded={() => setPlaying(false)} />
        <div className="transport">
          <button onClick={toggle} disabled={!ready}>{playing ? '❚❚' : '▶'}</button>
          <input type="range" min={0} max={D} step={0.01} value={t} onChange={(e) => seek(+e.target.value)} />
          <span className="small mono">{t.toFixed(1)} / {D.toFixed(1)} s</span>
          <span className="small muted">{fps ? `${fps} fps` : ''}</span>
        </div>
        <div className="small muted words">{words.map(([w, a], i) => <span key={i} className={a <= t ? 'said' : ''}>{w} </span>)}</div>
      </div>
      <div className="shots">
        <div className="small muted">Shots ({shots.length}) · space = play, ←/→ = 1 s</div>
        {shots.map((s, i) => (
          <button key={i} className={`shot ${i === cur ? 'on' : ''}`} onClick={() => seek(s.at + 0.01)}>
            <span className="mono">{s.at.toFixed(1)}</span>
            <span><b>{s.scene}</b> · {s.mood} · {s.action}{s.motion && s.motion !== 'none' ? ` · ${s.motion}` : ''}</span>
            <span className="muted">{s.cam}{s.camMove ? `/${s.camMove}` : ''}{s.in && s.in !== 'cut' ? ` · ${s.in}` : ''}{s.fx && s.fx.length ? ` · ${s.fx.join(', ')}` : ''}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
