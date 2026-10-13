# Plan: szybkie i płynne wczytywanie Nieba (autor: Opus, 2026-10-13)

Worktree: /home/rjozwiak/workspace/priv/tunnel.lab-niebo, gałąź claude/niebo-ladowanie. NIE ruszać katalogu
/home/rjozwiak/workspace/priv/tunnel.lab (pracuje tam inna sesja).

## Korekty faktów
- Stos: React 18.3.1, R3F 8.18, three 0.175 (nie React 19).
- e2e chodzi na `vite` dev (niespakowane moduły). Do pomiaru chunków: `npm run build` + `vite preview`.
- Pod kontrolą: bajty i nazwy plików w `dist/`, kod klienta, flagi rsync w ci.yml. Nagłówki serwera (gzip,
  Cache-Control) na MyDevil — tylko panel / `devil` / support = zadanie właściciela (J). `web/nginx.conf` dotyczy
  tylko obrazu Dockera.

## Diagnoza (WIEMY)
- `full` ≈ 9,3 MB, `lite` ≈ 4,0 MB. gzip -9: terrain-full 3,42→1,35 MB, lite 1,08→0,43, soft 0,32→0,13.
  uint16 + gzip = 1,15 MB (tylko 0,2 MB więcej niż sam gzip).
- Wodospad 5 poziomów: chunk → 3 opisy → hdr → maski → teren równolegle z atlasami. Wiele `useLoader` w jednym
  komponencie zawiesza się po kolei. Obrazy terenu ruszają z chunkiem dzięki preload.
- Pamięć GPU (RGBA8 + mipmapy): `full` ≈ 300 MB (far 78, mid 30, near 22, maska 22, panorama 8, atlasy 78, paski
  near 59); `lite` ≈ 180 MB (teren ma te same tekstury co `full`, mimo że spec sekcja 7 przewiduje mniejsze).
- BŁĄD: przełącznik chmur wgrywa na GPU wszystkie tekstury od nowa (~300 MB): memo materiałów zależą od `grade`/
  `shadow` (Terrain.jsx), `field` (Clouds.jsx), `aerial` (SkyDome.jsx); każde przeliczenie ustawia `needsUpdate`.
- Wejście w Niebo zmienia światła (Tunel: hemi + 2 directional + point; Niebo: 1 directional + env) → nowe
  programy dla materiałów awatarów. PMREM liczy się synchronicznie w `useEffect`.
- Pułapki loaderów: `FileLoader` czyta `responseType` synchronicznie w `load()` (preload z różnymi typami
  bezpieczny); `ImageBitmapLoader` czyta `options` po fetch → wspólna instancja w R3F = wyścig opcji (osobne
  podklasy); klucz cache `useLoader` = `[Proto, ...urls]` → preload musi dostać IDENTYCZNĄ tablicę.
- Produkcja: nic nie jest kompresowane, także główny JS (1,36 MB).

DOMNIEMANE: największe zawieszenie to synchroniczne dekodowanie WebP w `texImage2D` w pierwszej klatce Nieba
(~0,5–1 s komputer, kilka s telefon); kompilacja programów awatarów 100–300 ms; na telefonie bajty ważą więcej niż
wodospad; iOS ~180 MB tekstur grozi utratą kontekstu.

## Odrzucone
Service Worker (304 po ETag, ryzyko starego bundla po rsync --delete, kolizja z e2e); hash w nazwach + immutable
(bez nagłówków nic nie daje); KTX2/Basis (brak toktx/basisu, transcoder WASM, UASTC 2–4× większy od WebP, ETC1S psuje
ortofoto); uint16 + indeksy 16-bit (+0,2 MB ponad gzip; `full` ma 95 tys. wierzchołków > 65535); progresywne
lite→full (dwa wgrania, eksport MP4 przestaje być deterministyczny); prefetch w bezczynności (łamie D13);
wyłączenie mipmap (teren czyta mip 8, chmury `textureGrad`, panorama już bez mipmap; później maska cieni jako R8).

## Krok 0: pomiar bazowy
**0a (Haiku).** Pliki: Scenery.jsx, SkyScenery.jsx. `performance.mark('sky:wait')` przy montowaniu `SkyLoading`,
`sky:ready` w jego sprzątaniu, `sky:frame` w pierwszym `useFrame` (z `detail: {level, renderer}`). Przyjęcie:
scenery.spec zielone.

**0b (Sonnet).** Pliki: tools/perf/perf.config.mjs, tools/perf/sky-load.spec.mjs, skrypt `"perf:sky"` w package.json.
- Konfiguracja rozszerza playwright.config.js z testDir tools/perf (nie wchodzi do test:e2e).
- Serwery: Django `runserver $PERF_API_PORT` (domyślnie 8011, `DB_PATH` z env) oraz
  `npm run build && npx vite preview --port $PERF_WEB_PORT --strictPort` (domyślnie 5184; preview bierze proxy
  z `server.proxy`).
- `addInitScript` instaluje: obserwator `longtask` i `long-animation-frame`; pętlę rAF zapisującą czasy klatek;
  owinięcie `WebGL2RenderingContext.prototype.texImage2D/texSubImage2D` (liczba wywołań, Mpx, ms w wywołaniu);
  owinięcie `linkProgram/getProgramParameter` (liczba, ms).
- Scenariusze, każdy w świeżym kontekście, `PERF_RUNS` domyślnie 3, wynik = mediana:
  `desk-full`: okno 1440×900, `localStorage['tunnel.sky.level']='full'`.
  `phone-lite`: 390×844, CDP `Network.emulateNetworkConditions{latency:150, downloadThroughput:1125000,
  uploadThroughput:94000}`, `Emulation.setCPUThrottlingRate{rate:4}`, poziom `lite`.
- Przebieg: klik Niebo → `sky:ready` + 5 s → przełączenie chmur → 3 s → Bez hali → Niebo (ponowne wejście).
- Wynik: wiersz na stdout i JSON `test-results/perf-sky/$PERF_LABEL.json` z listą żądań (name/start/end/bytes).
  Kolumny: label|scen|ready_ms|frame_ms|gap1_ms|med_frame_ms|kB|req|last_start_ms|lt_n|lt_sum|lt_max|tex_n|
  tex_mpx|tex_ms|link_n|link_ms|toggle_tex_n|toggle_tex_ms|reentry_ms. `gap1` = odstęp od klatki `sky:frame` do
  następnej; `last_start` = start ostatniego żądania Nieba liczony od kliknięcia.
- Komenda: `PERF_LABEL=baseline DB_PATH=<scratchpad>/e2e.sqlite3 npm run perf:sky`.
- Przyjęcie: dwa przebiegi baseline różnią się o ≤ 15 % w `ready_ms`, a `kB` identyczne. Wiersz do
  docs/niebo-ladowanie.md (sekcja „Pomiar ładowania Nieba”); każdy kolejny krok dopisuje swój wiersz.

**0c (Haiku).** Plik: Stage.jsx. Gdy adres zawiera `?skyperf`, po `sky:ready` region `.scene-loading` pokazuje: czas
wait→ready, poziom, renderer, `MAX_TEXTURE_SIZE`, najdłuższą klatkę w 5 s po wejściu i czy był `webglcontextlost`.
Narzędzie dla właściciela na telefonie.

## Kroki (jeden wykonawca naraz; po każdym: perf:sky + scenery.spec + test:front + lint)
**1 (A). Tekstury konfigurowane raz. Sonnet.** Pliki: SkyScenery.jsx, sky/Terrain.jsx, sky/Clouds.jsx,
sky/SkyDome.jsx. `colorSpace`, `anisotropy`, `premultiplyAlpha` chmur oraz `minFilter/wrapS/generateMipmaps`
panoramy ustawiane w jednym `useMemo` kluczowanym tablicą tekstur, tam gdzie są wczytywane. Materiały przestają
ustawiać `needsUpdate`. (TextureLoader podbił już wersję tekstury, więc pierwsze wgranie zadziała bez tego.)
Przyjęcie: `toggle_tex_n` ≤ 1 (tylko druga maska), test „Chmury w Niebie” zielony. Ryzyko: zły `colorSpace` = inna
jasność terenu.

**2 (C). Spłaszczenie wodospadu. Sonnet.** Pliki: SkyScenery.jsx, Terrain.jsx, Clouds.jsx. Terrain i Clouds
eksportują `terrainUrl(dir, meta, level)` i `cloudUrls(dir, field, level)`; ta sama funkcja buduje adresy w preload
i w `useLoader`. Na poziomie modułu preload opisów (z `asText`) i hdr. Zaraz po opisach, przed
`useLoader(RGBELoader)`, `useLoader.preload` masek, terenu (`asBuffer`) i atlasów. Przyjęcie: `last_start_ms` ≤
koniec field.json + 50 ms; `req` bez zmian (inna tablica = podwójne pobranie).

**3 (B). Teren jako gzip. Haiku.** Nowe public/sky/podhale/terrain-{full,lite,soft}.bin.gz (`gzip -9 -n -k`);
`.bin` zostają jako zapas; `prep_terrain.py` zapisuje też `.gz` przez `write_atomic`; `sky/terrain.js` dostaje
`loadTerrain(url)`: jeśli bajty zaczynają się od `1f 8b`, przepuszcza przez `DecompressionStream('gzip')`, inaczej
zwraca bufor bez zmian (gdyby hosting dodał Content-Encoding); w `Terrain.jsx` mała klasa z
`load(url, onLoad, onProgress, onError)` dla `useLoader`; bez `DecompressionStream` (Safari < 16.4) pobiera `.bin`;
`sky.test.mjs`: gz → `parseTerrain` daje to samo co surowy plik, bufor bez nagłówka gz przechodzi bez zmian.
Opcjonalnie ci.yml `--skip-compress=glb/gz/webp` (dziś ta flaga zastępuje domyślną listę rsync). Przyjęcie: `kB`
−≥2000 (desk-full), −≥600 (phone-lite).

**4 (D). Wgranie przed przełączeniem. Sonnet.** Pliki: SkyScenery.jsx, package.json. `suspend-react` 0.1.3 jako
jawny wpis (już w node_modules jako zależność R3F). Po loaderach `suspend(warm, ['sky-warm', level])`: dla każdej
używanej tekstury (teren ×3, panorama, aktywna maska, atlasy i paski) `gl.initTexture(t)`, między nimi `await` rAF;
potem PMREM. Efekt tylko podpina i odpina env. Sprzątanie: `env.dispose()` i `clear(['sky-warm', level])`. Klucz NIE
zawiera `clouds` (ponowne zawieszenie wróciłoby Tunel i napis). Przyjęcie: `tex_n` w klatce `sky:frame` = 0;
`gap1` ≤ 1,5 × `med_frame`; testy „Wczytuję niebo…”, eksport MP4 i ponowne wejście zielone. Ryzyko: czarne odbicia
(env zwolniony a zostawiony w cache), pętla zawieszeń.

**5 (E). ImageBitmap dla dużych tekstur. Sonnet.** Nowy src/scene/sky/bitmaps.js z dwiema podklasami
`ImageBitmapLoader`, opcje w konstruktorze (osobna klasa = osobna instancja w R3F): teren
`{imageOrientation:'flipY', premultiplyAlpha:'none'}`, chmury `{imageOrientation:'flipY',
premultiplyAlpha:'premultiply'}`. Bitmapa owinięta w `THREE.Texture` z `flipY=false`, `premultiplyAlpha=false`,
`needsUpdate=true`. Zapas na TextureLoader wg warunku z GLTFLoader: brak `createImageBitmap`, Safari < 17,
Firefox < 98. SkyScenery.jsx: near, mid, far i preload modułowy na nową klasę; Clouds.jsx: usunąć
`premultiplyAlpha=true`; `sky.webp` i maski zostają na TextureLoader (`horizonStrip` liczy wiersze od góry).
Przyjęcie: `tex_ms` −≥70 %; `meanDiff` zrzutów przed/po < 3 (wymuszona wysokość, pauza); test „Góra w Niebie…”
zielony. Ryzyko: obraz do góry nogami, ciemne obwódki chmur.

**6 (F). Mniejsze tekstury terenu dla `lite`. Sonnet.** Nowe far-lite.webp (1776×2048) i mid-lite.webp
(1024×1376) z PIL (LANCZOS, `save_webp` q80), opcja `prep_terrain.py` działająca na gotowych webp (źródła poza
gitem); terrain.json `textures.{far,mid}.lite`; SkyScenery.jsx: lista obrazów zależna od poziomu; preload modułowy
wybiera wersję przez `matchMedia` (zapytanie `(max-width: 720px)` przenieść do sky.js i używać też w App.jsx).
`near` zostaje 2048². Przyjęcie: phone-lite `kB` −≥900, `tex_mpx` −ok. 15. DECYZJA WŁAŚCICIELA: wygląd na
telefonie.

**7 (G). Prefetch przy otwarciu listy Sceneria. Haiku. WYMAGA DECYZJI WŁAŚCICIELA (zmiana D13).** Scenery.jsx:
`export prefetchSky()` pomija `saveData` oraz `effectiveType` 2g/3g i robi `import('./SkyScenery.jsx')
.catch(()=>{})` (sam import uruchamia preload). ui/CameraStrip.jsx: wywołanie przy otwarciu listy. Scenariusz
`phone-lite-intent`: otwarcie listy, 2 s, klik. Przyjęcie: zero żądań Nieba przed otwarciem listy; `ready_ms`
−≥30 %; test „Niebo nie wczytało się” zielony.

**8 (H, warunkowo).** Tylko jeśli telefon pokaże przeładowanie karty / utratę kontekstu. `texture.onUpdate = () =>
image.close()`, przy wyjściu `useLoader.clear`. Wymaga kroku 1.
**9 (I, warunkowo).** Tylko jeśli `link_ms` w `gap1` > 100 ms na desktopie właściciela. `gl.compileAsync`.

**Koniec:** raz pełne e2e (konfiguracja ze scratchpada), potem PR.
**J (właściciel):** panel MyDevil / `devil www options` / support: gzip dla JS, JSON, octet-stream;
Cache-Control dla `/lab/assets/`. Kontrola: `curl -sI -H 'Accept-Encoding: gzip' https://made4.pl/lab/assets/<index>.js
| grep -i content-encoding`. Krok 3 nie przeszkadza, gdyby gzip został włączony.

## Czego nie sprawdzimy bez telefonu / prawdziwego GPU
Czas wgrywania i mipmap na GPU, kompilacja w ANGLE/Metal/Adreno/Mali, limity pamięci i utrata kontekstu na iOS,
dekodowanie na słabym CPU, płynność ≥ 30 kl./s, wygląd `lite`. Właściciel: `made4.pl/lab/?skyperf` po wdrożeniu →
Tunel → Niebo → napis z pomiarem → 2× przełączyć chmury → Bez hali → Niebo → 30 s odtwarzania; zgłosić: model
telefonu i przeglądarkę, Wi-Fi/LTE, zrzut napisu, czy karta się przeładowała, zrzut nieba z ziemią, czy przełączanie
chmur szarpie, ocena płynności. Komputer: Chrome DevTools → Performance → nagrać klik „Niebo”, zgłosić najdłuższą
klatkę (Decode Image / Compile Shader / texImage2D).

## Pomiar ładowania Nieba

Narzędzie z kroku 0b: `npm run perf:sky` (pliki: `tools/perf/perf.config.mjs`, `tools/perf/sky-load.spec.mjs`). Nie jest
częścią `npm run test:e2e`. Buduje front jak na produkcji (`APP_BASE=/lab/`), stawia `vite preview` (5184) i Django
(8011), loguje się kontem z kopii bazy i dla każdego przebiegu uruchamia ŚWIEŻĄ przeglądarkę:

```
klik Niebo → sky:frame i sky:ready + 5 s → Chmury (3 s) → Bez hali → Niebo (ponowne wejście)
```

Start jest w Tunelu bez hali (`tunnel.scenery={"hall":"none"}`, jak w e2e), poziom Nieba wymuszony przez
`tunnel.sky.level`. Scenariusze:

- `desk-full`: okno 1440×900, poziom `full`, bez dławienia.
- `phone-lite`: 390×844, poziom `lite`, CDP: opóźnienie 150 ms, 1,125 MB/s w dół, 94 kB/s w górę, procesor ×4
  (dławienie włącza się po wczytaniu studia, więc mierzy tylko Niebo).

Komenda (jedna):

```
PERF_LABEL=baseline DB_PATH=<kopia bazy z kontem E2E_USER/E2E_PASS> npm run perf:sky
```

Zmienne: `PERF_LABEL` (domyślnie `run`), `PERF_RUNS` (domyślnie 5; wynik to mediana), `PERF_WEB_PORT` (5184),
`PERF_API_PORT` (8011), `DB_PATH` (wymagany). Jeden scenariusz: `npm run perf:sky -- -g phone-lite`. Wyjście: wiersz
na stdout i `test-results/perf-sky/<etykieta>.json` (katalog jest w `.gitignore`): kolumny, dodatki (`extra`) i pełna
lista żądań każdego przebiegu (`name`, `start`, `end` w ms od kliknięcia, `bytes`, `sky`).

**Czego to NIE mierzy.** Programowy WebGL (SwiftShader) nie jest GPU telefonu. `tex_ms`, `link_ms`, `gap1_ms`,
`med_frame_ms` i `lt_*` są WZGLĘDNE: do porównań przed/po tym samym narzędziem, nie wartości bezwzględne dla telefonu.
Prawdziwe są bajty, liczba żądań i kolejność wodospadu. Telefon i GPU: sekcja „Czego nie sprawdzimy…” wyżej.

### Kolumny

Okno wejścia: od kliknięcia „Niebo” do 5 s po późniejszym z `sky:ready` i `sky:frame`. Żądania „Nieba”: rozpoczęte
w oknie pod `/lab/sky/` i `/lab/assets/` (kod `SkyScenery`, opisy, teren, tekstury, chmury, hdr).

| kolumna | znaczenie |
|---|---|
| `ready_ms` | od kliknięcia do `sky:ready` (znika napis „Wczytuję niebo…”) |
| `frame_ms` | od kliknięcia do `sky:frame`, czyli początku pierwszej klatki Nieba |
| `gap1_ms` | odstęp od klatki z `sky:frame` do następnej klatki, czyli długość pierwszej klatki Nieba |
| `med_frame_ms` | mediana odstępu między klatkami od klatki po `gap1` do końca okna (stan ustalony) |
| `kB` | suma bajtów treści (`encodedBodySize`, 1 kB = 1000 B) żądań Nieba |
| `req` | liczba żądań Nieba |
| `last_start_ms` | start ostatniego żądania Nieba liczony od kliknięcia (głębokość wodospadu) |
| `lt_n`, `lt_sum`, `lt_max` | długie zadania (`longtask`, ≥ 50 ms) w oknie: liczba, suma i najdłuższe, ms |
| `tex_n`, `tex_mpx`, `tex_ms` | wgrania `texImage2D`/`texSubImage2D` poziomu 0 z danymi i ≥ 0,01 Mpx w oknie: liczba, megapiksele, ms spędzone w wywołaniach |
| `link_n`, `link_ms` | liczba `linkProgram` w oknie i ms w `linkProgram` + `getProgramParameter(LINK_STATUS)` + `getProgramInfoLog` |
| `toggle_tex_n`, `toggle_tex_ms` | to samo co `tex_*`, ale w 3 s po kliknięciu „Chmury” |
| `reentry_ms` | od ponownego kliknięcia „Niebo” (po „Bez hali”) do końca pierwszej klatki Nieba po powrocie |

Uwagi do definicji:

- `sky:ready` pada PO pierwszej klatce Nieba (efekt pasywny Reacta czeka na koniec klatki), więc `ready_ms` ≈
  `frame_ms` + `gap1_ms`. W stanie bazowym (do kroku 3) wgrania tekstur i kompilacja programów dzieją się w tej
  klatce; od kroku 4 wgrania i PMREM robi `warm` PRZED nią (Tunel stoi jeszcze na scenie), więc `frame_ms` zawiera
  rozgrzewkę, a w klatce zostają kompilacja programów i rysowanie.
- Wgrania < 0,01 Mpx są pominięte: Tunel odświeża co klatkę malutkie tekstury 10×10 px (kilkaset wywołań na przebieg,
  razem kilka ms), które zasłaniałyby wgrania obrazów. Ich liczbę podaje `extra.tex_small_n`.
- `link_ms` obejmuje też `getProgramInfoLog`: `linkProgram` jest asynchroniczny i blokuje dopiero pierwsze zapytanie,
  a three.js zaczyna od logu. Zapytanie czeka także na wcześniejsze polecenia GPU (m.in. wgrania), więc to górna
  granica kosztu kompilacji.
- Kryteria kroków 4 i 5 z „klatki `sky:frame`” czyta się z JSON-a: `extra.frame1_tex_n` / `frame1_tex_ms` /
  `frame1_link_n` / `frame1_link_ms` to wgrania i kompilacje wewnątrz klatki z `sky:frame` (do następnej klatki).
  Pozostałe pola `extra`: `uploads` (lista `[start ms, ms, Mpx]`), `tex_small_n`, `loaf_*` (Long Animation Frames),
  `context_lost`, `sky_frame` (poziom, renderer, `MAX_TEXTURE_SIZE`).
- `lt_n` i `lt_sum` na SwiftShader zawyżają się: klatka trwa 430–450 ms (komputer) i 220–230 ms (telefon), więc
  większość klatek jest „długim zadaniem”, a `lt_n` jest bliskie liczbie klatek w oknie. Sygnałem jest `lt_max`,
  bliskie `gap1_ms`.

### Rozrzut i liczba przebiegów

Mediana z 3 przebiegów różniła się między dwiema seriami za bardzo: `desk-full` 4333 vs 5318 ms (20 %); mediana
z 5 przebiegów tego samego scenariusza w dwóch seriach: 5257 vs 5856 ms (11 %). Maszyna ma 8 rdzeni, które SwiftShader
dzieli z resztą systemu, i pojedyncze przebiegi odskakują o 50 % i więcej (4,3 s ↔ 8,0 s). Stąd domyślnie 5 przebiegów
(jedna seria to ok. 8–10 min). Porównania „przed/po” rób z tą samą liczbą przebiegów i, gdy różnica jest blisko progu,
powtórz serię. `kB` i `req` są deterministyczne.

### Wyniki

Mediany z 5 przebiegów, `PERF_LABEL=baseline-N`, kod z gałęzi `claude/niebo-ladowanie` (62ad3bb, po kroku 0a).
Każdy kolejny krok dopisuje tu swój wiersz.

```
label|scen|ready_ms|frame_ms|gap1_ms|med_frame_ms|kB|req|last_start_ms|lt_n|lt_sum|lt_max|tex_n|tex_mpx|tex_ms|link_n|link_ms|toggle_tex_n|toggle_tex_ms|reentry_ms
baseline-1|desk-full|5596|3169|2283|433.4|9328|22|2039|29|10411|2258|17|56.7|1005|9|189|15|949|2903
baseline-1|phone-lite|8739|5612|3250|216.6|3972|16|3355|60|12853|3210|11|34.6|1825|9|155|9|1622|3056
baseline-2|desk-full|5016|2528|2450|450|9328|22|1966|28|9671|2440|17|56.7|954|9|186|15|807|2685
baseline-2|phone-lite|10214|6815|3433|233.4|3972|16|4561|47|14206|3399|11|34.6|1955|9|166|9|1905|3571
step1|desk-full|4639|2415|2350|383.3|9328|22|1850|31|9471|2340|17|56.7|858|9|170|1|53|2397
step1|phone-lite|8379|5446|2933|200.1|3973|16|3251|62|12382|2916|11|34.6|1666|9|138|1|168|3087
step2|desk-full|3825|1505|2250|366.6|9328|22|990|25|8866|2229|17|56.7|841|9|158|1|48|2340
step2|phone-lite|7413|4758|2683|200|3973|16|1299|60|11647|2656|11|34.6|1604|9|144|1|162|2903
step3|desk-full|3509|1417|2117|366.7|7254|22|893|23|8475|2106|17|56.7|803|9|156|1|50|2384
step3|phone-lite|7280|4172|3217|283.4|3321|16|1441|41|11648|3159|11|34.6|1722|9|353|1|174|3111
step4|desk-full|5543|4985|617|350|7254|22|771|38|10279|910|18|60.9|866|9|221|0|0|4665
step4|phone-lite|8790|8344|483|200|3322|16|1331|66|12938|1414|12|38.8|1837|9|138|0|0|4905
step4b|desk-full|8160|7322|650|400|7254|22|1590|37|13155|1130|17|56.7|1093|9|177|1|71|5240
step4b|phone-lite|10298|9727|650|216.7|3322|16|1667|59|14316|1774|11|34.6|2084|9|156|1|164|5431
step5|desk-full|7234|6606|650|475|7255|22|1324|43|11799|1102|17|56.7|259|9|167|1|51|4565
step5|phone-lite|9032|8559|600|233.3|3322|16|1606|63|13140|1033|11|34.6|524|9|137|1|165|4709
```

Zgodność dwóch serii: `kB` i `req` identyczne (9328 kB / 22 żądania, 3972 kB / 16). `ready_ms`: `desk-full`
5596 vs 5016 (różnica 10,9 % średniej), `phone-lite` 8739 vs 10214 (15,6 % średniej, 14,4 % większej wartości, czyli
o włos powyżej progu 15 %). W `baseline-2` telefon miał dwa przebiegi powyżej 12 s (9,2–13,8 s przy 8,5–9,4 s
w `baseline-1`); przyczyny nie ustaliłem, najpewniej obciążenie maszyny. Wartości z każdego przebiegu są w JSON-ach.

### Co widać w stanie bazowym

- **Bajty.** `desk-full`: 9328 kB w 22 żądaniach. Teren `terrain-full.bin` to 3422 kB (37 %), atlasy chmur ok. 3840 kB
  (41 %), tekstury nieba i terenu (`far`, `mid`, `near`, `sky`) 1904 kB (20 %; sam `far.webp` 1169 kB), reszta
  (maski cieni, hdr, opisy, kod `SkyScenery` 7 kB) ok. 160 kB. `phone-lite`: 3972 kB w 16 żądaniach, a w nich
  `far`/`mid`/`near`/`sky` to te same 1904 kB (48 %), teren `lite` 1081 kB (27 %), atlasy `lite` 827 kB (21 %).
  Tekstury terenu nie są mniejsze na `lite` (to krok 6).
- **Wodospad (5 poziomów).** Z `desk-full`, ms od kliknięcia: kod `SkyScenery` 312, obrazy z preloadu 498, trzy opisy
  654, `sky-env.hdr` 1104, maski cieni 1696, na końcu teren i atlasy chmur 2036 (start ostatniego żądania
  `last_start_ms` ≈ 2,0 s przy sieci bez dławienia, więc to czekanie na kolejne poziomy, nie transfer). Na
  `phone-lite` ostatni poziom startuje ok. 3,4 s (w `baseline-2` do 4,6 s), a sam teren `lite` ściąga się 1,9 s.
- **Pierwsza klatka.** `sky:frame` pada po 2,5–3,2 s (komputer) i 5,6–6,8 s (telefon), a sama klatka trwa 2,3–2,5 s
  i 3,3–3,4 s, czyli ok. 5× i ok. 15× typowej klatki (`med_frame_ms`). W niej są prawie wszystkie wgrania tekstur
  (15 z 17 na komputerze, 9 z 11 na telefonie: `frame1_tex_n`): `desk-full` 56,7 Mpx i ok. 1,0 s w `texImage2D`,
  `phone-lite` 34,6 Mpx i 1,8–2,0 s przy procesorze ×4; sama `far.webp` (14,5 Mpx) to ok. 0,2 s i ok. 0,9 s.
  Kompilacja: `link_n` 9 programów (5 w tej klatce), `link_ms` 150–190 ms (w klatce ok. 55–60 ms), więc na SwiftShader
  nie jest wąskim gardłem; GPU telefonu jest nieznane (krok 9 warunkowy).
- **Długie zadania.** `lt_max` ≈ `gap1_ms` (2,3–2,4 s komputer, 3,2–3,4 s telefon): pierwsza klatka Nieba to jeden blok.
- **Przełącznik chmur.** `toggle_tex_n` = 15 (komputer) i 9 (telefon), 0,8–0,9 s i 1,6–1,9 s w wywołaniach: wgrywa
  ponownie wszystkie duże tekstury, czyli błąd z diagnozy (cel kroku 1: ≤ 1). Żądań sieciowych nie ma.
- **Ponowne wejście.** `reentry_ms` 2,7–2,9 s (komputer) i 3,1–3,6 s (telefon) bez żadnego żądania: koszt wgrywania
  wraca przy każdym wejściu, bo tekstury są zwalniane przy wyjściu z Nieba.

### Krok 1: tekstury konfigurowane raz (`step1`)

Mediany z 3 przebiegów (`PERF_RUNS=3`; `kB`, `req` i `toggle_tex_n` są deterministyczne). Zmiana: `colorSpace`,
`anisotropy`, `premultiplyAlpha`, `wrapS`/`minFilter`/`generateMipmaps` i `needsUpdate` ustawia jedno `useMemo`
w miejscu wczytania tekstur (SkyScenery.jsx, Clouds.jsx), kluczowane samymi teksturami; materiały terenu i chmur
przestały zależeć od `grade`, `shadow`, `field`, `aerial`, a przełącznik chmur zmienia wartości uniformów
(korekta barwy, maska cienia, zasięg mgły) i instancje chmur.

- **Przełącznik chmur.** `toggle_tex_n` 15 → 1 (komputer) i 9 → 1 (telefon) we wszystkich przebiegach; `toggle_tex_ms`
  ok. 0,8–0,9 s → 0,05 s (komputer, jeden przebieg 0,1 s) i 1,6–1,9 s → 0,17 s (telefon). Jedno wgranie to druga maska
  cieni (`few.shadow`), wczytana, ale dotąd nieużywana; kolejne przełączenia jej nie wgrywają.
- **Reszta bez zmian.** `kB` 9328 / 3973 (kod `SkyScenery` +92 B: 7146 → 7238), `req` 22 / 16, `tex_n` 17 / 11, `tex_mpx` 56,7 / 34,6.
  `ready_ms`, `gap1_ms` i `reentry_ms` w granicach rozrzutu stanu bazowego (krok nie dotyka wejścia).
- **Wygląd.** Zrzuty płótna przed/po (poziom `full`, pauza, kamera Swobodna, chmury wł./wył./wł./wył.) w trzech
  seriach (2500 m, 2500 m z dłuższym wygaszaniem kamery, 1200 m): 12 par, 10 identycznych co do piksela (średnia różnica
  0,000 na kanał), 2 po 0,40 i 0,47 — oba to PIERWSZY zrzut po wejściu, z podpikselowym przesunięciem kamery
  (flyer o ok. 0,6 px). Raz odbiegał kod nowy, raz stary, więc to rozrzut ustalania się kamery, nie zmiana renderu
  (pary po przełączeniach chmur i powrocie są identyczne). Ujęcie Góra nie nadaje się do porównań między przebiegami:
  obrót kamery nad biegunem zmienia się od przebiegu do przebiegu także w samym kodzie starym (różnica 12).
- **scenery.spec.js.** 12 z 13 zielonych. Pada test „Wczytuję niebo…” (linia 248, drugie wejście w Niebo bez napisu):
  pada tak samo na kodzie sprzed kroku (2 z 2), a z opóźnieniem `terrain.json` 15 s zamiast 4 s przechodzi. Pierwsza
  połowa testu trwa na tej maszynie dłużej niż 4 s opóźnienia, więc Niebo jest już w cache i nie zawiesza się
  drugi raz. To czułość testu na czas, nie skutek kroku 1; poprawione w e99f482 (teren czeka na bramkę puszczaną
  przez test, nie na stałe 4 s) — po poprawce 13/13.

### Krok 2: spłaszczenie wodospadu (`step2`)

Mediany z 3 przebiegów (`PERF_RUNS=3`; `kB`, `req` i `toggle_tex_n` są deterministyczne). Zmiana: adresy masek cieni,
terenu i atlasów chmur znamy zaraz po opisach, więc wszystkie żądania Nieba ruszają w trzech chwilach zamiast pięciu.

- **Co zrobiono.** Terrain.jsx eksportuje `terrainUrl(dir, meta, level)` i `asBuffer`, Clouds.jsx `cloudUrls(dir, field,
  level)`; te same funkcje budują adresy w `useLoader` i w preloadzie, więc klucz cache `[Loader, ...adresy]` jest
  identyczny (dowód: `req` 22 / 16 bez zmian, czyli bez podwójnych pobrań). SkyScenery.jsx na poziomie modułu rusza opisy
  (`FileLoader` + `asText`, jak dotąd), `sky-env.hdr` (`RGBELoader`) i obrazy; w komponencie, tuż po opisach i przed
  `useLoader(RGBELoader)`: maski cieni, teren (`asBuffer`) i atlasy. Zakres się nie zmienił: `level` wybiera teren
  `full` / `lite` / `soft` i atlasy (przy `full` także paski `near`), a przełącznik `clouds` nie zmienia listy plików
  (`few` używa tych samych atlasów), więc nic nowego nie leci.
- **Głębokość wodospadu.** 5 poziomów → 3: kod → (opisy, hdr, obrazy) → (maski, teren, atlasy). `desk-full`, pierwszy
  przebieg, ms od kliknięcia: opisy kończą się ok. 528, hdr startuje 508 (było 1399), maski, teren i atlasy startują
  910–913 (było 2186 i 2835). `last_start_ms` 1850 → 990 (komputer) i 3251 → 1299 (telefon), czyli −0,86 s i −1,95 s.
  `ready_ms` 4639 → 3825 i 8379 → 7413, `frame_ms` 2415 → 1505 i 5446 → 4758; w obu scenariuszach każdy z trzech
  przebiegów nowych jest szybszy od każdego ze starych (komputer `ready` 3,6–4,3 s wobec 4,6–6,5 s, telefon 7,4–7,5 s
  wobec 8,3–8,5 s). Zysk to tyle, ile zniknęło z wodospadu; transfer i wgrywanie (`gap1_ms`, `tex_*`) bez zmian.
- **Kryterium „`last_start_ms` ≤ koniec field.json + 50 ms” NIE jest spełnione w tym harnessie.** Różnica
  `last_start − koniec field.json`, trzy przebiegi: `desk-full` 385 / 655 / 483 ms (przed krokiem 2254 / 1281 / 1132),
  `phone-lite` 502 / 488 / 348 ms (przed 2064 / 2074 / 2133). Przyczyna leży w pomiarze, nie w kodzie: `responseEnd` to
  koniec transferu w sieci, a JavaScript dowiaduje się o nim, dopiero gdy główny wątek ma lukę, a w trakcie wczytywania
  Nieba jest on nieprzerwanie zajęty klatkami Tunelu na SwiftShader (60–100 ms każda). Od końca `field.json` do
  `useLoader.preload` jest kilka przeskoków asynchronicznych (odpowiedź `fetch`, strumień `FileLoader`, `Promise.all` i
  wpis `suspend-react`, ponaglenie Reacta i zadanie schedulera) i każdy czeka na granicę klatki.
  Jednorazowa diagnostyka (Playwright na buildzie jak `perf:sky`, nie wchodzi do repo; czasy z jednego przebiegu):
  odpowiedź `field.json` jest w JS widoczna 112 ms po `responseEnd`, a `fetch` terenu startuje dopiero 277 ms później.
  Z wątkiem bezczynnym (`requestAnimationFrame` co 600 ms) ten sam kod daje koniec `field.json` 54 ms → ostatni start
  97 ms, czyli +43 ms (≤ 50), a kod sprzed kroku 66 → 130 ms (+64 ms: lokalny serwer nie ma RTT, więc bez obciążenia
  i opóźnienia sieci wodospad jest płytki także przed krokiem). Przy zwykłych klatkach: +1183 ms przed krokiem, +478 ms po.
  Wniosek: struktura jest spłaszczona (3 poziomy, wszystko naraz po opisach), a pozostałe ok. 0,35–0,65 s to przeskoki
  przez zajęty wątek, które na prawdziwym GPU znikają. Kryterium w tej postaci jest dla tego harnessu nieosiągalne
  (klatka 60–100 ms > 50 ms); do porównań służy `last_start_ms` (bezwzględnie) i liczba poziomów. Dalsze skracanie
  (własny loader opisów na `fetch().text()` zamiast strumienia `FileLoader`, kopnięcie preloadu z callbacku zamiast
  z renderu) oszczędziłoby przeskoki tylko tam, gdzie wątek jest zajęty; nie jest warte dodatkowego kodu, dopóki telefon
  (`?skyperf`) nie pokaże, że tak jest i tam.
- **Reszta bez zmian.** `kB` 9328 / 3973 (kod `SkyScenery` +72 B: 7238 → 7310), `req` 22 / 16, `tex_n` 17 / 11,
  `tex_mpx` 56,7 / 34,6; `toggle_tex_n` nadal 1 / 1 (krok 1 nietknięty). `gap1_ms`, `med_frame_ms` i `reentry_ms`
  w granicach rozrzutu (krok nie dotyka wgrywania ani ponownego wejścia).
- **Wygląd.** Zrzuty płótna przed/po (poziom `full`, pauza, kamera Swobodna, chmury wł./wył./wł./wył., wysokości 2500
  i 1200 m): 8 par, 7 identycznych co do piksela, 1 z średnią różnicą 0,40 na kanał (PIERWSZY zrzut po wejściu na
  2500 m, podpikselowe ustalanie kamery, jak w kroku 1). `meanDiff` < 3.
- **Testy.** `npx eslint src e2e tools` czysto, `npm run test:front` 252/252, `scenery.spec.js` 13/13 (w tym „Wczytuję
  niebo…”, który bramkuje `terrain.json`: preload opisów na poziomie modułu nie zmienia jego przebiegu).

### Krok 3: teren jako gzip (`step3`)

Mediany z 3 przebiegów (`PERF_RUNS=3`; `kB`, `req` i `toggle_tex_n` są deterministyczne). Zmiana: `public/sky/podhale/terrain-{full,lite,soft}.bin.gz`
(`gzip -9 -n`, także w `prep_terrain.py` przez `write_atomic`, `gzip.compress(raw, 9, mtime=0)`); `.bin` zostają jako zapas.
W `sky/terrain.js` `gunzipIfNeeded(buffer)` rozpakowuje przez `DecompressionStream('gzip')`, gdy bufor zaczyna się od `1f 8b`,
inaczej zwraca bufor bez zmian. W `Terrain.jsx` klasa `TerrainLoader extends THREE.FileLoader` (osobna instancja w R3F) rozpakowuje
przed `onLoad`; `terrainUrl` dodaje `.gz`, gdy istnieje `DecompressionStream` (Safari < 16.4 bierze `.bin`). `useLoader` w
Terrain.jsx i preload w SkyScenery.jsx używają tego samego konstruktora i adresów. `asBuffer` usunięty (nieużywany).
`ci.yml`: rsync `dist/` ma `--skip-compress=glb/gz/webp` (flaga zastępuje listę domyślną, więc gz i webp wymienione jawnie).

- **Pliki (rozmiar na dysku).** `full` 3,42 → gz 1,35 MB; `lite` 1,08 → 0,43 MB; `soft` 0,32 → 0,13 MB. Po `npm run build`
  `dist/sky/podhale/` ma wszystkie trzy `.bin.gz` obok `.bin` i `terrain.json`.
- **Bajty (`kB`).** desk-full 9328 → 7254 kB (−2074 kB, próg ≥ 2000); phone-lite 3973 → 3321 kB (−652 kB, próg ≥ 600).
  `req` 22 / 16 bez zmian (brak podwójnego pobrania); `toggle_tex_n` 1 / 1.
- **Czasy (szumne, tylko kierunek).** desk-full: `ready` 3825 → 3509 ms, `frame` 1505 → 1417 ms, `last_start` 990 → 893 ms.
  phone-lite: `ready` 7413 → 7280 ms, `frame` 4758 → 4172 ms, `last_start` 1299 → 1441 ms (wzrost mieści się w rozrzucie),
  `link_ms` 144 → 353 ms (nie wiąże się z tym krokiem: tekstury i programy są te same; to szum obciążenia, nie zmiana kodu).
  Zysk czasowy jest w granicach szumu, bo harness działa na lokalnym serwerze (bez RTT i przepustowości, która by kosztowała).
  Koszt rozpakowania nie został osobno zmierzony. Efekt na prawdziwej sieci mobilnej nieoceniany (jak w „Czego nie sprawdzimy”).
- **Wygląd (geometria).** Zrzuty płótna przed/po (HEAD vs. zmiana, poziom `full`, pauza, kamera Swobodna, chmury wł./wył./wł./wył.,
  wysokości 2500 i 1200 m): 8 par, 7 identycznych co do piksela (meanRGB 0,000), 1 z meanRGB 0,40 (PIERWSZY zrzut po wejściu na
  2500 m, podpikselowe ustalanie kamery, jak w krokach 1–2). `meanDiff` < 3.
- **Testy.** `npx eslint src e2e tools` czysto; `npm run test:front` 254/254 (+2: gz z dysku = surowy `.bin` i ten sam `parseTerrain`;
  bufor bez nagłówka gzip wraca bez zmian); `scenery.spec.js` 13/13. `vite build` kończy się bez błędów.

### Krok 4: wgranie przed przełączeniem (`step4`)

Mediany z 3 przebiegów (`PERF_RUNS=3`; `kB`, `req`, `tex_n` i `toggle_tex_n` są deterministyczne). Zmiana: wszystkie
wgrania tekstur na GPU i PMREM dzieją się przed przełączeniem na Niebo, w kawałkach, gdy na scenie stoi jeszcze Tunel
(fallback `Scenery.jsx`) i pali się „Wczytuję niebo…”.

- **Co zrobiono.** `suspend-react` 0.1.3 jako jawny wpis w `package.json` (był już w `node_modules` jako zależność R3F;
  lockfile: tylko wpis w `packages[""]`). W SkyScenery.jsx po loaderach `suspend(warm, ['sky-warm', level])`: `warm` robi
  `gl.initTexture` po jednej teksturze (teren near/mid/far, panorama, obie maski cieni, atlasy chmur i paski `near`) i
  `await` na następną klatkę (`requestAnimationFrame`), potem PMREM z hdr i zwraca `env`. Efekt komponentu tylko podpina
  `scene.environment = env`; przy sprzątaniu odpina, zwalnia `env` i czyści wpis (`clear`), żeby ponowne wejście policzyło
  od nowa (tekstury są zwalniane przy wyjściu z Nieba). Klucz bez `clouds`: przełącznik chmur nie zawiesza ponownie (Tunel
  i napis nie wracają, `suspend` trafia w cache).
- **Kolejność.** `gl.initTexture` musi być PO konfiguracji tekstury (`colorSpace`, `anisotropy`, `minFilter`,
  `premultiplyAlpha`), bo zmiana pola po wgraniu wymagałaby `needsUpdate` i wgrania od nowa. Konfiguracja stoi więc w jednym
  `useMemo` w SkyScenery.jsx PRZED `suspend` (po wznowieniu przelicza się, ale ustawia te same wartości), a `needsUpdate` z
  niego zniknął (TextureLoader już podbił wersję). Atlasy chmur konfiguruje teraz SkyScenery (`premultiplyAlpha`), nie
  Clouds.jsx; wczytuje je tym samym `useLoader(TextureLoader, cloudUrls(...))`, więc trafia w cache i `req` nie rośnie.
- **Porzucenie (kliknięcie Nieba i od razu powrót na Tunel w trakcie `warm`).** Zawieszony komponent się nie zamontował,
  więc jego sprzątanie (dispose tekstur, `env`) nie zadziała, a `warm` jest asynchroniczny i wgrałby ~300 MB bez właściciela.
  Rozwiązanie: `Scenery.jsx` trzyma `useRef` na funkcję zwalniającą i przekazuje SkyScenery setter (`holdRelease`);
  `warm` zostawia tam funkcję, która oznacza przerwanie, robi `dispose` wszystkich tekstur i `env` oraz `clear` wpisu, a
  pętla wgrywania sprawdza znacznik po każdej klatce i kończy. Woła ją `useLayoutEffect` w `Scenery` przy zmianie `kind`
  (wyjście z Nieba) i przy odmontowaniu sceny. Komponent po zamontowaniu zeruje ją (`holdRelease(null)`) i sprząta sam.
  Obejmuje też okno po końcu `warm`, a przed zamontowaniem (wtedy zwalnia wszystko od razu; z konstrukcji, osobno nie
  testowane: okno trwa jedną klatkę). Sprawdzone ręcznie (dev,
  poza repo, licznik `createTexture`/`deleteTexture` WebGL, komputer, poziom `full`): kliknięcie Niebo, powrót na „Bez
  hali” przy ~6 nowych teksturach na GPU → po powrocie liczba tekstur wraca do poziomu Tunelu (15 przy 13 przed Niebem,
  tyle samo co na kodzie sprzed kroku), wgrywanie staje, a ponowne wejście wczytuje Niebo do końca.
- **Zwolnienie `env` z opóźnieniem.** `env` jest teraz z cache, nie liczony w efekcie. StrictMode (dev, a na nim chodzą
  e2e) odpina i podpina efekt od razu; zwolniony `env` wróciłby czarnym odbiciem. Dlatego `env.dispose()` i `clear` idą
  w `setTimeout` i pomijane, gdy `scene.environment` znów jest tym `env` (prawdziwe wyjście z Nieba go nie podpina).
- **Cel (`frame1_tex_n`) osiągnięty.** W klatce z `sky:frame` wgrań tekstur jest 0 (wszystkie 6 przebiegów obu scenariuszy;
  przed krokiem 15 z 17 i 9 z 11), `frame1_tex_ms` 0, w klatce zostaje 5 `linkProgram` (45–76 ms). `toggle_tex_n` 1 → 0
  (druga maska cieni jest teraz wgrywana z resztą), `kB` 7254 / 3322 (+1 kB: kod `SkyScenery`), `req` 22 / 16. Najdłuższe
  zadanie `lt_max` 2106 → 910 ms (komputer) i 3159 → 1414 ms (telefon), `gap1_ms` 2117 → 617 i 3217 → 483.
- **Kryterium `gap1` ≤ 1,5 × `med_frame` NIE jest spełnione.** 617 ms wobec 350 (×1,76; próg 525) na komputerze i 483 wobec
  200 (×2,4; próg 300) na telefonie. Z czego składa się reszta (profil CDP jednego przebiegu na wariancie z `setTimeout`, komputer,
  pierwsza klatka 568 ms; skład klatki nie zależy od sposobu oddawania wątku): ok. 15 ms to JavaScript (React, R3F, przygotowanie bufora), 77 ms to `getProgramInfoLog` (`link_ms` w klatce:
  5 programów, 70 ms komputer, 48 ms telefon; tu mieści się też zaległe polecenie GPU), a ok. 450 ms to kod natywny poza JS
  (kodowanie poleceń rysowania i czekanie na proces GPU, w stanie ustalonym ok. 350 ms) — czyli klatka = zwykła klatka +
  ok. 70 ms linkowania + ok. 100–150 ms natywnego kosztu pierwszych rysowań nowych programów (na SwiftShader JIT shaderów
  przy pierwszym `draw`). To jest dokładnie to, czym zajmuje się krok 9 (`gl.compileAsync`), a ten pomiar nie rozstrzyga,
  czy na prawdziwym GPU dalej jest > 100 ms (`?skyperf` na telefonie). Nie naciągałem progu: decyzja o kroku 9 jest
  właściciela.
- **Co się pogorszyło (w harnessie).** `ready_ms` 3509 → 5543 ms (komputer) i 7280 → 8790 ms (telefon), `reentry_ms` 2384 →
  4665 i 3111 → 4905: wgrywanie 18 tekstur po jednej na klatkę, a klatka Tunelu na SwiftShader to 60–100+ ms (pełne
  `gap1` i `lt_max` w JSON-ie). Na prawdziwym GPU klatka to ok. 16 ms, więc koszt rozdzielenia to rzędu 0,3 s; tego tu nie
  zmierzę. Sam koszt wgrywania się nie zmienił: `tex_ms` 803 → 866 (komputer) i 1722 → 1837 (telefon); dekodowanie WebP jest
  nadal synchroniczne w `texImage2D` (to krok 5: ImageBitmap). Dwie dodatkowe rzeczy: `tex_n` 17 → 18 i `tex_mpx` 56,7 → 60,9
  (telefon 34,6 → 38,8) to druga maska cieni wgrywana od razu (+4,2 Mpx, ok. 22 MB pamięci GPU przy starcie, także na
  telefonie; dotąd lądowała na GPU dopiero po pierwszym kliknięciu „Chmury”). Gdy 22 MB na telefonie jest za dużo, wystarczy
  nie dodawać `shadowMaps[1]` do `warm`, kosztem jednego wgrania (50–170 ms) przy pierwszym przełączeniu chmur.
- **Wariant oddawania wątku (zmierzone trzy, 3 przebiegi, desk-full / phone-lite).** `setTimeout(0)` po każdym wgraniu:
  `ready` 7471 / 9645, `gap1` 683 / 700, `lt_max` 743 / 804, `reentry` 5816 / 5392. `requestAnimationFrame` potem
  `setTimeout`: 7402 / 9143, 650 / 533, 824 / 779, 5345 / 5240. Sam `requestAnimationFrame` (wybrany): 5543 / 8790, 617 /
  483, 910 / 1414, 4665 / 4905. Wariant z rAF jest o ok. 2 s szybszy na komputerze i ma wyższy `lt_max` (prawdopodobnie wgranie
  i klatka Tunelu lądują w jednym zadaniu; przyczyny nie badałem; na GPU klatka Tunelu to kilka ms, więc różnica `lt_max`
  powinna zniknąć, ale tego tu nie sprawdzę). Różnice
  mieszczą się częściowo w rozrzucie harnessu (±15–50 %), ale `ready` i `reentry` były we wszystkich trzech przebiegach
  wyraźnie niższe dla rAF.
- **Wygląd.** Zrzuty płótna przed/po (HEAD vs. zmiana, poziom `full`, pauza, kamera Swobodna, chmury wł./wył./wł./wył.,
  2500 i 1200 m): 8 par, 6 identycznych co do piksela (meanRGB 0,000, w tym wszystkie zrzuty po przełączeniach chmur), 2
  pierwsze zrzuty po wejściu z meanRGB 0,47 (1200 m) i 0,40 (2500 m), max 114 w 0,5–0,7 % pikseli: różnica to kontur
  flyera i rozsiane krawędzie chmur (podpikselowe ustalanie kamery, jak w krokach 1–3; wnętrze flyera, wizjera i kombinezonu
  identyczne — odbicia środowiska nie są czarne, średnia jasność wycinka z flyerem 128,7 vs 128,7 i 146,0 vs 146,0).
  `meanDiff` < 3.
- **Testy.** `npx eslint src e2e tools` czysto; `npm run test:front` 254/254; `scenery.spec.js` 13/13 (w tym „Wczytuję
  niebo…”, eksport MP4 w Niebie, ponowne wejście, „Niebo nie wczytało się”).
- **Znane ograniczenia.** (1) W dev (StrictMode) odpięcie efektu zwalnia tekstury, więc pierwsza klatka wgrywa je
  jeszcze raz — na produkcji (bez StrictMode) nie; pomiary `perf:sky` idą na buildzie produkcyjnym. (2) W karcie w tle
  `requestAnimationFrame` stoi, więc rozgrzewka czeka na powrót do karty. (3) Do przełączenia Tunel→Niebo klatki Tunelu
  konkurują z wgrywaniem o ten sam wątek i proces GPU (w harnessie wydłuża to całość, patrz wyżej).

**Krok 4b: tylko aktywna maska cieni (`step4b`).** `warm` wgrywał obie maski (wykonawca: „obie od razu”), a plan mówił
„aktywna maska”. Druga to ok. 4,2 Mpx, ~22 MB GPU na starcie także na telefonie, gdzie pamięć jest ciaśniejsza
(`lite` ≈ 180 MB, patrz „Diagnoza”), a zysk to jedno wgranie 50–170 ms przy pierwszym kliknięciu „Chmury”. Teraz
`warm` dostaje `shadowMaps[clouds ? 0 : 1]`; obie maski są dalej POBRANE od razu (przełącznik nie czeka na sieć).
Pomiar (`PERF_RUNS=3`, `PERF_LABEL=step4b`): `tex_n` 18 → 17 i 12 → 11, `toggle_tex_n` 0 → 1 (jak w kroku 1; to wgranie
drugiej maski), `kB`/`req` bez zmian. Czasy w tym biegu (`ready_ms` 8160 / 10298, `reentry_ms` 5240 / 5431) są wyższe
niż w `step4`, ale rozrzut harnessu jest rzędu ±50% (to samo kod, jedna tekstura mniej), więc nie traktować jako
regresji; deterministyczne liczby (`tex_n`, `kB`, `req`) są zgodne z oczekiwaniem.

### Krok 5: ImageBitmap (`step5`)

Mediany z 3 przebiegów (`PERF_RUNS=3`; `kB`, `req`, `tex_n` i `toggle_tex_n` są deterministyczne). Wiersz „przed” to `step4b`
(dopisany do tabeli z JSON-a) i dla czasów `step4`. Zmiana: tekstury terenu i atlasy chmur dekoduje `createImageBitmap` poza wątkiem
głównym, więc `texImage2D` dostaje gotową bitmapę zamiast `<img>` do zdekodowania na wątku głównym.

- **Co zrobiono.** Nowy `src/scene/sky/bitmaps.js`: `supportsBitmaps(userAgent, hasCreateImageBitmap)` (czysta, warunek jak w
  `GLTFLoader`: brak `createImageBitmap`, Safari < 17, Firefox < 98 dają zapas; Chrome/Firefox na iOS liczą się wersją systemu, napis
  Safari-podobny bez wersji też dostaje zapas), fabryka `bitmapLoader(options)` (podklasa `ImageBitmapLoader` z opcjami w
  konstruktorze, bo `options` są czytane po `fetch`; każde wywołanie to osobna klasa, czyli osobna instancja w R3F) i dwa
  konstruktory wybrane raz na sesję: `GroundTextureLoader` (`imageOrientation: 'flipY'`, `premultiplyAlpha: 'none'`; zapas
  `TextureLoader`) i `CloudTextureLoader` (`premultiplyAlpha: 'premultiply'`; zapas `PremultipliedTextureLoader`, czyli
  `TextureLoader`, który w `onLoad` ustawia `premultiplyAlpha = true`). Loader bitmapowy oddaje `THREE.Texture` z `flipY = false`,
  `premultiplyAlpha = false`, `needsUpdate = true` (orientacja i alfa są już w bitmapie; WebGL ignoruje obie flagi przy bitmapie).
  SkyScenery.jsx: `IMAGES` rozdzielone na `PANORAMA` (zostaje na `TextureLoader`: `horizonStrip` czyta z niej `drawImage`) i `GROUND`
  (near / mid / far); preload modułowy, `useLoader`, `warm` i `Terrain` (`textures={ground}`, `[near, mid, far]`) biorą te same
  konstruktory i adresy, więc klucz cache `useLoader` jest wspólny (dowód: `req` 22 / 16 bez zmian). `premultiplyAlpha = true`
  atlasów zniknęło z memo konfiguracji SkyScenery.jsx: ustawia je loader, w obu ścieżkach, więc ścieżki nie mogą się rozjechać.
  Maski cieni zostają na `TextureLoader`.
- **Cel (`tex_ms`) osiągnięty.** `desk-full` 866 → 259 ms (−70,1 % wobec `step4`; wobec `step4b` 1093 → 259, −76 %), `phone-lite`
  1837 → 524 ms (−71,5 %; wobec `step4b` 2084 → 524, −75 %). Przebiegi `desk-full` 311 / 212 / 259, `phone-lite` 506 / 892 / 524
  (892 to najwolniejszy przebieg serii, `ready` 14,7 s: obciążenie maszyny). Sama `far.webp` (14,5 Mpx): 181–203 → 47–105 ms
  (komputer), 708–796 → 130–285 ms (telefon). Wgranie nie spada do zera: zostaje kopiowanie pikseli bitmapy do bufora poleceń.
  Najdłuższa Long Animation Frame (`loaf_max` w JSON-ie): 202 → 126 ms (komputer), 717 → 270 ms (telefon); suma `loaf_sum`
  952 → 620 i 2309 → 1519 ms. To jest właściwy zysk kroku: krótsze klatki podczas rozgrzewki, czyli mniej szarpania Tunelu pod
  napisem „Wczytuję niebo…”.
- **Bez zmian (jak miało być).** `kB` 7255 / 3322 (+1 kB: kod w chunku Nieba), `req` 22 / 16, `tex_n` 17 / 11, `tex_mpx` 56,7 / 34,6,
  `toggle_tex_n` 1 / 1, `frame1_tex_n` 0 we wszystkich 6 przebiegach (`frame1_tex_ms` 0, w klatce 5 `linkProgram`, 47–106 ms).
- **Co się NIE poprawiło (w harnessie).** `ready_ms` 5543 → 7234 (komputer) i 8790 → 9032 (telefon) wobec `step4`, ale 8160 → 7234 i
  10298 → 9032 wobec `step4b`: w granicach rozrzutu i bez znaku. Ta seria szła na wolniejszej maszynie (`med_frame_ms` 350 → 475 i
  200 → 233; `step4b` 400 / 217), więc porównywalne jest `ready_ms` / `med_frame_ms`: komputer 15,8 (`step4`), 20,4 (`step4b`), 15,2
  (`step5`); telefon 44,0, 47,5, 38,7. Czyli nic się nie pogorszyło ani nie poprawiło ponad szum: `ready` to głównie 17 (11) klatek
  `warm` po jednej teksturze, a dekodowanie WebP było ułamkiem klatki. `lt_max` 910 → 1102 (komputer) i 1414 → 1033 (telefon),
  `gap1_ms` 617 → 650 i 483 → 600, `reentry_ms` 4665 → 4565 i 4905 → 4709: bez zmian ponad rozrzut (te klatki to Tunel na SwiftShader
  i linkowanie programów, nie dekodowanie). Na prawdziwym GPU `texSubImage2D(ImageBitmap)` może kosztować inaczej niż tu (kopia
  w procesie GPU); tego nie sprawdzę bez telefonu (`?skyperf`).
- **PAMIĘĆ: koszt kroku, decyzja właściciela.** Zmierzone (sonda jednorazowa poza repo: RSS drzewa procesów przeglądarki, `desk-full`,
  3 przebiegi, 10 s po `sky:ready`): proces renderera +39 MB na kodzie sprzed kroku wobec +222 MB po kroku, proces GPU +301 MB w obu,
  razem +349 → +533 MB (+184 MB, +53 %; przebiegi 347–354 vs 530–533; sam renderer +183 MB). To bitmapy: `ImageBitmap` trzyma zdekodowane RGBA8 (bez
  mipmap) tekstur terenu i atlasów, ok. 50 Mpx × 4 B ≈ 200 MB, do GC albo `close()`, a `useLoader` trzyma tekstury w cache całą sesję
  (po wyjściu z Nieba też; po wyjściu nie mierzyłem). `<img>` trzymał piksele w cache dekodera, który przeglądarka zwalnia sama.
  Telefon `lite`: ok. 28 Mpx ≈ 110 MB (policzone, nie zmierzone). Krok 8 planu (`texture.onUpdate = () => bitmap.close()` i
  `useLoader.clear` przy wyjściu) jest warunkowy i NIE został wdrożony; ta liczba jest argumentem za nim, jeśli telefon pokaże
  przeładowanie karty lub utratę kontekstu, a ponowne wejście po `close()` wymaga wtedy ponownego `fetch` (cache `useLoader`
  trzeba wyczyścić, nie wolno wgrywać zamkniętej bitmapy).
- **Wygląd.** Zrzuty płótna HEAD vs zmiana (poziom `full`, kamera Swobodna, chmury wł./wył./wł./wył., 2500 i 1200 m, jak w krokach
  1–4): 8 par, średnia różnica 0,002–0,015 na kanał, maksimum 2 z 255 (nie 0,000 jak w krokach 1–4: premultiplikacja robi się w
  dekoderze, a nie przy wgraniu, i zaokrągla inaczej o ±1–2 na pojedynczych pikselach; mean 0,002 przy chmurach wyłączonych też jest
  niezerowe, bo `few` używa tych samych atlasów). `meanDiff` < 3. Brak obwódek: wycinek 170 × 100 px z chmurą (2500 m), powiększony 6×,
  obok siebie przed/po: średnia różnica 0,083, maksimum 2, jasność wycinka 168,22 vs 168,14, 1. percentyl 115,1 vs 115,1, 99.
  percentyl 202,8 vs 202,8; wycinek z flyerem i chmurą (1200 m): różnica 0,010, jasność 140,01 vs 140,00. Teren nie jest odwrócony
  (te same drogi, wieś i pasy lasu w ujęciu z boku i z góry). Ujęcie Góra, jak w kroku 1, nie nadaje się do porównań między
  przebiegami (obrót kamery nad biegunem): 1200 m 0,80 / 0,84, 2500 m 3,9 / 4,3 (15–18 % pikseli > 8), ale ta sama para
  HEAD ↔ ścieżka zapasowa (kod renderu identyczny) daje tam 11,7 / 12,5, a średnia jasność zrzutów jest równa (88,34 vs 88,36 i
  83,31 vs 83,34 na 2500 m).
- **Zapas (`TextureLoader`).** Sprawdzony w przeglądarce: kontekst z UA Safari 16 na tej samej kompilacji (zrzuty 2500 m, 4 pary):
  zrzut sceny jest identyczny co do piksela z HEAD (maksimum 0; różni się tylko plakietka „Dane terenu” w rogu, bo UA zmienia krój
  pisma) i różni się od ścieżki bitmapowej o te same ≤ 2, czyli ścieżka zapasowa jest faktycznie wybierana i daje stary obraz,
  z atlasami (`premultiplyAlpha` z `PremultipliedTextureLoader`) włącznie.
- **Testy.** `npx eslint src e2e tools` czysto; `npm run test:front` 255/255 (+1: `supportsBitmaps` dla Chrome, Androida, Safari
  16/17, Firefoksa 97/98, Chrome na iOS 16/17, napisu bez wersji i braku `createImageBitmap`); `scenery.spec.js` 13/13 (w tym „Góra
  w Niebie…”, „Chmury w Niebie…”, „Wczytuję niebo…”, eksport MP4 w Niebie, „Niebo nie wczytało się”).
- **Niesprawdzone.** Safari ≥ 17 i Firefox ≥ 98 w prawdziwej przeglądarce (tu tylko Chromium; zapas jest sprawdzony UA, nie silnikiem):
  `imageOrientation: 'flipY'` i `premultiplyAlpha: 'premultiply'` do obejrzenia na iPhonie (`?skyperf`: teren do góry nogami,
  obwódki chmur). Wpływ na GPU telefonu (patrz wyżej).
