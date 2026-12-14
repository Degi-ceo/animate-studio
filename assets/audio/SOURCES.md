# Audio sources and licences

Every file here is **CC0 1.0 (public domain dedication)**, downloaded from OpenGameArt.org, where each page lists CC0 as its
licence. CC0 needs no credit; the authors are listed anyway. `bash scripts/fetch-audio.sh` downloads and prepares
all of them again.

Processing (ffmpeg, the same for every file): 44.1 kHz; leading silence below -50 dB trimmed, so the sound starts at
0.0 s; length capped (music 60 s with a 2 s fade-out, sound effects at most a few seconds); peak normalized to -1 dBFS.
Music is stored as MP3 192 kbps, sound effects as 16-bit WAV. The mix makes them mono.

## music/

| file | OpenGameArt page | author | original file | notes |
|---|---|---|---|---|
| `bouncy.mp3` | [Children's March Theme](https://opengameart.org/content/childrens-march-theme) | CleytonKauffman | `Children's March Theme.wav` (in `childrens_march_theme.zip`) | first 60 s |
| `sneaky.mp3` | [Covert Operations](https://opengameart.org/content/covert-operations) | artisticdude | `covert_operations.mp3` | first 60 s |
| `tense.mp3` | [Insistent (background loop)](https://opengameart.org/content/insistent-background-loop) | yd | `Insistent.ogg` | 14 s to 74 s (skips the fade-in) |
| `sleepy.mp3` | [4 Music Box Tracks](https://opengameart.org/content/4-music-box-tracks) | Aureolus_Omicron | `musicbox2_cute_tune.ogg` (in `4_music_box_tracks_ogg.zip`) | first 60 s |
| `sad.mp3` | [4 Music Box Tracks](https://opengameart.org/content/4-music-box-tracks) | Aureolus_Omicron | `musicbox3_sad_tune.ogg` (in `4_music_box_tracks_ogg.zip`) | first 60 s |
| `heroic.mp3` | [New Sunrise](https://opengameart.org/content/new-sunrise) | nene | `New Sunrise.wav` | 88 s to 119 s (the full-brass finale; the start is a long quiet intro) |

## sfx/

| file | OpenGameArt page | author | original file | notes |
|---|---|---|---|---|
| `whoosh.wav` | [Swishes Sound Pack](https://opengameart.org/content/swishes-sound-pack) | artisticdude | `swishes/swish-9.wav` (in `swishes.zip`) | |
| `thud.wav` | [Thwack Sounds](https://opengameart.org/content/thwack-sounds) | AntumDeluge | `PCM/thwack-05.wav` (in `thwack-1.0.zip`, includes the CC0 1.0 text) | the lowest-pitched of the ten |
| `pop.wav` | [Pop Sounds](https://opengameart.org/content/pop-sounds) | cogitollc | `pop1.ogg` | |
| `click.wav` | [51 UI sound effects (buttons, switches and clicks)](https://opengameart.org/content/51-ui-sound-effects-buttons-switches-and-clicks) | Kenney (kenney.nl) | `click3.wav` (in `UI_SFX_Set.zip`) | |
| `crunch.wav` | [7 Eating Crunches](https://opengameart.org/content/7-eating-crunches) | StarNinjas | `crunch.1.ogg` (in `crunch_-_tito.zip`) | |
| `ding.wav` | [Pleasing Bell Sound Effect](https://opengameart.org/content/pleasing-bell-sound-effect) | Spring Spring | `pleasing-bell.wav` | |
| `chirps.wav` | [Bird chirping sounds](https://opengameart.org/content/bird-chirping-sounds) | syncopika | `birdchirping071414.wav` | 0.4 s fade-out |
| `cricket.wav` | [Crickets ambient noise (loopable)](https://opengameart.org/content/crickets-ambient-noise-loopable) | Wolfgang_ | `crickets_1.mp3` | first 4 s, 0.4 s fade-out |

## Still synthesized (no good CC0 match yet)

`alarm` (only sci-fi warning beeps and sirens were found, not a bedside alarm clock), `scratch` (no CC0 record
scratch), and `boing`, `tick`, `stab`, `timpani`, `zap`, `hum`, `rewind`, `fanfare`, `sigh`, `heartbeat`, `glass`.

FreePD.com, a common public-domain music source, has been taken offline, so it is not used.
