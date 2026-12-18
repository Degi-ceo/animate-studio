// Acting rules the score applies to every shot before anything is drawn (the episode JSON stays as written;
// each change is recorded in sh.auto so the shotlist and the review can see it):
//   tone    a beat voiced [deadpan] / [sighs] / [whispering] … never wears a wide smile (happy, excited, proud,
//           dreamy): the face follows the voice. shot.contrast: true keeps the smile on purpose.
//   phone   when a phone overlay (card, chat, story) fills the screen, the hero does not also hold a phone:
//           the overlay IS his phone. phone/hold-phone becomes a plain idle for that shot.
//   target  reach and point aim at the thing in the set (the kitchen's fridge is on the left), unless the
//           shot sets targetSide; a turn set the other way is flipped so the body follows the arm.
const C = require('../catalog');

const SMILES = new Set(['happy', 'excited', 'proud', 'dreamy', 'smug']);
// the voice tag -> the face that fits it
const TONE = { deadpan: 'neutral', sighs: 'tired', sigh: 'tired', whispering: 'nervous', tired: 'tired', bored: 'tired', annoyed: 'annoyed', offended: 'annoyed', 'voice cracking': 'sad', sad: 'sad' };
const HERO_FREE = new Set(['card', 'cat', 'insert', 'birds', 'chat']); // sets that never show the hero's face

const tags = (say) => [...String(say || '').matchAll(/\[([^\]]+)\]/g)].map((m) => m[1].trim().toLowerCase());
// the face a beat's voice asks for, or null
function toneMood(say) { for (const t of tags(say)) if (TONE[t]) return { tag: t, mood: TONE[t] }; return null; }

// does this shot ask for a smile the voice contradicts? -> { tag, mood } (the replacement) or null
function toneClash(say, sh) {
  if (sh.contrast || HERO_FREE.has(sh.scene) || !SMILES.has(sh.mood)) return null;
  const t = toneMood(say);
  return t && !SMILES.has(t.mood) ? t : null;
}
const holdsPhone = (sh) => sh.action === 'phone' || ((sh.action === 'hold' || sh.hold) && (sh.prop === 'phone' || sh.hold === 'phone'));

function apply(shots, beats) {
  for (const sh of shots) {
    const auto = sh.auto = Object.assign({}, sh.auto);
    const say = beats[sh.beat] && beats[sh.beat].say;
    const clash = toneClash(say, sh);
    if (clash) { auto.mood = sh.mood; sh.mood = clash.mood; }
    if (sh.phone && holdsPhone(sh)) { auto.action = sh.action; sh.action = 'idle'; delete sh.prop; if (sh.hold === 'phone') delete sh.hold; if (!sh.idle) { sh.idle = 'plain'; auto.idle = 'plain'; } } // calm hands under the phone, not a fidget
    if (!sh.targetSide && (sh.action === 'reach' || sh.action === 'point') && C.TARGET_SIDE[sh.scene]) { sh.targetSide = C.TARGET_SIDE[sh.scene]; auto.targetSide = true; }
    // the body turns the way the arm goes (turn < 0 faces his right = screen left)
    const want = sh.targetSide === 'left' ? -1 : sh.targetSide === 'right' ? 1 : 0;
    if (want && (sh.action === 'reach' || sh.action === 'point') && typeof sh.turn === 'number' && Math.sign(sh.turn) === -want) { auto.turn = sh.turn; sh.turn = -sh.turn; }
    if (!Object.keys(auto).length) delete sh.auto;
  }
  return shots;
}

module.exports = { apply, toneMood, toneClash, holdsPhone, SMILES, TONE };
