# Analiza wideo („Pozycja z filmu”) — plan sesji

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Z filmu lotu w komorze + etykiety „czas → pozycja” powstaje **szkic** Pozycji i Toru w formacie aplikacji
(`tune` względem pozycji z katalogu), importowany jako niepublikowany i poprawiany w studiu obok klatki filmu;
etap 1 doprecyzowuje katalog (IBA, RealFly, liga iFLY), etap 2 kładzie film klienta obok zapisanej Pozycji.

**Architecture:** Dwa narzędzia poza aplikacją i jedna zakładka w studiu. `tools/pose-from-video/detect.py` (Python, CPU)
zamienia film w punkty 2D (rtmlib: YOLOX + RTMPose, detekcja na 4 obrotach klatki, tylko flyer w obrysie komory).
`tools/pose-from-video/fit.mjs` (Node, importuje `src/scene/rig.js` i `src/poses/tunable.js`) dopasowuje **nasz rig**
do punktów: szuka kamery (słaba perspektywa) i przyrostów suwaków względem pozycji z katalogu wskazanej etykietą;
wynik to `tune` waypointu, bez modelu 3D i bez SMPL. `draft.mjs` składa z tego JSON Pozycji/Toru, który
`import_poses --draft` / `import_clips --draft` wgrywa jako niepublikowany. Studio dostaje zakładkę „Wideo”: film
z pliku lokalnego (nigdy nie wysyłany), analiza z JSON, awatar w szkicu obok klatki, lista różnic per staw,
„Przyjmij do suwaków”. Film klienta (etap 2) idzie tą samą drogą z Pozycją-wzorcem zamiast katalogu.

**Tech Stack:** Python 3.12 + `rtmlib`, `onnxruntime`, `opencv-python-headless`, `numpy`, `yt-dlp` (venv tylko w
`tools/`, Apache/MIT, bez GPU); Node 20 + istniejące `three` (bez nowych zależności npm; optymalizator własny);
Django 5.2 + DRF; React 18 w studiu; testy `node --test` i Django `manage.py test`.

**Spec:** `docs/research-pozycje-z-wideo.md` (sekcje 1, 3.5, 4.3, 5, 9, 11 — trasa A′), `docs/materialy-wideo-pozycje.md`
(materiał, sekcja 6 „od czego zacząć”), `docs/pomysly.md` S6 (porównanie z wzorcem), `docs/plan.md` pkt 10.

## Decyzje podjęte przy planie (do cofnięcia przez właściciela)

| # | decyzja | dlaczego |
|---|---|---|
| D1 | Python robi tylko film → punkty 2D; dopasowanie i format aplikacji w Node | rig, suwaki i walidacja pozy już są w JS (`rig.js`, `tunable.js`, `schema.js`) — nie dublujemy ich w Pythonie |
| D2 | Najpierw tylko 2D + prior z katalogu; model 3D (SAM 3D Body) dopiero, gdy kąty poza płaszczyzną nie trzymają się na pętli zamkniętej (Task 7) | research 3.5 i 11: 2D w komorze działa na CPU; SMPL poza produktem (licencja) |
| D3 | Etykieta właściciela („4–45 s: back-neutral”) jest wejściem; figur nie rozpoznajemy | ustalenie właściciela 31.10 |
| D4 | Szkic = nowy rekord z sufiksem slug `-wideo-<id>`, `published=False`; nigdy nie nadpisuje istniejącej Pozycji | katalog bazowy jest wspólny i zablokowany; właściciel porównuje dwa rekordy i sam przenosi wartości |
| D5 | Film nie trafia na serwer: studio czyta plik lokalny (`URL.createObjectURL`), zapisuje tylko JSON analizy w `data.meta` | prawa do filmów (IBA, RealFly) i RODO klienta; serwer bez wideo = bez nowych kosztów |
| D6 | Kamera = słaba perspektywa (obrót 3 + skala 1 + przesunięcie 2); orientacja `body.pitch` z etykiety, nie szukana | jedna kamera nie ma głębi; etykieta zdejmuje najbardziej niejednoznaczny stopień swobody |
| D7 | Komora = prostokąt w pikselach podany raz na film (`--chamber x0,y0,x1,y1`), domyślnie cała klatka | najprostszy filtr „tylko komora”; elipsa/kalibracja metryczna dopiero w etapie 2 (Task 8) |
| D8 | Optymalizator: własny Nelder–Mead (~40 linii) w `fit.mjs` | brak zależności; wymiar ≤ 6 + liczba suwaków |
| D9 | Podział agentów: **Fable** = Task 2 (dopasowanie), 5a (makiety zakładki), 8 (kalibracja), 9 (porównanie z klientem); **Opus** = reszta (skrypty, import, UI wg makiety, pętla, raport) | trudne = geometria i wygląd; wykonanie wg jasnej specyfikacji = tańszy model |
| D10 | PR-y: PR1 Tasks 0–3 (narzędzia), PR2 Tasks 4–5 (serwer + studio), PR3 Tasks 6–7 (pętla + raport); etap 2 osobno | ≤ ~400 linii na PR; narzędzia nie dotykają produkcji |

## Global Constraints

- Żadnych nowych zależności npm; Python tylko w `tools/pose-from-video/requirements.txt` (nie w `server/requirements*.txt`).
- Licencje bibliotek: Apache-2.0/MIT/BSD; **bez SMPL i pochodnych, bez Ultralytics (AGPL)**.
- Żadnych plików wideo ani miniatur z cudzych filmów w repo (`tools/pose-from-video/work/` w `.gitignore`).
- Szkic nigdy nie publikuje się sam; `import_* --draft` ustawia `published=False` i tworzy nowe slugi.
- Teksty w UI po polsku; commity i komentarze w kodzie po angielsku; bez stopek autorstwa.
- Testy: `npm run test:front` (node --test) i `cd server && python manage.py test library`; e2e tylko lokalnie przed PR.
- Każdy task kończy się obrazem dla właściciela (arkusz klatek, zrzut studia), nie tylko testem.

## Review Focus

1. **Odbicie w szybie albo instruktor za szybą** zostaje wybrany jako flyer → `best_in_chamber` bierze tylko osoby, których biodra są w prostokącie komory, i spośród nich największą; test w Task 1 (dwie osoby, jedna poza prostokątem).
2. **Flyer głową w dół niewykryty** przez YOLOX → detekcja na 4 obrotach i odwrócenie punktów do układu klatki; test w Task 1 (`unrotate` jest odwrotnością obrotu dla 90/180/270) i sprawdzenie na `hero-zawody` (head-down) w raporcie Task 1.
3. **Zamiana lewa/prawa** przy ciele odwróconym → `fitPose` liczy koszt także dla lustrzanego przyporządkowania i bierze niższy; test w Task 2 (syntetyczne punkty z zamienionymi stronami dają te same kąty).
4. **Dopasowanie ucieka w kąty niemożliwe** (minimum kosztu poza anatomią) → kara priorytetu i obcięcie do zakresów `tunable.js`; test w Task 2 (wynik zawsze w zakresie, nawet przy punktach-śmieciach).
5. **Import szkicu nadpisuje opublikowaną Pozycję** o tym samym slugu → `--draft` zawsze tworzy nowy slug `<slug>-wideo-<id>` i odmawia, gdy istnieje; test w Task 4.

---

## Struktura plików

```
tools/pose-from-video/
  README.md            jak uruchomić (venv, yt-dlp, detect → fit → draft → import)
  requirements.txt     rtmlib, onnxruntime, opencv-python-headless, numpy, yt-dlp
  fetch.py             yt-dlp: id → work/<id>.mp4 (wideo bez dźwięku, ≤1080p)
  detect.py            film → work/<id>.keypoints.json (najlepszy flyer w komorze, COCO-17)
  test_detect.py       unrotate, best_in_chamber (python -m unittest)
  fit.mjs              fitPose, project, nelderMead, COCO_JOINTS (importuje src/scene/rig.js, src/poses/tunable.js)
  fit.test.mjs         pętla zamknięta syntetyczna, lustro, zakresy
  draft.mjs            keypoints + etykiety → pose.json / clip.json (definePose/defineClip)
  draft.test.mjs
  loop-check.mjs       Task 6: render playera → detect → fit → tabela błędów
  report.py            Task 7: arkusz klatka + szkielet + wartości per film
  work/                (gitignore) filmy, punkty, szkice
server/library/management/commands/import_poses.py   --draft
server/library/management/commands/import_clips.py   --draft
server/library/schema/*.json (gen-schema.mjs)         `meta` w pozie i klipie
src/poses/diff.js (+ diff.test.mjs)                    poseDiff(base, pose)
src/ui/videoSync.js (+ test)                           poseAtTime(clipDraft, t, poseOf)
src/ui/VideoTab.jsx                                    zakładka „Wideo”
src/ui/EditColumn.jsx                                  rejestracja zakładki
```

## Format danych

`keypoints.json` (wyjście `detect.py`, tylko najlepszy flyer na klatkę):
```json
{"video":"W_gkJxJ_eFM","fps":25,"step":5,"width":1920,"height":1080,"chamber":[0,0,1920,1080],
 "frames":[{"i":100,"t":4.0,"rot":0,"score":0.71,"kps":[[x,y,c], "…×17 (COCO)"]}]}
```
`pose.json` / `clip.json` = dokładnie to, co `poseToJSON` / `clipToJSON` + `meta`:
```json
"meta":{"source":{"video":"youtube:W_gkJxJ_eFM","t":[4,45],"label":"back-neutral"},
        "confidence":{"knee_L":0.8,"shoulder_R":0.3},"residual_px":6.2}
```

## Widok: zakładka „Wideo” w studiu (Task 5)

Wariant A (do makiet w 5a, obok B „nakładka” i C „dwie sceny”):
```
┌ Scena: awatar w szkicu (kamera jak w dopasowaniu) ┐┌ Edycja ─ [Ciało] [Tor] [Wideo] ─────────┐
│                                                  ││ Film: [Wybierz plik…]  (zostaje w przeglądarce)│
│                                                  ││ ▶ ─────●──────────── 0:12 / 0:48           │
│                                                  ││ Analiza: [Wczytaj JSON]  etykieta: back ✓   │
│                                                  ││ Różnice wobec „Neutral Back”:               │
│                                                  ││   kolano   L  −22°  ████   pewność 0,8      │
│                                                  ││   biodro   P   +9°  █      pewność 0,6      │
│                                                  ││   ramię    L   +4°  ▏      pewność 0,3 (szare)│
│                                                  ││ [Przyjmij do suwaków]  [Odrzuć]             │
└──────────────────────────────────────────────────┘└─────────────────────────────────────────────┘
```
Przewijanie filmu = czas waypointu szkicu; „Przyjmij” kopiuje `tune` do istniejących suwaków Ciała (undo przez
`useHistory`); nic nie jest publikowane.

---

### Task 0: Narzędzie — szkielet i pobieranie [Opus]

**Files:**
- Create: `tools/pose-from-video/README.md`, `requirements.txt`, `fetch.py`, `.gitignore` (`work/`, `venv/`)

**Interfaces:**
- Produces: `python fetch.py <youtube-id|url> [--out work/]` → `work/<id>.mp4` (format `bestvideo[ext=mp4][height<=1080]`), wypisuje tytuł, czas, fps.

- [ ] **Step 1:** `python -m venv tools/pose-from-video/venv && venv/bin/pip install -r requirements.txt` — w README dokładne polecenia; pinezki wersji z działającego venv ze scratchpada (rtmlib, onnxruntime, opencv-python-headless 5.0, numpy, yt-dlp).
- [ ] **Step 2:** `fetch.py` z `yt_dlp.YoutubeDL` jako biblioteką (nie subprocess); test ręczny: `python fetch.py W_gkJxJ_eFM` → plik 1920×1080 25 fps.
- [ ] **Step 3:** README: potok w 4 poleceniach + ostrzeżenie o prawach (tylko lokalnie). Commit (na prośbę właściciela).

### Task 1: `detect.py` — flyer w komorze jako punkty 2D [Opus]

**Files:**
- Create: `tools/pose-from-video/detect.py`, `test_detect.py`

**Interfaces:**
- Produces: CLI `python detect.py VIDEO --step 5 --chamber x0,y0,x1,y1 --out work/<id>.keypoints.json`
- Produces: `unrotate(kps: ndarray(17,3), rot: int, w: int, h: int) -> ndarray(17,3)` (rot ∈ {0,90,180,270}, obraz obrócony `cv2.ROTATE_*` zgodnie z ruchem wskazówek)
- Produces: `best_in_chamber(persons: list[tuple[kps, score]], chamber: tuple[int,int,int,int]) -> tuple | None` — osoby z biodrami (średnia pkt 11, 12) w prostokącie; z nich największy obrys (bbox area), remis → wyższy score
- Produces: `detect_frame(bgr, body) -> list[(kps, score, rot)]` — rtmlib `Body(mode='balanced', backend='onnxruntime', device='cpu')` na 4 obrotach, punkty odwrócone do układu klatki, duplikaty (IoU bbox > 0,6) scalone z wyższym score

- [ ] **Step 1: testy** — `test_unrotate_roundtrip` (dla 90/180/270 punkt (10,20) na 100×50 wraca na miejsce), `test_best_in_chamber_ignores_outside` (osoba poza prostokątem o wyższym score przegrywa z osobą w środku), `test_best_in_chamber_none` (brak osób w środku → None).
- [ ] **Step 2:** `python -m unittest tools/pose-from-video/test_detect.py` → FAIL (brak modułu).
- [ ] **Step 3:** implementacja; zapis JSON jak w „Format danych” (`score` = średnia pewności pkt 5–16).
- [ ] **Step 4:** testy PASS; przebieg na `work/W_gkJxJ_eFM.mp4 --step 5` → ≥ 90 % klatek 4–45 s ze `score ≥ 0,5` (wypisane podsumowanie); arkusz 8 klatek ze szkieletem dla właściciela (`report.py` z Task 7 może przyjść później — tu wystarczy `cv2.imwrite` klatek z `draw_skeleton`).
- [ ] **Step 5:** sprawdzenie Review Focus 2 na `server/www/static/www/video/hero-zawody.mp4` (klatki 150+): liczba klatek z osobą w komorze z detekcją na 4 obrotach vs tylko `rot=0` — zapisać w README.

### Task 2: `fit.mjs` — dopasowanie rigu do punktów [Fable]

**Files:**
- Create: `tools/pose-from-video/fit.mjs`, `fit.test.mjs`
- Read: `src/scene/rig.js` (`poseRig`, `buildRig`, `frameOf`), `src/poses/tunable.js` (`TUNABLE`, `readAngle`, `setAngle`, `applyOverrides`), `src/poses/joints.js` (`JOINTS`, `isSided`), `src/poses/schema.js` (`definePose`, `blendPoses`)

**Interfaces:**
- Produces: `export const COCO_JOINTS = { 0:'head', 5:'shoulder_L', 6:'shoulder_R', 7:'elbow_L', 8:'elbow_R', 9:'wrist_L', 10:'wrist_R', 11:'hip_L', 12:'hip_R', 13:'knee_L', 14:'knee_R', 15:'ankle_L', 16:'ankle_R' }` — nazwy stawów naszego rigu (potwierdzić z `JOINTS`; `head` = koniec `neck`/`head`).
- Produces: `export function rigPoints(pose) -> { [joint]: [x,y,z] }` — pozycje stawów z `buildRig(pose, {applyBodyOrientation: true})` w metrach, w układzie tunelu.
- Produces: `export function project(points3: number[][], camera: {rx,ry,rz,s,tx,ty}) -> number[][]` — obrót Eulera XYZ, rzut na XY, skala w px/m, przesunięcie.
- Produces: `export function nelderMead(f, x0: number[], { iterations = 400, step = 0.1 }) -> { x, fx }`.
- Produces: `export function fitPose({ base, keypoints, controls = TUNABLE, lambda = 0.05, mirror = true }) -> { tune, camera, residualPx, confidence: { [joint]: number }, mirrored: boolean }` — `base` = rekord pozy z katalogu (`definePose`; plik z `npm run dump` = `node scripts/dump-poses.mjs`), `keypoints` = jedna klatka `kps` (17×[x,y,c]); koszt = Σ c·‖proj − kp‖² / N + λ·Σ(δ/zakres)²; parametry: kamera (6) + δ suwaków; `body` z `base` nie jest szukane (D6); gdy `mirror`, drugi przebieg z zamienionymi stronami L/R w `COCO_JOINTS`, zwracany niższy koszt; `confidence[joint]` = pewność punktów, które ten staw poruszają, × (1 − residuum lokalne / 50 px).
- Start kamery: `s` z odległości barki–biodra w px / długości tułowia rigu; `rx,ry,rz` z 8 startów (co 45° wokół pionu) → najlepszy.

- [ ] **Step 1: testy** w `fit.test.mjs`: `closedLoopRecoversAngles` (base = Neutral Back z `src/poses/back/neutral.js`, perturbacja: kolano_L −25°, ramię_R abduct +20°; rzut kamerą {rx:0.3, ry:1.1, rz:-0.2, s:300, tx:900, ty:500}; szum 2 px; `fitPose` → |Δ| ≤ 5° na perturbowanych, ≤ 3° na pozostałych, `residualPx` ≤ 4); `mirrorInvariance` (te same punkty z zamienionymi L/R → te same kąty ±2°, `mirrored: true`); `staysInRange` (punkty losowe → każdy kąt w zakresie `TUNABLE`); `nelderMeadRosenbrock` (minimum (1,1) ±0,01).
- [ ] **Step 2:** `node --test tools/pose-from-video/fit.test.mjs` → FAIL.
- [ ] **Step 3:** implementacja wg Interfaces; `nelderMead` bez zależności.
- [ ] **Step 4:** testy PASS; `node fit.mjs work/W_gkJxJ_eFM.keypoints.json --pose work/back-neutral.json --frame 200` wypisuje `tune` i `residualPx`; obraz dla właściciela: klatka 200 z narysowanym rzutem rigu po dopasowaniu (zielony) na punktach RTMPose (czerwony) — `fit.mjs --draw out.png` przez `canvas`? **Nie** (zależność): rysuje `report.py` z Task 7 na podstawie `projected` zapisanego w JSON wyniku.

### Task 3: `draft.mjs` — szkic Pozycji i Toru z etykiet [Opus]

**Files:**
- Create: `tools/pose-from-video/draft.mjs`, `draft.test.mjs`, `tools/pose-from-video/fixtures/keypoints-small.json` (12 klatek syntetycznych z Task 2)

**Interfaces:**
- Consumes: `fitPose` (Task 2), `definePose`/`clip` z `src/poses/schema.js` i `src/anim/clip.js` (`defineClip`), `FLIGHT_ORIGIN` z `src/scene/dimensions.js`.
- Produces: CLI `node draft.mjs KEYPOINTS --pose SLUG=pose.json [...] --segments 4-45:back-neutral,45-48:back-layout --every 0.5 --id W_gkJxJ_eFM --out-dir work/`
- Produces: `export function draftClip({ frames, segments, poses, every }) -> clip` — waypoint co `every` s: `{ t, at: FLIGHT_ORIGIN, poseId, heading: 0, tune: { joints } }` z `fitPose` najbliższej klatki; `meta.confidence` = mediana per staw w segmencie.
- Produces: `export function draftPose({ frames, segment, base, id }) -> pose` — mediana `tune` po klatkach segmentu nałożona na `base` (`applyOverrides`), `id: \`${base.id}-wideo-${id}\``, `name: \`${base.name} (wideo ${id})\``, `published` nieistotne (import ustawia), `meta` jak wyżej.

- [ ] **Step 1: testy** — `draftPoseIsMedian` (3 klatki z tune kolano −10/−20/−30 → −20), `draftClipWaypointsEverySecond` (segment 0–3 s, every 1 → 4 waypointy, `poseId` z etykiety), `draftValidates` (`definePose(draftPose(...))` i `defineClip(draftClip(...))` nie rzucają).
- [ ] **Step 2:** FAIL → implementacja → PASS.
- [ ] **Step 3:** przebieg na RealFly: `--segments 4-45:back-neutral` → `work/W_gkJxJ_eFM.pose.json` i `.clip.json`; właściciel dostaje wartości `tune` w tabeli (staw, Δ°, pewność).

### Task 4: Serwer — `meta` w danych i import szkiców [Opus]

**Files:**
- Modify: `server/library/management/commands/import_poses.py`, `import_clips.py` (flaga `--draft`), `scripts/gen-schema.mjs` + wygenerowane schematy (`meta` jako obiekt dowolny, opcjonalny), `server/library/tests/...` (istniejący moduł testów komend)

**Interfaces:**
- Produces: `import_poses FILE --author U --draft` → każdy rekord `published=False`, `locked=False`, slug = `item.id` (musi kończyć się `-wideo-<id>`; inaczej `CommandError`); istniejący slug → `CommandError("draft exists: …")`, nic nie zapisane (transakcja).
- Produces: to samo w `import_clips --draft`; klip szkicowy może wskazywać `poseId` opublikowanej pozy katalogu (bez zmian) albo szkic pozy.

- [ ] **Step 1: testy Django** — `test_draft_import_is_unpublished`, `test_draft_refuses_existing_slug`, `test_draft_requires_wideo_suffix`, `test_meta_accepted_by_validation` (`validate_pose` z `meta` przechodzi; bez `meta` też).
- [ ] **Step 2:** `cd server && python manage.py test library -k draft` → FAIL → implementacja → PASS.
- [ ] **Step 3:** `npm run schema` (= `node scripts/gen-schema.mjs`) i test, że `checkOverrides` nadal odrzuca nieznane klucze w `joints`, a `meta` na poziomie rekordu przechodzi (`src/poses/schema.test.mjs`).

### Task 5a: Makiety zakładki „Wideo” [Fable]

**Files:**
- Create: `docs/makieta/wideo-a.html`, `wideo-b.html`, `wideo-c.html` (jedna strona z trzema wariantami, statyczny HTML jak `docs/makieta/v3c.html`)

- [ ] **Step 1:** trzy warianty na jednej stronie: **A** panel obok sceny (szkic wyżej), **B** film jako nakładka w rogu sceny z awatarem ustawionym kamerą z dopasowania (ghost na klatce), **C** dwie sceny obok siebie (film | awatar) z jednym suwakiem czasu; w każdym lista różnic i „Przyjmij”.
- [ ] **Step 2:** zrzuty ekranu (komputer 1440, tablet 1024) dla właściciela; **wybór właściciela przed Task 5b** (zasada: przy nowym elemencie najpierw 2–3 makiety).

### Task 5b: Zakładka „Wideo” w studiu [Opus]

**Files:**
- Create: `src/poses/diff.js`, `src/poses/diff.test.mjs`, `src/ui/videoSync.js`, `src/ui/videoSync.test.mjs`, `src/ui/VideoTab.jsx`
- Modify: `src/ui/EditColumn.jsx` (zakładka obok Ciała/Toru), `src/ui/PoseTuner.jsx` (przyjęcie `tune` przez istniejące `setAngle`/historię)

**Interfaces:**
- Produces: `export function poseDiff(base, pose, { confidence = {} } = {}) -> [{ control, side, delta, label, confidence }]` — po `TUNABLE`, `delta = readAngle(pose) − readAngle(base)`, pomija |delta| < 1°, sortuje malejąco po |delta|; `label` = etykieta suwaka z `tunable.js`.
- Produces: `export function poseAtTime(clip, t, poseOf) -> pose` — waypoint o największym `t ≤ t` (bez interpolacji w v1), `applyOverrides(poseOf(poseId), tune)`.
- `VideoTab`: `<input type="file" accept="video/*">` → `URL.createObjectURL`; `<video>` z `timeupdate` → `poseAtTime` → scena; `[Wczytaj JSON]` przyjmuje `clip.json`/`pose.json` z `meta`; tabela z `poseDiff`; „Przyjmij do suwaków” = `setGroupAngles` dla każdego wiersza (jeden wpis historii); „Odrzuć” czyści stan zakładki. Bez wysyłki na serwer; zapis szkicu jak każdej innej edycji (istniejący `SaveActions`).

- [ ] **Step 1: testy** — `poseDiffSortsByMagnitude`, `poseDiffSkipsBelowOneDegree`, `poseAtTimePicksLastWaypoint`, `poseAtTimeBeforeFirstWaypointUsesFirst`.
- [ ] **Step 2:** FAIL → implementacja → PASS; `npm run test:front`.
- [ ] **Step 3:** ręcznie: `npm run dev`, film RealFly z pliku + `work/W_gkJxJ_eFM.clip.json` → zrzut ekranu dla właściciela (wariant wybrany w 5a).

### Task 6: Pętla zamknięta na prawdziwym renderze [Opus]

**Files:**
- Create: `tools/pose-from-video/loop-check.mjs` (Playwright, jak `scripts/hero-check.mjs`), wynik `work/loop-check.md`

- [ ] **Step 1:** dla 4 pozycji katalogu (Neutral Belly/Back/Sit/Head Down) i 2 kamer playera (z boku, z drzwi): zrzut PNG sceny (`?pose=<slug>&camera=…` — użyć istniejącego deep linku z `src/ui/deepLink.js`) → `detect.py` → `fitPose` z tą samą pozą jako `base` **i** z pozą sąsiednią (np. belly-forward) jako `base` → tabela: staw, kąt prawdziwy, dopasowany, Δ.
- [ ] **Step 2:** kryterium: mediana |Δ| ≤ 15°, maks ≤ 30° na stawach o pewności ≥ 0,5; wynik w `work/loop-check.md` i w `docs/research-pozycje-z-wideo.md` (nowa sekcja 3.6) — **to rozstrzyga D2** (czy potrzebny model 3D).

### Task 7: Raport i pierwsze 16 szkiców z IBA [Opus]

**Files:**
- Create: `tools/pose-from-video/report.py` (arkusz: klatka + punkty RTMPose + rzut rigu po dopasowaniu + tabela Δ), `work/iba/*.md`

- [ ] **Step 1:** `fetch.py` dla 16 filmów z `docs/materialy-wideo-pozycje.md` sekcja 6 pkt 1; etykiety = tytuł filmu → slug katalogu (tabela w README).
- [ ] **Step 2:** detect → draft (`--chamber` z pierwszej klatki, ręcznie) → `import_poses --draft` do lokalnej bazy; arkusz per film; właściciel przegląda w studiu (Task 5b) i decyduje, co przenieść do katalogu.
- [ ] **Step 3:** wpis w `docs/handoff.md`: co przeszło, co nie, które stawy mają niską pewność systematycznie.

---

## Etap 2 — film klienta obok Pozycji-wzorca (po akceptacji etapu 1)

### Task 8: Tor z kalibracji komory [Fable projekt, Opus wykonanie]
- `--chamber` jako elipsa (środek, półosie w px) + średnica z `src/scene/dimensions.js` → `at` bioder w metrach: x,z z pozycji w elipsie, y z pionowej pozycji w kadrze przy skali z tułowia; test na carvingu (IBA Head Up Circles) — tor zamknięty w okrąg, odchyłka ≤ 0,3 m. Rozstrzygnąć, czy druga kamera (drzwi) jest potrzebna.

### Task 9: Porównanie z klientem (S6) [Fable projekt, Opus wykonanie]
- W zakładce „Wideo”: wybór **wzorca** = zapisana Pozycja (nie katalog), analiza filmu klienta z `draft.mjs` z `--pose` wzorca; widok: awatar klienta obok wzorca (wariant z 5a) i lista różnic słowami instruktora („łokcie wyżej o 15°”); eksport PDF/obraz do odprawy przez istniejący `ExportDialog`. Zgoda klienta na nagranie — pole w metadanych szkicu (`meta.consent: true`) wymagane przy zapisie.

## Pomysły na później (nie w tym planie)

- **Analiza w przeglądarce**: modele rtmlib to ONNX — `onnxruntime-web` pozwoliłby robić detekcję w studiu bez narzędzi po stronie instruktora („dogrywamy film klienta” jednym kliknięciem). Sprawdzić rozmiar modeli (YOLOX-nano + RTMPose-m) i czas na laptopie.
- **Claude jako weryfikator etykiet**: klatki kluczowe + wyjście strukturalne → szkic listy „czas → pozycja” z zamkniętej listy katalogu, do poprawy przez właściciela.
- **Reguły FAI** (Annex A/B) na `body` + torze do automatycznej segmentacji figur Dynamic w rundach zawodów (WINDGAMES Solo Speed).
- **Dwie kamery** (szyba + drzwi) jednej figury → głębia bez modelu 3D.
- **SAM 3D Body + MHR** dopiero, gdy Task 6 pokaże, że 2D nie trzyma kątów poza płaszczyzną.
- **Film rund ligi iFLY** (1 flyer, stała kamera, ~1 min) jako zbiór testowy do toru i sekwencji.
