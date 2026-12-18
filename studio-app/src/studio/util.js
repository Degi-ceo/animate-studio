// Pure helpers shared by the studio: gate messages → beat/field, emotion tags, beat time spans, qa.txt parsing.
export const TAGS = ['excited', 'whispers', 'sighs', 'laughs', 'sarcastic', 'nervous', 'shouts', 'curious', 'deadpan', 'sad'];
export const SAFE = ['off', 'tiktok', 'shorts'];
export const shotsOf = (b) => b.shots || (b.shot ? [b.shot] : []);
export const splitTags = (say) => { const tags = []; let rest = String(say || ''); let m; while ((m = /^\s*\[([^\]]+)\]\s*/.exec(rest))) { tags.push(m[1]); rest = rest.slice(m[0].length); } return { tags, text: rest }; };
export const joinTags = (tags, text) => tags.map((t) => `[${t}] `).join('') + text;
export const clean = (msg) => msg.replace(/^beats\[\d+\][.\w[\]]*:?\s*/, '');
export const clone = (x) => JSON.parse(JSON.stringify(x));
export const mmss1 = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

// "beats[3].shot.mood: ..." → { beat: 3, shot: 0, field: 'mood' }
export function where(msg) {
  const m = /beats\[(\d+)\](?:\.shots?(?:\[(\d+)\])?)?(?:\.(\w+))?/.exec(msg);
  return m ? { beat: +m[1], shot: m[2] ? +m[2] : 0, field: m[3] || null } : null;
}

export function issuesByBeat(check) {
  const errs = (check && check.errors) || [], by = {};
  for (const e of errs) { const w = where(e.msg); const k = w ? w.beat : e.beat; if (k != null) (by[k] = by[k] || []).push({ ...e, at: w }); }
  return { all: errs, by, general: errs.filter((e) => e.beat == null && !where(e.msg)) };
}

// a short code for an issue: the field it points at, else the rule family
export const issueCode = (e) => (e.at && e.at.field ? e.at.field : /missing_assets|catalog/i.test(e.msg) ? 'catalogue' : /word/i.test(e.msg) ? 'words' : 'rule');

// per-beat time spans from the timeline's shots (a beat lasts from its first shot to its last shot's end)
export function beatSpans(shots) {
  const out = [];
  for (const s of shots || []) { const b = out[s.beat] || (out[s.beat] = { beat: s.beat, at: s.at, end: s.end }); b.at = Math.min(b.at, s.at); b.end = Math.max(b.end, s.end); }
  return out.filter(Boolean);
}

// no timing yet (no voice take): estimate each beat from its words at the voice's reading speed (POST /validate
// gives it: Elliot on eleven_v3 ~2.05 words/s; 2.86 for a voice without a measured profile)
export function estimateSpans(beats, wps = 2.86) {
  let t = 0;
  return beats.map((b, i) => { const w = splitTags(b.say).text.split(/\s+/).filter(Boolean).length; const d = Math.max(1, w / wps) + (b.pause ? 0.4 : 0); const s = { beat: i, at: t, end: t + d, est: true }; t += d; return s; });
}

// metrics from qa.txt
export function qaFacts(qa) {
  if (!qa) return null;
  const g = (re) => { const m = re.exec(qa); return m ? m[1] : null; };
  return {
    duration: g(/\.mp4 ([\d.]+) s/), size: g(/s, ([\d.]+ MB)/), lufs: g(/loudness: (-?[\d.]+) LUFS/), peak: g(/true peak (-?[\d.]+) dB/),
    loop: g(/loop: ([\d.]+) s/), shots: g(/shots: (\d+)/), rules: /rules: OK/.test(qa) ? 'OK' : /rules:/.test(qa) ? 'errors' : null,
    lengthWarn: /⚠ length:/.test(qa), glitch: /⚠ \d+ glitch/.test(qa),
  };
}

// qa.txt as key–value rows (⚠ = warning, ✗ = failure)
export function parseQa(text) {
  return String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const tone = /^✗/.test(l) ? 'bad' : /^⚠/.test(l) ? 'warn' : 'ok';
    const t = l.replace(/^[⚠✗✓]\s*/, ''), i = t.indexOf(': ');
    return i > 0 && i < 60 ? { k: t.slice(0, i), v: t.slice(i + 2), tone } : { k: t, v: '', tone };
  });
}
