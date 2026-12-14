#!/usr/bin/env bash
# Fetch the CC0 samples listed in assets/audio/SOURCES.md from OpenGameArt and prepare them:
# 44.1 kHz, leading silence trimmed (sound starts at 0.0 s), length capped, peak normalized to -1 dBFS.
# Needs curl, unzip, ffmpeg. Usage: bash scripts/fetch-audio.sh   (from anywhere)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/assets/audio"
OGA="https://opengameart.org/sites/default/files"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT/music" "$OUT/sfx" "$TMP/dl" "$TMP/x"

get() { # get <url-path> -> file in $TMP/dl
  local f="$TMP/dl/$(basename "$1")"
  [ -f "$f" ] || curl -sfL --retry 3 -m 300 -o "$f" "$OGA/$1"
  echo "$f"
}
unpack() { # unpack <zip> -> dir
  local d="$TMP/x/$(basename "$1" .zip)"
  [ -d "$d" ] || { mkdir -p "$d"; unzip -oq "$1" -d "$d"; }
  echo "$d"
}
# prep <src> <dst> <max seconds> [extra filter] [start second: skip a quiet intro]
prep() {
  local src="$1" dst="$2" max="$3" extra="${4:-}" start="${5:-0}" mid="$TMP/mid.wav"
  local f="silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.005${extra:+,$extra}"
  ffmpeg -v error -y -ss "$start" -i "$src" -af "$f" -t "$max" -ar 44100 -c:a pcm_s16le "$mid"
  local peak gain
  peak=$(ffmpeg -nostats -i "$mid" -af volumedetect -f null - 2>&1 | sed -n 's/.*max_volume: \(-\?[0-9.]*\) dB.*/\1/p')
  gain=$(awk -v p="$peak" 'BEGIN{printf "%.2f", -1 - p}')
  case "$dst" in
    *.mp3) ffmpeg -v error -y -i "$mid" -af "volume=${gain}dB" -ar 44100 -c:a libmp3lame -b:a 192k "$dst" ;;
    *)     ffmpeg -v error -y -i "$mid" -af "volume=${gain}dB" -ar 44100 -c:a pcm_s16le "$dst" ;;
  esac
  printf '%-22s peak %6s dB -> -1 dB  %6.2fs\n' "${dst#$ROOT/}" "$peak" \
    "$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$dst")"
}

# ---- music (fade-out at the 60 s cut; the mix adds its own 0.15 s fades per section) ----
FADE="afade=t=out:st=58:d=2"
d=$(unpack "$(get childrens_march_theme.zip)")
prep "$d/Children's March Theme.wav"        "$OUT/music/bouncy.mp3" 60 "$FADE"
prep "$(get covert_operations.mp3)"         "$OUT/music/sneaky.mp3" 60 "$FADE"
prep "$(get Insistent.ogg)"                 "$OUT/music/tense.mp3"  60 "$FADE" 14   # skip the 14 s fade-in
d=$(unpack "$(get 4_music_box_tracks_ogg.zip)")
prep "$d/musicbox2_cute_tune.ogg"           "$OUT/music/sleepy.mp3" 60 "$FADE"
prep "$d/musicbox3_sad_tune.ogg"            "$OUT/music/sad.mp3"    60 "$FADE"
prep "$(get 'New%20Sunrise.wav')"           "$OUT/music/heroic.mp3" 31 "afade=t=out:st=29:d=2" 88   # the full-brass finale

# ---- sound effects ----
d=$(unpack "$(get swishes.zip)");      prep "$d/swishes/swish-9.wav"       "$OUT/sfx/whoosh.wav" 1
d=$(unpack "$(get thwack-1.0.zip)");   prep "$d/PCM/thwack-05.wav"         "$OUT/sfx/thud.wav"   1
prep "$(get pop1.ogg)"                                                     "$OUT/sfx/pop.wav"    1
d=$(unpack "$(get UI_SFX_Set.zip)");   prep "$d/click3.wav"                "$OUT/sfx/click.wav"  1
d=$(unpack "$(get crunch_-_tito.zip)"); prep "$d/crunch.1.ogg"             "$OUT/sfx/crunch.wav" 2
prep "$(get pleasing-bell.wav)"                                            "$OUT/sfx/ding.wav"   2
prep "$(get birdchirping071414.wav)"   "$OUT/sfx/chirps.wav"  6 "afade=t=out:st=2.6:d=0.4"
prep "$(get crickets_1.mp3)"           "$OUT/sfx/cricket.wav" 4 "afade=t=out:st=3.6:d=0.4"
echo "done: sources and licences in assets/audio/SOURCES.md"
