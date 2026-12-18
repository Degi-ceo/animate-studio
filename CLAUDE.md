# animate-studio: notes for Claude

Automated pipeline for first-person storytime cartoons (TikTok / Reels / Shorts, 9:16 by default, 16:9 too).
One episode = `episodes/<slug>/episode.json` (script + storyboard) → MP4. Every frame is drawn on a canvas in
headless Chrome; every sound is synthesized in code unless a sample exists in `assets/audio/`.

## Map

```
pipeline/                 the production line: node pipeline/cli.js run <slug> [--from st] [--to st] [--draft]
  cli.js                  stages: write → voice → plan → score → sound → render → qa; also check, stills, ideas,
                          autopilot (--draft | --auto | --dry-run, --topic, --count), pick <slug> <i>
  autopilot.js            ideate → write → check [→ voice … render → qa → shotsheet → post.txt], series-aware
  stages/ideate.js        5 scored candidates, local dedup vs every episode + catalogue-only sets, unique slug
                          → idea.json + ideas-candidates.json (prompt: prompts/ideate.md)
  catalog.js              the vocabulary (scenes, moods, actions, props, objects, sfx, music) built from studio/library
  stages/write.js         Claude writes episode.json (prompt: prompts/write.md)
  stages/voice.js         ElevenLabs take → voice/vo.raw.mp3 + words.raw.json (SOURCE OF TRUTH);
                          then lib/tighten.js makes vo.mp3 + words.json (pauses cut, tempo) — always from raw
  stages/plan.js          Claude re-plans shots against the real timing (prompt: prompts/plan.md); freeze() puts back
                          the writer's say, pause and missing_assets: the planner re-stages, never re-writes
  stages/score.js         episode + words → timeline.json + build/score.js (picture AND sound read this)
  stages/sound.js         music bed + sfx + voice → build/out/music.wav (samples from assets/audio/ win)
  stages/render.js        frames + mux → <slug>.mp4 (engine: studio/engine/render.js: raw RGBA frames piped to ffmpeg,
                          one final encode crf21 + copy at mux, --master = crf14; CDP evaluate timeout 30 s, video/mux
                          spawnSync timeouts; RENDER_WORKERS; `render.js rawcheck` = raw vs PNG + determinism)
  stages/qa.js            sheet, loudness (measured on the final MP4: −14 ±1 LUFS, true peak ≤ −1.5), pacing, glitches,
                          file size, rules → qa.txt (rule errors fail)
  lib/episode.js          schema validation + normalize
  lib/repair.js           bounded auto-repair (maxRetries 2): only violations + current JSON go back to Claude
  lib/gate.js             the hard gate before ElevenLabs: schema + rules + the voice's word window + no narration about
                          missing_assets; blocked.json
  lib/config.js           Settings + voice tempo PROFILES (per voiceId:model): Elliot/eleven_v3 reads ~2.05 words/s →
                          61 s+ = 135-155 words at 1.0x (scaled by voice.tempo); unmeasured voices: generic 180-205
                          (2.86 w/s). gate, write prompt ({{WPS}}), /validate and the UI estimate all read it
  lib/acting.js           applied in score (sh.auto records it): [deadpan]/[sighs]/… lines never wear a wide smile
                          (contrast: true opts out); a phone overlay drops the phone in his hand; reach/point aim at
                          the set's target (manifest target: kitchen = left) and the body turns with the arm
  lib/doctor.js           `cli.js doctor [--offline]`: free pre-flight: key shape + free status reads (masked, never
                          printed), user_read, TTS route (API vs connector --audio/--words), stray files under
                          episodes/, temp key files in scratch folders (warn only, never deletes)
  lib/paths.js            episodes dir (ANIMATE_EPISODES overrides: test:ui runs on a temp copy)
  lib/dedup.js            series memory: past titles/ideas, every spoken line and on-screen gag (ideate + write)
  lib/costs.js            FREE / PAID per step + usage estimate (CLI --dry-run and /api/stages)
  lib/missing.js          episodes/missing-assets.json (count + slugs)
  lib/post.js             post.txt publishing pack
  lib/rules.js            story logic: HUD labels/counts, title ≠ its spoken line, stamp ≥ 0.4 s before the cut, sceneState note vs shot notes, deadpan smile / double phone warnings, clock vs time, time continuity, catalogue-only props/objects, title+clock, min shot 0.65 s,
                          hero palette is a series constant (episode.HERO: mustard hoodie)
  lib/tighten.js          snapOnsets (STT starts moved to the real sound onset, 0.08 s margin, whispers kept: word-relative
                          threshold) → pause trimming + atempo with the word-time map
  lib/align.js            script beats ↔ spoken words
  tools/shotsheet.js      one frame per shot (+ --pair before/after): the review sheet for every visual change
  tools/actsheet.js       action × turn grid on one set (--actions, --turns, --scene, --mood, --cam): acting review
  stages/sound.js         sidechain: music −5.2 dB and sfx −3.7 dB under every spoken word (DUCK), −14 LUFS master,
                          ceiling −2 dBTP; samples RMS-normalised (music −18, sfx −20 dB), sfx gain 0.35
  stages/render.js        glitches(): frames of handheld/crash/dutch, shake/handheld/speedLines fx and punch-ins need a
                          2.5× bigger jump (CAM_K) to count; real glitches inside them are still flagged
  lib/direct.js           camera director (in score): fills unset camMove (opening ease-in, push/drift on long
                          shots) and rationed punch-ins on punch words (1/shot, ≥2.5 s apart); sh.auto marks it
studio/                   the renderer (runs in the browser)
  toon.js                 the hero (T.guy), hands, faces: ACTIVE character code
  lib.js                  shots: camera (aim/keepBox, camMove incl. drift/open, punchIns), acting (idle variants
                          by mood, auto 3/4 bodyTurn on hero sets), sets glue
  world.js                rooms and furniture
  library/                plugins: sets, props, moods, actions, motions, fx, overlays, formats (see docs/LIBRARY.md);
                          overlays/core.js draws phone kinds card | chat (msgs timed to words, seen, typing, draft,
                          thumb) | story; the chat/story layout stays clear of captions and the right icon bar
  engine/                 vendored toolkit: render.js (stills, sheet, video, mux), audio/, video/
  engine/video/chars.js   LEGACY: only used by `render.js cast`. Do not edit it for episode work.
server/, studio-app/      the local web app (API + UI); `npm test` runs server/test.js
                          server: loopback Host only, a non-GET with a foreign Origin → 403; /run, /approve, create+start
                          and ideas need paid/confirm: true when they would spend (402 → PaidConfirm in the UI); Range 416
                          UI (English; React + Vite + Tailwind v4, "prism" look: #07080F base, glass panels, mood-reactive
                          aurora, cyan playhead, emerald QA, amber PAID; colours in studio-app/src/theme.js, primitives
                          incl. <Icon>, Pills, Menu, SpectrumBars in ui.jsx; no sidebar, one floating dock: Episodes ·
                          Studio · Audio · Queue · live SSE job pill · + New · Settings): Episodes bento (#/: filters,
                          search, pending-candidates banner, hero + Quick Autopilot, library cards with TT/YT toggles),
                          Studio top to bottom (#/ep/<slug>, src/studio/: top bar with word pill, Save, Run stage ▾,
                          More ▾ drawer, Rebuild / Re-voice PAID; tier 1 9:16 stage (Live Canvas POST /live) + beat
                          controls with gate issues (POST /validate); tier 2 multi-track timeline; tier 3 Script & Beats
                          (| Shotsheet) and the QA & Publish pack), Audio & Assets hub (#/assets, server/audio.js: upload
                          → ffmpeg-normalized sample + SOURCES.md row, revert to synth; catalogue, missing, plugins),
                          Queue & Logs, New Episode drawer, Settings drawer (studio.config.json). Every paid action goes
                          through PaidConfirm; paid ranges need confirm/paid: true (POST /api/autopilot, /produce,
                          /candidates/more), else 402
                          post.txt edits: PUT /api/episodes/<slug>/post → post.json (wins over episode.json's post) + post.txt.
                          `npm run test:ui` (server/test-ui.js): Playwright clicks through every view, layer, studio control,
                          persistence and 1440/1100 layouts; fetch trapped + paid POSTs aborted (0 credits); UI_SHOTS=1 → docs/ui/audit
assets/audio/             optional samples: music/<mood>, sfx/<name> (see its README)
```

## Rules

- **Never spend ElevenLabs or Claude API credits without the user's explicit OK.** No `--revoice`, `--retime`,
  `--replan`. `--from voice --to voice` is free (rebuilds vo.mp3/words.json from the raw take); then go on with
  `--from score`. The plan stage calls Claude by itself only for a new episode (a run from write, or right after a fresh voice take);
  a finished episode is only planned with --plan/--replan.
- The gate is not optional: never bypass `lib/gate.js` or delete `blocked.json` to get a voice take; fix the
  script. Tests mock Claude (`AI.ask`) and trap `fetch`: `npm test` must never spend a credit.
- Autopilot `--auto`/`--draft` calls paid APIs: only with the user's OK. `--dry-run` is free.
- Never edit `vo.mp3` / `words.json` by hand: change `voice.tempo` / `voice.gaps` / a beat's `pause` in episode.json.
- `timeline.json` and `build/` are generated: edit episode.json and re-run `--from score`.
- Scene continuity lives in episode.json `sceneState` (e.g. `kitchen: { fridge: "empty"|"full", note: [≤3 lines] }`):
  every shot and insert draws it the same way; a shot `note` that contradicts it fails `check`. Put the cat next to
  the hero with `companion: "cat"` (sets with manifest companion: true; the kitchen puts her on the fridge).
- Before a paid run: `node pipeline/cli.js doctor`. The word window depends on the voice: add a measured
  PROFILES entry in lib/config.js for a new voice/model instead of changing the generic TARGETS.
- Determinism: frames are a pure function of t. Use `U.hash`, never `Math.random`.
- Visual changes: make a before/after with `node pipeline/tools/shotsheet.js <slug> --pair` and look at it.
- Work in sprints and stop for the user's acceptance after each one.
- Commits: never include model names; keep the user's private details out of the repo.

## Checks

```
npm test                                         tighten + rules + autopilot (mocked) + server tests
npm run test:ui                                  UI end-to-end audit in headless Chromium (free; needs Playwright); runs on a
                                                 temp copy of episodes/, cleaned up on exit, SIGINT/SIGTERM and UI_TIMEOUT
node pipeline/cli.js doctor                      free pre-flight (keys, TTS route, stray files, temp keys)
npm run test:ui:all                              the same in Chromium, WebKit and Firefox (UI_BROWSER=webkit|firefox for one)
node pipeline/cli.js autopilot --dry-run --auto  the plan and usage estimate (no API calls)
node pipeline/cli.js check <slug>                schema + rules
node pipeline/cli.js run <slug> --from voice --to voice   rebuild the tightened voice (no API calls)
node pipeline/cli.js run <slug> --from score      timeline, sound, render, qa
node pipeline/cli.js run <slug> --from voice --to post   new episode after its script: + shotsheet.jpg + post.txt
node pipeline/cli.js stills <slug> 3.2 10.5      frames at given times → build/out/stills
```
Targets: length 61+ s (aim ~65 s), −14 LUFS, true peak ≤ −1.5 dBTP, 0 glitches, no shot under 0.65 s, ≤ 0.2 s after the last word.
