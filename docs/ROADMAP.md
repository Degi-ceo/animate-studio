# Animate Studio: silnik do historii od pomysłu do gotowego filmu (z UI)

## Kontekst
Dziś mamy działający pipeline CLI (`pipeline/cli.js`):
- etapy: write → voice → plan → score → sound → render → qa,
- jedno studio rysunkowe (`studio/lib.js`, `toon.js`, `world.js`),
- dwa odcinki 9:16.

Ograniczenia obecnej wersji:
- **Wymiary:** wszystko jest zaszyte pod 1080×1920 (współrzędne w `lib.js`: 540, 1560…).
- **Biblioteka:** sceny, postacie i akcje to kod w jednym pliku.
- **Serie:** brak pamięci serii.
- **Obsługa:** brak UI, wszystko z terminala.
- **Długość:** brak long form. Render 72 s trwa około 11 min.

Cel użytkownika:
- silnik do różnych historii w tym stylu: shorty 9:16 (30–90 s), long form 16:9 (3–15 min) i serie z tymi samymi bohaterami;
- otwartość na nowe rodzaje animacji w przyszłości;
- lokalna apka web z UI;
- tryb mieszany: autopilot z bramkami, które można włączać i wyłączać.

Uczciwe założenie: „zawsze idealnie” realizujemy jako **gwarantowane minimum jakości**:
- mierzalne bramki (QA techniczne, krytycy AI, poprawki w pętli),
- a jeśli film nie przechodzi, silnik zatrzymuje się i pyta, zamiast wypuścić słaby film.

## Architektura (5 warstw, pliki jako źródło prawdy)
```
studio-app/   UI (React + Vite) ─┐
server/       lokalny serwer Node: API + kolejka zadań + SSE (postęp na żywo)
pipeline/     etapy = czyste funkcje na folderze projektu (już jest; rozszerzamy)
library/      postacie, światy, propsy, akcje, efekty, style: pluginy z manifestem
engine/       render (Canvas, headless Chrome), wspólny dla podglądu i finału
projects/<serie>/bible.json + episodes/<slug>/...  (jak dziś: JSON + media)
```
- Każdy etap czyta i zapisuje pliki w folderze odcinka. UI i CLI to tylko dwa sposoby uruchamiania tych samych etapów.
- Stan, wersje i „cofnij” trzymamy w git lub w snapshotach w folderze.
- **Podgląd bez renderu:** silnik już rysuje w przeglądarce, więc UI odtwarza film na żywo (canvas + lektor). Render mp4 jest potrzebny tylko na koniec.

## Etapy (rozszerzony pipeline)
1. **Idea:**
   - generator pomysłów pod serię i format (z `bible.json` i historii odcinków);
   - ocena hooka.
2. **Treatment / outline:**
   - long form: akty → sceny;
   - short: beat sheet.
   - Bramka 1.
3. **Script:**
   - scenariusz + beats na katalogu biblioteki (jak `write.js`);
   - krytyk scenariusza z rubryką: hook ≤ 2 s, gęstość żartów, payoff, długość;
   - automatyczna poprawka maksymalnie 2×.
   - Bramka 2.
4. **Voice:**
   - ElevenLabs TTS + timestampy słów (`voice.js`);
   - long form: osobne pliki per scena;
   - wybór głosu per postać (dialogi: wiele głosów).
5. **Director/plan:**
   - sekunda po sekundzie, efekty, cięcia (`plan.js`);
   - long form: osobno per scena.
6. **Storyboard:**
   - arkusz klatek z kluczowych momentów;
   - krytyk wizualny (Claude vision): zasłonięte twarze, czytelność, nuda, powtórzenia;
   - auto-fix.
   - Bramka 3: zatwierdzasz klatki lub poprawiasz ujęcia w UI.
7. **Score + sound:** muzyka i SFX (`score.js`, `sound.js`); long form dostaje podkłady per akt.
8. **Render:**
   - długie filmy renderowane po scenach, równolegle;
   - cache scen: po poprawce renderuje się tylko zmieniona scena;
   - na końcu concat.
9. **QA:**
   - loudness, glitch detector, safe area, nachodzące teksty, pacing, dopasowanie lektora;
   - raport z oceną.
   - Bramka 4 (publikacja).
10. **Publish pack:** opis, hashtagi, okładka/miniatury, napisy .srt, rozdziały YouTube.

**Tryb mieszany:** w ustawieniach odcinka lub serii zaznaczasz, na których bramkach się zatrzymać. Autopilot przechodzi przez bramki, jeśli oceny są powyżej progu. Poniżej progu zawsze się zatrzymuje z listą problemów i propozycją poprawki.

## Biblioteka jako pluginy („inne animacje w przyszłości”)
- `library/<rodzaj>/<nazwa>/` to `index.js` (rysowanie) plus `manifest.json`. Manifest zawiera:
  - opis dla AI,
  - parametry,
  - „kotwice”: gdzie stoi lub siedzi postać, gdzie jest kamera,
  - tryby światła,
  - tagi.
- Katalog dla AI (`pipeline/catalog.js`) budujemy automatycznie z manifestów. Nowa scena czy akcja pojawia się w scenariuszach bez zmian w promptach.
- Rodzaje pluginów:
  - `characters` (kreator: rodzaj, włosy, twarz, ubrania, kolory, zwierzęta),
  - `sets` (salon, sypialnia, kuchnia, biuro, ulica, szkoła…),
  - `props`,
  - `actions`,
  - `moods`,
  - `fx`,
  - `overlays` (HUD, karty telefonu, napisy),
  - `transitions`,
  - `styles` (na przyszłość).
- Rozbijamy obecny `studio/lib.js` na te moduły:
  - `SCENES` → sets,
  - `ACTIONS` / `MOODS` / `MOTIONS` → actions/moods,
  - `phoneCard` / `pillHUD` / `titles` → overlays.
- **„Fabryka scen” w UI:** opisujesz nową scenę lub akcję, Claude pisze plugin, a podgląd od razu go pokazuje. Plugin trafia do biblioteki dopiero po Twoim zatwierdzeniu i po QA klatek.

## Formaty: 9:16 i 16:9 z jednego źródła
- Sceny projektujemy w przestrzeni „planu” (świat 2D z kotwicami), a nie w pikselach ekranu.
- Kamera (`camFor`) kadruje plan pod format: 9:16 jest ciaśniej i wyżej, 16:9 szerzej, z miejscem na drugą postać.
- Napisy, HUD i safe area pochodzą z profilu formatu (silnik ma już `G.SAFE` i `formats`).
- Long form dostaje dodatkową strukturę: rozdziały, karty aktów, dłuższe ujęcia, mniej „hookowania” co sekundę. To osobny profil tempa w planerze i w QA.

## Serie
- `projects/<seria>/bible.json` zawiera:
  - obsadę (wygląd, głos ElevenLabs),
  - świat (domyślne sety),
  - ton,
  - running gagi,
  - styl HUD/napisów,
  - zakazane tematy.
- `episodes.log` to streszczenia poprzednich odcinków. Służy ciągłości: odcinki się nie powtarzają, wracają callbacki i licznik dni.

## UI (lokalna apka web)
Ekrany:
1. **Projekty / serie:** lista, „nowa seria” (kreator bible), „nowy odcinek” (pomysł albo wygeneruj 10 pomysłów).
2. **Odcinek:** pasek etapów z bramkami. Każdy etap ma status, koszt (tokeny, kredyty ElevenLabs), przycisk „popraw z notatką” i „dalej”. Postęp leci na żywo przez SSE.
3. **Edytor scenariusza:** beats z mood/akcją/sceną z list, tekst lektora, ocena krytyka.
4. **Storyboard i podgląd:**
   - siatka ujęć, a pod nią player na żywo zsynchronizowany z lektorem;
   - klik w ujęcie pozwala zmienić scenę, akcję, kamerę i efekty albo wpisać notatkę dla reżysera („tu ma być śmieszniej”).
5. **Render i QA:** kolejka, postęp, raport QA, pobranie mp4 i publish packa.
6. **Biblioteka:** przegląd postaci, setów i akcji z animowanym podglądem, kreator postaci, fabryka scen.
7. **Ustawienia:** klucze trzymane lokalnie w `.env` i nigdy w repo, domyślne bramki i progi ocen, głosy.

## Kolejność wdrożenia (kamienie milowe)
- **M1. Serwer + UI nad obecnym pipeline (9:16).** ✅ zrobione
  - Kolejka zadań, SSE, ekrany 1–2–5.
  - Podgląd na żywo w przeglądarce.
  - Bramki i autopilot.
  - Efekt: robisz shorty z UI.
- **M2. Biblioteka-pluginy + przestrzeń planu.** ✅ zrobione (docs/LIBRARY.md)
  - Rozbicie `lib.js` na moduły z manifestami i automatyczny katalog.
  - Kamera zależna od formatu.
  - Ekran 6 (przegląd biblioteki).
- **M3. Kreator postaci + serie.**
  - `bible.json`, wiele postaci i głosów, dialogi, pamięć odcinków.
- **M4. 16:9 i long form.**
  - Outline aktów, voice i plan per scena.
  - Render po scenach równolegle z cache, rozdziały.
  - Profil tempa long form w QA.
- **M5. „Zawsze dobrze”.**
  - Krytycy: scenariusz i storyboard (vision).
  - Pętle auto-poprawek, oceny i progi.
  - Raport jakości.
  - Ekrany 3–4 z edycją ujęć.
- **M6. Fabryka scen/akcji** (Claude pisze pluginy pod nadzorem) + publish pack.

Każdy kamień kończy się działającym filmem testowym. Jest nim regresja na `gym-at-six` i `just-one-episode`, a od M4 także 3-minutowy odcinek 16:9.

## Kluczowe pliki do ponownego użycia
- `pipeline/stages/*.js`: etapy zostają, serwer je wywołuje.
- `pipeline/lib/claude.js`: klient Claude.
- `pipeline/lib/episode.js`: kontekst i ścieżki.
- `pipeline/lib/shotlist.js`: `events`, `deadAir`.
- `pipeline/stages/render.js`: `stageStudio`, `glitches`, `qa`.
- `pipeline/catalog.js`: będzie generowany z manifestów.
- `studio/engine/`: render, `G.SAFE`, formaty, `Shots.film`.
- `studio/toon.js`, `studio/world.js`: rysunek postaci i światów, przenoszony do `library/`.

## Weryfikacja
- **M1:** w UI tworzę odcinek z pomysłu, przechodzę bramki, podgląd gra na żywo, render kończy się mp4. QA ma zero glitchy, a wynik jest identyczny z wywołaniem z CLI.
- **M2:** `gym-at-six` po refaktorze ma piksel w piksel podobne klatki (porównanie przed/po stills). Nowy testowy set dodany jako plugin pojawia się w katalogu i w scenariuszu bez edycji promptów.
- **M3:** dwa odcinki tej samej serii mają spójnych bohaterów i głosy, a drugi odwołuje się do pierwszego.
- **M4:** 3-minutowy film 16:9 renderuje się po scenach. Poprawka jednej sceny re-renderuje tylko ją. QA przechodzi.
- **M5:** celowo słaby scenariusz zostaje złapany przez krytyka i poprawiony albo zatrzymany na bramce.
- Testy jednostkowe walidatorów i katalogu, a do tego smoke test całego pipeline'u z zamockowanym Claude i ElevenLabs (jak `director.js`).

## Decyzje
- **UI:** React + Vite.
- **Serwer:** lekki, Node 22 http + SSE, bez frameworka i bez bazy danych, bo pliki są stanem.
- **Kolejka:** jeden proces z limitem równoległych renderów, ustawiany na liczbę rdzeni.
- **Prywatność:** wszystko lokalne. Do chmury trafiają tylko wywołania Claude i ElevenLabs, z Twoimi kluczami z `.env`.
