// The studio's local settings (Settings panel): the default ElevenLabs voice, the default tempo of the tightened
// read, and the length target. Stored in studio.config.json next to package.json (gitignored, never holds a key).
// Tests point ANIMATE_CONFIG at a scratch file so a local choice never changes what they check.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const file = () => process.env.ANIMATE_CONFIG || path.join(ROOT, 'studio.config.json');

// the length targets: words for the gate before ElevenLabs (~2.86 words/s after tightening) and the QA minimum
const TARGETS = {
  61: { id: '61', label: '61 s+ (monetized: over one minute)', words: { min: 180, max: 205 }, minLength: 61 },
  50: { id: '50', label: '~50 s (short and punchy)', words: { min: 140, max: 160 }, minLength: 48 },
};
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

module.exports = { read, save, target, TARGETS, DEFAULTS, file };
