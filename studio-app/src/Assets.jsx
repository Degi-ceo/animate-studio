// Audio & Assets: the samples the sound stage prefers over its synthesized sounds (upload or drop anywhere on the
// window, or onto a row to replace that sound; normalized by the server; revert to synth), the catalogue the
// writer may use, what stories are still missing (missing-assets.json) and the plugin library.
import { useEffect, useRef, useState } from 'react';
import { useData } from './api.js';
import Modal from './Modal.jsx';
import Library from './Library.jsx';
import { Dot, Tabs } from './ui.jsx';

const SRC = { cc0: ['CC0 sample', 'ok'], custom: ['Custom', 'warn'], synth: ['Synth', 'muted'] };
const fmtLen = (s) => (s == null ? '' : s >= 10 ? `${Math.round(s)} s` : `${s.toFixed(2)} s`);
const NORMALIZE = 'Normalized on the server: 44.1 kHz, leading silence under −50 dB trimmed, peak −1 dBFS; music → MP3 192 kbps, sfx → 16-bit WAV; SOURCES.md updated';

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
  const [tab, setTab] = useState('music');
  const [playing, setPlaying] = useState(null), [busy, setBusy] = useState(null), [msg, setMsg] = useState(null), [pending, setPending] = useState(null), [revert, setRevert] = useState(null), [over, setOver] = useState(null), [dragging, setDragging] = useState(false);
  const player = useRef(null);
  const all = audio ? [...audio.music, ...audio.sfx] : [];

  const play = (x) => {
    const a = player.current; if (!a || !x.url) return;
    if (playing === `${x.kind}/${x.name}`) { a.pause(); setPlaying(null); return; }
    a.src = x.url; a.currentTime = 0; a.play(); setPlaying(`${x.kind}/${x.name}`);
  };
  const send = async (kind, name, file) => {
    setBusy(`${kind}/${name}`); setMsg(null);
    try { const r = await upload(kind, name, file); setMsg({ ok: true, text: `${kind}/${r.file} · peak ${r.peak} dBFS${r.trimmed > 0 ? ` · ${r.trimmed} s silence trimmed` : ''} · ${fmtLen(r.duration)}` }); reload(); }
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
    setPending({ file, kind: hit ? hit.kind : tab === 'music' ? 'music' : 'sfx', name: hit ? hit.name : '' });
  };
  const droppedRef = useRef(dropped); droppedRef.current = dropped;
  // drop anywhere on the window; a row that took the drop marks it handled
  useEffect(() => {
    let depth = 0;
    const has = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    const enter = (e) => { if (!has(e)) return; depth++; setDragging(true); };
    const leave = (e) => { if (!has(e)) return; depth = Math.max(0, depth - 1); if (!depth) setDragging(false); };
    const overW = (e) => { if (has(e)) e.preventDefault(); };
    const drop = (e) => { if (!has(e)) return; e.preventDefault(); depth = 0; setDragging(false); setOver(null); if (!e.__rowDrop) droppedRef.current(e.dataTransfer.files[0]); };
    addEventListener('dragenter', enter); addEventListener('dragleave', leave); addEventListener('dragover', overW); addEventListener('drop', drop);
    return () => { removeEventListener('dragenter', enter); removeEventListener('dragleave', leave); removeEventListener('dragover', overW); removeEventListener('drop', drop); };
  }, []);
  const doRevert = async () => {
    const x = revert; setRevert(null); setBusy(`${x.kind}/${x.name}`);
    try { await fetch(`/api/audio/${x.kind}/${x.name}`, { method: 'DELETE' }).then(async (r) => { if (!r.ok) throw new Error((await r.json()).error); }); setMsg({ ok: true, text: `${x.kind}/${x.name}: back to the synthesized sound` }); reload(); }
    catch (e) { setMsg({ ok: false, text: e.message }); } finally { setBusy(null); }
  };

  const rows = Object.entries((mis && mis.assets) || {}).sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]));
  const C = (cfg && cfg.catalog) || {};
  const rowProps = { playing, play, busy, over, setOver, dropped, setRevert };

  return (
    <main className="assets">
      <header className="topbar">
        <h1>Audio &amp; Assets</h1>
        <Tabs items={[['music', 'Music', audio ? audio.music.length : null], ['sfx', 'Sound Effects', audio ? audio.sfx.length : null], ['catalogue', 'Catalogue'], ['missing', 'Missing Assets', rows.length], ['plugins', 'Plugins']]} value={tab} onChange={setTab} />
        <span className="grow" />
        <label className="btn primary btn-file" title={`${NORMALIZE}. Or drop a file anywhere on this page, or onto a row to replace that sound.`}>Upload audio<input type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" onChange={(e) => { dropped(e.target.files[0]); e.target.value = ''; }} /></label>
      </header>
      <audio ref={player} onEnded={() => setPlaying(null)} />

      <div className="page">
        {msg && <div className="hub-msg" title={msg.ok ? NORMALIZE : ''}><Dot tone={msg.ok ? 'ok' : 'bad'} />{msg.text}<button className="x" onClick={() => setMsg(null)} aria-label="Dismiss">✕</button></div>}
        {(tab === 'music' || tab === 'sfx') && (!audio ? <div className="muted">Loading…</div> : <SoundTable list={audio[tab]} {...rowProps} />)}
        {tab === 'catalogue' && (
          <div>
            {[['Scenes', C.scenes], ['Actions', C.actions], ['Moods', C.moods], ['Props', C.props], ['Objects', C.objects], ['Effects', C.fx]].map(([l, xs]) => (
              <div key={l} className="cat-row"><span className="label">{l}<i>{(xs || []).length}</i></span><div className="chips">{(xs || []).map((x) => <span key={x}>{x}</span>)}</div></div>
            ))}
          </div>
        )}
        {tab === 'missing' && (!rows.length ? <div className="empty">Nothing missing: every story fits the catalogue.</div> : (
          <>
            <table className="table"><thead><tr><th>Asked for</th><th>Count</th><th>Episodes</th></tr></thead>
              <tbody>{rows.map(([name, r]) => <tr key={name}><td>{name}</td><td className="mono">{r.count}</td><td className="muted small">{(r.episodes || []).join(', ')}</td></tr>)}</tbody></table>
            {mis && mis.updated && <p className="faint small" style={{ marginTop: 12 }}>Updated {new Date(mis.updated).toLocaleString()}</p>}
          </>
        ))}
        {tab === 'plugins' && <Library />}
      </div>

      {dragging && <div className="drop-overlay"><div>Drop audio to upload · or onto a row to replace it</div></div>}

      {pending && (
        <Modal title="Which sound does this replace?" onClose={() => setPending(null)}
          actions={<><button onClick={() => setPending(null)}>Cancel</button><button className="primary" disabled={!pending.name || !!busy} onClick={() => send(pending.kind, pending.name, pending.file)}>Upload</button></>}>
          <p><b>{pending.file.name}</b> <span className="muted small">{(pending.file.size / 1024).toFixed(0)} KB</span></p>
          <div className="row">
            <select value={pending.kind} onChange={(e) => setPending({ ...pending, kind: e.target.value, name: '' })}><option value="sfx">Sound effect</option><option value="music">Music mood</option></select>
            <select className="grow" value={pending.name} onChange={(e) => setPending({ ...pending, name: e.target.value })}><option value="">Choose…</option>{(audio ? audio[pending.kind] : []).map((x) => <option key={x.name} value={x.name}>{x.name} ({SRC[x.source][0]})</option>)}</select>
          </div>
          <p className="note" style={{ marginTop: 12 }}>Only CC0 or royalty-free sounds you may use commercially. Replaces the current file; Revert to synth brings the synthesized sound back.</p>
        </Modal>
      )}
      {revert && (
        <Modal title={`Revert ${revert.kind}/${revert.name} to synth?`} onClose={() => setRevert(null)}
          actions={<><button onClick={() => setRevert(null)}>Cancel</button><button className="primary" onClick={doRevert}>Revert to synth</button></>}>
          <p>Deletes <code>assets/audio/{revert.kind}/{revert.file}</code> and its SOURCES.md row. The next sound stage synthesizes “{revert.name}” in code.</p>
        </Modal>
      )}
    </main>
  );
}

function SoundTable({ list, playing, play, busy, over, setOver, dropped, setRevert }) {
  return (
    <table className="table">
      <thead><tr><th style={{ width: 40 }} /><th>Sound</th><th>Used for</th><th>Source</th><th>Length</th><th /></tr></thead>
      <tbody>
        {list.map((x) => {
          const id = `${x.kind}/${x.name}`, [label, tone] = SRC[x.source];
          return (
            <tr key={id} className={`${over === id ? 'over' : ''} ${busy === id ? 'busy' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(id); }} onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); e.nativeEvent.__rowDrop = true; setOver(null); dropped(e.dataTransfer.files[0], x); }}>
              <td><button className={`playbtn ${playing === id ? 'on' : ''}`} disabled={!x.url} title={x.url ? 'Play' : 'Synthesized in code: no file to play'} onClick={() => play(x)}>{playing === id ? '❚❚' : '▶'}</button></td>
              <td><b style={{ fontWeight: 500 }}>{x.name}</b>{x.file && <div className="sub mono">{x.file}</div>}</td>
              <td className="muted small">{x.usedFor}</td>
              <td><span className="stat"><Dot tone={tone} />{label}</span>{(x.credit || x.original) && <div className="sub">{x.credit ? x.credit.author : x.original}</div>}</td>
              <td className="mono small muted">{busy === id ? 'normalizing…' : x.file ? `${fmtLen(x.duration)}${x.rate ? ` · ${x.rate / 1000} kHz` : ''}` : '–'}</td>
              <td className="acts">
                <label className="btn small quiet btn-file" title="Upload a replacement (or drop a file on this row)">Replace<input type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" onChange={(e) => { dropped(e.target.files[0], x); e.target.value = ''; }} /></label>
                {x.source === 'custom' && <button className="btn small quiet" onClick={() => setRevert(x)}>Revert to synth</button>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
