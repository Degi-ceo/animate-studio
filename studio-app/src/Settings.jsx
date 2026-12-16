// Settings drawer (opened from the API pills): the default ElevenLabs voice, the tempo of the tightened read, the
// length target (50 s vs 61 s+) and a test of each connection. Saved by the server in studio.config.json;
// keys never leave .env and the browser only learns whether they exist.
import { useEffect, useState } from 'react';
import { api } from './api.js';
import Modal from './Modal.jsx';
import { Dot, Icon } from './ui.jsx';
import { CHARS_PER_EPISODE } from './Command.jsx';

export default function SettingsDrawer() {
  const [open, setOpen] = useState(false);
  useEffect(() => { const f = () => setOpen(true); addEventListener('open-settings', f); return () => removeEventListener('open-settings', f); }, []);
  return open ? <Settings onClose={() => setOpen(false)} /> : null;
}

function Settings({ onClose }) {
  const [h, setH] = useState(null), [s, setS] = useState(null), [voices, setVoices] = useState(null), [saved, setSaved] = useState(null), [err, setErr] = useState(null), [tests, setTests] = useState({});
  useEffect(() => { api.get('/api/settings').then(setS, (e) => setErr(e.message)); api.get('/api/health').then(setH, () => setH(null)); api.get('/api/settings/voices').then(setVoices, () => setVoices({ voices: [] })); }, []);
  const save = async (patch) => {
    setErr(null);
    try { const r = await api.put('/api/settings', patch); setS((x) => ({ ...x, config: r.config })); setSaved(Date.now()); setTimeout(() => setSaved(null), 1400); } catch (e) { setErr(e.message); }
  };
  const test = async (service) => { setTests((t) => ({ ...t, [service]: { busy: true } })); const r = await api.post('/api/settings/test', { service }).catch((e) => ({ ok: false, detail: e.message })); setTests((t) => ({ ...t, [service]: r })); };
  if (!s) return <Modal title="Settings" drawer onClose={onClose}><div className="muted">{err || 'Loading…'}</div></Modal>;
  const c = s.config, list = (voices && voices.voices) || [];
  const voiceId = c.voiceId || (list[0] && list[0].id) || '';
  return (
    <Modal title="Settings" drawer onClose={onClose} actions={<><span className="muted small grow">{saved ? <><Icon name="Check" size={13} /> Saved</> : 'Saved on change · keys stay in .env'}</span><button onClick={onClose}>Done</button></>}>
      {err && <div className="err small">{err}</div>}
      <section className="set-sec">
        <h4>API connections</h4>
        {[['claude', 'Claude', s.keys.anthropic, 'ANTHROPIC_API_KEY'], ['elevenlabs', 'ElevenLabs', s.keys.elevenlabs, 'ELEVENLABS_API_KEY']].map(([id, name, has, env]) => {
          const t = tests[id];
          return (
            <div key={id} className="set-row">
              <span className="who"><Dot tone={has ? 'ok' : 'bad'} />{name}</span>
              <span className="muted small grow">{has ? `${env} set` : `add ${env} to .env`}</span>
              <button className="btn small" disabled={t && t.busy} onClick={() => test(id)} title="Free: no tokens, no characters">{t && t.busy ? 'Testing…' : 'Test'}</button>
              {t && !t.busy && <div className={`test-res ${t.ok ? 'ok' : 'bad'}`}><Icon name={t.ok ? 'Check' : 'X'} size={13} /> {t.detail}</div>}
            </div>
          );
        })}
      </section>
      {h && (
        <section className="set-sec">
          <h4>Studio</h4>
          <div className="kv">
            <span>ElevenLabs characters left</span><b>{h.quota.available ? `${h.quota.left.toLocaleString('en')} · ≈ ${Math.floor(h.quota.left / CHARS_PER_EPISODE)} episodes` : h.quota.reason || '–'}</b>
            {h.quota.available && <><span>Used this period</span><b>{h.quota.used.toLocaleString('en')} / {h.quota.limit.toLocaleString('en')}{h.quota.resetAt ? ` · resets ${new Date(h.quota.resetAt).toLocaleDateString('en-GB')}` : ''}</b></>}
            <span>Missing assets</span><b><a href="#/assets" onClick={onClose}>{h.missing.count} props · {h.missing.uses} asks</a></b>
            <span>Episodes</span><b>{h.episodes.ready} ready · {h.episodes.posted} posted · {h.episodes.total} total</b>
          </div>
          <div style={{ marginTop: 10 }}><button className="btn small quiet" onClick={() => api.get('/api/health?fresh=1').then(setH)}>Refresh quota</button></div>
        </section>
      )}
      <section className="set-sec">
        <h4 title="Default for new takes; an episode’s own voice wins">ElevenLabs voice</h4>
        <select value={voiceId} onChange={(e) => { const v = list.find((x) => x.id === e.target.value); save({ voiceId: e.target.value, voiceName: v ? v.name : null }); }}>
          {list.map((v) => <option key={v.id} value={v.id}>{v.name}{v.category ? ` · ${v.category}` : ''}</option>)}
        </select>
        {voices && !voices.available && <p className="muted small">Voice list: {voices.reason}. Showing the default narrator.</p>}
      </section>
      <section className="set-sec">
        <h4 title="atempo of the tightened read, same pitch; used when an episode sets no voice.tempo">Default tempo</h4>
        <div className="row">
          <input className="grow" type="range" min={0.9} max={1.2} step={0.01} value={c.tempo} onChange={(e) => setS({ ...s, config: { ...c, tempo: +e.target.value } })} onMouseUp={(e) => save({ tempo: +e.target.value })} onKeyUp={(e) => save({ tempo: +e.target.value })} />
          <b className="mono">×{(+c.tempo).toFixed(2)}</b>
          <button className="btn small quiet" onClick={() => save({ tempo: 1 })}>Reset</button>
        </div>
      </section>
      <section className="set-sec">
        <h4>Length target</h4>
        <div className="targets">
          {s.targets.map((t) => (
            <button key={t.id} className={`target ${c.target === t.id ? 'on' : ''}`} onClick={() => save({ target: t.id })}>
              <b>{t.id === '61' ? '61 s+' : '~50 s'}</b><span className="small">{t.label}</span>
              <span className="muted small">{t.words.min}–{t.words.max} words · QA warns under {t.minLength} s</span>
            </button>
          ))}
        </div>
        <p className="faint small" style={{ marginTop: 8 }}>The gate before ElevenLabs uses this word window.</p>
      </section>
    </Modal>
  );
}
