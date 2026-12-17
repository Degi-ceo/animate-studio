// Audio & Assets hub: the samples the sound stage prefers over its synthesized sounds (upload or drop anywhere on the
// window, or onto a row to replace that sound; normalized by the server; revert to synth), the catalogue the
// writer may use, what stories are still missing (missing-assets.json) and the plugin library.
import { useEffect, useRef, useState } from 'react';
import { useData } from './api.js';
import Modal from './Modal.jsx';
import Library from './Library.jsx';
import { Dot, Icon, SpectrumBars, arrows } from './ui.jsx';
import { musicStyle } from './theme.js';

const SRC = { cc0: ['CC0', 'bg-emerald-500/[0.18] border-emerald-400/40 text-emerald-200'], custom: ['Custom', 'bg-cyan-500/[0.18] border-cyan-400/40 text-cyan-200'], synth: ['Synth', 'bg-violet-500/[0.18] border-violet-400/40 text-violet-200'] };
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
  const [pos, setPos] = useState(0), [playing, setPlaying] = useState(null), [busy, setBusy] = useState(null), [msg, setMsg] = useState(null), [pending, setPending] = useState(null), [revert, setRevert] = useState(null), [over, setOver] = useState(null), [dragging, setDragging] = useState(false);
  const player = useRef(null);
  const all = audio ? [...audio.music, ...audio.sfx] : [];

  const play = (x) => {
    const a = player.current; if (!a || !x.url) return;
    if (playing === `${x.kind}/${x.name}`) { a.pause(); setPlaying(null); return; }
    a.src = x.url; a.currentTime = 0; a.play(); setPos(0); setPlaying(`${x.kind}/${x.name}`);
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
  const rowProps = { pos, playing, play, busy, over, setOver, dropped, setRevert };
  const TABS = [['music', 'Music', audio ? audio.music.length : null], ['sfx', 'SFX', audio ? audio.sfx.length : null], ['catalogue', 'Catalogue'], ['missing', 'Missing', rows.length], ['plugins', 'Plugins']];

  return (
    <div className="max-w-[1040px] 2xl:max-w-[1240px] mx-auto px-4 sm:px-6 pt-8 pb-40 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight bg-gradient-to-r from-white via-cyan-100 to-violet-200 bg-clip-text text-transparent">Audio &amp; Assets</h1>
          <p className="text-xs text-slate-400 mt-0.5" title={NORMALIZE}>Drop MP3/WAV anywhere (or onto a row) to auto-normalize via FFmpeg (44.1 kHz, peak −1 dBFS)</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 max-w-full min-w-0">
          <div className="flex max-w-full overflow-x-auto no-scrollbar p-1 rounded-full bg-[#111528]/90 border border-white/[0.10] text-xs" role="tablist" onKeyDown={arrows}>
            {TABS.map(([k, l, n]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-3.5 py-1 rounded-full transition whitespace-nowrap shrink-0 ${tab === k ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white font-semibold' : k === 'plugins' ? 'text-slate-400 hover:text-white' : 'text-slate-400 hover:text-white'}`}>
                {l}{n != null ? ` (${n})` : ''}
              </button>
            ))}
          </div>
          <label className="btn cyan cursor-pointer" title={`${NORMALIZE}. Or drop a file anywhere on this page, or onto a row to replace that sound.`}>
            <Icon name="Upload" size={14} />Upload<input type="file" className="hidden" accept=".mp3,.wav,audio/mpeg,audio/wav" onChange={(e) => { dropped(e.target.files[0]); e.target.value = ''; }} />
          </label>
        </div>
      </div>
      <audio ref={player} onEnded={() => { setPlaying(null); setPos(0); }} onTimeUpdate={(e) => setPos(e.target.duration ? e.target.currentTime / e.target.duration : 0)} />

      {msg && (
        <div data-hub-msg title={msg.ok ? NORMALIZE : ''} className={`px-4 py-3 rounded-2xl border flex items-center gap-2.5 text-xs ${msg.ok ? 'bg-emerald-500/[0.10] border-emerald-400/35 text-emerald-100' : 'bg-rose-500/[0.12] border-rose-400/40 text-rose-100'}`}>
          <Icon name={msg.ok ? 'CheckCircle2' : 'AlertTriangle'} size={16} className={msg.ok ? 'text-emerald-400' : 'text-rose-400'} /><span className="flex-1 font-mono text-[11px]">{msg.text}</span>
          <button className="text-slate-400 hover:text-white" onClick={() => setMsg(null)} aria-label="Dismiss"><Icon name="X" size={14} /></button>
        </div>
      )}

      {(tab === 'music' || tab === 'sfx') && (!audio ? <div className="text-xs text-slate-400">Loading…</div> : <SoundList list={audio[tab]} {...rowProps} />)}
      {tab === 'catalogue' && (
        <div className="glass-panel rounded-3xl border border-white/[0.10] divide-y divide-white/[0.06]">
          {[['Scenes', C.scenes, 'text-violet-200 border-violet-400/30 bg-violet-500/10'], ['Actions', C.actions, 'text-sky-200 border-sky-400/30 bg-sky-500/10'], ['Moods', C.moods, 'text-fuchsia-200 border-fuchsia-400/30 bg-fuchsia-500/10'], ['Props', C.props, 'text-amber-200 border-amber-400/30 bg-amber-500/10'], ['Objects', C.objects, 'text-teal-200 border-teal-400/30 bg-teal-500/10'], ['Effects', C.fx, 'text-rose-200 border-rose-400/30 bg-rose-500/10'], ['Sound effects', C.sfx, 'text-amber-200 border-amber-400/30 bg-amber-500/10'], ['Music moods', C.music, 'text-cyan-200 border-cyan-400/30 bg-cyan-500/10']].map(([l, xs, cls]) => (
            <div key={l} className="px-6 py-4 grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-3">
              <div className="text-xs font-semibold text-white">{l}<span className="ml-2 font-mono text-[10px] text-slate-400">{(xs || []).length}</span></div>
              <div className="flex flex-wrap gap-1.5">{(xs || []).map((x) => <span key={x} className={`px-2.5 py-0.5 rounded-lg font-mono text-[11px] border ${cls}`}>{x}</span>)}</div>
            </div>
          ))}
        </div>
      )}
      {tab === 'missing' && (!rows.length ? <div className="glass-panel rounded-3xl border border-white/[0.10] p-10 text-center text-sm text-slate-400">Nothing missing: every story fits the catalogue.</div> : (
        <>
          <div className="glass-panel rounded-3xl border border-white/[0.10] overflow-hidden divide-y divide-white/[0.06]">
            {rows.map(([name, r]) => (
              <div key={name} className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-white/[0.02]">
                <div className="min-w-0"><div className="text-sm font-semibold text-white">{name}</div><div className="font-mono text-[11px] text-slate-400 mt-0.5 truncate">{(r.episodes || []).join(', ')}</div></div>
                <span className="px-3 py-1 rounded-full bg-violet-500/20 border border-violet-400/40 font-mono text-xs font-semibold text-violet-200">{r.count}×</span>
              </div>
            ))}
          </div>
          {mis && mis.updated && <p className="font-mono text-[11px] text-slate-400">missing-assets.json · updated {new Date(mis.updated).toLocaleString('en-GB')}</p>}
        </>
      ))}
      {tab === 'plugins' && <Library />}

      {dragging && <div className="fixed inset-0 z-50 bg-[#07080F]/80 backdrop-blur-md grid place-items-center pointer-events-none"><div className="px-8 py-6 rounded-3xl border-2 border-dashed border-cyan-400/60 bg-cyan-500/10 text-cyan-100 text-sm font-semibold shadow-[0_0_40px_rgba(34,211,238,0.3)]">Drop audio to upload · or onto a row to replace it</div></div>}

      {pending && (
        <Modal title="Which sound does this replace?" onClose={() => setPending(null)}
          actions={<><button className="btn" onClick={() => setPending(null)}>Cancel</button><button className="btn cyan" disabled={!pending.name || !!busy} onClick={() => send(pending.kind, pending.name, pending.file)}><Icon name="Upload" size={14} />Upload</button></>}>
          <p className="text-xs"><b className="text-white">{pending.file.name}</b> <span className="font-mono text-slate-400">{(pending.file.size / 1024).toFixed(0)} KB</span></p>
          <div className="row mt-3">
            <select aria-label="Sound type" value={pending.kind} onChange={(e) => setPending({ ...pending, kind: e.target.value, name: '' })}><option value="sfx">Sound effect</option><option value="music">Music mood</option></select>
            <select aria-label="Replace which sound" className="grow" value={pending.name} onChange={(e) => setPending({ ...pending, name: e.target.value })}><option value="">Choose…</option>{(audio ? audio[pending.kind] : []).map((x) => <option key={x.name} value={x.name}>{x.name} ({SRC[x.source][0]})</option>)}</select>
          </div>
          <p className="note">Only CC0 or royalty-free sounds you may use commercially. Replaces the current file; Revert to synth brings the synthesized sound back.</p>
        </Modal>
      )}
      {revert && (
        <Modal title={`Revert ${revert.kind}/${revert.name} to synth?`} tone="rose" onClose={() => setRevert(null)}
          actions={<><button className="btn" onClick={() => setRevert(null)}>Cancel</button><button className="btn danger" onClick={doRevert}><Icon name="RotateCcw" size={14} />Revert to synth</button></>}>
          <p className="text-xs">Deletes <code>assets/audio/{revert.kind}/{revert.file}</code> and its SOURCES.md row. The next sound stage synthesizes “{revert.name}” in code.</p>
        </Modal>
      )}
    </div>
  );
}

function SoundList({ list, pos, playing, play, busy, over, setOver, dropped, setRevert }) {
  return (
    <div className="glass-panel rounded-3xl border border-white/[0.10] overflow-hidden divide-y divide-white/[0.06]">
      {list.map((x) => {
        const id = `${x.kind}/${x.name}`, [label, cls] = SRC[x.source], on = playing === id;
        const color = x.kind === 'music' ? musicStyle(x.name).bar : '#22D3EE';
        return (
          <div key={id} data-sound={id} onDragOver={(e) => { e.preventDefault(); setOver(id); }} onDragLeave={() => setOver(null)}
            onDrop={(e) => { e.preventDefault(); e.nativeEvent.__rowDrop = true; setOver(null); dropped(e.dataTransfer.files[0], x); }}
            className={`relative px-5 py-4 flex items-center justify-between gap-4 transition ${over === id ? 'bg-cyan-500/[0.14] outline outline-2 outline-dashed outline-cyan-400/60 -outline-offset-4' : on ? 'bg-gradient-to-r from-cyan-500/[0.12] via-violet-500/[0.08] to-transparent' : 'hover:bg-white/[0.03]'}`}>
            {on && x.duration ? <span className="absolute left-0 bottom-0 h-[2px] bg-cyan-400 shadow-[0_0_8px_#22D3EE]" style={{ width: `${pos * 100}%` }} /> : null}
            <div className="flex items-center gap-4 min-w-0 flex-1">
              <button onClick={() => play(x)} disabled={!x.url} title={x.url ? (on ? 'Stop' : 'Play') : 'Synthesized in code: no file to play'}
                className={`w-9 h-9 rounded-full flex items-center justify-center border transition shrink-0 disabled:opacity-35 ${on ? 'bg-cyan-400 border-cyan-300 text-[#07080F] shadow-[0_0_18px_rgba(34,211,238,0.6)]' : 'bg-[#080A14] border-white/[0.12] text-white hover:border-violet-400'}`}>
                {on ? <Icon name="Pause" size={14} fill="currentColor" /> : <Icon name="Play" size={14} fill="currentColor" className="ml-0.5" />}
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2"><span className="text-sm font-semibold text-white">{x.name}</span>{x.file && <span className="font-mono text-[10px] text-slate-400 truncate">{x.file}</span>}</div>
                <div className="text-xs text-slate-400 truncate" title={x.credit ? `${x.credit.author}${x.credit.license ? ` · ${x.credit.license}` : ''}` : x.original || ''}>{x.usedFor}{x.credit ? ` · ${x.credit.author}` : x.original ? ` · ${x.original}` : ''}</div>
              </div>
            </div>
            <div className="hidden md:flex items-center justify-end w-28 shrink-0" aria-hidden="true"><SpectrumBars active={on} color={color} count={12} height={18} /></div>
            <div className="flex items-center gap-3.5 shrink-0">
              <span className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-semibold border hidden sm:inline ${cls}`} title={x.rate ? `${x.rate / 1000} kHz` : ''}>{busy === id ? 'normalizing…' : `${label}${x.file ? ` · ${fmtLen(x.duration)}` : ''}`}</span>
              <div className="flex items-center gap-1.5">
                <label className="px-3 py-1.5 rounded-xl bg-[#080A14] border border-white/[0.10] hover:border-cyan-400 text-xs text-white transition cursor-pointer" title="Replace: upload a file (or drop one on this row)">
                  Replace<input type="file" className="hidden" accept=".mp3,.wav,audio/mpeg,audio/wav" onChange={(e) => { dropped(e.target.files[0], x); e.target.value = ''; }} />
                </label>
                {x.source === 'custom' && <button onClick={() => setRevert(x)} title="Revert to synth" className="p-1.5 rounded-xl bg-[#080A14] border border-white/[0.10] hover:border-rose-400 text-slate-400 hover:text-rose-300 transition"><Icon name="RotateCcw" size={14} /></button>}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
