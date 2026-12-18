// What the studio can draw, for the writer prompt (stages/write.js), the episode validator (lib/episode.js)
// and the app (/api/config). Scenes, moods, actions, motions and effects come from the plugin manifests in
// studio/library/ (see docs/LIBRARY.md): adding a plugin file there is all it takes for a new one to appear
// here. The lists below them are fixed vocabulary handled elsewhere (camera, sound, music).
const { load } = require('./lib/library');
function build() {
  const LIB = load();
  const visible = (kind) => (LIB.kinds[kind] || []).filter((e) => !e.manifest.hidden);
  const described = (kind) => Object.fromEntries(visible(kind).map((e) => [e.name, e.manifest.describe || e.name]));
  const names = (kind) => visible(kind).map((e) => e.name);

  const SCENES = described('set');
  const MOODS = names('mood');
  const ACTIONS = described('action');
  const MOTIONS = described('motion');
  const PROPS = names('prop'); // what a character can hold (prop: ...)
  // rewind: a VHS rewind of the film so far plays in the half-second before this shot (a flashback)
  const FX = names('fx');
  const FORMATS = Object.keys(LIB.formats);
  // sets whose walls and floors reach past the stage, so a landscape (16:9) wide shot can see all of them
  const WIDE_SAFE = visible('set').filter((e) => e.manifest.wideSafe).map((e) => e.name);

  // where the thing a hero reaches or points at stands in a set (manifest target: 'left'|'right'), and the sets
  // that can draw the cat next to him (manifest companion: true)
  const TARGET_SIDE = Object.fromEntries(visible('set').filter((e) => e.manifest.target).map((e) => [e.name, e.manifest.target]));
  const COMPANION_SETS = visible('set').filter((e) => e.manifest.companion).map((e) => e.name);

  const CAMS = ['face', 'close', 'medium', 'wide'];
  const CAM_MOVES = ['push', 'pull', 'crash', 'handheld', 'dutch', 'drift', 'open', 'static'];
  // phone screens: card (an app card: app/big/title/sub/button), chat (a thread), story (a friend's post)
  const PHONE_KINDS = ['card', 'chat', 'story'];
  const STORY_SCENES = ['beach', 'gym', 'food', 'party', 'sunset'];
  // idle variants the engine picks from when action is idle (force one with idle: "<name>", or idle: "plain")
  const IDLES = ['hands_hips', 'hand_hip', 'hands_pockets', 'scratch_head', 'rub_neck', 'arms_behind'];
  const TRANSITIONS = ['cut', 'whip', 'zoom', 'flash'];
  const TIMES = ['day', 'evening', 'night', 'late', 'dawn'];
  const CAT = ['none', 'asleep', 'judging', 'watching', 'shocked', 'facepalm'];
  const TV_STATES = ['show', 'cliff', 'fire', 'countdown', 'dialog', 'survive', 'credits', 'season2', 'off'];
  const BGS = ['yellow', 'red', 'blue', 'pink', 'green', 'purple', 'dark'];
  const SFX = ['whoosh', 'pop', 'thud', 'boing', 'click', 'crunch', 'ding', 'scratch', 'chirps', 'tick', 'stab', 'timpani', 'zap', 'hum', 'cricket', 'rewind', 'fanfare', 'sigh', 'heartbeat', 'glass', 'alarm'];
  const OBJECTS = ['snack', 'clock', 'phone', 'mug', 'bottle']; // what the insert close-up can drop in (object: ...)
  const FRIDGE_STATES = ['empty', 'full']; // sceneState.kitchen.fridge
  const SIDES = ['left', 'right']; // shot.targetSide
  const MUSIC = ['bouncy', 'sneaky', 'tense', 'sleepy', 'sad', 'heroic', 'silence'];

  return { SCENES, MOODS, ACTIONS, MOTIONS, PROPS, OBJECTS, CAMS, CAM_MOVES, PHONE_KINDS, STORY_SCENES, IDLES, TRANSITIONS, TIMES, FX, CAT, TV_STATES, BGS, SFX, MUSIC, FORMATS, WIDE_SAFE, TARGET_SIDE, COMPANION_SETS, FRIDGE_STATES, SIDES };
}

// reload() re-reads the plugin files in place, so a long-running process (the studio server) sees a new
// plugin without a restart; everything holding this module sees the update
module.exports = Object.assign(build(), { reload: () => Object.assign(module.exports, build()) });
