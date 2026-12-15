// Audio & Assets Hub: the samples the sound stage prefers over its synthesized sounds (drag & drop upload,
// normalized by the server; revert to synth), the catalogue the writer may use, what future episodes are
// missing (missing-assets.json) and the plugin library.
import { useRef, useState } from 'react';
import { useData } from './api.js';
import Modal from './Modal.jsx';
import Library from './Library.jsx';

const SRC = { cc0: ['CC0 Sample', 'ok'], custom: ['Custom', 'info'], synth: ['Synth', 'muted'] };
const fmtLen = (s) => (s == null ? '' : s >= 10 ? `${Math.round(s)} s` : `${s.toFixed(2)} s`);

async function upload(kind, name, file) {
  const r = await fetch(`/api/audio/${kind}/${name}`, { method: 'PUT', headers: { 'x-filename': encodeURIComponent(file.name), 'content-type': 'application/octet-stream' }, body: file });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `${r.status}`);
  return j;
}

export default function Assets() {
  const [audio, reload] = useData('/api/audio');
  const [mis] = useData('/api/missing-assets');
  const [cfg] = useData('/api/config');
  const [playing, setPlaying] = useState(null), [busy, setBusy] = useState(null), [msg, setMsg] = useState(null), [pending, setPending] = useState(null), [revert, setRevert] = useState(null), [over, setOver] = useState(null);
  const player = useRef(null);
  const all = audio ? [...audio.music, ...audio.sfx] : [];

  const play = (x) => {
    const a = player.current; if (!a || !x.url) return;
    if (playing === `${x.kind}/${x.name}`) { a.pause(); setPlaying(null); return; }
    a.src = x.url; a.currentTime = 0; a.play(); setPlaying(`${x.kind}/${x.name}`);
  };
  const send = async (kind, name, file) => {
    setBusy(`${kind}/${name}`); setMsg(null);
    try { const r = await upload(kind, name, file); setMsg({ ok: true, text: `${kind}/${r.file}: normalized to 44.1 kHz, peak ${r.peak} dBFS, ${r.trimmed > 0 ? `${r.trimmed} s of leading silence trimmed, ` : ''}${fmtLen(r.duration)} · SOURCES.md updated` }); reload(); }
    catch (e) { setMsg({ ok: false, text: `${kind}/${name}: ${e.message}` }); }
    finally { setBusy(null); setPending(null); }
  };
  // a dropped file: its name picks the sound when it matches one (whoosh.wav → sfx/whoosh), else ask
  const dropped = (file, target) => {
    if (!file) return;
    if (!/\.(mp3|wav)$/i.test(file.name)) { setMsg({ ok: false, text: `${file.name}: only .mp3 or .wav files` }); return; }
    if (target) return send(target.kind, target.name, file);
    const base = file.name.replace(/\.[^.]+$/, '').toLowerCase();
    const hit = all.find((x) => x.name === base);
    setPending({ file, kind: hit ? hit.kind : 'sfx', name: hit ? hit.name : '' });
  };
  const doRevert = async () => {
    const x = revert; setRevert(null); setBusy(`${x.kind}/${x.name}`);
    try { await fetch(`/api/audio/${x.kind}/${x.name}`, { method: 'DELETE' }).then(async (r) => { if (!r.ok) throw new Error((await r.json()).error); }); setMsg({ ok: true, text: `${x.kind}/${x.name}: back to the synthesized sound` }); reload(); }
    catch (e) { setMsg({ ok: false, text: e.message }); } finally { setBusy(null); }
  };

  const rows = Object.entries((mis && mis.assets) || {}).sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]));
  const C = (cfg && cfg.catalog) || {};

  return (
    <main className="page assets">
      <header className="page-head">
        <div><h1>Audio &amp; Assets</h1><span className="muted">samples the mix prefers over synthesized sound · the catalogue · what stories are still missing</span></div>
        {audio && <div className="src-counts"><span className="badge ok">{audio.counts.cc0} CC0</span><span className="badge info">{audio.counts.custom} custom</span><span className="badge muted">{audio.counts.synth} synth</span></div>}
      </header>
      <audio ref={player} onEnded={() => setPlaying(null)} />

      <section className="card audio-hub">
        <div className="section-head"><h2>Audio Manager</h2><span className="muted small">assets/audio/ · everything without a file is synthesized in code, so an episode always has a full soundtrack</span></div>
        <div className={`dropzone ${over === 'zone' ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver('zone'); }} onDragLeave={() => setOver(null)}
          onDrop={(e) => { e.preventDefault(); setOver(null); dropped(e.dataTransfer.files[0]); }}>
          <b>Drop an .mp3 or .wav here</b>
          <span className="muted small">or onto a row to replace that sound · named like the sound (e.g. <code>alarm.wav</code>) it finds its row by itself</span>
          <span className="small">FFmpeg on the server: 44.1 kHz · leading silence under −50 dB trimmed · peak −1 dBFS · music → MP3 192 kbps, sfx → 16-bit WAV · SOURCES.md updated</span>
          <label className="ghost small btn-file">Choose file…<input type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" onChange={(e) => { dropped(e.target.files[0]); e.target.value = ''; }} /></label>
          <span className="cost-tag free">FREE · no API</span>
        </div>
        {msg && <div className={`hub-msg ${msg.ok ? 'ok' : 'err'}`}>{msg.ok ? '✓' : '✗'} {msg.text}</div>}
        {!audio ? <div className="muted">Loading…</div> : (
          <div className="audio-tables">
            <SoundTable title="Music moods" note="looped or trimmed per section ('silence' needs no file)" list={audio.music} {...{ playing, play, busy, over, setOver, dropped, setRevert }} />
            <SoundTable title="Sound effects" note="played from their start, cut to the event" list={audio.sfx} {...{ playing, play, busy, over, setOver, dropped, setRevert }} />
          </div>
        )}
      </section>

      <div className="assets-grid">
        <section className="card catalogue">
          <div className="section-head"><h2>Catalogue</h2><span className="muted small">the only things a script may show (pipeline/catalog.js)</span></div>
          {[['Scenes', C.scenes], ['Actions', C.actions], ['Moods', C.moods], ['Props', C.props], ['Objects', C.objects], ['Effects', C.fx]].map(([l, xs]) => (
            <div key={l} className="cat-row"><span className="hlabel">{l} <i>{(xs || []).length}</i></span><div className="chips">{(xs || []).map((x) => <span key={x} className="chip">{x}</span>)}</div></div>
          ))}
        </section>
        <section className="card missing">
          <div className="section-head"><h2>Missing assets</h2><span className="muted small">episodes/missing-assets.json · narration never mentions them</span></div>
          {!rows.length ? <div className="empty">Nothing missing: every story fits the catalogue.</div> : (
            <table className="table"><thead><tr><th>Asset a story asked for</th><th>Count</th><th>Episodes</th></tr></thead>
              <tbody>{rows.map(([name, r]) => <tr key={name}><td>{name}</td><td><span className="badge info">{r.count}</span></td><td className="muted small">{(r.episodes || []).join(', ')}</td></tr>)}</tbody></table>
          )}
          {mis && mis.updated && <div className="muted small">updated {new Date(mis.updated).toLocaleString()}</div>}
        </section>
      </div>

      <details className="lib-wrap"><summary><h2>Plugin library</h2><span className="muted small">sets, moods, actions, motions, effects, overlays and props with a live preview</span></summary><Library /></details>

      {pending && (
        <Modal title="Which sound does this replace?" tone="free" onClose={() => setPending(null)}
          actions={<><button className="ghost" onClick={() => setPending(null)}>Cancel</button><button className="btn free" disabled={!pending.name || !!busy} onClick={() => send(pending.kind, pending.name, pending.file)}>Upload &amp; normalize (FREE)</button></>}>
          <p><b>{pending.file.name}</b> <span className="muted small">{(pending.file.size / 1024).toFixed(0)} KB</span></p>
          <div className="row">
            <select value={pending.kind} onChange={(e) => setPending({ ...pending, kind: e.target.value, name: '' })}><option value="sfx">sound effect</option><option value="music">music mood</option></select>
            <select value={pending.name} onChange={(e) => setPending({ ...pending, name: e.target.value })}><option value="">choose…</option>{(audio ? audio[pending.kind] : []).map((x) => <option key={x.name} value={x.name}>{x.name} ({SRC[x.source][0]})</option>)}</select>
          </div>
          <p className="muted small">Only CC0 or royalty-free sounds you may use commercially. The upload replaces the current file; “Revert to synth” brings the synthesized sound back.</p>
        </Modal>
      )}
      {revert && (
        <Modal title={`Revert ${revert.kind}/${revert.name} to synth?`} onClose={() => setRevert(null)}
          actions={<><button className="ghost" onClick={() => setRevert(null)}>Cancel</button><button onClick={doRevert}>Delete the file, use the synth</button></>}>
          <p>Deletes <code>assets/audio/{revert.kind}/{revert.file}</code> and its SOURCES.md row. The next sound stage synthesizes “{revert.name}” in code.</p>
        </Modal>
      )}
    </main>
  );
}

function SoundTable({ title, note, list, playing, play, busy, over, setOver, dropped, setRevert }) {
  return (
    <div className="sound-table">
      <div className="st-head"><h3>{title} <span className="muted small">{list.length}</span></h3><span className="muted small">{note}</span></div>
      <table className="table">
        <thead><tr><th /><th>Sound</th><th>Used for</th><th>Source</th><th>Length</th><th /></tr></thead>
        <tbody>
          {list.map((x) => {
            const id = `${x.kind}/${x.name}`, [label, tone] = SRC[x.source];
            return (
              <tr key={id} className={`${over === id ? 'over' : ''} ${busy === id ? 'busy' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(id); }} onDragLeave={() => setOver(null)}
                onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(null); dropped(e.dataTransfer.files[0], x); }}>
                <td><button className={`playbtn ${playing === id ? 'on' : ''}`} disabled={!x.url} title={x.url ? 'play' : 'synthesized in code: no file to play'} onClick={() => play(x)}>{playing === id ? '❚❚' : '▶'}</button></td>
                <td><b>{x.name}</b>{x.file && <div className="muted small mono">{x.file}</div>}</td>
                <td className="muted small">{x.usedFor}</td>
                <td><span className={`badge ${tone}`}>{label}</span>{x.credit && <div className="small muted">{x.credit.author}</div>}{x.original && <div className="small muted">{x.original}</div>}</td>
                <td className="mono small">{busy === id ? 'normalizing…' : x.file ? `${fmtLen(x.duration)}${x.rate ? ` · ${x.rate / 1000} kHz` : ''}` : '–'}</td>
                <td className="acts">
                  <label className="ghost small btn-file" title="upload a replacement">Replace<input type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" onChange={(e) => { dropped(e.target.files[0], x); e.target.value = ''; }} /></label>
                  {x.source === 'custom' && <button className="ghost small" onClick={() => setRevert(x)}>Revert to synth</button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
