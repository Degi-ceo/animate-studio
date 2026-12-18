// SCORE: episode.json + voice/words.json -> timeline.json (the single source of truth for picture AND sound)
// and build/score.js (the same timeline in the shape the studio reads in the browser).
const fs = require('fs');
const path = require('path');
const E = require('../lib/episode');
const { alignBeats, tokens } = require('../lib/align');

const LEAD = 0.12; // cut a hair before the first word of a beat
const TAIL = 0.18; // seconds after the last word: short, so the film loops cleanly back into its first line
const MIN_SHOT = 0.65; // no shot shorter than this (the QA rules refuse them)

function build(ep, words, { fps = 30 } = {}) {
  const beats = alignBeats(ep.beats, words, E.stripTags);
  const end = words[words.length - 1].end + (ep.tail ?? TAIL);
  const DURATION = Math.round(end * fps) / fps;
  const late = [], shots = [], titles = [], times = [], phones = [], flash = [], rewind = [], sfx = [], music = [], hud = [], markers = {};
  let hudNow = (ep.hud || []).map((h) => ({ label: String(h.label).toUpperCase(), value: String(h.value).replace(/^!/, ''), dot: h.color || '#2FBF71', bad: String(h.value).startsWith('!') }));
  // the HUD stays off the hook: it appears with its first change, or on a shot with showHud: true
  // (ep.hudFromStart: true shows it from the first frame)
  let hudOn = false;
  if (hudNow.length && ep.hudFromStart) { hud.push({ t: 0, items: hudNow }); hudOn = true; }
  ep.beats.forEach((b, bi) => {
    const A = beats[bi];
    const want = A.start - LEAD;
    const beatAt = bi === 0 ? 0 : Math.max(want, (shots.length ? Math.ceil((shots[shots.length - 1].at + MIN_SHOT) * fps - 1e-6) / fps : 0));
    if (bi > 0 && beatAt - want > 0.25) late.push(`beat ${bi} cuts ${(beatAt - want).toFixed(2)} s after its first word (the shot before it is too short)`);
    if (b.music) music.push({ t: beatAt, mood: b.music });
    b.shots.forEach((s, si) => {
      let at = beatAt;
      const prevAt = shots.length ? shots[shots.length - 1].at : -Infinity;
      if (si > 0) {
        const w = A.find(s.at);
        at = w != null ? Math.max(w - 0.08, prevAt + MIN_SHOT) : beatAt + MIN_SHOT * si;
        // leave the next beat room to cut on its first word: a cut on a word may come up to 0.3 s early
        const nextWant = bi + 1 < beats.length ? beats[bi + 1].start - LEAD : Infinity;
        if (si === b.shots.length - 1 && at > nextWant - MIN_SHOT) at = Math.max(prevAt + MIN_SHOT, nextWant - MIN_SHOT, (w ?? at) - 0.3);
      }
      at = Math.round(at * fps) / fps;
      if (at - prevAt < MIN_SHOT - 1e-6) at = Math.ceil((prevAt + MIN_SHOT) * fps - 1e-6) / fps; // whole frames, never under the minimum
      const sh = Object.assign({}, s, { at, beat: bi });
      const st = s.stamp ? [].concat(s.stamp) : [];
      sh.stamps = st.map((x) => { const tw = x.at ? A.find(x.at) : null; return { text: String(x.text || '').toUpperCase(), t: tw != null ? tw : at + (sh.motion === 'plop' ? 0.45 : 0.25), hit: !!x.hit, color: x.color, size: x.size, y: x.y, x: x.x, dur: x.dur, sfx: x.sfx }; });
      // a chat thread: each message, the read receipt and "typing…" can land on a spoken word of this beat
      if (sh.phone && (sh.phone.kind === 'chat' || sh.phone.kind === 'story')) {
        const ph = sh.phone = Object.assign({}, sh.phone), tw = (w) => (w ? A.find(w) : null);
        if (Array.isArray(ph.msgs)) ph.msgs = ph.msgs.map((m) => { const t = tw(m.at); return Object.assign({}, m, { t: t != null ? Math.max(at + 0.2, t) : null }); });
        const st = tw(ph.seenAt); if (st != null) ph.seenT = Math.max(at + 0.25, st);
        const ty = tw(ph.typingAt); if (ty != null) ph.typingT = Math.max(at + 0.2, ty);
      }
      shots.push(sh);
    });
    // beat-level sound effects: "name" (at the beat start) or "name@word"
    for (const x of [].concat(b.sfx || [])) { const [n, w] = String(x).split('@'); const tw = w ? A.find(w) : null; sfx.push({ t: tw != null ? tw : beatAt + 0.02, name: n }); }
  });
  // close the shots, then derive overlays and their sounds
  shots.forEach((sh, i) => { sh.end = i + 1 < shots.length ? shots[i + 1].at : DURATION; });
  // acting rules: the face follows the voice tag, no phone in hand under a phone overlay, gestures aim at the set's target
  require('../lib/acting').apply(shots, ep.beats);
  // the camera director fills the moves the episode left open (punch-ins, push/drift, the opening ease-in)
  if (ep.director !== false) require('../lib/direct').direct(shots, words, new Set((ep.punch || []).flatMap((w) => tokens(w))));
  // the flop's alarm clock tells the time last shown on screen (2:00 AM → "2:00"), never a fixed 6:05
  let shown = null;
  shots.forEach((sh) => {
    if (sh.scene === 'flop' && !sh.bedClock && shown) sh.bedClock = shown;
    const c = sh.bedClock || sh.clock; if (c) shown = String(c).replace(/\s*(AM|PM)$/i, '');
  });
  shots.forEach((sh, i) => {
    // a VHS rewind plays in the gap BEFORE this shot (the flashback starts on the cut)
    if (sh.fx.includes('rewind') && i > 0) { const a = Math.max(shots[i - 1].at + 0.5, sh.at - 0.55); rewind.push([a, sh.at]); sfx.push({ t: a, name: 'rewind', dur: sh.at - a }); }
  });
  for (const sh of shots) {
    const dur = sh.end - sh.at, show = (d) => [sh.at + 0.03, Math.min(sh.end, sh.at + d)];
    if (sh.title) { titles.push([...show(2.4), String(sh.title).toUpperCase()]); sfx.push({ t: sh.at + 0.03, name: 'pop' }); }
    if (sh.clock) { times.push([...show(2.2), String(sh.clock).toUpperCase()]); sfx.push({ t: sh.at + 0.03, name: 'pop' }); }
    if (sh.phone) {
      phones.push(Object.assign({ t0: sh.at + 0.1, t1: sh.end }, sh.phone)); sfx.push({ t: sh.at + 0.1, name: 'ding' });
      // a soft tick for a message arriving mid-shot and for the read receipt (never two within 0.4 s)
      const pops = [...(sh.phone.msgs || []).map((m) => m.t), sh.phone.seenT].filter((t) => t != null && t > sh.at + 0.3 && t < sh.end).sort((a, b) => a - b);
      let lastPop = -1; for (const t of pops) if (t - lastPop >= 0.4) { sfx.push({ t, name: 'tick', gain: 0.9 }); lastPop = t; }
    }
    if (sh.in === 'flash') flash.push(sh.at);
    if (sh.in === 'whip') sfx.push({ t: sh.at - 0.12, name: 'whoosh' });
    if (sh.in === 'zoom') sfx.push({ t: sh.at - 0.05, name: 'whoosh' });
    if (sh.fx.includes('tumbleweed') || sh.motion === 'freeze') sfx.push({ t: sh.at + 0.1, name: 'cricket', dur });
    if (sh.fx.includes('zzz')) sfx.push({ t: sh.at + 0.2, name: 'sigh' });
    if (sh.motion === 'plop') { sfx.push({ t: sh.at + 0.45, name: 'thud' }); }
    if (sh.motion === 'jump' || sh.motion === 'stand_up') sfx.push({ t: sh.at + 0.02, name: 'boing' });
    if (sh.action === 'mash') for (let k = 0; k < Math.min(20, dur / 0.09); k++) sfx.push({ t: sh.at + 0.1 + k * 0.09, name: 'click', gain: 0.6 });
    if (sh.action === 'eat') for (let k = 0; k * 0.62 < dur - 0.3; k++) sfx.push({ t: sh.at + 0.31 + k * 0.62, name: 'crunch' });
    if (sh.action === 'type') for (let k = 0; k * 0.11 < dur - 0.2; k++) sfx.push({ t: sh.at + 0.1 + k * 0.11, name: 'tick', gain: 0.35 });
    if (sh.scene === 'birds') sfx.push({ t: sh.at + 0.06, name: 'chirps', dur });
    if (sh.scene === 'flop') sfx.push({ t: sh.at + 0.53, name: 'thud' });
    if (sh.scene === 'kitchen' && sh.open !== false) sfx.push({ t: sh.at + 0.2, name: 'hum', dur: dur - 0.2 });
    if (sh.scene === 'insert') sfx.push({ t: sh.at + 0.38, name: sh.object === 'clock' ? 'ding' : 'crunch' });
    if (sh.screen && sh.screen.state === 'off') sfx.push({ t: sh.at + 0.4, name: 'zap' });
    if (sh.screen && sh.screen.state === 'fire') sfx.push({ t: sh.at + 0.05, name: 'stab' });
    for (const st of sh.stamps) {
      sfx.push({ t: st.t, name: st.sfx || (st.hit ? 'thud' : 'pop') });
      if (st.hit) { flash.push(st.t); markers['hit' + Object.keys(markers).length] = { t: st.t, sync: 'v' }; }
    }
    if (sh.showHud && !sh.hud && hudNow.length && !hudOn) { hud.push({ t: sh.at + 0.03, items: hudNow }); hudOn = true; }
    if (sh.hud && hudNow.length) {
      hudOn = true;
      hudNow = hudNow.map((it) => { const v = Object.entries(sh.hud).find(([k]) => k.toUpperCase() === it.label); return v ? Object.assign({}, it, { value: String(v[1]).replace(/^!/, ''), bad: String(v[1]).startsWith('!') }) : it; });
      hud.push({ t: sh.at + 0.03, items: hudNow }); sfx.push({ t: sh.at + 0.03, name: 'pop', gain: 0.5 });
    }
  }
  // alarms: a ringing clock whenever a NEW alarm time shows (bedside clock or a clock insert)
  let lastAlarm = null;
  for (const sh of shots) {
    const shown = sh.bedClock || (sh.scene === 'insert' && sh.object === 'clock' ? (sh.clockText || sh.clock || lastAlarm) : null);
    if (shown && String(shown) !== lastAlarm) { sfx.push({ t: sh.at + 0.05, name: 'alarm', dur: Math.min(1.2, sh.end - sh.at - 0.05) }); lastAlarm = String(shown); }
  }
  // no pop spam: at most one pop every 3 seconds (thuds and hit stamps are not pops)
  sfx.sort((a, b) => a.t - b.t);
  let lastPop = -Infinity;
  for (let i = 0; i < sfx.length; i++) if (sfx[i].name === 'pop') { if (sfx[i].t - lastPop < 3) sfx.splice(i--, 1); else lastPop = sfx[i].t; }
  if (!music.length) music.push({ t: 0, mood: 'bouncy' });
  const punch = new Set((ep.punch || []).flatMap((w) => tokens(w)));
  const WORDS = words.map((w) => [w.text, +w.start.toFixed(3), +w.end.toFixed(3)]);
  return {
    title: ep.title, slug: ep.slug, format: ep.format || '9:16', fps, DURATION, alignQuality: beats.quality,
    WORDS, PUNCH: [...punch], SHOTS: shots, TITLES: titles, TIMES: times, PHONES: phones, HUD: hud, FLASH: flash.sort((a, b) => a - b), REWIND: rewind,
    SFX: sfx.filter((x) => x.t >= 0 && x.t < DURATION).sort((a, b) => a.t - b.t), MUSIC: music, markers,
    EPISODE: { cast: ep.cast, tv: ep.tv || null, sceneState: ep.sceneState || null },
    beats: beats.map((b, i) => ({ i, start: b.start, end: b.end })),
    late,
  };
}

function scoreJs(tl) {
  return `// GENERATED by pipeline/stages/score.js from episode.json + the voiceover timing. Do not edit: edit episode.json and re-run.
(function () {
  const node = typeof require !== 'undefined';
  const U = node ? require('./engine/util') : globalThis.U;
  const FORMAT = U.pickFormat(${JSON.stringify(tl.format || '9:16')});
  const [W, H] = U.formatSize(FORMAT);
  const TL = ${JSON.stringify(tl)};
  const SCORE = Object.assign({ FPS: TL.fps, FORMAT, W, H, SAFE: U.safeArea(W, H), STYLE: 'paper', S: { all: [0, TL.DURATION] } }, TL);
  if (node) module.exports = SCORE; else globalThis.SCORE = SCORE;
})();
`;
}

async function run(ctx) {
  const ep = E.normalize(JSON.parse(fs.readFileSync(ctx.file('episode.json'), 'utf8')));
  const words = JSON.parse(fs.readFileSync(ctx.file('voice/words.json'), 'utf8')).filter((w) => !w.type || w.type === 'word');
  const R = require('../lib/rules');
  const pre = R.episode(ep);
  if (pre.errors.length) throw new Error(`episode.json breaks the rules:\n  ${pre.errors.join('\n  ')}`);
  const tl = build(ep, words);
  const post = R.timeline(tl);
  if (post.errors.length) throw new Error(`the timeline breaks the rules:\n  ${post.errors.join('\n  ')}`);
  post.warnings.forEach((w) => ctx.warn(w));
  fs.writeFileSync(ctx.file('timeline.json'), JSON.stringify(tl, null, 1));
  fs.mkdirSync(ctx.file('build'), { recursive: true });
  fs.writeFileSync(ctx.file('build/score.js'), scoreJs(tl));
  fs.writeFileSync(ctx.file('shotlist.md'), require('../lib/shotlist').build(tl));
  ctx.log(`timeline: ${tl.SHOTS.length} shots, ${tl.DURATION.toFixed(2)} s, ${tl.SFX.length} sound cues, script↔voice match ${(tl.alignQuality * 100).toFixed(0)}% → shotlist.md`);
  for (const l of tl.late || []) ctx.warn(l);
  const dead = require('../lib/shotlist').deadAir(tl);
  if (dead.length) ctx.warn(`static stretches: ${dead.map(([a, b]) => `${a.toFixed(1)}-${b.toFixed(1)} s`).join(', ')}`);
  if (tl.alignQuality < 0.8) ctx.warn('the voiceover differs a lot from the script: check voice/words.json');
  return tl;
}

module.exports = { run, build, scoreJs };
