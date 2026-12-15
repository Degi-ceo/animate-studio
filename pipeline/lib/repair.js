// Bounded auto-repair for a JSON answer from Claude: ask → parse → check; on violations send back ONLY
// the list of violations and the current JSON for a targeted fix, at most `maxRetries` times.
// The caller decides what to do with leftover errors (the gate: lib/gate.js).
const AI = require('./claude');

class GateError extends Error {
  constructor(stage, errors, attempts, file) {
    super(`${stage}: blocked after ${attempts} attempt(s), ${errors.length} problem(s) left: ${errors.slice(0, 4).join(' | ')}`);
    Object.assign(this, { name: 'GateError', stage, errors, attempts, file });
  }
}

function fixRequest(errors, json, text, extra = '') {
  const current = json ? JSON.stringify(json, null, 1) : String(text || '').slice(0, 60000);
  return `Your JSON breaks these rules. Fix exactly these problems, change nothing else, and reply with the complete corrected JSON only:\n- ${errors.join('\n- ')}${extra ? `\n\n${extra}` : ''}\n\nCurrent JSON:\n${current}`;
}

// check(json) -> [errors]; done(errors) -> true when acceptable (default: no errors)
async function repairLoop({ system, request, check, maxRetries = 2, done = (e) => !e.length, extra = '', log = () => {}, warn = () => {}, label = 'Claude', maxTokens, effort }) {
  let content = request, json = null, errors = [], text = '', attempts = 0;
  for (let k = 0; k <= maxRetries; k++) {
    attempts = k + 1;
    log(k ? `${label}: targeted fix ${k}/${maxRetries}…` : `${label}…`);
    text = await AI.ask(Object.assign({ system, content }, maxTokens ? { maxTokens } : {}, effort ? { effort } : {}));
    try { json = AI.parseJSON(text); errors = check(json); } catch (e) { json = null; errors = [`the reply is not valid JSON: ${e.message}`]; }
    if (done(errors)) return { json, errors, attempts, text };
    warn(`${errors.length} problem(s): ${errors.slice(0, 4).join(' | ')}`);
    content = fixRequest(errors, json, text, extra);
  }
  return { json, errors, attempts, text };
}

module.exports = { repairLoop, fixRequest, GateError };
