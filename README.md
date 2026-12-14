# animate-studio

Automatyczna produkcja animowanych filmików TikTok/Reels/Shorts (9:16, 1080×1920) w stylu kreskówki 2D „rubber-hose":

**pomysł → scenariusz + storyboard (Claude) → lektor (ElevenLabs) → plan reżyserski sekunda po sekundzie (Claude) → timeline → muzyka + efekty → animacja → montaż → gotowe MP4 + opis posta**

Każda klatka jest rysowana kodem (Canvas 2D w headless Chrome), muzyka i efekty są syntezowane w JS. Nie ma żadnych generatorów wideo AI, więc postacie i styl są zawsze identyczne między odcinkami, a koszt odcinka to tylko tekst Claude + kilkaset znaków lektora.

## Wymagania

- Node 22+, ffmpeg, Chrome/Chromium (headless)
- `npm install`
- Klucze:
  - Claude: `ant auth login` (logowanie w przeglądarce) **albo** `export ANTHROPIC_API_KEY=...`
  - ElevenLabs: `export ELEVENLABS_API_KEY=...`

## Studio (aplikacja w przeglądarce, interfejs po angielsku)

```bash
cp .env.example .env      # wpisz klucze (plik jest w .gitignore, nie trafia do repo)
npm run studio            # buduje UI i startuje serwer → http://127.0.0.1:4310
```

- **Nowy odcinek:** wpisz pomysł albo kliknij “Brainstorm 10” i wybierz jeden z pomysłów.
- **Bramki:** wybierz, gdzie linia ma się zatrzymać: po scenariuszu, po lektorze, po storyboardzie (podgląd) i przed publikacją.
- **Autopilot:** bez zaznaczonych bramek idzie do końca. Zawsze staje przy problemie: błędny scenariusz, glitch animacji, zła głośność albo błąd etapu.
- **Podgląd na żywo:** film rysuje się w przeglądarce tym samym kodem co render, razem z dźwiękiem. Nie trzeba czekać na MP4, a lista ujęć przewija się razem z filmem.
- **Scenariusz:** edytujesz beaty i ujęcia (scena, nastrój, akcja, kamera, efekty) z list, potem klikasz “Save and rebuild”. Zmiana tekstu lektora nagrywa go od nowa.
- **Poprawka z notatką:** na bramce wpisujesz np. „mocniejszy hook, więcej kota”, a Claude robi nową wersję.
- **Film & QA:** gotowe MP4, raport QA, arkusz klatek, opis posta.
- **Inne:** “Stop” przerywa etap razem z renderem. `npm test` to szybki test serwera.
- **Format:** każdy odcinek może być pionowy 9:16 (TikTok, Reels, Shorts) albo poziomy 16:9 (YouTube). Wybierasz go przy tworzeniu odcinka albo w Settings. Ten sam scenariusz renderuje się w obu, bo kamera kadruje każde ujęcie pod format.
- **Library:** przegląd wszystkich scen, akcji, min, ruchów, efektów, nakładek i propsów, z podglądem na żywo w 9:16 i 16:9. Każdy z nich to plik-plugin w `studio/library/`. Nowy plik od razu trafia do scenariuszy, walidatora i UI. Szczegóły w [docs/LIBRARY.md](docs/LIBRARY.md).

Serwer słucha tylko na 127.0.0.1. Stan trzymany jest w plikach w `episodes/<slug>/`, więc CLI i studio działają na tych samych danych.

## Użycie (CLI)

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
| `plan.md`, `plan.json` | plan reżyserski: łuk odcinka (hook / setup / eskalacja / twist / payoff / pętla z poziomem energii) i co się dzieje w każdej sekundzie, co widać i co słychać |
| `shotlist.md` | rozpiska tego, co naprawdę jest w filmie: każde ujęcie i każda sekunda (tekst, scena, kamera, aktorstwo, efekty, stampy, dźwięki, muzyka) + ostrzeżenia o martwych fragmentach |
| `timeline.json` | ujęcia, napisy, efekty, muzyka w sekundach |
| `<slug>.mp4` | gotowy film |
| `sheet.png`, `qa.txt` | arkusz kontrolny i raport (głośność, tempo cięć, hook) |
| `post.txt` | opis + hashtagi |
| `review.md` | (z `--review`) uwagi Claude po obejrzeniu arkusza |

### Planowanie scen

Etap **plan** działa po nagraniu lektora, więc zna dokładną sekundę każdego słowa. Claude jako reżyser:

1. rozpisuje łuk odcinka (hook 0–3 s, setup, kolejne eskalacje, twist, payoff, pętla) z poziomem energii,
2. planuje każdą sekundę: co się dzieje na ekranie i co słychać,
3. przerabia storyboard pod ten plan: cięcia na słowach, hity na puentach, stampy na fizycznych akcjach, ruchy kamery, zmiany muzyki, liczniki HUD.

Plan jest sprawdzany przez zbudowanie prawdziwego timeline'u. Odrzucane są: nazwy spoza katalogu, zmieniony tekst (lektor jest już nagrany), ujęcia dłuższe niż 2,6 s i fragmenty, w których przez ponad 2,2 s nic się nie zmienia. Wtedy Claude dostaje listę błędów i poprawia plan. Poprzednia wersja storyboardu zostaje w `episode.before-plan.json`.

```bash
node pipeline/cli.js run <slug> --from plan --replan --notes "więcej akcji w środku"
node pipeline/cli.js run <slug> --skip-plan            # bez reżysera, storyboard jak napisany
```

### Etapy i poprawki

`write → voice → plan → score → sound → render → qa`. Każdy etap czyta pliki poprzedniego, więc po ręcznej poprawce wystarczy puścić resztę:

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
