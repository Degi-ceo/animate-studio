import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Icon, Dot, useCopy } from '../ui.jsx';
import { qaFacts, parseQa } from './util.js';

// Tier 3: the luminous QA & Publish pack. Real qa.txt numbers (Duration, Loudness, True Peak, Loop Gap, Rules),
// where it is posted (the publish endpoint), the MP4, and post.txt: edit the caption and hashtags and Save
// (PUT /post → post.json + a rebuilt post.txt; a later post stage keeps the edit), or just copy it. The full report as key–value rows, the raw text one click away.
const tone = (ok) => (ok == null ? 'text-white' : ok ? 'text-emerald-400' : 'text-amber-300');
export default function QaPack({ ep, onChange, onRun, running, packRef, gateIssues }) {
  const f = qaFacts(ep.qa), [copied, copy] = useCopy(), [rawCopied, copyRaw] = useCopy(), [err, setErr] = useState(null);
  const [post, setPost] = useState(ep.caption || '');
  useEffect(() => { setPost(ep.caption || ''); }, [ep.caption]);
  const [saving, setSaving] = useState(false), [saved, setSaved] = useState(false);
  const dirty = post.trim() !== (ep.caption || '').trim();
  const save = async () => {
    // hashtags are the #words; the caption is everything else
    const tags = post.match(/#[\p{L}\p{N}_]+/gu) || [];
    const caption = post.replace(/#[\p{L}\p{N}_]+/gu, ' ').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
    setErr(null); setSaving(true);
    try { await api.put(`/api/episodes/${ep.slug}/post`, { caption, hashtags: tags }); setSaved(true); setTimeout(() => setSaved(false), 2500); onChange(); }
    catch (x) { setErr(x.message); } finally { setSaving(false); }
  };
  const pub = async (platform) => { setErr(null); try { await api.put(`/api/episodes/${ep.slug}/publish`, { platform, on: !(ep.publish || {})[platform] }); onChange(); } catch (x) { setErr(x.message); } };
  const mp4 = ep.video && !/-draft\.mp4$/.test(ep.video) ? ep.video : null;
  const file = mp4 ? mp4.split('/').pop().split('?')[0] : null;
  const rows = parseQa(ep.qa);
  const tiles = f && [
    ['DURATION', f.duration ? `${f.duration} s` : '–', f.duration ? +f.duration >= 61 && !f.lengthWarn : null, 'border-white/[0.08]', f.lengthWarn ? 'under 61 s' : 'target 61 s+'],
    ['LOUDNESS', f.lufs ? `${f.lufs} LUFS` : '–', f.lufs ? Math.abs(+f.lufs + 14) <= 1 : null, 'border-emerald-500/25', 'target −14'],
    ['TRUE PEAK', f.peak ? `${f.peak} dBTP` : '–', f.peak ? +f.peak <= -1.5 : null, 'border-cyan-500/25', '≤ −1.5 dBTP', 'text-cyan-300'],
    ['LOOP GAP', f.loop ? `${f.loop} s` : '–', f.loop ? +f.loop <= 0.2 : null, 'border-violet-500/25', 'after last word', 'text-violet-300'],
    ['RULES', f.rules === 'OK' ? 'PASS' : f.rules ? 'FAIL' : '–', f.rules ? f.rules === 'OK' : null, 'border-white/[0.08]', f.glitch ? 'glitches found' : f.shots ? `${f.shots} shots` : ''],
  ];
  return (
    <section ref={packRef} className="glass-panel rounded-3xl border border-emerald-400/25 p-4 sm:p-6 space-y-5 relative overflow-hidden scroll-mt-24">
      <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-emerald-500/[0.12] blur-[70px] pointer-events-none" />
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2"><Icon name="CheckCircle2" size={16} className="text-emerald-400" />QA &amp; Publish Pack</h2>
          <p className="text-xs text-slate-400 mt-0.5">{mp4 ? `Ready for TikTok & YouTube Shorts · ${file}${f && f.size ? ` (${f.size})` : ''}` : 'No final render yet: Rebuild makes the MP4, QA and post.txt (free).'}{gateIssues ? ` · ${gateIssues} gate issue${gateIssues > 1 ? 's' : ''} in the draft` : ''}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[['tiktok', 'TikTok'], ['shorts', 'Shorts']].map(([k, l]) => {
            const on = (ep.publish || {})[k];
            return <button key={k} disabled={!mp4} onClick={() => pub(k)} title={on ? `Posted ${new Date(on).toLocaleDateString('en-GB')} · click to undo` : `Mark as posted on ${l}`}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition flex items-center gap-1.5 disabled:opacity-40 ${on ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.25)]' : 'bg-[#080A14]/80 border-white/[0.10] text-slate-300 hover:text-white'}`}>{on && <Icon name="Check" size={14} />}{l}</button>;
          })}
          {mp4 ? <a href={mp4} download className="btn emerald"><Icon name="Download" size={14} />Download MP4</a> : <button className="btn" disabled><Icon name="Download" size={14} />Download MP4</button>}
        </div>
      </div>

      {tiles ? (
        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
          {tiles.map(([k, v, ok, brd, hint, color]) => (
            <div key={k} className={`p-3.5 rounded-2xl bg-[#080A14]/85 border ${ok === false ? 'border-amber-400/40' : brd}`}>
              <div className="text-[10px] text-slate-400">{k}</div>
              <div className={`text-base font-bold mt-1 ${ok === false ? 'text-amber-300' : color && ok ? color : tone(ok)}`}>{v}</div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate">{hint}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="relative z-10 flex items-center gap-3 p-4 rounded-2xl bg-[#080A14]/85 border border-white/[0.08]"><span className="flex-1 text-xs text-slate-400">No QA report yet.</span><button className="btn small" disabled={running || !ep.video} onClick={() => onRun('qa')}>Run QA</button></div>
      )}

      <div className="relative z-10 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono text-[11px] text-slate-400 flex items-center gap-2">post.txt{dirty ? <span className="text-amber-300">· unsaved edit</span> : saved ? <span data-post-saved className="text-emerald-300 flex items-center gap-1"><Icon name="Check" size={12} />Saved to post.txt</span> : null}</span>
          {ep.caption ? (
            <div className="flex items-center gap-3">
            {dirty && <button className="btn emerald small" disabled={saving || !post.trim()} onClick={save}><Icon name="Save" size={13} />{saving ? 'Saving…' : 'Save'}</button>}
            <button onClick={() => copy(post)} className="text-xs text-cyan-300 hover:text-cyan-200 font-semibold flex items-center gap-1.5 transition">
              <Icon name={copied ? 'Check' : 'Copy'} size={14} className={copied ? 'text-emerald-400' : ''} />{copied ? 'Copied!' : 'Copy caption & hashtags'}
            </button>
            </div>
          ) : <button className="btn small" disabled={running || !ep.video} onClick={() => onRun('post')}>Make post pack</button>}
        </div>
        <textarea rows={3} aria-label="post.txt caption and hashtags" value={post} onChange={(e) => setPost(e.target.value)} placeholder="No post.txt yet." className="w-full !rounded-2xl !bg-[#080A14]/85 !p-3.5 focus:!border-cyan-400 resize-none" />
      </div>
      {err && <div className="err relative z-10">{err}</div>}

      {ep.qa && (
        <details className="fold relative z-10">
          <summary>Full QA report · {rows.length} lines</summary>
          <div className="mt-2 rounded-2xl border border-white/[0.08] bg-[#080A14]/70 divide-y divide-white/[0.05]">
            {rows.map((r, i) => <div key={i} className="px-4 py-2 flex items-start gap-3 text-xs"><Dot tone={r.tone} className="mt-1" /><span className="w-40 shrink-0 text-slate-400">{r.k}</span><span className="font-mono text-[11px] text-slate-200 break-words min-w-0">{r.v}</span></div>)}
          </div>
          <div className="flex justify-end mt-2"><button className="btn small quiet" onClick={() => copyRaw(ep.qa)}><Icon name={rawCopied ? 'Check' : 'Copy'} size={13} />{rawCopied ? 'Copied' : 'Copy raw qa.txt'}</button></div>
        </details>
      )}
    </section>
  );
}
