// episode.json: load, validate against the catalogue, normalise defaults.
// The writer (Claude) produces it; a human or another agent may also write or edit it by hand.
const C = require('../catalog');

// the hero is the same character in every episode: the series' look, never chosen per episode
const HERO = Object.freeze({ hoodie: '#E9A92B', hair: '#5A3A24', skin: '#F2C4A0', pants: '#5D6470' });

const oneOf = (list, v) => (Array.isArray(list) ? list : Object.keys(list)).includes(v);
const stripTags = (s) => String(s || '').replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();

// sceneState: what stays true about a place for the whole episode, so every shot draws it the same way
// (an empty fridge is empty in every shot, the note on it says the same thing in every shot)
const lines = (n) => (Array.isArray(n) ? n.map(String) : wrap(String(n || '')));
function wrap(s, max = 10) { // "NO MORE MIDNIGHT SNACKS!!" -> ["NO MORE", "MIDNIGHT", "SNACKS!!"]
  const out = []; for (const w of s.trim().split(/\s+/).filter(Boolean)) { const l = out[out.length - 1]; if (l != null && (l + ' ' + w).length <= max) out[out.length - 1] = l + ' ' + w; else out.push(w); }
  return out;
}
const SCENE_STATE = {
  kitchen: {
    fridge: { test: (v) => C.FRIDGE_STATES.includes(v), msg: `one of ${C.FRIDGE_STATES.join('|')}` },
    note: { test: (v) => { const l = lines(v); return l.length >= 1 && l.length <= 3 && l.every((x) => x.trim() && x.length <= 14); }, msg: 'the fridge note: 1-3 lines of up to 14 characters (a list, or one string we wrap)' },
  },
};

function validate(ep) {
  const errs = [];
  const err = (path, msg) => errs.push(`${path}: ${msg}`);
  if (!ep || typeof ep !== 'object') return ['episode: not an object'];
  if (!ep.title) err('title', 'missing');
  if (!Array.isArray(ep.beats) || !ep.beats.length) err('beats', 'must be a non-empty array');
  const extras = Object.keys((ep.cast && ep.cast.extras) || {});
  if (ep.format != null && !C.FORMATS.includes(ep.format)) err('format', `"${ep.format}" is not one of ${C.FORMATS.join('|')}`);
  const wide = ep.format === '16:9';
  const v = ep.voice || {};
  if (v.tempo != null && !(typeof v.tempo === 'number' && v.tempo >= 0.8 && v.tempo <= 1.3)) err('voice.tempo', 'a number from 0.8 to 1.3 (1.1 = 10% faster, same pitch)');
  for (const k of Object.keys(v.gaps || {})) if (!['inBeat', 'between', 'pause', 'lead'].includes(k) || !(typeof v.gaps[k] === 'number' && v.gaps[k] >= 0 && v.gaps[k] <= 2)) err(`voice.gaps.${k}`, 'inBeat|between|pause|lead: seconds from 0 to 2');
  if (ep.missing_assets != null && !Array.isArray(ep.missing_assets)) err('missing_assets', 'a list of names');
  const ss = ep.sceneState;
  if (ss != null) {
    if (typeof ss !== 'object' || Array.isArray(ss)) err('sceneState', 'an object: { kitchen: { fridge, note } }');
    else for (const k of Object.keys(ss)) {
      if (!SCENE_STATE[k]) { err(`sceneState.${k}`, `unknown (one of ${Object.keys(SCENE_STATE).join('|')})`); continue; }
      for (const [f, ok] of Object.entries(ss[k] || {})) if (!SCENE_STATE[k][f]) err(`sceneState.${k}.${f}`, `unknown (one of ${Object.keys(SCENE_STATE[k]).join('|')})`); else if (ok != null && !SCENE_STATE[k][f].test(ok)) err(`sceneState.${k}.${f}`, SCENE_STATE[k][f].msg);
    }
  }
  (ep.beats || []).forEach((b, i) => {
    const P = `beats[${i}]`;
    if (!stripTags(b.say)) err(P + '.say', 'empty narration');
    if (b.pause != null && typeof b.pause !== 'boolean') err(P + '.pause', 'true or false');
    const shots = b.shots || (b.shot ? [b.shot] : []);
    if (!shots.length) err(P, 'needs shot or shots');
    const words = stripTags(b.say).toLowerCase().split(/\s+/).map((w) => w.replace(/[^a-z0-9ąćęłńóśźż']/g, ''));
    shots.forEach((s, j) => {
      const Q = b.shots ? `${P}.shots[${j}]` : `${P}.shot`;
      if (!oneOf(C.SCENES, s.scene)) err(Q + '.scene', `"${s.scene}" is not one of ${Object.keys(C.SCENES).join('|')}`);
      if (s.mood && !oneOf(C.MOODS, s.mood)) err(Q + '.mood', `"${s.mood}" is not one of ${C.MOODS.join('|')}`);
      if (s.action && !oneOf(C.ACTIONS, s.action)) err(Q + '.action', `"${s.action}" is not one of ${Object.keys(C.ACTIONS).join('|')}`);
      if (s.motion && !oneOf(C.MOTIONS, s.motion)) err(Q + '.motion', `"${s.motion}" unknown`);
      if (s.cam && !oneOf(C.CAMS, s.cam)) err(Q + '.cam', `"${s.cam}" is not one of ${C.CAMS.join('|')}`);
      if (wide && s.cam === 'wide' && s.scene && oneOf(C.SCENES, s.scene) && !C.WIDE_SAFE.includes(s.scene)) err(Q + '.cam', `"${s.scene}" has no landscape bleed: use medium, close or face in 16:9`);
      if (s.camMove && !oneOf(C.CAM_MOVES, s.camMove)) err(Q + '.camMove', `"${s.camMove}" unknown`);
      if (s.in && !oneOf(C.TRANSITIONS, s.in)) err(Q + '.in', `"${s.in}" is not one of ${C.TRANSITIONS.join('|')}`);
      if (s.timeJump != null && typeof s.timeJump !== 'boolean') err(Q + '.timeJump', 'true or false');
      if (s.time && !oneOf(C.TIMES, s.time)) err(Q + '.time', `"${s.time}" is not one of ${C.TIMES.join('|')}`);
      if (s.cat && !oneOf(C.CAT, s.cat)) err(Q + '.cat', `"${s.cat}" is not one of ${C.CAT.join('|')}`);
      if (s.bg && s.bg !== 'room' && !oneOf(C.BGS, s.bg)) err(Q + '.bg', `"${s.bg}" unknown`);
      for (const f of s.fx || []) if (!oneOf(C.FX, f)) err(Q + '.fx', `"${f}" is not one of ${C.FX.join('|')}`);
      if (s.screen && s.screen.state && !oneOf(C.TV_STATES, s.screen.state)) err(Q + '.screen.state', `"${s.screen.state}" unknown`);
      if (s.scene === 'twoShot' && s.with && s.with.who && s.with.who !== 'self' && !extras.includes(s.with.who)) err(Q + '.with.who', `"${s.with.who}" is not in cast.extras (${extras.join(', ') || 'none'})`);
      if (s.scene === 'card' && !(s.card && s.card.big)) err(Q + '.card.big', 'a card needs card.big');
      if (j > 0 && !s.at) err(Q + '.at', 'every shot after the first in a beat needs at: a word from this beat\'s "say"');
      if (s.at && !words.includes(String(s.at).toLowerCase().replace(/[^a-z0-9ąćęłńóśźż']/g, ''))) err(Q + '.at', `"${s.at}" is not a word of this beat`);
      if (s.turn != null && !(typeof s.turn === 'number' && s.turn >= -1 && s.turn <= 1)) err(Q + '.turn', 'a number from -1 (facing his right) to 1');
      if (s.targetSide != null && !C.SIDES.includes(s.targetSide)) err(Q + '.targetSide', 'left or right: where the thing he reaches or points at is');
      if (s.contrast != null && typeof s.contrast !== 'boolean') err(Q + '.contrast', 'true or false (true keeps a smile on a [deadpan]/[sighs] line on purpose)');
      if (s.companion != null) {
        const c = typeof s.companion === 'string' ? { who: s.companion } : s.companion || {};
        if (c.who !== 'cat') err(Q + '.companion', '"cat" or { who: "cat", pose }');
        else if (c.pose && !C.CAT.includes(c.pose)) err(Q + '.companion.pose', `"${c.pose}" is not one of ${C.CAT.join('|')}`);
        if (s.scene && !(C.COMPANION_SETS || []).includes(s.scene)) err(Q + '.companion', `"${s.scene}" cannot draw a companion (only ${(C.COMPANION_SETS || []).join('|')})`);
      }
      if (s.idle != null && s.idle !== 'plain' && !(C.IDLES || []).includes(s.idle)) err(Q + '.idle', `"${s.idle}" is not one of plain|${(C.IDLES || []).join('|')}`);
      const isWord = (w) => words.includes(String(w).toLowerCase().replace(/[^a-z0-9ąćęłńóśźż']/g, ''));
      const ph = s.phone;
      if (ph) {
        const K = Q + '.phone';
        if (ph.kind && !C.PHONE_KINDS.includes(ph.kind)) err(K + '.kind', `"${ph.kind}" is not one of ${C.PHONE_KINDS.join('|')}`);
        if (ph.kind === 'chat') {
          if (!Array.isArray(ph.msgs) || !ph.msgs.length) err(K + '.msgs', 'a chat needs 1-6 messages');
          else {
            if (ph.msgs.length > 6) err(K + '.msgs', 'at most 6 messages (only the last 3 fit on screen)');
            ph.msgs.forEach((m, k) => {
              if (!m || !['me', 'them'].includes(m.who)) err(`${K}.msgs[${k}].who`, 'me or them');
              const tx = String((m && m.text) || '').trim();
              if (!tx) err(`${K}.msgs[${k}].text`, 'empty');
              else if (tx.length > 40) err(`${K}.msgs[${k}].text`, `${tx.length} characters: keep a bubble to 40 so it reads on a phone`);
              if (m && m.at && !isWord(m.at)) err(`${K}.msgs[${k}].at`, `"${m.at}" is not a word of this beat`);
            });
          }
          if (ph.seenAt && !isWord(ph.seenAt)) err(K + '.seenAt', `"${ph.seenAt}" is not a word of this beat`);
          if (ph.typingAt && !isWord(ph.typingAt)) err(K + '.typingAt', `"${ph.typingAt}" is not a word of this beat`);
          if (ph.typing && !['me', 'them'].includes(ph.typing)) err(K + '.typing', 'me or them');
          if (ph.draft && String(ph.draft).length > 40) err(K + '.draft', 'keep the draft to 40 characters');
        }
        if (ph.kind === 'story' && !C.STORY_SCENES.includes(ph.scene)) err(K + '.scene', `"${ph.scene}" is not one of ${C.STORY_SCENES.join('|')}`);
        if (ph.kind === 'story' && ph.caption && String(ph.caption).length > 40) err(K + '.caption', 'keep the caption to 40 characters');
      }
      const st = s.stamp;
      if (st && st.at && !words.includes(String(st.at).toLowerCase().replace(/[^a-z0-9ąćęłńóśźż']/g, ''))) err(Q + '.stamp.at', `"${st.at}" is not a word of this beat`);
    });
    for (const x of [].concat(b.sfx || [])) { const n = String(x).split('@')[0]; if (!C.SFX.includes(n)) err(P + '.sfx', `"${n}" is not one of ${C.SFX.join('|')}`); }
    if (b.music && !C.MUSIC.includes(b.music)) err(P + '.music', `"${b.music}" is not one of ${C.MUSIC.join('|')}`);
  });
  return errs;
}

// fill defaults so the rest of the pipeline never has to guess
function normalize(ep) {
  const e = JSON.parse(JSON.stringify(ep));
  e.slug = e.slug || slugify(e.title);
  e.language = e.language || 'en';
  e.cast = e.cast || {};
  e.cast.hero = Object.assign({}, e.cast.hero || {}, HERO); // the series look always wins over the JSON
  e.cast.extras = e.cast.extras || {};
  if (e.sceneState && e.sceneState.kitchen && e.sceneState.kitchen.note != null) e.sceneState.kitchen.note = lines(e.sceneState.kitchen.note).map((l) => l.toUpperCase());
  e.beats.forEach((b) => {
    b.shots = b.shots || [b.shot];
    delete b.shot;
    b.shots.forEach((s) => {
      s.fx = s.fx || [];
      s.mood = s.mood || 'neutral';
      s.action = s.action || 'idle';
      s.motion = s.motion || 'none';
      s.cam = s.cam || 'medium';
      s.in = s.in || 'cut';
    });
  });
  return e;
}

const slugify = (s) => String(s || 'episode').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'episode';
const narration = (ep, { tags = true } = {}) => ep.beats.map((b) => (tags ? b.say : stripTags(b.say))).join(' ').replace(/\s+/g, ' ').trim();

module.exports = { validate, normalize, slugify, stripTags, narration, HERO, noteLines: lines };
