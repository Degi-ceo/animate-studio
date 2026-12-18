# animate-studio: whole-project review (engine first)

Date: 2026-12-18. Scope: `studio/` (renderer), `pipeline/` (stages, rules, gate, prompts), audio (`stages/sound.js`,
`studio/engine/audio`, `lib/tighten.js`), `server/` + `studio-app/` + tests, and render throughput. Five read-only
reviews ran in parallel; the top findings below were re-checked against the code and against the two real episodes
(`just-checking-the-fridge`, `plans-got-cancelled`). Nothing here is implemented yet: it is the input for the next
sprint(s).

Severity: **P0** = can spend credits or lose work without asking, or ships a visible defect in every episode;
**P1** = visible quality / reliability gap; **P2** = polish, hygiene.

---

## 1. Top 10 (what to do first)

| # | Area | Finding | Fix (size) |
|---|------|---------|-----------|
| 1 | Server | Paid work reachable without the 402 confirm: `/run`, `/approve`, `POST /episodes` start; UI buttons "Redo stage" (→ `--revoice`), "Fix with note", More ▾ Write/Voice, "Create and start" skip PaidConfirm | one `requirePaid(stages, flags)` guard on every job route + PaidConfirm on those buttons (S) |
| 2 | Server | No Origin/Host check: any web page open in the browser can POST to `localhost` and start paid runs (CSRF / DNS-rebinding) | reject non-local Origin/Host, require a per-boot token header from the UI (S) |
| 3 | Server | A Range header past EOF crashes the whole server (`server/index.js` media route) | clamp/416 (XS) |
| 4 | Pipeline | The `plan` stage undoes our own rules: re-adds `action:"phone"` on phone-overlay shots, copies `missing_assets` into the episode (gate then fails), edits tags/card text; `problems()` only sees errors, not acting warnings | feed warnings into plan repair, freeze say/tags/cards/missing_assets in plan, add no-double-phone + sceneState + companion to `prompts/plan.md` (M) |
| 5 | Pipeline | `prompts/write.md` example episode fails our own rules (171 words, clock errors, double phone, titles = captions) and prompts/catalogue miss sceneState, companion, contrast, targetSide | regenerate the example from a passing episode, add a test that the example passes `check` (S) |
| 6 | Audio | STT word starts land 0.2–1.0 s early after pauses, so `tighten` leaves 10 (PGC) / 26 (fridge) pauses > 0.45 s and mouths open before the sound | snap each word start to the voice onset (energy threshold) in `tighten.js` before trimming (M) |
| 7 | Audio | SFX too hot (only 4–6 LU under the voice; limiter takes up to 18 dB on hits); music loudness varies 5.6–15 dB by mood | SFX gain 0.55→0.35, loudness-normalise samples (music ≈ −30 LUFS, sfx per class), QA on the MP4 not the WAV (S) |
| 8 | Renderer | Caption chunker can flash a function word alone for ~0.1 s (fridge 0:00 "THE" behind the head) | never break after a/the/to/of…, min hold 0.25 s per chunk (S) |
| 9 | Renderer | Insert stamps clamp by centre only and labels are not fitted (CRUMBS on the bag); `!`/`?` fx leave the frame on close shots; stamp "pale" test is a hex regex | measure width + fit, clamp the box, luminance test (S) |
| 10 | Renderer | The cat at night is drawn before `Wd.light` and sits in the top UI band → reads black | draw after the light with a small rim/spot, lower 60 px (S) |

Right after: **render speed and robustness (§6 T1–T3)** — raw frames instead of PNG data URLs, one encode instead of two, and timeouts so a dead Chrome cannot hang the pipeline: ≈ 476 s → ≈ 120–150 s per render.

---

## 2. Renderer (`studio/`)

Done in PR #19 (this round): pocket no longer drawn over seated hands (read as a laptop), seated `hands_pockets` → resting
hands, drawstrings end above the pocket, HUD dot turns red with a bad value, `hoodies` prop in the hero's mustard,
card sub full-alpha pop.

Open:
- **P1** Idle picker: talk gestures can still lift idle hands; seated acting has only idle / scratch_head / rub_neck —
  add `hands_lap`, `lean_forward`, `phone_down` (after a hidden phone, the neutral pose in the notes).
- **P1** `lib/acting.js` drops `action:"phone"` when the phone overlay is on screen but does not set `idle:'plain'`,
  so the picker can choose a pose that looks like holding something. One line in acting.js.
- **P1** Text fades: any alpha fade of a fill over its own ink stroke turns muddy (fixed on the card; same pattern in
  stamps and titles). Use pop/scale instead of alpha, or fade a pre-rendered layer.
- **P1** `neutral` mood draws a smile; `[deadpan]` maps to neutral. Add a real `deadpan` face (flat mouth, lid 0.3)
  and map the tag to it.
- **P2** `ctx.filter` grey for flashbacks is costly per frame; HUD y sits close to the top safe band on 9:16;
  per-frame `measureText` in HUD/captions could be cached by string.
- Determinism: clean (no `Math.random`/`Date.now` in frame code).

## 3. Pipeline (`pipeline/`)

- **P0** A bare `autopilot` / `run <slug>` with keys in env can spend; make paid stages opt-in (`--paid` or the
  confirm flag the server already uses) and print the cost line before the first call.
- **P0** `--audio` without `--words` keeps the old timings and silently calls STT; require both or ask.
- **P1** Missing rules: title that repeats the caption; prop on screen before the story introduces it; HUD
  continuity (unknown labels ignored, initial value never shown, counters going down when the story only counts up —
  exactly the EXCUSES 0→1→0 we hit); stamps in the last 0.4 s of a shot; double SFX (rewind + tick).
- **P1** `--replan` overwrites `before-plan.json`; keep numbered backups.
- **P2** Repair loop robustness (JSON parse retries), leftover `.part` files, `costs.js` still estimates 205 words,
  `cli check` counts words differently from the gate, `align.find` takes the first occurrence of a repeated word.

## 4. Audio

Measured on both episodes (`levels`, `ebur128`, spectrograms):
- **P1** Word onsets (see Top 10 #6).
- **P1** Fridge hum at 60/120 Hz is inaudible on phones: add 2nd–4th harmonics or a 180–400 Hz room tone; HPF the
  music and sfx buses at 80–100 Hz.
- **P1** Sidechain acts as a static cut: key it from word times with 40 ms attack / 250 ms release.
- **P1** Music sections restart at sample 0 and some are < 4 s: resume per mood, hash the start offset, min 4 s.
- **P2** Mix is 100 % mono (pan sfx ±0.2, widen pads); no voice EQ (HPF 90 Hz, gentle 3 kHz presence);
  `crunch.wav` peaks +0.5 dBTP; fridge loop seam clips the last word; QA reads the WAV, the MP4 measured −1.5 dBTP —
  lower the limiter ceiling to −2.0 or measure the mux.
- Pause-trim cuts themselves are clean (no clicks found).

## 5. Server, UI, tests

- **P0** Items 1–3 of the Top 10.
- **P1** Stage-by-stage jobs never plan a new episode (`freshTake` is per process); a rewrite run through to post keeps
  a stale voice take. Persist both as flags in the episode folder.
- **P1** `PUT /episode` has no job lock / version check and writes are not atomic (write temp + rename, `If-Match`).
- **P1** Child processes are detached with no `'error'` handler (orphans, unhandled spawn errors); notes/topic values
  starting with `--` are passed as CLI flags (argument injection) — pass after `--` or via a JSON file.
- **P1** `npm test` (`server/test.js`) runs a real qa job on `episodes/` and restores files outside `finally`; run it on
  the temp copy like `test:ui` does.
- **P2** Upload uses blocking `spawnSync`; bad `decodeURIComponent` → 500; SOURCES.md newline injection; SSE reconnect
  leaves the UI stale; the live preview never restages engine changes; `/api/ideas` lacks a server-side confirm.
- Tests to add first: paid-route 402 matrix, Origin rejection, Range past EOF, concurrent PUT vs job, plan freezing
  say/tags.

## 6. Render throughput and robustness

Measured on the 4-core container (16 GB, headless Chrome, ffmpeg 6.1) on `plans-got-cancelled`: the last full render
took 387 s for 2074 frames (5.5–7.6 fps), plus ~90 s for `mux`; `--from score --to post` ≈ 10 min.

Where a frame goes (one worker, idle machine): drawing 27–31 ms; **PNG `toDataURL` → base64 over CDP → decode → ffmpeg
PNG decode ≈ 290 ms** (3.15 MB PNG / 4.2 MB JSON per frame). Raw RGBA `getImageData` + binary POST: 60 ms.

| # | Sev | Finding | Fix | Gain |
|---|-----|---------|-----|------|
| T1 | P0 | Frames travel as PNG data URLs over CDP (`studio/engine/video/boot.js:55`, `engine/render.js:277,324`) | `renderAt(t,'raw')` → `getImageData` → binary POST to the local server hook → ffmpeg `-f rawvideo -pix_fmt rgba` stdin (fallback: `toBlob` PNG + POST, 2.4×) | 290 → 60 ms/frame on the Chrome side |
| T2 | P0 | The film is encoded twice: segments at crf14 medium (100 MB intermediate), then `mux` re-encodes at crf21 slow (`render.js:325`, `:547`) | encode segments with the final settings (crf 20–21, `-tune animation`, `-g 60`); `mux` = `-c:v copy` + AAC; crf14 only behind `--master` | ~90 s per render, ~15 % less x264 CPU, −100 MB disk |
| T3 | P0 | A crashed or hung Chrome hangs the pipeline forever: `cdp()` has no `onclose`, `onerror` only rejects the connect (`render.js:198-225`), no per-frame timeout, `stages/render.js:22` runs `spawnSync` with no timeout for video/mux | reject all pending on close/error, 30 s timeout per evaluate, stage timeout ≈ 4× expected, try/finally closing ffmpeg + Chrome, abort siblings | no silent infinite hangs |
| T4 | P1 | No retry/resume: each worker gets one fixed slice; one failure loses the 6–8 min render; slices are unbalanced (fps sags at the end, not a leak) | queue of 60-frame GOP-aligned chunks cached by a hash of score + studio files; retry a chunk once on a fresh Chrome; skip existing chunks on rerun | crash recovery, ~5–10 % at the tail |
| T5 | P1 | `nproc-1` Chrome workers + 3 self-threaded x264 (640 MB RSS each) on 4 cores | configurable worker count, `nproc` once encode is light, `-preset fast` (veryfast for `--draft`) | est. 10–25 % after T1–T2 |
| T6 | P1 | `stageStudio` deletes and relinks `build/engine` on every stills/qa/shotsheet call while the lock only covers video/mux (`stages/render.js:8-17`) — a stills call during a render can break page loads | respect the lock, or stage to a temp folder and rename atomically | correctness |
| T7 | P2 | Disk: `build/` 136–406 MB per episode (crf14 intermediate, 174 MB of PNG stills kept, final MP4 copied not linked, `sheet.png` twice) | T2, link/rename, JPEG stills or delete after tiling, a `clean` command | −250–300 MB/episode |
| T8 | P2 | Post pass = 3 full-frame composites (~13 ms/frame, `gfx.js:595-640`) | pre-bake paper × vignette into one texture | ~5 ms/frame |
| T9 | P2 | Static sets redrawn every frame though boil changes 12×/s; `Studio.cache` unused | cache the set background per (scene, sceneState, boil, scale) | ~8–12 ms/frame (invasive; later) |
| T10 | P2 | shotsheet: 53 ffmpeg spawns + its own Chrome (31 s) | one ffmpeg call with a single xstack/tile filtergraph | ~15–20 s |

Determinism across workers re-checked: same frames byte-identical across fresh Chrome instances and render orders;
the `Math.random`/`Date.now` lint is clean.

**Expected effect of T1+T2+T3:** the render stage from ≈ 476 s to ≈ 120–150 s, and no more silent hangs.

---

## 7. Proposed next sprint (for acceptance)

**Sprint R1, "safe and sound" (no paid calls):**
1. Paid guard + Origin/token + Range fix + tests (server).
2. Plan stage: warnings in repair, frozen fields, prompt rules; write.md example from a passing episode + test.
3. HUD continuity rule + title≠caption rule + stamp tail rule.
4. Word-onset snap in tighten + SFX/music normalisation + QA on the MP4.
5. Renderer: caption chunker, stamp fit, cat at night, acting.js `idle:'plain'`, real `deadpan` face.
6. Render: T1 raw frames, T2 single encode, T3 timeouts/crash handling (then T4 chunk queue in the sprint after).

Verification: `npm test`, `npm run test:ui`, before/after shotsheets on both episodes, free `--from voice --to voice`
then `--from score` re-render of both, QA table before/after.
