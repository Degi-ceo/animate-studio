// What every step of the line costs. FREE runs locally; PAID calls Claude or ElevenLabs. Shared by the CLI
// (`autopilot --dry-run`) and the server (/api/stages, /api/autopilot/plan), so the UI shows the same thing.
const STEP = {
  ideate: { cost: 'claude', what: '5 scored candidates, the best one becomes idea.json' },
  write: { cost: 'claude', what: 'episode.json, auto-repaired up to 2 times' },
  check: { cost: 'free', what: 'schema + rules + the word window of the voice that will read it (Elliot/eleven_v3: 135-155 at 1.0x; the gate before the voice)' },
  voice: { cost: 'elevenlabs', what: 'text-to-speech + speech-to-text' },
  plan: { cost: 'claude', what: 'second-by-second plan, auto-repaired up to 2 times' },
  score: { cost: 'free', what: 'timeline.json' },
  sound: { cost: 'free', what: 'music + sfx + voice mix' },
  render: { cost: 'free', what: 'every frame + mux' },
  shotsheet: { cost: 'free', what: 'one frame per shot → shotsheet.jpg' },
  qa: { cost: 'free', what: 'loudness, pacing, glitches, rules' },
  post: { cost: 'free', what: 'post.txt: the publishing pack' },
};
const MODES = {
  draft: ['ideate', 'write', 'check'],
  auto: ['ideate', 'write', 'check', 'voice', 'plan', 'score', 'sound', 'render', 'qa', 'shotsheet', 'post'],
};
const PIPELINE = ['write', 'voice', 'plan', 'score', 'sound', 'render', 'qa'];

const describe = (id) => ({ id, cost: STEP[id].cost, paid: STEP[id].cost !== 'free', what: STEP[id].what });
const stages = (ids = PIPELINE) => ids.map(describe);

// worst-case usage of one autopilot run (max words, every repair used)
function estimate(mode = 'draft', count = 1) {
  const steps = MODES[mode] || MODES.draft, n = Math.max(1, count | 0);
  const calls = { ideate: [1, 2], write: [1, 3], plan: [1, 3] };
  let lo = 0, hi = 0;
  for (const s of steps) if (calls[s]) { lo += calls[s][0]; hi += calls[s][1]; }
  const voiced = steps.includes('voice');
  return {
    episodes: n,
    claude: { calls: { min: lo * n, max: hi * n } },
    elevenlabs: voiced ? { ttsChars: 1350 * n, sttSeconds: 110 * n, note: '≤205 words ≈ 1350 characters and ≤110 s of raw audio per episode' } : { ttsChars: 0, sttSeconds: 0, note: 'no ElevenLabs in this mode' },
  };
}

function plan(mode = 'draft', count = 1) {
  const m = MODES[mode] ? mode : 'draft';
  return { mode: m, count: Math.max(1, count | 0), steps: MODES[m].map(describe), estimate: estimate(m, count) };
}

module.exports = { STEP, MODES, PIPELINE, stages, estimate, plan, describe };
