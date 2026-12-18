// Story-logic rules the schema cannot see. Shared by `check`, the score stage (before anything is rendered)
// and the qa stage. errors block; warnings are reported.
//   rules.episode(ep)  -> { errors, warnings }   (episode.json, normalised)
//   rules.timeline(tl) -> { errors, warnings }   (timeline.json)
const C = require('../catalog');

const MIN_SHOT = 0.65;
const ALLOWED = { // which "time" a clock reading fits
  morning: ['dawn', 'day'], // 5:00-11:59 AM
  afternoon: ['day'], // 12:00-4:59 PM
  early_evening: ['day', 'evening'], // 5:00-7:59 PM
  evening: ['evening', 'night', 'late'], // 8:00-11:59 PM
  small_hours: ['night', 'late', 'dawn'], // midnight-4:59 AM
};

// "6:00 AM", "10 PM", "Midnight", "6:09" (no AM/PM: AM, a bedside alarm) -> part of day, or null
function partOfDay(text, assumeAM = true) {
  const s = String(text).trim().toLowerCase();
  if (/midnight/.test(s)) return 'small_hours';
  if (/noon/.test(s)) return 'afternoon';
  const m = /(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/.exec(s);
  if (!m) return null;
  let h = +m[1] % 12; const pm = m[3] ? m[3][0] === 'p' : !assumeAM;
  if (pm) h += 12;
  if (h < 5) return 'small_hours';
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  if (h < 20) return 'early_evening';
  return 'evening';
}

// the hero's palette is a series constant: check the RAW episode (normalize() overwrites it with HERO)
function hero(ep) {
  const HERO = require('./episode').HERO, h = (ep && ep.cast && ep.cast.hero) || {};
  return Object.keys(HERO).filter((k) => h[k] && String(h[k]).toUpperCase() !== HERO[k])
    .map((k) => `cast.hero.${k}: the hero always wears his series look (${k} ${HERO[k]}), not ${h[k]}`);
}

function episode(ep) {
  const errors = hero(ep), warnings = [];
  const A = require('./acting');
  const kit = (ep.sceneState && ep.sceneState.kitchen) || {}, want = kit.note ? require('./episode').noteLines(kit.note).join(' ').toUpperCase() : null;
  const bare = []; // kitchen shots that would fall back to the default note
  const notes = new Map(); // note text -> first place it shows (without a sceneState note, two different notes are a slip)
  const hudLabels = new Map((ep.hud || []).map((h) => [String(h.label).toUpperCase(), String(h.value)]));
  const lastHud = new Map(hudLabels); // label -> the value now on screen
  const sayOf = (b) => require('./episode').stripTags(b.say || '').toUpperCase().replace(/[^A-Z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  let time = 'day', shown = null; // shown: the last clock on screen, in force until a new clock or a time jump
  ep.beats.forEach((b, bi) => (b.shots || [b.shot]).forEach((s, si) => {
    const P = `beats[${bi}]${b.shots && b.shots.length > 1 ? `.shots[${si}]` : ''}`;
    if (s.time) time = s.time;
    const reading = s.clock || s.clockText || s.bedClock;
    const jump = s.timeJump || s.title || ['whip', 'flash', 'zoom'].includes(s.in) || (s.fx || []).includes('rewind');
    if (reading) shown = { text: reading, part: partOfDay(reading) };
    else if (jump) shown = null;
    else if (shown && shown.part && s.time && !ALLOWED[shown.part].includes(time)) errors.push(`${P}.time: "${time}" right after the clock showed "${shown.text}", with no time jump (use ${ALLOWED[shown.part].join(' or ')}, show a new clock, or cut with whip/flash; timeJump: true for a deliberate one)`);
    for (const [field, assumeAM] of [['clock', true], ['clockText', true], ['bedClock', true]]) {
      if (!s[field]) continue;
      const part = partOfDay(s[field], assumeAM);
      if (part && !ALLOWED[part].includes(time)) errors.push(`${P}.${field}: "${s[field]}" does not fit time "${time}" (use ${ALLOWED[part].join(' or ')})`);
    }
    if (s.note) {
      const n = [].concat(s.note).join(' ').toUpperCase();
      if (want && n !== want) errors.push(`${P}.note: "${n}" differs from sceneState.kitchen.note "${want}": drop the shot's note (the sceneState one is drawn) or change sceneState`);
      if (!notes.has(n)) notes.set(n, P);
    } else if (!want && s.scene === 'kitchen' && !s.fridgeOpen && !s.open) bare.push(P);
    if (kit.fridge === 'empty' && s.scene === 'fridgeInside' && s.full) errors.push(`${P}.full: sceneState.kitchen.fridge is "empty"`);
    const clash = A.toneClash(b.say, s);
    if (clash) warnings.push(`${P}.mood: "${s.mood}" on a [${clash.tag}] line: the score draws "${clash.mood}" instead (contrast: true keeps the smile on purpose)`);
    if (s.phone && A.holdsPhone(s)) warnings.push(`${P}: the phone overlay is his phone: the score drops the phone in his hand for this shot (no double phone)`);
    for (const [k, v] of Object.entries(s.hud || {})) { // the HUD is a running gag: only its own labels, counts that only go up
      const K = k.toUpperCase();
      if (!hudLabels.has(K)) { errors.push(`${P}.hud.${k}: no such HUD label (ep.hud has ${[...hudLabels.keys()].join(', ') || 'none'})`); continue; }
      const was = String(lastHud.get(K)).replace(/^!/, ''), now = String(v).replace(/^!/, '');
      if (/^\d+$/.test(was) && /^\d+$/.test(now) && +now < +was) warnings.push(`${P}.hud.${k}: the count goes down (${was} → ${now}): a counter in a running gag only climbs`);
      lastHud.set(K, String(v));
    }
    if (s.title && bi > 0 && bi < ep.beats.length - 1) { // hook and loop titles repeat the line on purpose
      const t = String(s.title.text || s.title).toUpperCase().replace(/[^A-Z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (t && t === sayOf(b)) warnings.push(`${P}.title: "${t}" only repeats the caption: a title should add something the voice does not say`);
    }
    if (s.title && s.clock) errors.push(`${P}: a title and a clock in the same shot collide: give one of them its own shot`);
    if (s.prop && !C.PROPS.includes(s.prop)) errors.push(`${P}.prop: "${s.prop}" is not in the catalogue (${C.PROPS.join('|')}): list it in missing_assets instead`);
    if (s.hold && !C.PROPS.includes(s.hold)) errors.push(`${P}.hold: "${s.hold}" is not in the catalogue (${C.PROPS.join('|')})`);
    if (s.object && !C.OBJECTS.includes(s.object)) errors.push(`${P}.object: "${s.object}" is not in the catalogue (${C.OBJECTS.join('|')}): list it in missing_assets instead`);
  }));
  if (!want && notes.size && bare.length) warnings.push(`${bare.join(', ')}: no note, so the default one is drawn there, not "${[...notes.keys()][0]}": set sceneState.kitchen.note once`);
  if (!want && notes.size > 1) warnings.push(`the fridge note changes between shots (${[...notes].map(([n, p]) => `"${n}" at ${p}`).join(', ')}): set sceneState.kitchen.note once`);
  return { errors, warnings };
}

function timeline(tl) {
  const errors = [], warnings = [];
  tl.SHOTS.forEach((s, i) => {
    const d = s.end - s.at;
    if (d < MIN_SHOT - 1e-6) errors.push(`shot ${i} (beat ${s.beat}, ${s.at.toFixed(2)} s) lasts ${d.toFixed(2)} s: under ${MIN_SHOT} s`);
    if (d > 2.2 && (!s.motion || s.motion === 'none') && (!s.camMove || s.camMove === 'static') && !s.phone && !s.title) warnings.push(`shot ${i} (beat ${s.beat}) holds still for ${d.toFixed(1)} s: add a camMove, motion or overlay`);
  });
  tl.SHOTS.forEach((s, i) => (s.stamps || []).filter((st) => st.text).forEach((st) => { // a stamp that lands as the shot cuts away is never read
    if (st.t > s.end - 0.4 && st.t < s.end) warnings.push(`shot ${i} (beat ${s.beat}): the "${st.text}" stamp lands ${(s.end - st.t).toFixed(2)} s before the cut: move its at to an earlier word`);
  }));
  const pops = tl.SFX.filter((x) => x.name === 'pop').map((x) => x.t);
  for (let i = 1; i < pops.length; i++) if (pops[i] - pops[i - 1] < 3) warnings.push(`two pops ${(pops[i] - pops[i - 1]).toFixed(1)} s apart at ${pops[i].toFixed(1)} s`);
  return { errors, warnings };
}

module.exports = { episode, hero, timeline, partOfDay, MIN_SHOT };
