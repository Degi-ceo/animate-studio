// What the shot library (studio/lib.js) can draw. The writer prompt is built from this file and every
// episode.json is validated against it, so a new scene / mood / action only has to be added in two places:
// here (name + one line for the writer) and in studio/lib.js (how to draw it).
const SCENES = {
  sofa: 'hero sits on the living-room sofa facing camera (coffee table with snacks, optional cat next to him). The default storytime set.',
  stand: 'hero stands in the living room facing camera (rants, big gestures, standing up).',
  tvBack: 'over-the-shoulder from behind the sofa: the back of the hero\'s head and the TV on the wall (use screen{} for what is on it).',
  tvScreen: 'full-frame close-up of the TV screen (use screen{}).',
  tvRemote: 'the hero\'s arm reaches into frame with a remote toward the TV (turning it off/on). Use screen{state:"off"} to turn it off.',
  kitchen: 'kitchen at night, the fridge door swings open, hero stands next to it. note: three short lines on the fridge note.',
  fridgeInside: 'POV from inside the fridge looking out at the hero\'s face (big face, shelves around).',
  bed: 'hero sits up in bed under the duvet, bedroom with curtains and a bedside alarm clock (bedClock text).',
  bedEmpty: 'a perfectly made empty bed; little "Z"s fly away out of it (lost sleep). bedClock text on the alarm clock.',
  flop: 'hero falls backwards stiff like a tree into bed (FLOMP).',
  cat: 'close-up of the grey tabby cat reacting (cat: judging | shocked | facepalm | asleep | watching).',
  birds: 'three birds on a branch singing against the sky (cam "close" = one bird right in your face).',
  twoShot: 'hero (left) with a second character (right): with.who = a cast extra name or "self"; interaction: talk | argue | handshake | hug. bg: "room" or a burst colour.',
  void: 'hero stands alone on a bold rotating sunburst background (bg colour) - for big reactions, imagination, emphasis.',
  card: 'full-screen text card like a TV title (card.big, card.sub, card.bg) - "3 HOURS LATER", "SEASON 2".',
  desk: 'hero sits at a desk with a laptop (work, study, gaming, doom-scrolling). Default action: type.',
  outside: 'hero stands outside on a path between trees (day or night sky).',
  insert: 'object close-up: an object drops onto the coffee table (object: snack | clock | phone | mug; objectLabel for the snack packet).',
};
const MOODS = ['neutral', 'happy', 'smug', 'excited', 'angry', 'annoyed', 'sad', 'crying', 'shocked', 'panic', 'nervous', 'tired', 'dead', 'suspicious', 'dreamy', 'embarrassed', 'proud', 'sleepy', 'chewing', 'yawning'];
const ACTIONS = {
  idle: 'hands resting', hold: 'holds a prop (prop: remote | phone | mug | snack)', point_up: 'raises ONE finger ("just one")', point: 'points to the side',
  point_viewer: 'points at the viewer', shrug: 'shrugs, palms up', facepalm: 'hand on face', hands_head: 'both hands on head (panic)', cheer: 'both fists up',
  heart: 'hand on heart (sincere)', wave: 'waves', thumbs_up: 'thumbs up', fist_shake: 'shakes a fist', rant: 'wild ranting gestures', arms_crossed: 'arms crossed',
  thinking: 'hand on chin', phone: 'looks down at a glowing phone', eat: 'eats crisps from a bag in a loop', drink: 'sips from a mug', mash: 'mashes the remote button',
  type: 'types on a laptop', yawn_stretch: 'big yawn and stretch', lean_back: 'leans back, hands behind head', reach: 'reaches to the side', hug_self: 'hugs himself, shivering', salute: 'salutes',
};
const MOTIONS = { none: 'still', plop: 'drops from above onto the seat (sofa/bed)', jump: 'hops', slump: 'slowly slides down, defeated', tremble: 'shakes', bounce: 'bounces excitedly', stand_up: 'springs up (use with stand)', nod: 'nods', freeze: 'frozen still, colour drains (awkward silence)' };
const CAMS = ['face', 'close', 'medium', 'wide'];
const CAM_MOVES = ['push', 'pull', 'crash', 'handheld', 'dutch', 'static'];
const TRANSITIONS = ['cut', 'whip', 'zoom', 'flash'];
const TIMES = ['day', 'evening', 'night', 'late', 'dawn'];
// rewind: a VHS rewind of the film so far plays in the half-second before this shot (a flashback)
const FX = ['sweat', 'tears', 'blush', 'burst', 'rays', 'speedLines', 'zzz', 'notes', 'stars', 'vein', 'hearts', 'question', 'exclaim', 'symbols', 'tumbleweed', 'shake', 'handheld', 'grey', 'rewind'];
const CAT = ['none', 'asleep', 'judging', 'watching', 'shocked', 'facepalm'];
const TV_STATES = ['show', 'cliff', 'fire', 'countdown', 'dialog', 'survive', 'credits', 'season2', 'off'];
const BGS = ['yellow', 'red', 'blue', 'pink', 'green', 'purple', 'dark'];
const SFX = ['whoosh', 'pop', 'thud', 'boing', 'click', 'crunch', 'ding', 'scratch', 'chirps', 'tick', 'stab', 'timpani', 'zap', 'hum', 'cricket', 'rewind', 'fanfare', 'sigh', 'heartbeat', 'glass'];
const MUSIC = ['bouncy', 'sneaky', 'tense', 'sleepy', 'sad', 'heroic', 'silence'];

module.exports = { SCENES, MOODS, ACTIONS, MOTIONS, CAMS, CAM_MOVES, TRANSITIONS, TIMES, FX, CAT, TV_STATES, BGS, SFX, MUSIC };
