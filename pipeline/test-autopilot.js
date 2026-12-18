// Autopilot tests, with Claude mocked and every network call trapped: not one credit is spent.
//   node pipeline/test-autopilot.js
// Covers: ideate (topic dedup, unique slugs, candidates file), auto-repair in write and plan (error → fix →
// PASS, the fix request carries only the violations + current JSON), the hard gate before the voice,
// episodes/missing-assets.json, post.txt, and --dry-run.
process.env.ANIMATE_CONFIG = require('path').join(require('os').tmpdir(), `animate-test-config-${process.pid}.json`); // a local Settings choice never changes what the tests check
process.env.ELEVEN_VOICE_ID = 'GenericTestVoice01'; // an unmeasured voice: the fixtures are sized for the generic 180-205 window (Elliot's profile is tested in pipeline/test.js)
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO = path.resolve(__dirname, '..');
const AI = require('./lib/claude');
const DBG = process.env.DBG;
const G = require('./lib/gate');
const M = require('./lib/missing');
const ideate = require('./stages/ideate');
const write = require('./stages/write');
const plan = require('./stages/plan');
const voice = require('./stages/voice');
const autopilot = require('./autopilot');
const { context, runStages, planAsked, RUN_STAGES } = require('./cli');
const ok = (m) => console.log('✓', m);

// ---- mocks: Claude answers from a queue; any fetch (ElevenLabs) is recorded and refused ----
let replies = [], asks = [];
AI.ask = async (req) => { asks.push(req); if (!replies.length) throw new Error('test: Claude was asked more often than expected'); const r = replies.shift(); return typeof r === 'string' ? r : JSON.stringify(r); };
const fetches = [];
global.fetch = async (url) => { fetches.push(String(url)); throw new Error('test: network is off'); };
const queue = (...r) => { replies = r; asks = []; };
const quiet = DBG ? { log: console.log, warn: console.log } : { log: () => {}, warn: () => {} };

// ---- a throwaway studio root: the two real episodes' scripts (no media), the example ----
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'autopilot-test-'));
fs.symlinkSync(path.join(REPO, 'examples'), path.join(ROOT, 'examples'));
fs.symlinkSync(path.join(REPO, 'pipeline'), path.join(ROOT, 'pipeline'));
for (const s of ['gym-at-six', 'just-one-episode']) {
  fs.mkdirSync(path.join(ROOT, 'episodes', s), { recursive: true });
  for (const f of ['episode.json', 'idea.json']) if (fs.existsSync(path.join(REPO, 'episodes', s, f))) fs.copyFileSync(path.join(REPO, 'episodes', s, f), path.join(ROOT, 'episodes', s, f));
}
const ctxOf = (slug) => Object.assign(context(slug, {}, ROOT), quiet);
const read = (...p) => JSON.parse(fs.readFileSync(path.join(ROOT, ...p), 'utf8'));

// fixtures: a valid script (gym-at-six, all 36 beats + 5 repeated: 192 words) and broken ones
const GYM = JSON.parse(fs.readFileSync(path.join(REPO, 'episodes/gym-at-six/episode.json'), 'utf8'));
GYM.voice = { tempo: 1 }; // the fixtures read at 1.0x with an unmeasured voice: the generic 180-205 window
// gym-at-six is in the history, so a fixture made from it must not repeat it: every word, title, stamp, card,
// label and note gets a suffix (same length, same rules), a different one per fixture
function fresh(ep, tag) {
  const e = JSON.parse(JSON.stringify(ep));
  const w = (t) => (/[A-Za-z]{2,}/.test(String(t)) ? String(t).replace(/[A-Za-z]{2,}/g, (x) => x + tag) : `${t} ${tag}`); // "-$40" too
  for (const b of e.beats) {
    b.say = b.say.replace(/\[[^\]]*\]|[A-Za-z]{2,}/g, (x) => (x[0] === '[' ? x : x + tag));
    for (const s of b.shots || [b.shot]) {
      if (s.at) s.at = w(s.at);
      if (s.title) s.title = w(s.title);
      if (s.stamp) { if (s.stamp.text) s.stamp.text = w(s.stamp.text); if (s.stamp.at) s.stamp.at = w(s.stamp.at); }
      if (s.card && s.card.big) s.card.big = w(s.card.big);
      if (s.objectLabel) s.objectLabel = w(s.objectLabel);
      delete s.note; // a note on the fridge is a gag of its own
      if (s.phone && s.phone.big) s.phone.big = `${s.phone.big} ${tag}`;
      if (s.card && s.card.big) s.card.big = `${s.card.big} ${tag}`;
    }
  }
  delete e.slug;
  return e;
}
const LONG = GYM.beats.concat(GYM.beats.slice(1, 6));
const GOOD = fresh(Object.assign({}, GYM, { beats: LONG }), 'q');
const GOOD2 = fresh(Object.assign({}, GYM, { beats: LONG }), 'k');
const GOOD4 = fresh(Object.assign({}, GYM, { beats: LONG }), 'j');
const GOOD3 = fresh(Object.assign({}, GYM, { beats: LONG }), 'z');
assert.deepStrictEqual(G.script(GOOD), [], 'fixture: the good script passes');
const SHORT = fresh(Object.assign({}, GYM, { beats: GYM.beats.slice(0, 18) }), 'x');
const BAD_PROP = JSON.parse(JSON.stringify(SHORT)); BAD_PROP.beats[2].shot.prop = 'dumbbell';
const cand = (title, premise, hook, twist, loop, sets, s) => ({ title, premise, hook, twist, loop, hud_idea: 'A / B', sets_used: sets, language: 'en', scores: { hook: s, fit: s, escalation: s, loop: s }, why: 'test' });

(async () => {
  try {
    // ── ideate: dedup against history and each other, catalogue-only sets, unique slug ──
    fs.mkdirSync(path.join(ROOT, 'episodes', 'laundry-mountain')); // a folder that already has this slug
    fs.writeFileSync(path.join(ROOT, 'episodes', 'laundry-mountain', 'keep.txt'), 'mine');
    const five = { candidates: [
      cand('Just One Episode', 'You promise yourself one episode before bed and lose the whole night', 'Just one more episode', 'the sun rises', 'Just one episode.', ['sofa'], 10), // repeats history
      cand('Space laundry', 'Laundry in orbit', 'Houston, socks', 'zero g', 'Houston, socks', ['spaceship'], 9), // set not in the catalogue
      cand('Laundry mountain', 'You ignore the clean laundry chair until it becomes a mountain range', 'The chair is not a chair anymore', 'the cat claims the summit', 'The chair is not a chair anymore.', ['bedEmpty', 'cat'], 7.5),
      cand('Fridge staring', 'You open the fridge every ten minutes hoping new food appeared', 'I open the fridge again', 'the fridge opens you', 'I open the fridge again.', ['kitchen', 'fridgeInside'], 7),
      cand('Gym tomorrow', "You swear you'll hit the gym at 6 AM tomorrow and end up on the sofa", 'Tomorrow I start', 'sofa wins', 'Tomorrow I start.', ['stand'], 8), // repeats gym premise
    ] };
    queue(five);
    const a = await ideate.run(Object.assign({ root: ROOT, topic: 'chores' }, quiet));
    assert.strictEqual(a.idea.title, 'Laundry mountain', 'the best VALID candidate wins');
    assert.strictEqual(a.slug, 'laundry-mountain-2', 'slug made unique');
    assert.strictEqual(fs.readFileSync(path.join(ROOT, 'episodes/laundry-mountain/keep.txt'), 'utf8'), 'mine', 'existing folder untouched');
    assert(!fs.existsSync(path.join(ROOT, 'episodes/laundry-mountain/idea.json')), 'nothing written into the existing folder');
    const idea = read('episodes', a.slug, 'idea.json');
    for (const k of ['slug', 'title', 'premise', 'hook', 'twist', 'loop', 'hud_idea', 'sets_used', 'language']) assert(k in idea, `idea.json has ${k}`);
    const cf = read('episodes', a.slug, 'ideas-candidates.json');
    assert.strictEqual(cf.candidates.length, 5);
    assert.strictEqual(cf.candidates.filter((c) => c.chosen).length, 1);
    const byTitle = Object.fromEntries(cf.candidates.map((c) => [c.title, c]));
    assert(/same title|repeats/.test(byTitle['Just One Episode'].rejected_reason), 'history duplicate rejected');
    assert(/not in the catalogue/.test(byTitle['Space laundry'].rejected_reason) && byTitle['Space laundry'].scores.fit === 0, 'unknown set: fit 0, rejected');
    assert(/repeats the premise/.test(byTitle['Gym tomorrow'].rejected_reason), 'premise duplicate rejected');
    assert(/TOPIC \(required\): chores/.test(asks[0].content) && /Just one episode/.test(asks[0].content) && /Gym at six/.test(asks[0].content), 'prompt carries the topic and the history');
    ok(`ideate: picked "${a.idea.title}" → ${a.slug}; duplicates + off-catalogue rejected; candidates file written`);

    // the series sees its own earlier episode: the same idea again is rejected
    queue({ candidates: [five.candidates[2], five.candidates[3]] });
    const b = await ideate.run(Object.assign({ root: ROOT, reserved: [a.slug] }, quiet));
    assert.strictEqual(b.idea.title, 'Fridge staring', 'an idea made earlier in the series is not repeated');
    // all candidates bad twice → one targeted retry, then a clear error
    queue({ candidates: [five.candidates[0]] }, { candidates: [five.candidates[4]] });
    await assert.rejects(ideate.run(Object.assign({ root: ROOT }, quiet)), /no usable idea after 2 attempt/);
    assert(/every candidate was rejected/.test(asks[1].content), 'retry lists the rejections');
    ok('ideate: series dedup, one retry, then a clear error');

    // ── write: error → targeted fix → PASS ──
    const w = ctxOf(a.slug);
    queue(BAD_PROP, Object.assign({}, GOOD, { missing_assets: ['dumbbell'] }));
    const ep = await write.run(w);
    assert.strictEqual(asks.length, 2, 'one fix');
    const fix = asks[1].content;
    assert(/spoken words, must be 180-205/.test(fix), 'word limit in the fix');
    assert(/dumbbell/.test(fix), 'unknown prop in the fix');
    assert(/Current JSON:/.test(fix) && !/Write the episode for this idea/.test(fix), 'fix = violations + current JSON only');
    assert.strictEqual(ep.slug, a.slug);
    assert(!fs.existsSync(w.file('blocked.json')));
    ok(`write: ${G.wordCount(BAD_PROP)} words + unknown prop → targeted fix → PASS (${G.wordCount(ep)} words)`);

    // ── missing-assets.json: counted per episode, idempotent ──
    let db = read('episodes', 'missing-assets.json');
    assert.deepStrictEqual(db.assets.dumbbell, { count: 1, episodes: [a.slug] });
    M.record(ROOT, a.slug, ['Dumbbell', 'treadmill']);
    db = M.record(ROOT, 'other-ep', ['dumbbell']);
    assert.deepStrictEqual(db.assets.dumbbell, { count: 2, episodes: [a.slug, 'other-ep'] });
    assert.strictEqual(db.assets.treadmill.count, 1);
    assert.strictEqual(Object.keys(db.assets)[0], 'dumbbell', 'most wanted first');
    ok('missing-assets.json: counts + slugs, idempotent per episode');

    // ── the hard gate: 3 bad answers → blocked.json, and the voice refuses before any request ──
    const g = ctxOf(b.slug);
    queue(SHORT, SHORT, BAD_PROP);
    await assert.rejects(write.run(g), (e) => e.name === 'GateError' && e.attempts === 3);
    assert.strictEqual(asks.length, 3, 'exactly 1 + 2 retries');
    const blk = read('episodes', b.slug, 'blocked.json');
    assert(blk.stage === 'write' && blk.errors.length && blk.attempts === 3);
    assert(!fs.existsSync(g.file('episode.json')), 'no episode.json from a failed write');
    fs.writeFileSync(g.file('episode.json'), JSON.stringify(GOOD)); // even a good script hand-placed: still blocked
    await assert.rejects(voice.run(g), /GateError|blocked/);
    G.clear(g);
    fs.writeFileSync(g.file('episode.json'), JSON.stringify(GYM)); // 170 words: under the limit
    await assert.rejects(voice.run(g), /must be 180-205/);
    assert(fs.existsSync(g.file('blocked.json')), 'the voice stage writes the report too');
    assert.strictEqual(fetches.length, 0, 'no network request was made');
    ok('gate: 3 failed attempts → blocked.json; voice refuses (blocked / 170 words, under the minimum) with 0 requests to ElevenLabs');

    // ── plan: error → targeted fix → PASS ──
    const p = ctxOf('gym-at-six');
    fs.mkdirSync(p.file('voice'), { recursive: true });
    fs.copyFileSync(path.join(REPO, 'episodes/gym-at-six/voice/words.json'), p.file('voice/words.json'));
    const words = JSON.parse(fs.readFileSync(p.file('voice/words.json'), 'utf8'));
    const seconds = Array.from({ length: Math.ceil(words[words.length - 1].end) + 2 }, (_, t) => ({ t, see: 'x', hear: 'y' }));
    const goodPlan = { arc: [{ from: 0, to: 5, part: 'hook', energy: 3, intent: 'x' }], seconds, beats: GYM.beats, missing_assets: ['treadmill'] };
    const badPlan = JSON.parse(JSON.stringify(goodPlan)); badPlan.beats[0].say = 'Something else entirely.'; badPlan.beats[3].shot.prop = 'kettlebell';
    queue(badPlan, goodPlan);
    await plan.run(p);
    assert.strictEqual(asks.length, 2);
    assert(/beats\[0\]\.say was changed|kettlebell/.test(asks[1].content) && /Current JSON:/.test(asks[1].content) && !/EVERY WORD/.test(asks[1].content), 'plan fix = violations + current JSON (+ beat times)');
    assert(fs.existsSync(p.file('plan.json')) && !fs.existsSync(p.file('blocked.json')));
    assert.strictEqual(read('episodes', 'missing-assets.json').assets.treadmill.count, 2);
    // and a plan that never gets fixed blocks the line
    fs.rmSync(p.file('plan.json'));
    fs.copyFileSync(p.file('episode.before-plan.json'), p.file('episode.json'));
    queue(badPlan, badPlan, badPlan);
    await assert.rejects(plan.run(p), (e) => e.name === 'GateError' && e.stage === 'plan');
    assert(fs.existsSync(p.file('blocked.json')));
    ok('plan: changed narration + unknown prop → targeted fix → PASS; 3 failures → blocked');

    // ── autopilot --auto: a script that never passes stops before the voice; nothing else runs ──
    let staged = 0;
    const fakeStages = async () => { staged++; };
    queue({ candidates: [cand('Phone at 1%', 'Your phone dies at the worst moment of the night', 'One percent', 'the charger is in the other room', 'One percent.', ['bed', 'insert'], 8)] }, SHORT, SHORT, SHORT);
    const r1 = await autopilot.run({ root: ROOT, mode: 'auto', count: 1, context, runStages: fakeStages, log: () => {} });
    assert(!r1.results[0].ok && r1.results[0].stage === 'write' && r1.results[0].blocked, 'stopped at write with a report');
    assert.strictEqual(staged, 0, 'voice / plan / render never started');
    assert.strictEqual(fetches.length, 0);
    ok('autopilot --auto: broken script → stop with blocked.json, 0 ElevenLabs, 0 later stages');

    // ── autopilot --draft × 2: each episode sees the one before ──
    queue({ candidates: [cand('Alarm roulette', 'You set nine alarms and sleep through all of them', 'Nine alarms', 'the cat turns them off', 'Nine alarms.', ['bed'], 9)] }, GOOD4,
      { candidates: [cand('Alarm roulette', 'You set nine alarms and sleep through all of them', 'Nine alarms', 'the cat turns them off', 'Nine alarms.', ['bed'], 9), cand('Group chat', 'You mute the group chat and miss the one message that matters', 'Muted', 'it was about you', 'Muted.', ['sofa'], 6)] }, GOOD2);
    const r2 = await autopilot.run({ root: ROOT, mode: 'draft', count: 2, context, runStages: fakeStages, log: () => {} });
    assert(r2.results.every((x) => x.ok), JSON.stringify(r2.results));
    assert.deepStrictEqual(r2.results.map((x) => x.title), ['Alarm roulette', 'Group chat'], 'the series does not repeat itself');
    assert.strictEqual(staged, 0, 'draft runs no paid or render stage');
    ok('autopilot --draft ×2: ideate → write → check, second episode avoids the first');

    // ── --dry-run: the plan and usage, no calls ──
    queue();
    const lines = [];
    const r3 = await autopilot.run({ root: ROOT, mode: 'auto', count: 3, dryRun: true, context, runStages: fakeStages, log: (l) => lines.push(l) });
    assert.strictEqual(asks.length, 0);
    assert(r3.plan.steps.find((s) => s.id === 'voice').paid && !r3.plan.steps.find((s) => s.id === 'render').paid);
    assert(lines.some((l) => /ElevenLabs ≤4050 characters/.test(l)), lines.join('\n'));
    ok('--dry-run: steps FREE/PAID + estimate, 0 calls');

    // ── select another candidate (before any voice) ──
    const sel = ideate.select(ROOT, a.slug, 3);
    assert.strictEqual(read('episodes', a.slug, 'idea.json').title, sel.title);
    assert(!fs.existsSync(path.join(ROOT, 'episodes', a.slug, 'episode.json')), 'old script removed');
    fs.mkdirSync(path.join(ROOT, 'episodes', a.slug, 'voice'));
    assert.throws(() => ideate.select(ROOT, a.slug, 0), /already has a voice/);
    ok('select: swap the idea before the voice, refuse after');

    // ── post.txt ──
    const q = ctxOf(a.slug);
    fs.writeFileSync(q.file('episode.json'), JSON.stringify(Object.assign({}, GOOD, { slug: a.slug })));
    fs.copyFileSync(path.join(REPO, 'episodes/gym-at-six/qa.txt'), q.file('qa.txt'));
    const ff = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=108x192:d=1.5', '-pix_fmt', 'yuv420p', q.file(`${a.slug}.mp4`)]);
    assert.strictEqual(ff.status, 0, 'ffmpeg made a test clip');
    fs.writeFileSync(q.file('shotsheet.jpg'), '');
    const post = require('./lib/post').build(q);
    const txt = fs.readFileSync(post.file, 'utf8');
    assert(/^TITLE: Gym at six/m.test(txt) && /^CAPTION: the gym at 6am/m.test(txt) && /^HASHTAGS: #storytime/m.test(txt));
    assert(/^DURATION: 1\.5\d s/m.test(txt) && /^LOUDNESS: -13\.9 LUFS, true peak -1\.8 dBTP/m.test(txt) && /^QA: PASS$/m.test(txt));
    assert(txt.includes(`VIDEO: episodes/${a.slug}/${a.slug}.mp4`) && txt.includes(`SHOTSHEET: episodes/${a.slug}/shotsheet.jpg`));
    ok('post.txt: title, caption, hashtags, duration, LUFS, QA, MP4 + shot sheet paths');

    // ── run … --to post: the publishing steps are stages of `run` too ──
    assert.deepStrictEqual(RUN_STAGES.slice(-3), ['qa', 'shotsheet', 'post']);
    fs.rmSync(q.file('post.txt'));
    await runStages(q, 'post', 'post');
    assert(/^QA: PASS$/m.test(fs.readFileSync(q.file('post.txt'), 'utf8')), 'run --from post --to post builds post.txt');
    await assert.rejects(runStages(q, 'voice', 'publish'), /stages are: .*shotsheet, post/);
    // the plan runs by itself only for a new episode: from write, or after a fresh voice take
    const pc = (o, from, fresh) => planAsked(Object.assign({ opts: o }, fresh ? { freshTake: true } : {}), from);
    assert(pc({}, 'write') && pc({}, 'voice', true) && pc({ plan: true }, 'voice'), 'plan asked');
    assert(!pc({}, 'voice') && !pc({}, 'score'), 'a finished episode (kept take) is never planned by itself');
    ok('run --to post: shotsheet + post stages; plan runs by itself after a fresh take only');

    // ── guards found by the first real draft: old lines and gags, jokes about undrawable things, the hero's look ──
    const D = require('./lib/dedup');
    const past = D.history(ROOT);
    const old1 = cand('Just Checking The Fridge', 'He keeps opening the fridge hoping for new food', "I'm not hungry.", 'a note from himself', 'Just checking.', ['kitchen'], 9);
    assert(/hook is a line from "Just one episode": "I'm not hungry\."/.test(D.ideaRepeat(old1, past)), 'an idea whose hook is an old punchline is rejected');
    assert(/title repeats the line "I'm just checking on the fridge\." from "Just one episode"/.test(D.ideaRepeat(Object.assign({}, old1, { hook: 'Visit number six.' }), past)), 'an idea whose title is an old punchline is rejected');
    const fridge = fresh(Object.assign({}, GYM, { beats: LONG }), 'w');
    fridge.beats[0].say = "I'm not hungry.";
    delete fridge.beats[3].shots; fridge.beats[3].shot = { scene: 'kitchen', time: 'evening', mood: 'neutral', cam: 'wide', note: ['BUY', 'FOOD'] };
    delete fridge.beats[4].shots; fridge.beats[4].shot = { scene: 'insert', time: 'evening', object: 'snack', objectLabel: 'EMPTY', stamp: { text: 'CRUNCH', y: 1250 } };
    const rep = D.scriptRepeats(fridge, past);
    assert(rep.some((e) => /beats\[0\]\.say "I'm not hungry\." repeats/.test(e)), 'an old line in the middle of the script');
    assert(rep.some((e) => /a note on the fridge/.test(e)) && rep.some((e) => /insert snack "EMPTY"/.test(e)) && rep.some((e) => /insert \+ stamp "CRUNCH"/.test(e)), rep.join('\n'));
    const lemon = fresh(Object.assign({}, GYM, { beats: LONG }), 'v');
    lemon.missing_assets = ['lemon (inside the fridge)', 'ketchup bottle'];
    lemon.beats[5].say = 'I ask the lemon for answers.'; lemon.beats[6].say = 'Some ketchup. And vibes.';
    const mt = G.missingTalk(lemon);
    assert(mt.length === 2 && /lemon/.test(mt[0]) && /ketchup/.test(mt[1]), mt.join('\n'));
    assert(G.script(lemon).some((e) => /cannot draw/.test(e)), 'the voice gate refuses a script that jokes about a missing asset');
    const blue = Object.assign({}, GOOD3, { cast: Object.assign({}, GOOD3.cast, { hero: { hoodie: '#3FA7D6', hair: '#2B1D14', skin: '#E8B58F', pants: '#4A4F5C' } }) });
    assert(G.script(blue).some((e) => /cast\.hero\.hoodie: the hero always wears his series look/.test(e)), 'off-model hero blocked');
    const h = ctxOf('hero-test'); fs.writeFileSync(h.file('idea.json'), JSON.stringify({ title: 'Hero test', premise: 'x' }));
    queue(blue);
    const hep = await write.run(h);
    assert.strictEqual(asks.length, 1, 'no repair round spent on the colours');
    assert.deepStrictEqual(hep.cast.hero, Object.assign({}, require('./lib/episode').HERO), 'write puts the series look back');
    const onDisk = JSON.parse(fs.readFileSync(h.file('episode.json'), 'utf8'));
    assert.strictEqual(onDisk.cast.hero.hoodie, '#E9A92B', 'an injected "hoodie": "#3FA7D6" ends up #E9A92B in episode.json on disk');
    assert.deepStrictEqual(onDisk.cast.hero, Object.assign({}, require('./lib/episode').HERO), 'the whole saved palette is the series one');
    assert.strictEqual(require('./lib/episode').normalize(blue).cast.hero.hoodie, '#E9A92B', 'normalize: HERO wins over the JSON');
    assert(require('./lib/rules').hero(blue).length === 4, 'rules.hero flags all 4 off-model colours on the raw file');
    assert(/ALREADY MADE/.test(asks[0].content) && /I'm just checking on the fridge/.test(asks[0].content), 'the writer sees every old line');
    ok('guards: old lines + gags (fridge note, EMPTY, CRUNCH) rejected; jokes about missing assets blocked; hero always mustard');

    assert.strictEqual(fetches.length, 0, 'no network request in the whole run');
    console.log('\nautopilot: all good (0 Claude credits, 0 ElevenLabs requests)');
  } finally {
    fs.rmSync(ROOT, { recursive: true, force: true });
  }
})().catch((e) => { console.error('✗', e.stack || e.message); process.exit(1); });
