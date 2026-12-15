// The hard gate before the voice: nothing reaches ElevenLabs unless the script passes every check.
// A stage that gives up after its repairs writes episodes/<slug>/blocked.json; voice refuses while it exists.
const fs = require('fs');
const E = require('./episode');
const R = require('./rules');
const { GateError } = require('./repair');

const WORDS = { min: 115, max: 145 };
const wordCount = (ep) => E.narration(ep, { tags: false }).split(/\s+/).filter(Boolean).length;

// everything that must hold before a single credit is spent on the voice
function script(ep) {
  const errs = E.validate(ep);
  if (errs.length) return errs;
  errs.push(...R.episode(E.normalize(JSON.parse(JSON.stringify(ep)))).errors);
  const n = wordCount(ep);
  if (n < WORDS.min || n > WORDS.max) errs.push(`narration: ${n} spoken words, must be ${WORDS.min}-${WORDS.max} (${n < WORDS.min ? 'add' : 'cut'} ${n < WORDS.min ? WORDS.min - n : n - WORDS.max})`);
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

module.exports = { WORDS, wordCount, script, block, clear, blocked, assertReady, GateError };
