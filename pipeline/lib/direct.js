'use strict';
// The camera director: a pass over the scored shots that only fills what the episode left unset.
//   - punch-ins: a small zoom kick (+6 %, no shake) on a punch word, at most one per shot and one every 2.5 s,
//     never in a shot that already has a crash, a dutch angle, a hit stamp or a shake;
//   - long shots (>= 2 s) without a camMove alternate a slow push and a gentle lateral drift, never the same
//     move twice in a row (a wide frame drifts: a push there would crop the set);
//   - the opening shot eases in from 16 % closer (the title, HUD and captions are drawn over the camera, so
//     the move never crops them).
// What it set is recorded in sh.auto so the shot list and the UI can tell it apart from the writer's choices.
const { tokens } = require('./align');

const PUNCH_GAP = 2.5, PUNCH_EDGE = 0.25, LONG = 2;

function direct(shots, words, punchSet) {
  const punch = punchSet instanceof Set ? punchSet : new Set(punchSet || []);
  const hits = [];
  if (punch.size) for (const w of words) { const k = tokens(w.text)[0]; if (k && punch.has(k)) hits.push(w.start); }
  let lastPunch = -Infinity, lastMove = null;
  shots.forEach((sh, i) => {
    const auto = {};
    const dur = sh.end - sh.at, fx = sh.fx || [];
    if (i === 0 && sh.camMove == null) { sh.camMove = 'open'; auto.camMove = 'open'; }
    else if (sh.camMove == null && dur >= LONG && !fx.includes('handheld')) {
      const wide = sh.cam === 'wide' || !sh.cam;
      let mv = wide ? 'drift' : (lastMove === 'push' ? 'drift' : 'push');
      if (mv === lastMove) mv = mv === 'push' ? 'drift' : 'push';
      if (wide && mv === 'push') mv = 'drift';
      sh.camMove = mv; auto.camMove = mv;
    }
    const busy = ['crash', 'dutch', 'handheld'].includes(sh.camMove) || fx.includes('shake') || (sh.stamps || []).some((s) => s.hit);
    if (!busy && sh.punchIns == null) {
      const t = hits.find((h) => h >= sh.at + PUNCH_EDGE && h <= sh.end - PUNCH_EDGE && h - lastPunch >= PUNCH_GAP);
      if (t != null) { sh.punchIns = [+t.toFixed(3)]; auto.punchIns = 1; lastPunch = t; }
    }
    if (sh.punchIns) for (const t of sh.punchIns) lastPunch = Math.max(lastPunch, t);
    if (Object.keys(auto).length) sh.auto = Object.assign({}, sh.auto, auto);
    lastMove = sh.camMove || null;
  });
  return shots;
}

module.exports = { direct, PUNCH_GAP };
