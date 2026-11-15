# Aplikacja „Wideo” Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `npm run wideo` otwiera lokalną aplikację, która z filmu liczy w tle możliwie dokładny szkic lotu i wgrywa go na app.made4.pl jako nieopublikowany rekord.

**Architecture:** Pomocnik `tools/pose-from-video/studio.mjs` zostaje wtyczką Vite, ale przechodzi z serwera studia do osobnej konfiguracji (`vite.wideo.config.js`, tylko `127.0.0.1`) z własną stroną `wideo.html`. Zlecenia żyją na dysku i idą kolejką: szkic szybki (RTMPose), potem SAM 3D Body i szkic dokładny. Z produkcją rozmawia wyłącznie pomocnik (Node), kluczem konta narzędzia; strona klucza nie widzi.

**Tech Stack:** Vite 5 + React 18 + three/R3F (jak studio), Node `node:test`, Python 3.12 (rtmlib, SAM 3D Body), Django 5.2 + DRF (`rest_framework.authtoken`), Playwright.

**Spec:** `docs/superpowers/specs/2026-11-13-aplikacja-wideo-design.md`

## Global Constraints

- Klucz nie trafia do przeglądarki, repo ani logów. Żadna odpowiedź pomocnika go nie zawiera.
- Film i klatki nie idą na serwer. Na produkcję idą tylko Tor, Figura, Sekwencja (JSON).
- `vite build` nie zawiera adresu pomocnika (`/local/video`) ani strony `wideo.html`.
- Rekordy wchodzą z `published=False`. Pomocnik wysyła na produkcję tylko `GET` i `POST`: niczego nie zmienia i nie kasuje.
- Aplikacja słucha tylko na `127.0.0.1`.
- SAM 3D Body instaluje wyłącznie jawny `body3d-setup.sh`; `npm run wideo` go nie uruchamia.
- Każdy etap to osobna gałąź `claude/wideo-N-…` od `main` i osobny PR do `main` (bez stosów). PR do ok. 400 linii kodu bez testów; większy tylko za zgodą właściciela.
- Przed każdym PR: `npm run lint`, `npm run test:front`, `npm run build`, `python manage.py test` (gdy ruszany serwer), pełne e2e lokalnie, ponytail-review, code-review, `bash scripts/mark-reviewed.sh`. Push i merge dopiero po „tak” właściciela; merge robi on.
- Napisy w interfejsie po polsku. Commity po angielsku. Nigdzie wzmianki o autorstwie AI.
- Plik środowiska (`.env`) edytuje właściciel; agent go nie czyta i nie zmienia.
- Zatrzymania na właściciela: wybór makiety (Task 2), każdy push, konto i klucz w adminie po wdrożeniu etapu 1, ocena progów paska zgodności (Task 13).

## Review Focus

1. **Produkcja nie odpowiada albo odrzuca klucz przy wgrywaniu.** Szkic zostaje na dysku, zlecenie dostaje stan `unsent` z komunikatem serwera, kolejka idzie dalej. Test w Task 11.
2. **Pomocnik zatrzymany w połowie SAM albo w połowie zapisu `job.json`.** Po starcie zlecenie wraca do kolejki i nie liczy gotowych klatek; uszkodzony `job.json` daje jedno zlecenie w stanie `error`, nie zatrzymuje pozostałych. Testy w Task 7 i 9.
3. **W odcinku nie widać sylwetki albo prostokąt komory wyciął flyera.** Zlecenie kończy się czytelnym komunikatem, następne w kolejce rusza. Test w Task 9.
4. **Klucz należy do admina albo personelu.** Pomocnik odmawia wgrania i mówi, co zrobić. Test w Task 11.
5. **Zapytanie do pomocnika z innej strony w tej samej przeglądarce albo z innego komputera.** 403 na każdym nowym adresie, tak jak na dotychczasowych. Test w Task 8.

---

## Etap 1: klucz API (gałąź `claude/wideo-1-klucz-api`)

### Task 1: Logowanie kluczem, rola w `/api/me/`, zakładka w adminie

**Files:**
- Modify: `server/config/settings.py` (`INSTALLED_APPS`, `REST_FRAMEWORK`)
- Modify: `server/config/admin_site.py` (`TABS`, `ORDER`)
- Modify: `server/accounts/views.py` (`me`)
- Test: `server/accounts/tests/test_token.py` (nowy), `server/accounts/tests/test_me.py`

**Interfaces:**
- Produces: nagłówek `Authorization: Token <klucz>` działa na całym `/api/`; `GET /api/me/` zwraca dodatkowo `"role"`: `"instructor" | "editor" | "admin" | "staff"` (`accounts.roles.role_of`), `null` dla niezalogowanego.

- [ ] **Step 1: Testy (nie przechodzą).** `TokenApiTest(TestCase)` z klientem `Client(enforce_csrf_checks=True)`, konto `szkice` (zwykły użytkownik) z `Token.objects.create(user=…)`:

```python
def test_token_saves_an_unpublished_clip_as_its_user(self):
    res = self.post("/api/clips/", {"label": "Z filmu", "data": CLIP_DATA})  # bez ciasteczek i CSRF
    self.assertEqual(res.status_code, 201)
    clip = Clip.objects.get(slug=res.json()["slug"])
    self.assertEqual((clip.author, clip.published), (self.szkice, False))

def test_token_cannot_change_or_delete_another_authors_clip(self):   # PUT i DELETE → 403, rekord bez zmian
def test_unknown_token_is_refused(self):                             # 403, nic nie zapisane
def test_me_names_the_role(self):   # szkice → "instructor"; superuser → "admin"; anonim → None
def test_session_post_without_csrf_is_still_refused(self):           # sesja bez CSRF → 403 jak dotąd
```

- [ ] **Step 2:** `cd server && .venv/bin/python manage.py test accounts.tests.test_token accounts.tests.test_me` → FAIL.
- [ ] **Step 3: Kod.** `rest_framework.authtoken` w `INSTALLED_APPS`. `DEFAULT_AUTHENTICATION_CLASSES`: `SessionAuthentication` zostaje pierwsza, `TokenAuthentication` druga. Kolejność jest decyzją: pierwsza klasa wyznacza kod odmowy, a front traktuje 403 jako „sesja wygasła”. `admin_site.TABS` „people” dostaje `"authtoken"`, `ORDER` dostaje `"tokenproxy"` po `"user"`. `me` dokłada `"role"`.
- [ ] **Step 4:** te same testy → PASS; potem całe `python manage.py test` i `ruff check .` → czysto.
- [ ] **Step 5:** Sprawdzić w `server/deploy/remote-deploy.sh`, że wdrożenie robi `migrate` (tabela `authtoken_token`). Jeśli nie, dopisać i pokryć w `test-remote-deploy.sh`.
- [ ] **Step 6: Commit** `API key login for tools: DRF token beside the session, role in /api/me/, tokens in the admin's Permissions tab`.
- [ ] **Step 7: PR.** W opisie wprost: jedyna zmiana na produkcji to przyjmowanie klucza; użytkownik niczego nie zobaczy. Po wdrożeniu właściciel zakłada w adminie konto instruktora „Szkice z filmu”, tworzy mu klucz i wkleja do pliku środowiska `WIDEO_API_URL` i `WIDEO_API_TOKEN`.

---

## Etap 2: aplikacja (gałąź `claude/wideo-2-aplikacja`)

### Task 2: Makiety ekranu (zatrzymanie na właściciela)

- [ ] **Step 1:** Jedna strona HTML z trzema układami ekranu ze speca (sekcja 2), z prawdziwymi napisami i przykładową kolejką: (a) kolejka w lewej kolumnie, (b) kolejka jako pas pod filmem, (c) kolejka w wysuwanej szufladzie i film na całą szerokość. Każdy w szerokości komputera i tabletu. Plik w katalogu roboczym sesji, nie w repo.
- [ ] **Step 2:** Pokazać właścicielowi, zapisać wybór i uwagi w specu (sekcja 2), commit `Spec: Video app screen layout chosen`.

### Task 3: `npm run wideo`: start, osobna konfiguracja, pusta strona

**Files:**
- Create: `vite.wideo.config.js`, `wideo.html`, `src/wideo/main.jsx`, `tools/pose-from-video/start.mjs`, `tools/pose-from-video/start.test.mjs`
- Modify: `package.json` (`"wideo": "node tools/pose-from-video/start.mjs"`), `tools/pose-from-video/studio.mjs`, `.github/workflows/*.yml` (krok po `npm run build`), `.env.example`

**Interfaces:**
- Produces: `videoStudio({ api, token })` (wtyczka przyjmuje adres produkcji i klucz; oba mogą być puste). `GET /local/video/health` → `{ sam: boolean, key: boolean, api: string | null }`. `startPlan({ hasVenv }) → ('venv' | 'vite')[]` w `start.mjs`. Port 5190.

- [ ] **Step 1: Testy.** `start.test.mjs`: `startPlan({ hasVenv: false })` → `['venv', 'vite']`, `startPlan({ hasVenv: true })` → `['vite']`; w żadnym planie nie ma instalacji SAM. `studio.test.mjs`: `health({ token: 'x', api: 'https://a' })` zwraca `key: true` i nie zawiera `'x'` w `JSON.stringify`.
- [ ] **Step 2:** `npm run test:front` → FAIL na nowych.
- [ ] **Step 3: Kod.** `start.mjs`: krok `venv` = `python3 -m venv venv` i `pip install -r requirements.txt` w katalogu narzędzia, z wyjściem na terminal; krok `vite` = `vite --config vite.wideo.config.js`. `vite.wideo.config.js`: `plugins: [react(), videoStudio({ api: env.WIDEO_API_URL, token: env.WIDEO_API_TOKEN })]` (`loadEnv` jak w `vite.config.js`), `server: { host: '127.0.0.1', port: 5190, strictPort: true, open: '/wideo.html' }`, ten sam `watch.ignored`, bez `proxy`. `wideo.html` + `main.jsx`: nagłówek „Wideo” i stan z `/local/video/health` (brak SAM → zdanie z poleceniem `tools/pose-from-video/body3d-setup.sh`; brak klucza → „Szkice nie będą wgrywane”).
- [ ] **Step 4:** Krok CI po `npm run build`: `! grep -rIl -e 'local/video' -e 'wideo.html' dist`. Lokalnie: `npm run build` i ten sam grep → brak trafień.
- [ ] **Step 5:** `.env.example` dostaje `WIDEO_API_URL=` i `WIDEO_API_TOKEN=`. Jeśli blokada plików środowiska nie pozwala agentowi, zostawić to właścicielowi i napisać mu dokładnie te dwa wiersze.
- [ ] **Step 6:** `npm run wideo` → otwiera się strona; `curl -s http://127.0.0.1:5190/local/video/health` → JSON bez klucza; z innego adresu sieciowego tego komputera połączenie odrzucone. `npm run test:front` → PASS.
- [ ] **Step 7: Commit** `Video app: npm run wideo starts its own Vite config on 127.0.0.1 with the helper and an empty page`.

### Task 4: Katalog Pozycji z produkcji

**Files:**
- Create: `tools/pose-from-video/remote.mjs`, `tools/pose-from-video/remote.test.mjs`
- Modify: `tools/pose-from-video/studio.mjs` (adres `poses`), `src/data/repo.js` (wydzielenie `poseFromRecord`)

**Interfaces:**
- Produces: `createRemote({ api, token, fetch = globalThis.fetch }) → { get(path), post(path, body), configured }`; każde zapytanie idzie pod `api + '/api' + path` z `Authorization: Token …`, gdy klucz jest; błąd HTTP rzuca `RemoteError { status, detail }`. `GET /local/video/poses` → lista rekordów jak z `/api/poses/`, z kopią w `work/studio/poses.json` (bez sieci oddaje kopię i `stale: true` w nagłówku `X-Wideo-Stale`). `poseFromRecord(record) → pose | null` w `repo.js` (to, co dziś robi wnętrze `listPoses`).

- [ ] **Step 1: Testy** (`remote.test.mjs`, serwer `node:http` na losowym porcie): zapytanie niesie nagłówek z kluczem; adres spoza `api` nie da się zbudować (`get('//evil.example/x')` rzuca); 403 daje `RemoteError` ze `status` i `detail`; po jednym udanym pobraniu i wyłączeniu serwera `poses` oddaje kopię.
- [ ] **Step 2:** `node --test tools/pose-from-video/remote.test.mjs` → FAIL.
- [ ] **Step 3: Kod** według interfejsów. `listPoses` w `repo.js` woła `poseFromRecord`.
- [ ] **Step 4:** testy → PASS, `npm run test:front` → PASS.
- [ ] **Step 5: Commit** `Video app: pose catalog from production through the helper, cached for offline work`.

### Task 5: Strona z dzisiejszym potokiem; studio traci kontrolki lokalne

**Files:**
- Create: `src/wideo/WideoApp.jsx`, `src/wideo/useLocalFilm.js`, `src/wideo/Segments.jsx`, `src/wideo/wideo.css`, `e2e/wideo.spec.js`
- Modify: `src/ui/VideoTab.jsx` (zostaje: wczytanie JSON, różnice, Tor obok filmu, „Nałóż film”, zapis), `vite.config.js` (bez `videoStudio`), `playwright.config.js` (trzeci serwer: `npx vite --config vite.wideo.config.js`), `e2e/video.spec.js`, `tools/pose-from-video/README.md`

**Interfaces:**
- Consumes: `/local/video/films…` (jak dziś), `/local/video/poses`, `/local/video/health`, `poseFromRecord`.
- Produces: `useLocalFilm(poses, player)` → to, co dziś `useVideoAnalysis` zwraca w części `local` (`job`, `busy`, `segments`, `addSegment`, `makeDraft`, `download`, `openFile`) plus film i analiza; `<Segments video poses current />` przeniesione bez zmian zachowania.

- [ ] **Step 1: e2e (nie przechodzi).** `e2e/wideo.spec.js` przejmuje z `video.spec.js` dwa testy pomocnika („link do filmu: pobranie, odcinek z Pozycją, szkic jako Pozycje i jako Tor”, „film z dysku: do pomocnika idzie dopiero przy szkicu”) pod adresem aplikacji, z pomocnikiem i `/local/video/poses` udawanymi przez `page.route`. Nowy test w `video.spec.js`: w studiu z serwera deweloperskiego zakładka „Wideo” nie ma pola linku ani przycisku „Zrób szkic”.
- [ ] **Step 2:** `npx playwright test e2e/wideo.spec.js e2e/video.spec.js` → FAIL.
- [ ] **Step 3: Kod.** `WideoApp` składa ekran w układzie wybranym w Task 2 z istniejących części: `Stage` w trybie „tylko podgląd” z jednym flyerem grającym Tor szkicu (`useClipPlayer`, kamera filmu przez `eye`), `FilmPane`, `Segments`, przełącznik „Pozycje / Tor”, „Nałóż film”. Bez biblioteki, bez edytora, bez zapisu (wgrywanie w etapie 4). Części wspólne studia i aplikacji mają jedną kopię; z `VideoTab.jsx` znika wszystko za `LOCAL`.
- [ ] **Step 4:** e2e z kroku 1 → PASS; pełne `npx playwright test`; `npm run build` i grep z Task 3.
- [ ] **Step 5: Ręcznie na prawdziwym filmie.** `npm run wideo`, film `W_gkJxJ_eFM`, odcinki 7–17, 18–29, 30–38 → szkic jak dziś w studiu. Zrzut ekranu dla właściciela.
- [ ] **Step 6:** `README.md`: sekcja „W studiu, bez terminala” zastąpiona przez „Aplikacja (`npm run wideo`)”.
- [ ] **Step 7: Commit** `Video app: the film-to-draft flow moves from the studio's Video tab to its own page; the studio tab keeps loading drafts`. PR z wyraźnym zdaniem: po scaleniu `npm run dev` nie robi szkiców z filmu.

---

## Etap 3: kolejka w tle, SAM, wskazanie flyera (gałąź `claude/wideo-3-kolejka`)

> **Zmiany w wykonaniu (14.11):** pomiar z Task 6 dał `SAM_EVERY = 1` (research 3.18). Prostokąt komory
> zastąpiło wskazanie flyera kliknięciem: `Job.focus { t, x, y }` zamiast `chamber`, `detect.py` zapisuje
> `persons`, wybór robi `pick.mjs` `pickFlyer(frames, focus)` (`detected.json` → `keypoints.json`), a nowe
> wskazanie kasuje tylko `body3d.json`, bez ponownej detekcji. Zamiast `ChamberBox`/`chamberBox.js`
> powstały `src/wideo/FlyerPick.jsx` i `src/wideo/filmPoint.js`. Trasa szkicu:
> `POST …/draft { segments, focus?, every?, upload? }`.

### Task 6: Pomiar gęstości klatek SAM

**Files:**
- Modify: `docs/research-pozycje-z-wideo.md` (nowy punkt), `tools/pose-from-video/studio.mjs` (stała `SAM_EVERY`)

- [ ] **Step 1:** Na renderach ze znaną prawdą (`loop-check.mjs --orbit 24`, te same co w researchu 3.15–3.16) policzyć szkic z SAM co klatkę i co trzecią: mediana błędu głębi (cm) i kątów (°).
- [ ] **Step 2:** To samo na `W_gkJxJ_eFM` (7–38 s) i rolce `DeuJJsXMQuy`: liczba przewrotów dopasowania i czas liczenia.
- [ ] **Step 3: Reguła.** `SAM_EVERY = 1` tylko gdy „co klatkę” obniża medianę błędu głębi albo kątów o co najmniej 10% albo usuwa przewrót, którego „co trzecia” nie usuwa. Inaczej `SAM_EVERY = 3`, a „każda klatka” zostaje opcją zlecenia (`job.every`).
- [ ] **Step 4:** Tabela wyników i decyzja w researchu, commit `Research: SAM 3D Body on every frame against every third`.

### Task 7: Zlecenie na dysku

**Files:**
- Create: `tools/pose-from-video/jobs.mjs`, `tools/pose-from-video/jobs.test.mjs`

**Interfaces:**
- Produces: `saveJob(job)` (zapis do `<dir>/job.json.tmp` i `rename`), `loadJobs(workDir) → Job[]` w kolejności `order`. `Job`: `{ id, dir, name, file, state, error?, order, segments, chamber, every, upload: { as: 'track'|'figure'|'sequence'|'none', name }, sent: [{ kind, slug, label }], draft: { kind: 'quick'|'accurate', n } | null }`. Klatki detekcji zostają w `keypoints.json`, SAM w `body3d.json`; `have` (policzone sekundy) wynika z klatek w `keypoints.json`.

- [ ] **Step 1: Testy.** Zapis i odczyt oddaje to samo zlecenie; zlecenie zapisane w stanie pracy (`detect`, `camera`, `fit`, `body3d`, `uploading`) wraca jako `queued`; katalog z uszkodzonym `job.json` daje zlecenie `{ state: 'error', error: 'Uszkodzony zapis zlecenia.' }` i nie przerywa wczytania pozostałych; katalog bez `job.json` jest pomijany.
- [ ] **Step 2–4:** FAIL → kod → PASS (`node --test tools/pose-from-video/jobs.test.mjs`).
- [ ] **Step 5: Commit** `Video app: jobs live on disk and survive a restart`.

### Task 8: Kolejka

**Files:**
- Create: `tools/pose-from-video/queue.mjs`, `tools/pose-from-video/queue.test.mjs`
- Modify: `tools/pose-from-video/studio.mjs` (adresy, `newJob` nie zabija trwającej pracy)

**Interfaces:**
- Produces: `createQueue({ work }) → { add(job), cancel(id), move(id, index), list(), current() }`; `work(job, signal)` to potok z Task 9, jedno zlecenie naraz, błąd jednego nie zatrzymuje następnego. Adresy: `GET /local/video/films` (lista ze stanem i postępem), `DELETE /local/video/films/<id>` (anuluje, zabija jego proces, zostawia pliki), `POST /local/video/films/<id>/move { index }`. Pobieranie filmu nie czeka w kolejce (jest lekkie); kolejka zaczyna się od „Zrób szkic”.

- [ ] **Step 1: Testy** z udawanym `work`: dwa zlecenia idą po kolei, nigdy równolegle; dodanie drugiego nie przerywa pierwszego; `cancel` trwającego wysyła `abort` i rusza następne; błąd w pierwszym nie zatrzymuje drugiego; `move` zmienia kolejność czekających. `studio.test.mjs`: `refusal` odrzuca nowe adresy z obcego `origin` i spoza pętli zwrotnej (Review Focus 5).
- [ ] **Step 2–4:** FAIL → kod → PASS.
- [ ] **Step 5: Commit** `Video app: jobs run one at a time in a queue; a new film no longer stops the running one`.

### Task 9: Potok szybki → dokładny, postęp, wskazanie flyera (pierwotnie komora)

**Files:**
- Create: `tools/pose-from-video/pipeline.mjs`, `tools/pose-from-video/pipeline.test.mjs`, `src/wideo/Queue.jsx`, `src/wideo/ChamberBox.jsx`, `src/wideo/chamberBox.js`, `src/wideo/chamberBox.test.mjs`
- Modify: `tools/pose-from-video/studio.mjs` (`draft` oddaje pracę kolejce; `run` czyta postęp wzorcem `^(\d+)\/(\d+)\b`), `src/wideo/WideoApp.jsx`, `e2e/wideo.spec.js`, `tools/pose-from-video/README.md`

**Interfaces:**
- Consumes: `saveJob`, `createQueue`, `SAM_EVERY`.
- Produces: `runPipeline(job, { run, signal, hasSam })` z etapami po kolei: `detect` (brakujące sekundy, `--chamber` gdy `job.chamber`), `camera`, `fit` → `job.draft = { kind: 'quick' }`, `body3d` (`body3d/venv/bin/python body3d.py <film> --keypoints … --camera … --ranges … --every <job.every ?? SAM_EVERY> --out <dir>/body3d.json`), `fit` → `job.draft = { kind: 'accurate' }`. Po każdym etapie `saveJob`. Bez SAM (`hasSam: false`) kończy na szkicu szybkim z `job.note = 'Tryb dokładny niezainstalowany.'`. `eta(secondsPerFrame: number[], left: number) → seconds` (mediana ostatnich 10). `boxToPixels(rect, { videoWidth, videoHeight, clientWidth, clientHeight }) → [x0, y0, x1, y1]` (film wpisany w okno z zachowaniem proporcji). `POST /local/video/films/<id>/draft { segments, chamber?, every?, upload? }`; katalog Pozycji pomocnik bierze sam (Task 4), nie ze strony.

- [ ] **Step 1: Testy potoku** (udawany `run`, katalog tymczasowy):

```js
test('quick draft first, then SAM, then the accurate draft', …)      // kolejność narzędzi i argumenty
test('a restart during SAM continues body3d.py and skips detection', …) // po przerwaniu: brak detect.py w wywołaniach
test('a new chamber detects again and drops body3d.json', …)
test('a moved segment detects only its new seconds', …)
test('no person in a segment ends the job with the message; the queue goes on', …) // „W odcinku 7–9 s nie widać sylwetki.”
test('without SAM the job ends on the quick draft with a note', …)
test('eta: median of the last ten frames times frames left', …)
```

`chamberBox.test.mjs`: prostokąt na pełnym oknie daje pełny kadr filmu; pasy po bokach filmu pionowego w poziomym oknie są odcinane; prostokąt mniejszy niż 5% kadru zwraca `null`.

- [ ] **Step 2:** `npm run test:front` → FAIL na nowych.
- [ ] **Step 3: Kod pomocnika** według interfejsów. Zmiana `job.chamber` czyści klatki detekcji i `body3d.json`; zmiana odcinków korzysta z `missingSeconds` jak dotąd.
- [ ] **Step 4: Kod strony.** `Queue`: lista zleceń z etapem, procentem i „zostało ok. N min”, anulowanie, przesuwanie. `ChamberBox`: „Zaznacz na filmie” → przeciągnięcie prostokąta na zatrzymanej klatce. Szkic szybki jest podpisany „szkic szybki, dokładny w toku”; dokładny podmienia go sam. Powiadomienie przeglądarki na koniec zlecenia, gdy właściciel na nie pozwolił.
- [ ] **Step 5:** testy → PASS; e2e: zlecenie przechodzi `quick` → `accurate` (pomocnik udawany), zamknięcie i otwarcie strony pokazuje tę samą kolejkę.
- [ ] **Step 6: Ręcznie, miara ze speca.** `W_gkJxJ_eFM` 7–38 s i `DeuJJsXMQuy` policzone w aplikacji: `clips.json` równy co do wartości temu z terminala (te same wejścia; porównanie skryptem, różnica zero albo wyjaśniona). Zatrzymać `npm run wideo` w połowie SAM, uruchomić ponownie: liczenie kończy się, a w wyjściu `body3d.py` licznik zaczyna od brakujących klatek.
- [ ] **Step 7:** `README.md`: kolejka, szkic szybki i dokładny, komora, czasy liczenia oraz akapit „Lepszy komputer” ze speca (sekcja 7: torch z CUDA w `body3d-setup.sh`, wybór urządzenia w `body3d.py`; niezmierzone).
- [ ] **Step 8: Commit** `Video app: quick draft first, SAM 3D Body in the background, progress with time left, chamber box drawn on the film`.

---

## Etap 4: wgrywanie szkicu (gałąź `claude/wideo-4-wgrywanie`)

### Task 10: Wspólny przepis na zapis lotu z filmu

**Files:**
- Create: `src/data/filmSave.js`, `src/data/filmSave.test.mjs`
- Modify: `src/App.jsx` (`saveVideo` woła `saveFilmFlight`)

**Interfaces:**
- Produces: `saveFilmFlight(as, clip, name, { saveTrack, saveFormation, saveSequence, poseName }) → Promise<{ text, saved: [{ kind, id, label }] }>`. `saveTrack({ name, clip }) → id`, `saveFormation({ name, count, flyers }) → id`, `saveSequence({ name, count, steps }) → id`. Kolejność i etykiety dokładnie jak w dzisiejszym `saveVideo` (Figura: Tor potem Figura; Sekwencja: na każdy odcinek Tor i Figura z etykietą `<nazwa> · <k>. <nazwa Pozycji>`, na końcu Sekwencja).

- [ ] **Step 1: Testy** z udawanymi zapisami: `track` → jeden zapis; `figure` → Tor, potem Figura z `clipId` tego Toru; `sequence` na Torze z dwoma odcinkami → 2 Tory, 2 Figury, 1 Sekwencja z krokami w kolejności filmu; błąd drugiego zapisu przerywa i oddaje w błędzie to, co już zapisano (`err.saved`).
- [ ] **Step 2–4:** FAIL → kod → PASS; `npx playwright test e2e/video.spec.js` (opis „zapis lotu z filmu”) → PASS bez zmian w teście.
- [ ] **Step 5: Commit** `One recipe for saving a flight from a film, shared by the studio and the video helper`.

### Task 11: Wgrywanie kluczem

**Files:**
- Create: `tools/pose-from-video/upload.mjs`, `tools/pose-from-video/upload.test.mjs`
- Modify: `tools/pose-from-video/studio.mjs` (adres `upload`, wgranie po szkicu dokładnym), `tools/pose-from-video/pipeline.mjs`, `src/wideo/WideoApp.jsx`, `src/wideo/Queue.jsx`, `e2e/wideo.spec.js`, `tools/pose-from-video/README.md`

**Interfaces:**
- Consumes: `createRemote`, `saveFilmFlight`, `clipToJSON` / `formationToJSON` / `sequenceToJSON`, `FORMATION_PRESETS`.
- Produces: `uploadDraft(job, clip, { remote, poseName }) → { text, saved }`; zapisy to `POST /clips/`, `/formations/`, `/sequences/` z ciałem jak w `repo.js`. Przed pierwszym wgraniem `GET /me/`: rola inna niż `instructor` → `Refused('Klucz należy do konta z uprawnieniami admina. Załóż w adminie zwykłe konto instruktora dla narzędzia i wklej jego klucz.')`. Kolejne wgranie tego samego zlecenia tworzy nowe rekordy z nazwą `<nazwa> · 2`, `· 3`…; wcześniejszych nie rusza. `POST /local/video/films/<id>/upload { as?, name? }`. Stany zlecenia: `uploading → uploaded | unsent`; `job.sent` rośnie o zapisane rekordy.

- [ ] **Step 1: Testy** (udawana produkcja na `node:http`):

```js
test('a track goes up as one unpublished-by-default POST with the token header', …)
test('a sequence posts tracks, figures, then the sequence, in film order', …)
test('an admin or staff key is refused before anything is posted', …)        // zero POST-ów
test('production down: the job is unsent with the reason, the draft stays', …)
test('a 400 from the server is shown with its detail and not retried by itself', …)
test('the second upload of a job is named "… · 2" and posts no PUT or DELETE', …)
test('no status response of the helper ever contains the token', …)
```

- [ ] **Step 2:** `node --test tools/pose-from-video/upload.test.mjs` → FAIL.
- [ ] **Step 3: Kod pomocnika.** Po szkicu dokładnym potok woła `uploadDraft`, gdy `job.upload.as !== 'none'` i klucz jest. Błąd wgrywania nie zmienia `job.draft`.
- [ ] **Step 4: Kod strony.** Przy zleceniu: „Po policzeniu wgraj jako” (Tor domyślnie, Figura, Sekwencja, nie wgrywaj), nazwa (domyślnie nazwa filmu), „Wgraj teraz” (wysyła bieżący szkic, także szybki), przy `unsent` komunikat serwera i „Ponów”, przy `uploaded` nazwy zapisanych rekordów. Bez klucza kontrolki są wyłączone z jednym zdaniem dlaczego.
- [ ] **Step 5:** testy → PASS; e2e z udawanym pomocnikiem: wybór „Sekwencja”, stan `uploaded`, lista rekordów.
- [ ] **Step 6: Ręcznie na produkcji (po wdrożeniu etapu 1 i kluczu od właściciela).** Krótki film, wgranie jako Tor; właściciel widzi nieopublikowany Tor w bibliotece na app.made4.pl i publiczny player go nie pokazuje. Drugi przebieg przy zamkniętej karcie.
- [ ] **Step 7:** `README.md`: konto narzędzia, klucz, co i kiedy się wgrywa.
- [ ] **Step 8: Commit** `Video app: the finished draft goes to production as an unpublished record with the tool account's key`.

---

## Etap 5: ocena wyniku (gałąź `claude/wideo-5-ocena`)

### Task 12: Zgodność klatki z filmem

**Files:**
- Create: `tools/pose-from-video/match.mjs`, `tools/pose-from-video/match.test.mjs`
- Modify: `tools/pose-from-video/draft.mjs` (zapis `<nazwa>.match.json`), `tools/pose-from-video/studio.mjs` (`draft.match` w stanie zlecenia)

**Interfaces:**
- Produces: `matchOf(avatarPoints, flyerPoints, height) → number | null`: średnia odległość par punktów na obrazie podzielona przez wzrost flyera na obrazie; `null` bez flyera albo poniżej 6 wspólnych punktów. `<nazwa>.match.json`: `[{ i, t, d }]` dla każdej klatki odcinków, awatar rzutowany kamerą filmu po dopasowaniu Toru. Bez kamery filmu pliku nie ma.

- [ ] **Step 1: Testy.** Te same punkty → `0`; wszystkie przesunięte o 10% wzrostu → `0.1` (±1e-9); 5 wspólnych punktów → `null`; brak flyera → `null`. `draft.test.mjs`: szkic z kamerą filmu zapisuje wpis dla każdej klatki odcinka, szkic bez kamery nie zapisuje pliku.
- [ ] **Step 2–4:** FAIL → kod → PASS.
- [ ] **Step 5: Commit** `Draft from a film records how far the avatar lies from the flyer in every frame`.

### Task 13: Pasek zgodności

**Files:**
- Create: `src/wideo/MatchBar.jsx`, `src/wideo/matchBar.js`, `src/wideo/matchBar.test.mjs`
- Modify: `src/wideo/WideoApp.jsx`, `src/wideo/Queue.jsx`, `e2e/wideo.spec.js`

**Interfaces:**
- Produces: `matchColour(d) → 'good' | 'fair' | 'bad' | 'none'` z progami `MATCH_FAIR` i `MATCH_BAD` (start: 0,06 i 0,12 wzrostu; ostateczne z kroku 4); `greenShare(match) → 0..1` (klatki `good` wśród klatek z flyerem).

- [ ] **Step 1: Testy.** Progi na granicach; `null` → `'none'`; `greenShare` pomija klatki bez flyera i dla samych `null` zwraca `null`. e2e: klik w pasek przewija film do tej klatki; szkic bez `match` pokazuje zdanie „Ten film nie ma kamery filmu, więc zgodności nie da się policzyć.”.
- [ ] **Step 2–3:** FAIL → kod: pasek pod osią czasu (zielony, żółty, czerwony, szary), w kolejce „zgodność N%”.
- [ ] **Step 4: Progi z właścicielem.** Na `W_gkJxJ_eFM` i `DeuJJsXMQuy` pokazać pasek obok filmu; właściciel wskazuje miejsca rozjazdu; progi ustawione tak, żeby były czerwone. Wartości i data w komentarzu przy stałych.
- [ ] **Step 5:** testy → PASS. **Commit** `Video app: a match bar under the timeline shows where the draft parts from the film`.

### Task 14: „Awatar na filmie”

**Files:**
- Modify: `src/scene/FilmOverlay.jsx` (prop `mode: 'over' | 'under'`, domyślnie `'over'`), `src/scene/Scene.jsx` (przekazanie trybu; w `'under'` bez komory i scenerii), `src/wideo/WideoApp.jsx` (przełącznik widoków i suwak przezroczystości awatara), `e2e/wideo.spec.js`, `tools/pose-from-video/README.md`

- [ ] **Step 1: e2e.** Przełącznik ma trzy pozycje: „Obok siebie”, „Film na scenie”, „Awatar na filmie”; bez kamery filmu dwie ostatnie są wyłączone z podpowiedzią dlaczego; w „Awatar na filmie” zrzut sceny ma w rogu kolor filmu testowego (film w pełnej jasności pod awatarem), a studio (`video.spec.js`) dalej nakłada film półprzezroczyście.
- [ ] **Step 2–3:** FAIL → kod. `'under'`: płaszczyzna filmu rysowana pierwsza, bez testu głębi, pełna jasność; awatar nad nią z przezroczystością z suwaka (domyślnie 0,6).
- [ ] **Step 4: Ręcznie, miara ze speca.** Na obu filmach wzorcowych awatar pokrywa flyera; nagranie ekranu dla właściciela.
- [ ] **Step 5: Commit** `Video app: the avatar alone over the full film, beside the film-over-scene view`.

---

## Etap 6: dwa braki dopasowania

Osobny plan po rozeznaniu (spec, etap 6): najpierw notatka w `docs/research-pozycje-z-wideo.md` z odtworzeniem „flyera pod sufitem” na filmie wzorcowym i wyborem metody dla filmu bez pionów (automatyczna albo ręczne ustawienie awatara na flyerze w jednej klatce), potem plan `docs/superpowers/plans/…-wideo-braki-dopasowania.md`.
