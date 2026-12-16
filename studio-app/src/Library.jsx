import { useEffect, useMemo, useRef, useState } from 'react';
import { api, useData } from './api.js';
import { Pills } from './ui.jsx';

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
    <div className={`relative mx-auto rounded-2xl overflow-hidden border-2 border-white/15 bg-black shadow-[0_0_30px_rgba(139,92,246,0.25)] ${format === '16:9' ? 'w-full aspect-video' : 'w-[200px] aspect-[9/16]'}`}>
      <iframe ref={frame} src={src} title="plugin preview" key={src} className="absolute inset-0 w-full h-full border-0" />
      {!ready && <div className="absolute inset-0 grid place-items-center text-xs text-slate-400">Loading…</div>}
    </div>
  );
}

export default function Library() {
  const [lib] = useData('/api/library');
  const [page, setPage] = useState(null), [kind, setKind] = useState('set'), [sel, setSel] = useState(null), [format, setFormat] = useState('9:16');
  useEffect(() => { api.post('/api/library/preview').then((r) => setPage(r.page)); }, []);
  if (!lib) return <div className="text-xs text-slate-400">Loading the library…</div>;
  const items = (lib.kinds[kind] || []).filter((e) => !e.manifest.hidden);
  const cur = items.find((e) => e.name === sel) || items[0];
  return (
    <div className="space-y-5">
      <Pills items={KINDS.map(([k, l]) => [k, l, (lib.kinds[k] || []).filter((e) => !e.manifest.hidden).length])} value={kind} onChange={(k) => { setKind(k); setSel(null); }} className="flex-wrap" />
      <div className="grid grid-cols-1 md:grid-cols-[1fr_300px] gap-5 items-start">
        <div className="glass-panel rounded-3xl border border-white/[0.10] overflow-hidden divide-y divide-white/[0.06]">
          {items.map((e) => (
            <button key={e.name} onClick={() => setSel(e.name)} className={`w-full px-5 py-3 text-left flex flex-col gap-0.5 transition ${cur && e.name === cur.name ? 'bg-gradient-to-r from-violet-500/15 via-indigo-500/[0.08] to-transparent' : 'hover:bg-white/[0.03]'}`}>
              <b className="text-[13px] text-white">{e.name}</b>
              {e.manifest.describe && e.manifest.describe !== e.name && <span className="text-[11px] text-slate-300">{e.manifest.describe}</span>}
              <span className="text-[10px] font-mono text-slate-400">
                {kind === 'set' && e.manifest.wideSafe ? '16:9 ready · ' : ''}{e.manifest.layer ? `${e.manifest.layer} · ` : ''}{(e.manifest.tags || []).join(', ')}{(e.manifest.tags || []).length ? ' · ' : ''}<span className="mono">{e.file}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="glass-panel rounded-3xl border border-white/[0.10] p-5 space-y-4 md:sticky md:top-6">
          {cur && <>
            <div className="row"><h2 className="grow text-sm font-bold text-white">{cur.name}</h2><Pills size="sm" mono items={[['9:16', '9:16'], ['16:9', '16:9']]} value={format} onChange={setFormat} /></div>
            {page && <LivePreview page={page} kind={kind} name={cur.name} format={format} />}
            <pre tabIndex={0} aria-label="Plugin manifest" className="log !max-h-48">{JSON.stringify(cur.manifest, null, 2)}</pre>
          </>}
          <p className="text-[11px] text-slate-400">Add a plugin: drop a file into <span className="mono">studio/library/{kind === 'fx' ? 'fx' : kind + 's'}/</span> (see docs/LIBRARY.md). It appears here, in the script editor and in the writer's prompt without any other change.</p>
        </div>
      </div>
    </div>
  );
}
