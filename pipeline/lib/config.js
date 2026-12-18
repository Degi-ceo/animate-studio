// The studio's local settings (Settings panel): the default ElevenLabs voice, the default tempo of the tightened
// read, and the length target. Stored in studio.config.json next to package.json (gitignored, never holds a key).
// Tests point ANIMATE_CONFIG at a scratch file so a local choice never changes what they check.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const file = () => process.env.ANIMATE_CONFIG || path.join(ROOT, 'studio.config.json');

// the length targets: the generic word window (~2.86 words/s after tightening; a measured voice profile below
// overrides it) and the QA minimum
const TARGETS = {
  61: { id: '61', label: '61 s+ (monetized: over one minute)', words: { min: 180, max: 205 }, minLength: 61 },
  50: { id: '50', label: '~50 s (short and punchy)', words: { min: 140, max: 160 }, minLength: 48 },
};

// how fast a voice reads, per voice and model: the word window for the gate and the writer comes from here.
// The windows are for the read at 1.0x; voice.tempo scales them (1.1 = 10% more words in the same time).
// A voice/model without a measured profile reads at the generic ~2.86 words/s, with the TARGETS windows.
const ELLIOT = 'UtGFWdNXV0N2DR9uhOQX';
const DEFAULT_MODEL = 'eleven_v3';
const PROFILES = {
  [`${ELLIOT}:eleven_v3`]: {
    name: 'Elliot · eleven_v3 (deadpan)', wps: 2.05,
    measured: '196 words: 112.4 s raw, 95.6 s tightened at 1.0x (just-checking-the-fridge)',
    words: { 61: { min: 135, max: 155 }, 50: { min: 100, max: 115 } }, // ≈ 65-72 s and ≈ 49-56 s
  },
};
const GENERIC = { name: 'generic', wps: 2.86 };
const voiceOf = (ep) => {
  const v = (ep && ep.voice) || {};
  return { id: v.id || process.env.ELEVEN_VOICE_ID || read().voiceId || ELLIOT, model: v.model || process.env.ELEVEN_MODEL || DEFAULT_MODEL };
};
// the reading profile for an episode (or the studio default voice): { key, name, wps, tempo, words }
function profile(ep) {
  const { id, model } = voiceOf(ep), key = `${id}:${model}`, p = PROFILES[key] || GENERIC, t = target();
  const tempo = (ep && ep.voice && ep.voice.tempo) || read().tempo || 1;
  const w = (p.words && p.words[t.id]) || t.words;
  return { key, name: p.name, wps: +(p.wps * tempo).toFixed(2), tempo, measured: !!PROFILES[key], words: { min: Math.round(w.min * tempo), max: Math.round(w.max * tempo) } };
}
const DEFAULTS = { voiceId: null, voiceName: null, tempo: 1.0, target: '61' };

function read() {
  let j = {};
  try { j = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch (e) { j = {}; }
  return Object.assign({}, DEFAULTS, pick(j));
}
// only known keys, checked: a bad value is dropped (the default stays)
function pick(j) {
  const out = {};
  if (j && typeof j.voiceId === 'string' && /^[A-Za-z0-9]{8,40}$/.test(j.voiceId)) out.voiceId = j.voiceId;
  if (j && typeof j.voiceName === 'string') out.voiceName = j.voiceName.slice(0, 80);
  if (j && j.voiceId === null) out.voiceId = null;
  if (j && j.tempo != null && +j.tempo >= 0.8 && +j.tempo <= 1.3) out.tempo = Math.round(+j.tempo * 100) / 100;
  if (j && TARGETS[j.target]) out.target = String(j.target);
  return out;
}
function save(patch) {
  const next = Object.assign(read(), pick(patch || {}));
  fs.writeFileSync(file(), JSON.stringify(next, null, 2) + '\n');
  return next;
}
const target = () => TARGETS[read().target] || TARGETS[61];

module.exports = { read, save, target, profile, voiceOf, TARGETS, PROFILES, GENERIC, DEFAULTS, ELLIOT, DEFAULT_MODEL, file };
