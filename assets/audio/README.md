# Your own audio (optional)

Drop files here and the sound stage uses them instead of the synthesized version. Nothing here? Every
sound is made in code, so an episode always has a full soundtrack. File names must match exactly.

- Format: `.wav` or `.mp3`, 44.1 kHz, mono or stereo. Normalize to about -1 dBFS peak; the mix sets the loudness.
- Licence: only CC0 or royalty-free sounds you may use commercially (e.g. your own recordings, CC0 packs).
  Note the source and licence of every file in `SOURCES.md` next to it.
- Music is looped or trimmed to each section, with 0.15 s fades. Pick seamless loops.
- Sound effects are played from their start; long ones are cut to the event length.

The files in `music/` and `sfx/` now are CC0 samples from OpenGameArt (sources in `SOURCES.md`);
`bash scripts/fetch-audio.sh` downloads and prepares them again. Delete a file to go back to the synthesized sound.

## music/<mood>.wav|mp3

| file | mood |
|---|---|
| `music/bouncy.mp3` | upbeat cartoon groove, ~112 BPM |
| `music/sneaky.mp3` | pizzicato tiptoe |
| `music/tense.mp3` | low drone + ticking |
| `music/sleepy.mp3` | music box lullaby |
| `music/sad.mp3` | slow pad + music box |
| `music/heroic.mp3` | brass + timpani swell |

("silence" is silence: it needs no file.)

## sfx/<name>.wav|mp3

| file | used for |
|---|---|
| `sfx/whoosh.wav` | fast swish (whip pans, zooms) |
| `sfx/pop.wav` | short bubbly pop (titles, clocks, HUD; max 1 per 3 s) |
| `sfx/thud.wav` | heavy body hit (plops, hit stamps) |
| `sfx/boing.wav` | cartoon spring (jumps, standing up) |
| `sfx/click.wav` | remote / button click |
| `sfx/crunch.wav` | chip crunch (eating) |
| `sfx/ding.wav` | notification ding (phone cards) |
| `sfx/scratch.wav` | record scratch |
| `sfx/chirps.wav` | morning birds (loop, 1-6 s) |
| `sfx/tick.wav` | soft keyboard / clock tick |
| `sfx/stab.wav` | dramatic orchestra stab |
| `sfx/timpani.wav` | timpani hit |
| `sfx/zap.wav` | electric zap |
| `sfx/hum.wav` | fridge hum (loop) |
| `sfx/cricket.wav` | crickets, awkward silence (loop) |
| `sfx/rewind.wav` | VHS rewind (0.3-0.6 s) |
| `sfx/fanfare.wav` | short victory fanfare |
| `sfx/sigh.wav` | tired sigh / exhale |
| `sfx/heartbeat.wav` | heartbeat |
| `sfx/glass.wav` | glass clink |
| `sfx/alarm.wav` | bedside alarm clock beeping (about 1 s) |

The priority list for a better sound: `alarm`, `pop`, `thud`, `whoosh`, `click`, then the music moods `bouncy` and `sleepy`.
