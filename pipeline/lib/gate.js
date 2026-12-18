// The hard gate before the voice: nothing reaches ElevenLabs unless the script passes every check.
// A stage that gives up after its repairs writes episodes/<slug>/blocked.json; voice refuses while it exists.
const fs = require('fs');
const E = require('./episode');
const R = require('./rules');
const { GateError } = require('./repair');

// the word window comes from the length target (Settings) AND the voice that will read it (config.profile):
// Elliot on eleven_v3 reads ~2.05 words/s, so 61 s+ → 135-155 words at 1.0x; an unmeasured voice gets the
// generic 180-205 (2.86 words/s). voice.tempo scales the window. Read on use, so a changed setting applies at once.
const C = require('./config');
const range = (ep) => C.profile(ep).words;

// every word the engine can draw: catalogue names and the words its scene/action/motion descriptions use
let VOCAB = null;
function vocab() {
  if (VOCAB) return VOCAB;
  const C = require('../catalog'), D = require('./dedup');
  const bits = [];
  for (const k of ['SCENES', 'ACTIONS', 'MOTIONS']) for (const [n, d] of Object.entries(C[k] || {})) bits.push(n, d);
  for (const k of ['PROPS', 'OBJECTS', 'MOODS', 'FX', 'CAT', 'TV_STATES', 'BGS', 'SFX', 'TIMES']) bits.push(...[].concat(C[k] || []));
  VOCAB = D.words(bits.join(' ').replace(/([a-z])([A-Z])/g, '$1 $2'));
  return VOCAB;
}

// narration must never lean on things the engine cannot draw (they only go on the wish list)
function missingTalk(ep) {
  const D = require('./dedup'), errs = [];
  const names = (ep.missing_assets || []).map((n) => String(n).replace(/\([^)]*\)/g, ' '));
  const bad = new Map(); // word -> asset
  for (const n of names) for (const w of D.words(n)) if (!vocab().has(w)) bad.set(w, n.trim());
  if (!bad.size) return errs;
  ep.beats.forEach((b, i) => {
    const hit = [...D.words(b.say)].filter((w) => bad.has(w));
    if (hit.length) errs.push(`beats[${i}].say "${E.stripTags(b.say)}" talks about ${hit.map((w) => `"${bad.get(w)}"`).join(', ')}, which the engine cannot draw (missing_assets): rewrite the line around things in the CATALOGUE`);
  });
  return errs;
}
const wordCount = (ep) => E.narration(ep, { tags: false }).split(/\s+/).filter(Boolean).length;

// everything that must hold before a single credit is spent on the voice
function script(ep) {
  const errs = E.validate(ep);
  if (errs.length) return errs;
  errs.push(...R.hero(ep)); // raw: normalize() would hide an off-model hero
  errs.push(...R.episode(E.normalize(JSON.parse(JSON.stringify(ep)))).errors);
  errs.push(...missingTalk(ep));
  const n = wordCount(ep);
  const WORDS = range(ep);
  if (n < WORDS.min || n > WORDS.max) errs.push(`narration: ${n} spoken words, must be ${WORDS.min}-${WORDS.max} for ${C.profile(ep).name} at ${C.profile(ep).tempo}x (${n < WORDS.min ? 'add' : 'cut'} ${n < WORDS.min ? WORDS.min - n : n - WORDS.max})`);
  return errs;
}

const file = (ctx) => ctx.file('blocked.json');
function block(ctx, stage, errors, attempts) {
  fs.writeFileSync(file(ctx), JSON.stringify({ stage, errors, attempts, at: new Date().toISOString() }, null, 2));
  return new GateError(stage, errors, attempts, file(ctx));
}
const clear = (ctx) => fs.rmSync(file(ctx), { force: true });
const blocked = (ctx) => { try { return JSON.parse(fs.readFileSync(file(ctx), 'utf8')); } catch (e) { return null; } };

// called by the voice stage right before any ElevenLabs request
function assertReady(ctx, ep) {
  const b = blocked(ctx);
  if (b) throw new GateError(b.stage, b.errors || [], b.attempts || 0, file(ctx));
  const errs = script(ep);
  if (errs.length) throw block(ctx, 'check', errs, 0);
}

module.exports = { get WORDS() { return range(); }, range, wordCount, script, missingTalk, block, clear, blocked, assertReady, GateError };
