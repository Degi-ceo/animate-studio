# Biblioteka: sceny, akcje i efekty jako pluginy

Wszystko, co studio umie narysować, to pliki w `studio/library/`:

| folder | co to jest | przykład |
|---|---|---|
| `sets/` | sceny (jeden plik = jedna scena) | `sets/kitchen.js`, `sets/rooftop.js` |
| `actions/` | co robią ręce i ciało | `actions/core.js` (26 akcji) |
| `moods/` | miny | `moods/core.js` |
| `motions/` | ruch ciała w ujęciu (plop, jump…) | `motions/core.js` |
| `fx/` | efekty (gwiazdki, żyłka, speed lines…) | `fx/core.js` |
| `overlays/` | napisy, HUD, tytuły, telefon, stemple | `overlays/core.js` |
| `props/` | rzeczy w ręce (pilot, telefon, kubek) | `props/core.js` |
| `formats.js` | układ nakładek dla 9:16 i 16:9 | |
| `registry.js` | rejestr (`Lib.define`, `Lib.group`) | |

Nowy plik w tych folderach to wszystko, czego trzeba. Bez żadnych innych zmian plugin pojawia się:

- w katalogu dla AI (`pipeline/catalog.js` czyta manifesty), więc writer może go użyć w scenariuszu;
- w walidatorze `episode.json`;
- w edytorze scenariusza i na ekranie **Library** w studiu, z podglądem na żywo w 9:16 i 16:9.

Serwer studia czyta pluginy na nowo przy każdym zapytaniu, więc nie trzeba go restartować.

## Szablon sceny

```js
// studio/library/sets/rooftop.js
(function () {
  Lib.define('set', 'rooftop', {
    order: 19,                                   // kolejność na listach (opcjonalnie)
    describe: 'hero stands on a flat city rooftop ...', // jedno zdanie dla writera (AI)
    anchors: { face: [540, 1080] },              // gdzie jest twarz na planie: tu celuje kamera
    tags: ['hero', 'outdoor'],                   // 'hero' = bohater w kadrze (telefon pojawia się z boku)
    wideSafe: true,                              // tło sięga za krawędzie planu: działa w 16:9 "wide"
    target: 'left',                              // gdzie stoi obiekt sceny: reach/point celują w tę stronę (shot.targetSide nadpisuje)
    companion: true,                             // set umie narysować kota obok bohatera (shot.companion: "cat")
    // cam: { zoom: { close: 1.2, '*': 1.0 }, lockY: 930 },  // opcjonalnie: własne zoomy, stała wysokość kadru
    // cam: { keep: { bedClock: [870, 950, 1050, 1060] } },  // opcjonalnie: gdy ujęcie ma to pole, ten prostokąt zostaje w kadrze
    // tv: true,                                 // scena pokazuje telewizor (screen{} z ujęcia)
  }, (E) => {
    const { G, Wd, H, X0, XW, guy, heroPose, standBase, MODE, skyOf, lightOf } = E;
    return (ctx, t, sh) => {
      Wd.sky(ctx, X0, 0, XW, 1400, skyOf(MODE(sh)), t);
      // ... tło, potem bohater:
      guy(ctx, (u) => heroPose(sh, standBase(sh, 1640, 1.15), u), t);
    };
  });
})();
```

- **Rysowanie jest czystą funkcją czasu** `t`. Bez `Math.random()` i bez `Date.now()`. Losowość tylko przez `U.hash(...)`.
- **Plan sceny ma 1080 × 1920** (`W`, `H` w `E`). Kamera kadruje go pod format filmu.
  - W 9:16 widać plan dokładnie tak, jak go narysowano.
  - W 16:9 kamera patrzy przez poziome okno wokół `anchors.face`.
  - Ściany, podłogę i niebo rysuj od `X0` na szerokość `XW`, a nie od `0` na `W`. W 9:16 to dokładnie to samo (`X0 = 0`), a w 16:9 tło sięga 480 px za każdą krawędź planu.
- **Rzeczy widoczne tylko w 16:9** (np. dodatkowe meble na bokach) rysuj warunkowo: `if (X0) ...`.

### Co jest w `E` (wspólne narzędzia rdzenia)

| grupa | narzędzia |
|---|---|
| silnik | `U`, `G`, `T` (Toon), `Wd` (World), `UI`, `S` (SCORE) |
| plan i kadr | `W`, `H`, `X0`, `XW`, `FW`, `FH` (wymiary klatki), `WIDE` |
| aktorstwo | `guy`, `heroPose`, `standBase`, `pt`, `MOODS`, `ACTIONS`, `PROPS`, `talk`, `vis`, `blink` |
| zestawy pokoi | `sofaRoom`, `bedroomBase`, `burstBG`, `branchSky`, `BG`, `CAT`, `MODE`, `skyOf`, `lightOf`, `label`, `fitText`, `stamp` |
| czas | `clamp`, `lerp`, `ease`, `kf`, `pop`, `spring`, `sstep` |

## Wiele małych pluginów w jednym pliku

Akcje, miny i efekty są krótkie, więc trzyma się je grupami:

```js
Lib.group('action', {
  salute: { describe: 'salutes' },
  dab: { describe: 'does a dab' },
}, (E) => {
  const { pt } = E;
  return {
    salute: () => ({ armL: pt(-110, -10), armR: pt(60, -330, 'open', { bend: 0.7, fa: -2.6 }) }),
    dab: () => ({ armL: pt(-250, -300, 'open'), armR: pt(60, -260, 'open', { bend: 0.8 }), tilt: 0.2 }),
  };
});
```

- Efekt (`fx`) ma w manifeście `layer`:
  - `over`: rysowany na ujęciu, dostaje `(ctx, t, sh, face, lt)`;
  - `under`: rysowany przed sceną;
  - `pose`, `cam`, `film`, `edit`: obsługiwane w rdzeniu.
- Nakładki (`overlay`) rysują w pikselach klatki. Pozycje biorą z profilu formatu (`E.FMT`, `formats.js`).
- Później zdefiniowana nazwa zastępuje wcześniejszą. Tak można podmienić np. jedną akcję bez ruszania `core.js`.

## Jak sprawdzić nowy plugin

1. **Ekran Library:** klikasz plugin i oglądasz pętlę 4 s. Przełącznik 9:16 / 16:9 pokazuje oba kadry.
2. **Katalog:** `node -e "console.log(Object.keys(require('./pipeline/catalog').SCENES))"`.
3. **Regresja:** zmiana w rdzeniu nie może zmienić starych filmów. Sprawdzasz to tak:
   ```bash
   node pipeline/tools/stillsdiff.js gym-at-six /tmp/ref --save   # przed zmianą
   node pipeline/tools/stillsdiff.js gym-at-six /tmp/ref          # po zmianie: PSNR każdej klatki
   ```

## Format filmu

`episode.json` ma pole `"format": "9:16"` (domyślne) albo `"16:9"`. Ustawiasz je w studiu: przy tworzeniu odcinka albo w Settings. Ten sam scenariusz renderuje się w obu formatach, bo kamera kadruje każde ujęcie na nowo.

![9:16 i 16:9 z tego samego scenariusza](formaty-9x16-16x9.jpg)

![Ekran Library](studio-biblioteka.jpg)
