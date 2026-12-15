// Audio & Assets: what future episodes are waiting for (missing-assets.json) and the plugin library.
// The drag & drop audio manager comes in UI Sprint B.
import { useData } from './api.js';
import Library from './Library.jsx';

export default function Assets() {
  const [mis] = useData('/api/missing-assets');
  const rows = Object.entries((mis && mis.assets) || {}).sort((a, b) => b[1].count - a[1].count);
  return (
    <main className="page assets">
      <header className="page-head"><div><h1>Audio & Assets</h1><span className="muted">props the scripts ask for · scene and effect library</span></div></header>
      <section className="card">
        <div className="section-head"><h2>Missing assets</h2><span className="muted small">from missing-assets.json · narration never mentions them</span></div>
        {!rows.length ? <div className="empty">Nothing missing: every story fits the catalogue.</div> : (
          <table className="table"><thead><tr><th>Rekwizyt</th><th>Ile razy</th><th>Odcinki</th></tr></thead>
            <tbody>{rows.map(([name, r]) => <tr key={name}><td>{name}</td><td><span className="badge info">{r.count}</span></td><td className="muted small">{(r.episodes || []).join(', ')}</td></tr>)}</tbody></table>
        )}
      </section>
      <section className="lib-wrap"><Library /></section>
    </main>
  );
}
