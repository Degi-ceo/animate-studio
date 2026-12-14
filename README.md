# animate-studio

Automatyczna produkcja animowanych filmików TikTok/Reels/Shorts (9:16, 1080×1920) w stylu kreskówki 2D „rubber-hose":

**pomysł → scenariusz + storyboard (Claude) → lektor (ElevenLabs) → timeline → muzyka + efekty → animacja → montaż → gotowe MP4 + opis posta**

Każda klatka jest rysowana kodem (Canvas 2D w headless Chrome), muzyka i efekty są syntezowane w JS. Nie ma żadnych generatorów wideo AI, więc postacie i styl są zawsze identyczne między odcinkami, a koszt odcinka to tylko tekst Claude + kilkaset znaków lektora.

## Wymagania

- Node 22+, ffmpeg, Chrome/Chromium (headless)
- `npm install`
- Klucze:
  - Claude: `ant auth login` (logowanie w przeglądarce) **albo** `export ANTHROPIC_API_KEY=...`
  - ElevenLabs: `export ELEVENLABS_API_KEY=...`

## Użycie

```bash
# 1. pomysły (dopisuje do ideas.json)
node pipeline/cli.js ideas --n 10 [--theme "praca zdalna"]

# 2. cały odcinek z jednego pomysłu
node pipeline/cli.js make "I said I'd go to the gym at 6am"

# albo następny nieużyty pomysł z ideas.json (automatyzacja / cron)
node pipeline/cli.js make --from-ideas --count 1

# szybki podgląd w połowie rozdzielczości
node pipeline/cli.js make "..." --draft
```

Wynik trafia do `episodes/<slug>/`:

| plik | co to |
|---|---|
| `idea.json` | pomysł |
| `episode.json` | scenariusz + storyboard (można edytować ręcznie) |
| `voice/vo.mp3`, `voice/words.json` | lektor + czasy każdego słowa |
| `timeline.json` | ujęcia, napisy, efekty, muzyka w sekundach |
| `<slug>.mp4` | gotowy film |
| `sheet.png`, `qa.txt` | arkusz kontrolny i raport (głośność, tempo cięć, hook) |
| `post.txt` | opis + hashtagi |
| `review.md` | (z `--review`) uwagi Claude po obejrzeniu arkusza |

### Etapy i poprawki

`write → voice → score → sound → render → qa`. Każdy etap czyta pliki poprzedniego, więc po ręcznej poprawce wystarczy puścić resztę:

```bash
node pipeline/cli.js check <slug>                       # walidacja episode.json
node pipeline/cli.js run <slug> --from score            # po edycji storyboardu (bez nowego lektora)
node pipeline/cli.js run <slug> --from voice --revoice  # nowe nagranie lektora
node pipeline/cli.js run <slug> --from write --rewrite --notes "krócej, mocniejszy hook"
node pipeline/cli.js stills <slug> 3.2 10.5             # pojedyncze klatki do podglądu
node pipeline/cli.js run <slug> --from qa --review      # Claude ocenia arkusz kontrolny
```

Własne nagranie zamiast ElevenLabs: `node pipeline/cli.js run <slug> --from voice --audio moje.mp3` (czasy słów zrobi speech-to-text).

Przykład gotowy do wyrenderowania bez żadnych kluczy (lektor i czasy już są w repo):

```bash
node pipeline/cli.js run just-one-episode --from score
```

## Głos

Domyślnie Elliot (`UtGFWdNXV0N2DR9uhOQX`), model `eleven_v3` (obsługuje tagi typu `[deadpan]`, `[sighs]`). Zmiana per odcinek w `episode.json` → `voice: { id, model }` albo globalnie `ELEVEN_VOICE_ID` / `ELEVEN_MODEL`.

## Jak to jest zbudowane

```
pipeline/
  cli.js            komendy
  catalog.js        słownik tego, co animacja umie (sceny, miny, gesty, kamera, efekty, dźwięki)
  prompts/write.md  instrukcja dla scenarzysty (hook, eskalacja, format JSON)
  stages/           write, voice, score, sound, render(+qa)
  lib/              claude.js, align.js (skrypt ↔ słowa z nagrania), episode.js (walidacja)
studio/
  lib.js            silnik filmu sterowany danymi: sceny, aktorstwo, kamera, napisy, HUD, telefon
  toon.js, world.js postacie i scenografia
  engine/           renderer + synteza audio (animation-studio, MIT)
examples/just-one-episode/episode.json   wzorcowy odcinek (pokazywany Claude jako przykład)
```

Claude pisze **tylko** w słowniku z `catalog.js`, a walidator odrzuca wszystko spoza niego (i odsyła błędy do poprawki), więc każdy scenariusz da się wyrenderować. Nowa scena/gest = dopisz rysowanie w `studio/lib.js` i nazwę + opis w `catalog.js`.
