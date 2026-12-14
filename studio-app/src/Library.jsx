import { useEffect, useMemo, useRef, useState } from 'react';
import { api, useData } from './api.js';

// The plugin library (studio/library/**): every set, mood, action, motion, effect, overlay and prop, with its
// manifest and a live, looping preview in either frame. A new plugin file shows up here on reload.
const KINDS = [['set', 'Sets'], ['action', 'Actions'], ['mood', 'Moods'], ['motion', 'Motions'], ['fx', 'Effects'], ['overlay', 'Overlays'], ['prop', 'Props']];

function LivePreview({ page, kind, name, format }) {
  const frame = useRef(null), [ready, setReady] = useState(false);
  const src = useMemo(() => `${page}?kind=${kind}&name=${encodeURIComponent(name)}&format=${format}&v=${Date.now()}`, [page, kind, name, format]);
  useEffect(() => {
    setReady(false);
    let alive = true, raf = 0; const t0 = performance.now();
    const loop = () => {
      if (!alive) return;
      const w = frame.current && frame.current.contentWindow;
      if (w && w.READY) { setReady(true); try { w.renderAt(((performance.now() - t0) / 1000) % 4, 'none', 0.4); } catch (e) { /* the plugin threw: shown as a blank frame */ } }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [src]);
  return (
    <div className={`libscreen ${format === '16:9' ? 'land' : 'port'}`}>
      <iframe ref={frame} src={src} title="plugin preview" key={src} />
      {!ready && <div className="loading">Loading…</div>}
    </div>
  );
}

export default function Library() {
  const [lib] = useData('/api/library');
  const [page, setPage] = useState(null), [kind, setKind] = useState('set'), [sel, setSel] = useState(null), [format, setFormat] = useState('9:16');
  useEffect(() => { api.post('/api/library/preview').then((r) => setPage(r.page)); }, []);
  if (!lib) return <div className="muted">Loading the library…</div>;
  const items = (lib.kinds[kind] || []).filter((e) => !e.manifest.hidden);
  const cur = items.find((e) => e.name === sel) || items[0];
  return (
    <div className="library">
      <div className="row wrap tabs">
        {KINDS.map(([k, l]) => <button key={k} className={k === kind ? 'on' : ''} onClick={() => { setKind(k); setSel(null); }}>{l} <span className="muted small">{(lib.kinds[k] || []).filter((e) => !e.manifest.hidden).length}</span></button>)}
      </div>
      <div className="libgrid">
        <div className="cards">
          {items.map((e) => (
            <button key={e.name} className={`libcard ${cur && e.name === cur.name ? 'on' : ''}`} onClick={() => setSel(e.name)}>
              <b>{e.name}</b>
              {e.manifest.describe && e.manifest.describe !== e.name && <span className="small">{e.manifest.describe}</span>}
              <span className="small muted">
                {kind === 'set' && e.manifest.wideSafe ? '16:9 ready · ' : ''}{e.manifest.layer ? `${e.manifest.layer} · ` : ''}{(e.manifest.tags || []).join(', ')}{(e.manifest.tags || []).length ? ' · ' : ''}<span className="mono">{e.file}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="card side">
          {cur && <>
            <div className="row"><h3>{cur.name}</h3><span className="grow" />
              {['9:16', '16:9'].map((f) => <button key={f} className={`ghost small ${format === f ? 'on' : ''}`} onClick={() => setFormat(f)}>{f}</button>)}
            </div>
            {page && <LivePreview page={page} kind={kind} name={cur.name} format={format} />}
            <pre className="small mono manifest">{JSON.stringify(cur.manifest, null, 2)}</pre>
          </>}
          <p className="muted small">Add a plugin: drop a file into <span className="mono">studio/library/{kind === 'fx' ? 'fx' : kind + 's'}/</span> (see docs/LIBRARY.md). It appears here, in the script editor and in the writer's prompt without any other change.</p>
        </div>
      </div>
    </div>
  );
}
