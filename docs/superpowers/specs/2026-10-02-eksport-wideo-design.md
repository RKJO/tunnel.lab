# Eksport wideo: render przebiegu do pliku MP4 (surowiec dla social)

**Data:** 2026-10-02 · **Status:** do przeglądu właściciela (spec pisany bez niego — decyzje niżej są
domyślne) · **Ścieżka:** architektoniczna (spec → plan → implementacja) · **Gałąź:**
`claude/eksport-wideo-spec`

`docs/plan.md`, część 1, punkt 4: „Eksport wideo — render przebiegu do pliku; surowiec dla social”.
Część 3 planu (Instagram / TikTok / Facebook) robi montaż z voiceoverem i muzyką POZA aplikacją —
tunnel.lab ma dać czysty, równy materiał wideo, a nie gotowy post.

- Plan: `docs/superpowers/plans/2026-10-02-eksport-wideo.md`.
- Bez makiety: okno eksportu jest małe i nie zmienia układu studia. Przegląd UI po fakcie.

## Cel

Instruktor ustawia w studiu Tor, Figurę albo Sekwencję i kamerę, klika „Eksport wideo”, wybiera
pion 9:16 albo poziom 16:9 i dostaje plik MP4 z całym przebiegiem: równe 30 klatek na sekundę
niezależnie od mocy komputera, bez uchwytów edytora w kadrze, gotowy do wrzucenia do montażu.

## Co mówi kod (rozeznanie 2026-10-02)

Fakty, na których stoją decyzje. Wersje z `package-lock.json`: three 0.175, @react-three/fiber
8.18.0, drei 9.122.0, Playwright 1.63.

1. **Czas playera to ref, nie stan.** `useClipPlayer` trzyma `time` w refie, `seek(t)` ustawia go
   wprost. Zegar chodzi w `Scene.jsx` (`useFrame`): przy `playing` dokłada `delta * speed`, na
   końcu bez pętli zatrzymuje player. Granice liczy `clockBounds(flyers)` (`clock.js`) z flyerów,
   które gra scena — w Sekwencji to Tory wypieczone przez `bakeSequence`, w Figurze tory z `dt`.
   Eksport nie potrzebuje więc wiedzieć, czy gra Tor, Figura czy Sekwencja: bierze
   `clockBounds(sceneFlyers)` z `App.jsx`.
2. **Scenę da się krokować ręcznie.** R3F 8.18 przy `frameloop: 'never'` liczy w `advance(ts)`
   deltę jako `ts − clock.elapsedTime` (`render$1` w `events-*.esm.js`), po czym woła wszystkie
   `useFrame` i renderuje. Stały krok `ts = n / 30` daje stałą deltę 1/30 s niezależnie od tego, ile
   trwa klatka na danym sprzęcie.
3. **`frameloop` musi być propem `<Canvas>`.** `Canvas` przy każdym renderze woła `configure`, a ta
   robi `if (state.frameloop !== frameloop) state.setFrameloop(frameloop)`. Imperatywne
   `setFrameloop('never')` zostałoby cofnięte przy najbliższym re-renderze `Studio`. Powrót na
   `'always'` sam wznawia pętlę rAF (każda zmiana stanu R3F woła `invalidate` —
   `rootState.subscribe(state => invalidate(state))`).
4. **Co zależy od czasu w scenie:**
   - `Flyer.jsx`: drgania liczą się z `player.time`, gdy jest tor (deterministyczne). Bezwładność
     (`inertiaStep`) działa TYLKO przy `playFlags.current.playing`, z `delta` klatki.
   - `CameraRig.jsx`: dojazd do ujęcia `1 − 0.001^delta` i śledzenie flyera — z `delta`, więc przy
     stałym kroku deterministyczne, ale potrzebują chwili, żeby dojechać.
   - drei `OrbitControls` z tłumieniem — tłumienie liczone na klatkę.
   - Nic w scenie nie czyta `Date.now()` ani `performance.now()`.
5. **Zawartość kadru.** Narzędzia edycji to `PoseHandles` (Punkty), uchwyty i etykiety waypointów
   w `FlightPath` (`handles`), `StepRotateRing` (pierścień kroku Sekwencji). Etykiety waypointów to
   drei `<Html>` — DOM nad płótnem, więc w filmie i tak by ich nie było. `FlightPath` z
   `handles={false}` rysuje samą linię (tak jak widok Sekwencji).
6. **Płótno.** `<Canvas dpr={[1, 2]} gl={{ antialias: true }}>`, bez `preserveDrawingBuffer`.
   Bufor WebGL jest ważny do końca bieżącego zadania przeglądarki — klatkę trzeba złapać zaraz po
   `advance`, bez `await` pomiędzy.
7. **Aplikacja działa pod `React.StrictMode`** (`main.jsx`) — efekty na montażu odpalają się dwa
   razy; uruchamianie renderu musi to znieść.
8. **Telefon** to w kodzie `max-width: 720px` (`App.isPhone`, CSS, helpers e2e).
9. **e2e** chodzi na Chromium Playwrighta z programowym WebGL (swiftshader), `workers: 1`, limit
   120 s na test. Czy ta przeglądarka koduje H.264 przez WebCodecs — nie wiadomo z góry (patrz
   „Testy”).

## Decyzje domyślne (do potwierdzenia przez właściciela)

1. **Render deterministyczny klatka po klatce, nie nagrywanie w czasie rzeczywistym.** Na czas
   renderu `<Canvas frameloop="never">`, a eksport sam przestawia czas playera (`seek`) i woła
   `advance` stałym krokiem 1/30 s. *Dlaczego:* `MediaRecorder` + `canvas.captureStream()` nagrywa
   w tempie zegara ściennego — na słabszym sprzęcie gubi klatki, film szarpie, render trwa tyle co
   przebieg i staje, gdy karta przeglądarki zejdzie w tło. Tu film ma równe klatki na każdym
   komputerze, a render trwa tyle, ile trzeba (szybciej albo wolniej niż czas rzeczywisty).
2. **Kodowanie: WebCodecs (H.264) + nowa zależność `mediabunny` jako muxer MP4, ładowana leniwie.**
   *Dlaczego:* przeglądarka koduje H.264 sama (`VideoEncoder`), ale pliku MP4 nie składa — muxer to
   osobna praca. Warianty:
   - własny muxer: pudełka ISO-BMFF `ftyp/moov/trak/mdia/minf/stbl` (`stsd`+`avcC`, `stts`, `stss`,
     `stsc`, `stsz`, `stco`), `mdat`, przesunięcie offsetów przy „fast start” — 200–300 linii
     formatu binarnego do utrzymania i testowania; to nie są „kilka linii” z reguły projektu;
   - `mp4-muxer` (MIT) — oficjalnie zdeprecjonowany na rzecz Mediabunny (README autora);
   - `@ffmpeg/ffmpeg` (WASM) — dziesiątki MB, nieproporcjonalne;
   - **`mediabunny` 1.61.0** (npm, stan 2026-10-02): MPL-2.0, bez zależności runtime (w
     `dependencies` tylko `@types/dom-webcodecs` i `@types/dom-mediacapture-transform`),
     tree-shakable. Cały pakiet to 173 kB gzip (bundlephobia); to, co importujemy (`Output`,
     `Mp4OutputFormat`, `BufferTarget`, `CanvasSource`, `Quality`, `canEncodeVideo`), zmierzone
     esbuildem: 195 kB min / **49 kB gzip**. Ładowany przez `import('mediabunny')` dopiero przy
     renderze — osobny chunk Vite, start aplikacji bez zmian. API sprawdzone w Node na 1.61.0
     (eksporty, `new Quality('high')`, `Mp4OutputFormat({ fastStart: 'in-memory' })`).
     MPL-2.0 to słaby copyleft na poziomie pliku: użycie w zamkniętym kodzie wolne, publikować
     trzeba tylko własne zmiany w plikach biblioteki (nie robimy ich).
   `CanvasSource.add(ts, dur)` robi `new VideoFrame(canvas)` synchronicznie, zanim cokolwiek
   odda sterowanie (sprawdzone w `src/media-source.ts` i `src/sample.ts` Mediabunny) — to spełnia
   warunek z faktu 6 bez `preserveDrawingBuffer`.
3. **Plik: MP4, H.264, 30 kl./s, bez dźwięku, klatka kluczowa co 1 s, jakość `Quality('high')`.**
   *Dlaczego:* MP4/H.264 to format, który przyjmują Instagram, TikTok, Facebook i każdy program do
   montażu; 30 kl./s to norma Reels/TikTok, a połowa pracy i rozmiaru względem 60. Dźwięk dokłada
   montaż (voiceover, muzyka — plan, część 3). Klatka kluczowa co sekundę ułatwia przewijanie
   w montażu kosztem kilku procent rozmiaru. Brak H.264 w przeglądarce → jasny komunikat
   („eksport działa w Chrome i Edge na desktopie”), bez zapasowego WebM — przyjęty plik, który nie
   wchodzi do montażu, byłby gorszy niż uczciwa odmowa.
4. **Dwa formaty: Pion 9:16 (1080×1920, domyślny) i Poziom 16:9 (1920×1080).** *Dlaczego:* pion to
   Reels/TikTok — główny kanał; poziom to Facebook/YouTube/prezentacja. Oba wymiary parzyste
   i w poziomie 4.0 H.264. 4:5 (1080×1350, feed Instagrama) i 1:1 to jedna linia w tabeli
   `FORMATS` — dołożyć, gdy właściciel poprosi.
5. **Co się eksportuje: to, co gra scena, od początku do końca, jedno przejście.** Tor, Figura (z
   `dt` flyerów) albo Sekwencja — od `clockBounds(sceneFlyers).start` do końca, pętla ignorowana,
   ostatnia klatka to dokładnie koniec przebiegu. **Tempo z playera obowiązuje** (0,5× → film
   dwa razy dłuższy, zwolnione tempo do instruktażu). *Dlaczego:* „to, co widzę, to dostanę”;
   przycinanie fragmentu robi montaż.
6. **Kamera: bieżąca — ujęcie, orbita myszą, „Śledź”.** Ta sama kamera sceny, ten sam pionowy kąt
   widzenia; zmienia się tylko proporcja kadru. *Dlaczego:* ujęcia (w tym sędziowskie) już są
   i niosą znaczenie; osobna kamera „do filmu” to temat scenariuszy wideo (część 3, punkt 1).
   Skutek uboczny: w pionie kadr jest wąski i flyer przy ścianie może z niego wyjść — rozwiązuje
   to decyzja 8 (podgląd) i „Śledź”.
7. **Czysty kadr.** Zawsze bez narzędzi edycji: Punkty, uchwyty i etykiety waypointów, pierścień
   kroku. Szyba i Linie (Sideline/Centreline/Ringi) — tak, jak są włączone w scenie (Warstwy).
   Linia toru — osobny przełącznik „Linia toru” w oknie eksportu, **domyślnie wyłączony**, a
   włączony rysuje samą linię, bez kropek. *Dlaczego:* uchwyty to narzędzie, nie treść; linie
   sędziowskie są treścią (Dynamic); linia toru bywa treścią (instruktaż „jak leci tor”), ale w
   widoku Sekwencji scena pokazuje ją na stałe, więc jej obecność w filmie musi być osobnym wyborem.
8. **Podgląd kadru na żywo.** Dopóki okno eksportu jest otwarte, płótno ma rozdzielczość filmu
   (CSS `object-fit: contain`), więc scena pokazuje dokładnie przyszły kadr — z czystym kadrem
   z decyzji 7. Okno w ustawieniach jest nie-modalne: można kręcić kamerą, zmieniać ujęcie,
   „Śledź”, Warstwy i odtwarzać. *Dlaczego:* bez podglądu pion byłby renderem na ślepo.
9. **Rozgrzewka 1 s przed pierwszą klatką.** 30 kroków na czasie startu, nienagrywanych. *Dlaczego:*
   kamera dojeżdża do ujęcia (`0.001^1` reszty drogi), bezwładność siada, śledzenie łapie flyera.
10. **Bezwładność w filmie jak przy odtwarzaniu.** Flaga `player.exporting` (ref) włącza
    `inertiaStep` w `Flyer.jsx` także na czas renderu. *Dlaczego:* bez niej film różniłby się od
    tego, co instruktor widzi po „Odtwórz”, gdy suwak bezwładności jest > 0.
11. **UI minimalne, desktop.** Przycisk „Eksport wideo” na końcu listwy Kamera (widoczna zawsze,
    także przy zwiniętym pasku); nieaktywny, gdy nic się nie rusza. Okno w prawym górnym rogu:
    format, „Linia toru”, długość i parametry pliku, „Renderuj”. W trakcie: pasek postępu
    „Klatka k z N”, „Przerwij” (także Esc), reszta studia zablokowana (przezroczysta osłona +
    przechwyt klawiszy — skróty kamery i Ctrl+Z nie mogą zmienić kadru w połowie). Po: „Gotowe —
    12,4 MB”, link „Pobierz MP4” (klik użytkownika, bez automatycznego pobierania — przeglądarki
    różnie traktują pobieranie bez gestu), „Renderuj ponownie”, „Zamknij”. Nazwa pliku
    `tunnel-lab-<tor|figura|sekwencja>-<9x16|16x9>-<RRRRMMDD-GGMM>.mp4`.
12. **Telefon: przycisk ukryty** (`max-width: 720px`). *Dlaczego:* PRODUCT.md — „desktop do pracy,
    telefon do pokazu”; render 1080p na telefonie to też bateria i pamięć.
13. **Bez backendu, plik w pamięci przeglądarki** (`BufferTarget`, `fastStart: 'in-memory'` —
    indeks `moov` na początku pliku, dobry do wysyłki). Bez twardego limitu długości. *Dlaczego:*
    przebiegi to sekundy–minuta; render po stronie serwera wymagałby headless GPU na MyDevil.
14. **Po eksporcie czas playera wraca tam, gdzie był, player stoi (pauza).** Render startuje
    zawsze z pauzy — klik „Renderuj” zatrzymuje odtwarzanie.

## Zakres

- Przycisk na listwie Kamera, okno eksportu, podgląd kadru, render, przerwanie, pobranie.
- `src/scene/videoExport.js`: tabela formatów, plan klatek, nazwa pliku, `renderVideo`.
- `src/scene/ExportFrame.jsx`: płótno w rozmiarze filmu na czas otwartego okna, sprzątanie.
- `src/ui/ExportDialog.jsx`: okno i jego stany.
- Drobne zmiany: `App.jsx` (stan eksportu, propsy `Canvas`/`Scene`), `useClipPlayer.js` (ref
  `exporting`), `Flyer.jsx` + `Scene.jsx` (bezwładność w eksporcie), `CameraStrip.jsx` (przycisk),
  `tokens.css`.
- Zależność `mediabunny` w `dependencies`.

## Poza zakresem

- Dźwięk, voiceover, muzyka, napisy, logo/znak wodny Made4 — robi montaż (plan, część 3).
- Formaty 4:5 i 1:1, 60 kl./s, wybór jakości/bitrate'u — jedna linia każda, gdy będzie potrzeba.
- Zapasowy WebM/VP9 dla przeglądarek bez H.264; render na serwerze; eksport wsadowy.
- Zapis strumieniowy na dysk (File System Access) dla bardzo długich nagrań — dopiero gdy pamięć
  stanie się problemem (patrz „Ryzyka”).
- Przycinanie przebiegu (od–do), plansze tytułowe, osobne ścieżki kamery „do filmu” (scenariusze
  wideo, część 3, punkt 1).
- Eksport na telefonie.
- Pipeline publikacji (część 3, punkt 3).

## Architektura

```
CameraStrip [Eksport wideo] ──► App: exp = { format, path, job }
                                  │
         ┌────────────────────────┼─────────────────────────────┐
         ▼                        ▼                             ▼
 <Canvas frameloop=          <Scene czysty kadr>          <ExportDialog>
   job ? 'never' : 'always'>   handles=false               ustawienia / postęp / wynik
   <ExportFrame w h/>          ring=null                    │ job → useEffect
   (bufor płótna = film)       showPath=exp.path            ▼
                               pathEditable=false     renderVideo(three, player, times)
                                                        ├ import('mediabunny')
                                                        ├ 30× seek(times[0]) + advance (rozgrzewka)
                                                        └ k: seek(times[k]) → advance(ts) → source.add
```

**Stan w `App.jsx`:** `exp = null | { format: 'pion' | 'poziom', path: boolean, job: null | { times } }`.
`exp` ≠ null = okno otwarte (podgląd i czysty kadr), `exp.job` ≠ null = trwa render (`frameloop`
`'never'`). `r3f` (ref) trzyma `state.get` z `Canvas onCreated` — jedyna droga do `gl`, kamery
i `advance` spoza `<Canvas>`.

**`ExportFrame` (wewnątrz `<Canvas>`)** w `useFrame` o priorytecie −3 (przed `CameraRig` −2
i `OrbitControls` −1) sprawdza, czy bufor płótna ma wymiar filmu; jeśli nie — `setPixelRatio(1)`,
`gl.setSize(w, h, false)` (bez zmiany CSS), `camera.aspect = w / h`. Sprawdzenie co klatkę, bo
R3F przy zmianie rozmiaru okna sam ustawi płótno z powrotem — przy otwartym oknie i w trakcie
renderu `ExportFrame` przywraca wymiar filmu przed rysowaniem. Odmontowanie (zamknięcie okna)
przywraca `viewport.dpr`, `size` i proporcję kamery z bieżącego stanu R3F. Priorytet ujemny,
bo dodatni odebrałby R3F automatyczne rysowanie.

**Plan klatek (`frameTimes`)** — czysta funkcja: `krok = speed / 30`,
`N = ceil(duration / krok − 1e-9) + 1`, `t_k = start + min(k · krok, duration)`. Pierwsza klatka
to start, ostatnia to dokładnie koniec; epsilon zjada błąd zmiennoprzecinkowy (8,3 s / (1/30) =
249,00000000000003 dałoby zdublowaną ostatnią klatkę). Film trwa `N / 30` s.

**`renderVideo({ three, player, times, format, signal, onProgress, media })`** — `media`
domyślnie `() => import('mediabunny')`, w testach podmieniane na atrapę. Kolejność:
1. `canEncodeVideo('avc', { width, height, quality, frameRate })` — fałsz → wyjątek z „H.264”,
   scena nietknięta.
2. `Output` (MP4, `fastStart: 'in-memory'`, `BufferTarget`), `CanvasSource(gl.domElement, { codec:
   'avc', quality, keyFrameInterval: 1 })`, `addVideoTrack(source, { frameRate: 30 })`, `start()`.
3. `player.exporting.current = true`; rozgrzewka: 30× `seek(times[0])` + `advance(++tick / 30)`.
4. Dla każdej klatki: przerwane? → `output.cancel()`, wynik `null`. Inaczej `seek(times[k])`,
   `advance(++tick / 30)` i od razu `await source.add(k / 30, 1 / 30)` — bez `await` pomiędzy
   (fakt 6). `onProgress(k + 1, N)`.
5. `finalize()` → `Blob([target.buffer], { type: 'video/mp4' })`.
6. Błąd → `output.cancel()` i wyjątek dalej. `finally`: `exporting = false`, `seek(czas sprzed)`.

Zegar sceny przez cały render stoi (`playing === false` — „Renderuj” robi `stop()` przed
zapisaniem zadania, więc commit Reacta przychodzi już z pauzą), więc nie dokłada własnej delty.
Czas jest ustawiany jawnie przed każdą klatką — film nie zależy od kolejności subskrypcji
`useFrame`.

**Uruchomienie po commicie.** „Renderuj” zapisuje `exp.job = { times }`; `ExportDialog` startuje
`renderVideo` w `useEffect([exp.job, …])`, czyli po commicie, w którym `Canvas` dostał już
`frameloop="never"`. Efekt reaguje na zmianę `job`, nie na montaż, więc podwójny montaż StrictMode
go nie dubluje. Sprzątanie efektu przerywa render (`AbortController`) — „Przerwij” i Esc po prostu
zerują `job`. Wszystko, czego efekt używa z playera, to stabilne refy i `useCallback`
(`time`, `exporting`, `seek`) — obiekt `player` jest nowy przy każdym renderze `Studio`
i w zależnościach restartowałby render.

**Blokada w trakcie renderu:** przezroczysta `div.export-shield` na cały ekran (pod oknem) łapie
mysz — inaczej `OrbitControls` przesunąłby kamerę między klatkami. Klawisze łapie słuchacz
`keydown` na `window` w fazie przechwytywania (`stopPropagation`), więc skróty `CameraStrip`
(cyfry), `App` (Ctrl+Z) i `ControlPanel` (Ctrl+S) nie zobaczą zdarzenia; Esc przerywa render.

**Przyszłość (sceneria — punkt 3, awatary — punkt 5).** Eksport nagrywa całe płótno, więc nowe
obiekty 3D trafią do filmu bez zmian w eksporcie, o ile trzymają kontrakt:
- ruch liczony z `player.time` albo z `delta` w `useFrame` — nigdy z `Date.now()`,
  `performance.now()`;
- modele i tekstury wczytane, zanim ruszy render (zastępnik z `Suspense` nagrałby się jak jest);
- treść filmu w 3D, nie w drei `<Html>` (DOM nie trafia do płótna);
- jeśli sceneria skoku dostanie własną oś czasu (samolot → freefall → spadochron), musi wejść do
  `clockBounds` sceny — eksport bierze granice z tego, co scena gra, i nic poza tym.

## UI

Listwa Kamera, prawy koniec, za „Warstwy”: przycisk „Eksport wideo” w stylu `camlayers__btn`.
Nieaktywny (z podpowiedzią), gdy `clockBounds(sceneFlyers).duration ≤ 0` albo okno jest już
otwarte. Ukryty na telefonie.

Okno (`<dialog open>`, nie-modalne, `position: fixed` w prawym górnym rogu, 340 px):

```
Eksport wideo
[ Pion 9:16 ][ Poziom 16:9 ]          ← szyna jak ujęcia kamery (role="radio")
☐ Linia toru
Tor · 4,0 s · 1080×1920 · 30 kl./s · MP4 (H.264), bez dźwięku.
Kadr jak w scenie teraz — kamerę i warstwy możesz jeszcze zmienić.
                                   [Zamknij] [Renderuj]

w trakcie:  ▓▓▓▓▓▓░░░░  Klatka 62 z 121              [Przerwij]
po:         Gotowe — 12,4 MB.        [Zamknij] [Renderuj ponownie] [Pobierz MP4]
błąd:       Eksport nie powiódł się: … (role="alert")  [Zamknij] [Renderuj]
```

Przy tempie ≠ 1× linia informacji dopisuje „(tempo 0,50×)”. Zmiana formatu po renderze wraca do
ustawień (link do starego pliku znika, adres `blob:` zwalniany). Esc w ustawieniach zamyka okno.
Scena za oknem pokazuje kadr filmu z pasami (`object-fit: contain`, pasy w kolorze `--bg-mid`).

## Testy

**`node --test` (`npm run test:front`):**
- `frameTimes`: pierwsza = start, ostatnia = koniec; stały krok; tempo 0,5× podwaja liczbę klatek;
  długość niebędąca wielokrotnością kroku domyka się klatką końcową bez dubla; długość 0 → `[]`;
  start ≠ 0 (Figura z `dt`).
- `exportFileName`: format nazwy, zera wiodące daty.
- `renderVideo` na atrapach `three`/`player`/`media`: kolejność seek → advance → add w każdej
  klatce (add widzi `advance` tej samej klatki), stały krok `advance`, rozgrzewka na `times[0]`,
  znaczniki `k/30`, konfiguracja kodera (`avc`, klatka kluczowa 1 s, 30 kl./s), `exporting` w
  trakcie i po; przerwanie → `cancel`, `null`, czas wraca; błąd kodera → `cancel`, wyjątek, czas
  wraca; brak H.264 → wyjątek z „H.264” i ani jednego `advance`.

**e2e Playwright (`e2e/export.spec.js`):**
- jeden waypoint → przycisk nieaktywny; drugi → aktywny;
- otwarte okno → bufor płótna 1080×1920, po „Poziom” 1920×1080, po zmianie rozmiaru okna dalej
  1920×1080; „Zamknij” → bufor wraca do rozmiaru elementu;
- telefon (400×850) → przycisku nie widać;
- render 16:9 z odtwarzaniem w tle → link „Pobierz MP4”, plik `tunnel-lab-tor-16x9-….mp4`,
  bajty 4–8 = `ftyp`, w pliku `moov` i `avc1`; cyfra „2” w trakcie nie zmienia ujęcia; po
  zamknięciu player stoi; bez błędów strony. **Jeśli przeglądarka testów nie koduje H.264**
  (Chromium Playwrighta bywa bez niego), test sprawdza komunikat z „H.264” i się pomija
  (`test.skip` w trakcie) — całość przechodzi lokalnie z `CHROMIUM_PATH` wskazującym Chrome;
- „Przerwij” i Esc w trakcie renderu (Carving, 4 s) → wraca „Renderuj”, brak linku, okno zostaje;
  po „Zamknij” płótno wraca, „Odtwórz” rusza czas (`frameloop` znów `'always'`).

**Tylko ręcznie (lista dla właściciela po wdrożeniu):**
- wygląd i płynność filmu na prawdziwym GPU; czas renderu 30 s w pionie (zanotować);
- plik odtwarza się w VLC / QuickTime / Windows; wchodzi do programu do montażu (CapCut,
  DaVinci, Premiere — ten, którego właściciel używa), przewijanie klatka po klatce;
- szkic posta na Instagramie i TikToku przyjmuje plik bez ponownego kadrowania;
- Figura 2-way z `dt`, Sekwencja z kilkoma krokami, „Śledź”, ujęcie sędziowskie, bezwładność > 0;
- render z kartą w tle; Safari i Firefox (komunikat albo plik — bez gwarancji).

## Ryzyka

- **Pamięć:** cały plik w RAM. Przy `Quality('high')` ~kilka Mb/s 2-minutowa Sekwencja to rząd
  100 MB — na desktopie OK. Gdy przestanie wystarczać: `StreamTarget` + File System Access.
- **Wydajność:** 1080×1920 z cieniem co klatkę + kodowanie; na słabym laptopie render może trwać
  dłużej niż przebieg — to akceptowalne przy renderze deterministycznym (film jest równy).
- **Kadr pionowy:** stały pionowy kąt widzenia → wąsko w poziomie; ujęcia Przód/Bok z 6 m mogą
  ucinać flyera przy ścianie. Podgląd pokazuje to przed renderem; gdyby to wracało — osobny kąt
  widzenia dla pionu (poza zakresem).
- **Zastępnik modelu:** jeśli model 2,9 MB jeszcze się nie wczytał, nagra się proteza. W praktyce
  model jest na scenie, zanim ktoś otworzy eksport; wrócić, gdy scenerie (punkt 3) dołożą ciężkie
  zasoby.
- **API Mediabunny** zmienia się między wersjami (`bitrate` → `quality` w `VideoEncodingConfig`);
  wersja przypięta przez `package-lock.json`, przy aktualizacji uruchomić testy `renderVideo` i e2e.
