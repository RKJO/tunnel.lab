# tunnel.lab / Chamber

Wizualizacja 3D komory tunelu aerodynamicznego i pozycji lotu. Track A projektu
tunnel.lab — narzędzie na briefing, do publicznego podglądu kombinacji dynamic
i pod voiceover na social.

Dokumentacja: [docs/README.md](docs/README.md), w aplikacji pod `/dokumentacja/` (admin).

## Uruchomienie

```bash
npm install
npm run dev         # http://localhost:5174 (host: true — działa też z telefonu w tej samej sieci)
npm run verify      # kontrola pozycji bez przeglądarki
npm run schema      # przegeneruj schema/*.json po zmianie stawów
npm run test:front  # testy jednostkowe (node --test)
npm run lint        # ESLint (front); npm run lint:server — ruff (backend)
npm run build
```

### Testy przed wysłaniem

`npm install` włącza hook `.githooks/pre-push`: przed każdym `git push` idą
lint, testy frontu, `verify`, schematy, build, `ruff` i testy Django (kilka
minut). Czerwony test zatrzymuje wysyłkę.

```bash
npm run check         # to samo bez push
E2E=1 git push        # dodatkowo pełne scenariusze w przeglądarce
git push --no-verify  # wyjątkowo bez testów
```

CI (`.github/workflows/ci.yml`) powtarza szybkie testy, dokłada PostgreSQL
i `check --deploy`, a po scaleniu do `main` wdraża. Scenariusze w przeglądarce
są w osobnym `e2e.yml`, tylko na żądanie (`gh workflow run E2E --ref <gałąź>`),
i nie blokują wdrożenia. Na runnerze bez GPU trwają długo.

### Testy E2E (Playwright)

Scenariusze instruktora na prawdziwym stosie (`e2e/`): logowanie, katalog,
strojenie z cofaniem, wzorce, zapis toru i pozycji, fokus z klawiatury,
widok telefonu. Serwery podnosi sam Playwright (`webServer` w configu);
potrzebne jest tylko konto do logowania hasłem:

```bash
cd server && .venv/bin/python manage.py shell -c "from django.contrib.auth.models import User; u,_ = User.objects.get_or_create(username='demo'); u.is_staff = u.is_superuser = True; u.set_password('demo-haslo-123'); u.save()"
cd .. && npm run dump && (cd server && .venv/bin/python manage.py import_poses ../poses-dump.json --author demo)
npx playwright install chromium   # raz, pobiera przeglądarkę
npm run test:e2e
```

Import katalogu nie jest ozdobą: zapis toru stempluje pierwszy waypoint
`poseId`, a FK-check serwera odrzuca odniesienie do pozycji spoza bazy —
na świeżej bazie scenariusz zapisu toru dostaje 400.

Inne konto: `E2E_USER`/`E2E_PASS` w env. Gotowa przeglądarka zamiast
pobieranej: `CHROMIUM_PATH=/ścieżka/do/chromium`. Port 8000 zajęty przez
inny projekt: `API_URL=http://localhost:8001 npm run test:e2e` (ten sam
adres czyta Vite i webServer Playwrighta).

Scenariusze startują w Tunelu **bez hali** (`storageState` w
`playwright.config.js`): hala na programowym WebGL potraja koszt klatki
i CI z nią trwał godzinę. Testy hali (`e2e/scenery.spec.js`) włączają ją
same; narzędzie zrzutów `e2e/shots.spec.js` bierze domyślnie Deski.

Testy rysują też scenę w lekkim trybie (`tunnel.render` = `lite`,
`src/scene/lite.js`): pół rozdzielczości, bez cieni i wygładzania. Bez tego
pełny zestaw na programowym WebGL trwał ponad 5 godzin.

Zmiana w tym, co widać w przeglądarce? Puść przed PR-em pełne E2E lokalnie:
`E2E=1 git push` albo `npm run test:e2e`.

## Backend

Serwer Django (`server/`) trzyma pozycje i tory; instruktorzy logują się kontem Google.

```bash
cd server
uv venv .venv                    # raz; wersja Pythona z server/.python-version
uv pip install -r requirements.txt -r requirements-dev.txt
.venv/bin/python manage.py migrate
.venv/bin/python manage.py runserver 8000
```

Front (`npm run dev`, port 5174) proxuje `/api` i `/accounts` na `:8000`, więc jest
same-origin i działa na sesyjnej cookie — bez CORS i bez tokenów w localStorage.

Konto instruktora zakłada się w `/admin` z jego adresem Gmail. Logowanie przez
Google tylko łączy się z takim kontem i **nigdy nie tworzy nowego** — a łączy
wyłącznie wtedy, gdy Google potwierdzi, że adres jest zweryfikowany. Uprawnienia
są proste: każdy zalogowany zapisuje, ale modyfikuje i kasuje wyłącznie własne
rekordy (`IsAuthorOrReadOnly`); grup ani `is_staff` API nie używa.

Sekrety z env: `SECRET_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOWED_HOSTS`.

Katalog startowy do bazy:

```bash
npm run dump
cd server && .venv/bin/python manage.py import_poses ../poses-dump.json --author <login>
```

Figura zawodnicza Solo Speed (Snake z sześcioma przecięciami Sideline i trzema
Centreline — liczby są mierzone w generatorze, nie deklarowane — plus dwie
orbity Vertical na wysokości Ringu):

```bash
node scripts/solo-speed.mjs
cd server && .venv/bin/python manage.py import_clips ../solo-speed.json --author <login>
```

Weryfikator umie zmierzyć jedno i drugie źródło:

```bash
npm run verify                                        # pozycje z repo
node scripts/verify-poses.mjs --poses poses-dump.json  # pozycje z bazy
```

### Kontener

```bash
export SECRET_KEY=... GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... ALLOWED_HOSTS=twoja.domena
docker compose up -d --build
```

Dwie usługi: `web` (nginx — zbudowany front + proxy `/api`, `/accounts`,
`/login`, `/logout`, `/admin`, `/static` do Django, ta sama lista co w devowym
proxy Vite) i `api` (gunicorn, bez portu na świat). Publikowany jest tylko
`web` na `:8000`. Migracje lecą same przy starcie kontenera `api`, który ma
też healthcheck i nie chodzi jako root.

Baza siedzi na nazwanym wolumenie (`tunnel-db:/data`), nie w warstwie obrazu —
przeżywa `docker compose up -d --build`. Sekrety wyłącznie z env; brak
`SECRET_KEY` wywala start (`:?` w `compose.yml`).

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8000/api/poses/
```

Oczekiwane lokalnie: **`301`**, nie `200` — `DEBUG=0` włącza
`SECURE_SSL_REDIRECT` (`settings.py`), a lokalny curl mówi czystym HTTP. `301`
to dowód, że blok produkcyjny działa. Na produkcji TLS kończy się przed
`web`; nginx przekazuje `X-Forwarded-Proto` dalej, `SECURE_PROXY_SSL_HEADER`
go rozpoznaje i pętli przekierowań nie ma. Sam front (`/`) odpowiada `200`
także po HTTP — statyczny HTML nie niesie niczego do ochrony.

### Deploy na MyDevil

Produkcja: **made4.pl** na MyDevil (serwer `s84`, login `rkjo`).
`main` z zielonym CI jedzie tam sam — job `deploy` w
`.github/workflows/ci.yml` czeka na `front`, `backend` i `backend-postgres`
(oraz `e2e`, gdy odpalone ręcznie), więc czerwony test zatrzymuje wdrożenie.

Na MyDevil nie ma Dockera ani roota: aplikacja chodzi pod **Phusion
Passengerem**, a `web/nginx.conf` i `compose.yml` zostają dla wariantu VPS.
Dwie domeny, ten sam kod Django i ta sama baza: `made4.pl` to strona
(stare `/lab/…` przekierowuje do studia), `app.made4.pl` to studio w korzeniu.
Na każdej Django siedzi pod `/api`, `/login`, `/admin`, `/accounts`, `/static`.
Studio ma jeden origin, czyli sesja i CSRF zachowują się dokładnie jak w devie
za proxy Vite.

```
~/domains/made4.pl/   ← i tak samo ~/domains/app.made4.pl/
├── .env              ← jeden plik dla frontu i backendu, chmod 600
├── venv/             ← virtualenv Passengera
├── schema/           ← SCHEMA_DIR trafia tu domyślnie, bez zmiennej
├── poses-dump.json
└── public_python/    ← TYLKO tu sięga `rsync --delete`
    ├── passenger_wsgi.py     (z repo — patrz niżej)
    ├── deploy/remote-deploy.sh
    └── public/               ← Passenger oddaje bez budzenia Pythona
        ├── app.html          ← dist/ (app.made4.pl); na made4.pl tylko robots.txt z site/
        ├── static/           ← collectstatic (na made4.pl także CSS, fonty, zdjęcia i hero strony)
        └── media/            ← tylko made4.pl: okładki i zdjęcia artykułów, MEDIA_ROOT obu domen
```

Strona `made4.pl` (od 2026-10, etap 6) to szablony Django z `server/www/`; podgląd lokalnie:
`STUDIO_URL=http://localhost:5174/ server/.venv/bin/python server/manage.py runserver 8031`.

Sekrety, venv i baza leżą **piętro nad** katalogiem wdrożenia, więc `--delete`
nie ma jak ich tknąć. Odwrotnie z `passenger_wsgi.py` i `deploy/`: one leżą
w repo, w `server/`, bo plik dołożony ręcznie na serwerze zniknąłby przy
pierwszym wdrożeniu i położył całą domenę.

Wdrożenie wypycha kod, `schema/`, zbudowany front i stronę, a potem po SSH
uruchamia `server/deploy/remote-deploy.sh`: `pip install -r
requirements-prod.txt`, `migrate`, `collectstatic`, `import_poses`
i `devil www restart`, najpierw na `app.made4.pl`, potem na `made4.pl`. Na
koniec job sprawdza curl-em API i korzeń obu domen oraz przekierowanie `/lab/`.

Krok po kroku — jednorazowa konfiguracja serwera, komendy do wklejenia,
sekrety w GitHubie i lista weryfikacji po pierwszym wdrożeniu:
**`docs/deploy-mydevil.md`**.

### Jeden `.env` na front i backend

Vite czyta go przez `loadEnv`, Django przez `config/env.py` — ten sam plik,
piętro nad projektem Django (`repo/.env` lokalnie, `~/domains/made4.pl/.env`
na hostingu). Wzór ze wszystkimi zmiennymi: **`.env.example`**.

Do devu nie trzeba z niego nic: wszystko ma wartości domyślne. Prawdziwe
zmienne środowiska wygrywają z plikiem, więc `API_URL=… npm run dev`
i `DEBUG=0 … manage.py check --deploy` dalej działają z jednej linijki.

Dwie zmienne wiążą front z backendem:

| Zmienna | Co robi |
|---|---|
| `APP_BASE` | przedrostek zbudowanego frontu (`/` w devie i na `app.made4.pl`). Vite wstawia go w `import.meta.env.BASE_URL`, Django używa w kaflu „Lab” na ekranie po zalogowaniu (`/start/`) |
| `STUDIO_URL` | tylko na `made4.pl`: adres studia (`https://app.made4.pl/`); domena serwuje wtedy stronę (`config.urls_site`), a `/lab/…` przekierowuje do studia |
| `MEDIA_ROOT`, `MEDIA_URL` | pliki wgrane (okładki, zdjęcia artykułów); na hostingu obie domeny: katalog `made4.pl/public_python/public/media` i `https://made4.pl/media/` |
| `FLYSPOT_*` | ID oferty FlySpot, z której strona bierze wolne terminy (`docs/kiedy-lecimy-flyspot.md` §3); domyślne w `settings.py` |
| `DB_ENGINE` | puste = SQLite (dev, CI, compose), `postgresql` = baza z panelu MyDevil |


## Jak to jest zbudowane

**Render leci w przeglądarce, real-time.** Nie pre-renderowane wideo — bo trzeba
móc obracać scenę, przybliżać i wyłączać szybę, żeby obejrzeć flyera z każdej
strony. Z nagrania interaktywności nie da się odzyskać, w drugą stronę tak
(klatki ze sceny można zrzucić do wideo później).

**Pozycje to dane, nie zapieczone animacje.** Poza = zestaw kątów stawów w
`src/poses/`. Dopisanie pozycji nie wymaga Blendera ani re-eksportu — to nowy
plik z liczbami. Poprawka "łokcie za nisko" to zmiana jednej liczby.

**Rig jest opisany w pozycji stojącej**, a orientacja ciała względem osi tunelu
to osobne pole `body.pitch`:

```
  0   head-up (sit)        90   belly
180   head-down           -90   back
```

Dzięki temu Neutral Belly i Neutral Back to ta sama praca stawów przy dwóch
orientacjach, a nie dwie osobne animacje. Jeden rig obsługuje wszystkie cztery
bazowe orientacje z taksonomii IBA.

## Wymiary

Komora **4,267 m średnicy**, rysowana do 5 m wysokości, metry
(`src/scene/dimensions.js`). Odniesienie: FlySpot Warszawa — 14 stóp, czyli
światowy standard zawodniczy. Reguła FAI 4.2.1 wymaga minimum 4,25 m, więc
FlySpot jest na standardzie z zapasem 1,7 cm. (Wcześniej stało tu 4,2 m, czyli
o 5 cm poniżej minimum.)

Drzwi siedzą na środku panelu szyby, pomiędzy słupkami. Ich kąt wyznacza też,
która linia sędziowska jest startowa — reguła FAI 2.5 mówi „clockwise from the
doorway".

**Odniesienia zawodowe** (`COMPETITION` w `dimensions.js`, warstwa „Linie"):
dwie Sidelines, Centreline i dwa Ringi 2 m nad siatką, wg reguł FAI 2.5-2.7
(sprawdzone w wydaniu 2026). Figury Dynamic są definiowane względem nich: Snake
przecina Sideline sześć razy i Centreline trzy, Vertical to dwie orbity wokół
Ringu.

Rozmieszczenie idzie wprost z przepisu, nie z oka:

- Sidelines stoją **180° naprzeciw siebie**, a startowa jest ta **zgodnie
  z ruchem wskazówek zegara od drzwi**, patrząc z góry (2.5). U nas: jeden panel
  od drzwi — sam kąt względem wejścia przepis oddaje organizatorowi (4.2.6).
- **Start Sideline jest ZIELONA, przeciwna NIEBIESKA** (4.2.2.1). Przez jedną
  sesję stało w kodzie odwrotnie; przywrócone 2026-09-23.
- Centreline biegnie **90° od sidelines** (2.6). Przepis mówi o jednej linii na
  ścianie; rysujemy oba przecięcia płaszczyzny ze ścianą, bo z jedną linią nie
  widać płaszczyzny. To świadome odstępstwo, wyłącznie wizualne.
- Kamery sędziowskie stoją **na ocenianej linii, na wysokości Ringu** (4.2.7.1,
  6.5.2.3) — ta od Sideline dosłownie w miejscu Ringu, więc patrzy przez jego
  otwór, tak jak sędzia przykładający oko do kółka.

## Model postaci

Flyerzy to cztery własne postacie z [Tripo](https://developers.tripo3d.ai)
(`public/models/flyer-*.glb`, lista w `src/scene/avatars.js`): tunelowy czarny
i czerwony, tunelowa i skydiver z uprzężą i kontenerem, a do tego biały manekin bez twarzy i bez kasku
(X Bot z Mixamo, niżej). Czarny i Czerwony mają dwa kaski do wyboru w zakładce **Szyk**: domyślny Cookie G35
i w typie Sky Helmets (`helmet-sky.glb`, `tools/avatars/helmet_sky.py`). Skydiver i Tunelowa noszą Cookie G35 (matowy czarny,
lustrzana szybka; skydiver z kamerą na szczycie), model z Tripo ze zdjęcia produktu, przypięty
`tools/avatars/helmet_swap.py`. Powstały ze zdjęć z zawodów (Flyspot XI Polish Open): zdjęcie → ta sama
postać w T-pozie → model 3D → rig Mixamo z Tripo, dopasowany do silnika skryptem
`tools/avatars/tripo_to_app.py` (instrukcja: `tools/avatars/README.md`). Każdy plik
przechodzi `node scripts/glb-rig-check.mjs <plik>`. Awatara wybiera się per flyer w
zakładce **Szyk** (wybór pamięta przeglądarka, `tunnel.avatars`).

Licencja: modele wygenerowane na koncie API Tripo (prawa komercyjne przy koncie API).

`public/models/xbot.glb` (**Mixamo X Bot**) to od 2026-10-27 znów Manekin w aplikacji (decyzja właściciela),
od 2026-12-30 biały i bez wbudowanych animacji (`tools/avatars/mannequin.py`). Z tego pliku korzystają też filmy
z Blendera (`tools/blender-scenery/`); wyciąganie póz z animacji (`scripts/extract-pose-from-animation.mjs`)
potrzebuje oryginału: `git show ac4f8a3:public/models/xbot.glb`. Licencja Mixamo: darmowe komercyjnie w gotowym produkcie,
zakaz rozdawania i odsprzedaży surowych plików — plik, który przeglądarka musi pobrać, to szara strefa.

### Jak poza trafia na model

Mixamo stoi w T-pozie, a nasz schemat opisuje kąty względem „ręce wzdłuż ciała". Do tego
konwencje osi lokalnych różnią się między kośćmi, więc ustawianie kątów wprost na kościach
kończy się połamaną postacią. `retarget.js` robi to w dwóch krokach:

1. **Poza zerowa** — mierzy na modelu, w którą stronę celuje każda kość w spoczynku,
   i liczy obrót sprowadzający ją tam, gdzie nasz rig ma ją przy wszystkich kątach na
   zerze. To poprawka T-poza → na baczność, wyliczona z modelu, nie wpisana z palca.
2. **Obrót stawu** — docelowy obrót kości to `q_staw · q_zero` w przestrzeni modelu,
   a lokalny `q_rodzic⁻¹ · q_cel`.

Dzięki temu nadal nie zgadujemy konwencji osi, a w odróżnieniu od poprzedniej wersji
(celowanie kością w kierunek) mamy kontrolę nad skrętem kończyny.

Sterowanych jest **20 z 27 istotnych kości** — reszta to końcówki, które tylko dziedziczą:
oczy, czubek głowy i palce stóp. Palce dłoni (40 kości) są świadomie poza zakresem.

`npm run verify` sprawdza to na prawdziwym szkielecie z GLB: obecnie 0,000 st. błędu.

## Układanie i zapisywanie pozycji

Kąty w plikach pozycji to wartości startowe. Poprawne ustawienie zna instruktor, nie kod —
więc pozycję układa się **na modelu**, a nie dyktując liczby. Dwa sposoby, jedna wartość
pod spodem:

- **Chwytanie** — czerwony punkt na końcu każdej kończyny. Łapiesz łokieć, żeby ustawić
  ramię; dłoń, żeby ustawić przedramię. Przeciąganie rzutuje kursor na sferę wokół stawu,
  a solver (`aim.js`) zamienia kierunek z powrotem na kąty.

  Punkty siedzą na **kościach modelu**, nie na rigu referencyjnym: rig mówi, co znaczy
  „łokieć 90 stopni", ale to model ma proporcje, które widać na ekranie, i one się różnią
  (tors o 6,8 cm krótszy, podudzie o 3,1 cm dłuższe). Uchwyt liczony z rigu odjeżdżał od
  stawu o 7-13 cm, a dłoń modelu w ogóle nie szła za uchwytem nadgarstka — bo staw końcowy
  zostaje w retargecie z obrotem spoczynkowym modelu, o 90 st. innym niż w rigu.
- **Suwaki** — 27 kontrolek w czterech grupach, z polem liczbowym (strzałki ±1°,
  Alt+strzałka ±0,1°).

**Blokada symetrii** jest domyślnie włączona: jeden suwak rusza obiema kończynami
lustrzanie. Po rozpięciu stron dostajesz osobno lewą i prawą — i dopiero to pozwala
ułożyć turn albo side slide.

Ułożoną pozycję nazywasz i zapisujesz. Zapis idzie do `localStorage`, żeby przetrwał
odświeżenie, ale to brudnopis. **„Eksportuj plik"** daje gotową treść do wklejenia
w `poses/<kategoria>/` — dopiero tam pozycja staje się trwała i wersjonowana.

## Staw ma trzy kąty, nie dwa

Dwa kąty opisują kierunek, w którym celuje kończyna — a to 2 z 3 stopni swobody. Brakuje
skrętu wokół własnej osi, czyli tego, w którą stronę patrzy kolano i łokieć.

Bez trzeciego kąta pozostałe dwa musiały robić jego robotę i traciły dźwignię
w niektórych ustawieniach. Konkretnie: suwak „Ramiona w przód" przy rozłożonych ramionach
(abduct 88°) przesuwał ramię o **4° na całym swoim zakresie**, a przy 90° o **0°** —
gimbal lock dokładnie tam, gdzie żyją pozycje lotu. Po zmianie odpowiednio 176° i 180°.

Każdy staw kulisty ma teraz pełny obrót, zawiasowy (łokieć, kolano) jeden kąt. Kolejność
składania jest opisana w `poses/joints.js` i dobrana tak, żeby osobliwości wypadały poza
pozycjami lotu. To nadal zapis Eulera, więc osobliwości istnieją — pilnuje ich test
dźwigni.

Praktyczny skutek dla dwóch suwaków, o który warto wiedzieć: przy nogach w dół (belly,
back, head-down) kolana rozstawia **Rozstaw nóg**, a przy nogach wyprowadzonych w przód
(sit) robi to **Nogi: skręt**. Podpowiedź jest przy suwaku.

## Tor lotu

Tor to lista waypointów kluczowych: kiedy, gdzie i czym flyer jest zwrócony. Wszystko inne
— narysowana linia, ruch przy odtwarzaniu, wzorce — z tego wynika, więc narysowany tor
jest z definicji tym, po którym postać leci.

- **Pozycja kartezyjnie**, nie biegunowo. Interpolacja w promieniu i kącie zamienia
  prostą w łuk: zamówiony „lot na ukos" wyszedłby zakrzywiony (zmierzone: 0,59 m
  odchyłki). Matematyka biegunowa zostaje w generatorach wzorców.
- **Krzywa Catmull-Rom `centripetal`**. Liniowy lerp zamienia carving w wielokąt —
  przy 12 waypointach na obrót odchyłka od okręgu rośnie z 1,7 mm do 34 mm. Pętla musi
  być zadeklarowana (`closed`), bo krzywa otwarta rozjeżdża się na skrajnych przęsłach
  o 20,9 mm, czyli dokładnie w miejscu domknięcia okręgu.
- **Zwrot ciała jest TRYBEM, nie kątem** — „do środka", „do ściany", „wzdłuż toru".
  Zapieczony kąt zestarzałby się przy pierwszej edycji: przesuwasz waypoint albo zmieniasz
  pozycję i figura po cichu przestaje być inface. Tryb siedzi na waypoincie, z domyślną
  wartością z klipu, więc fragment lotu może mieć własny zwrot.
- **Wzorce** (`patterns.js`) — carving, orbita pionowa (Eagle / Reverse Eagle), linie
  proste (Forward & Backward, Side Slide, Up & Down) i turn w miejscu. Wstawiony wzorzec
  wpisuje waypointy i przestaje istnieć; dalej rusza się je jak własne. Liczba waypointów jest
  suwakiem (3–48, domyślnie 12): gęściej znaczy dokładniejszy okrąg i więcej miejsc,
  w których da się ułożyć ciało wzdłuż toru. Ręcznie waypointów zawsze można dołożyć bez
  limitu — „Dodaj waypoint".
- **Sylwetka zmienia się w locie.** Waypoint może mieć własne `tune` — nadpisania kątów
  nałożone na jej pozycję. Między waypointami kąty przechodzą płynnie (`blendPoses`),
  a orientacja ciała kwaternionem, więc „na wznak, do góry i tam do pionu" jest jednym
  ruchem, a nie przeskokiem. Suwaki układają ZAWSZE ten waypoint, na której stoisz —
  bez trybów: domyślny tor ma jeden waypoint, więc „stroisz pozycję" i „stroisz waypoint"
  były tą samą czynnością, dopóki nie powstał tor. Ruch suwaka na waypoincie bez własnej
  pozycji przypina jej tę z panelu, bo `tune` to nadpisania liczone WZGLĘDEM pozycji.
  Nazwaną pozycję poprawia się więc tak: ułóż sylwetkę na waypoincie i zapisz ją albo
  rozprowadź po torze.
- **Waypoint jest ABSOLUTNA, nie przyrostowa.** Waypoint bez strojenia znaczy „tu ciało
  wygląda jak poza bazowa", a nie „tu nic nie zmieniam" — więc po ułożonym waypoincie
  sylwetka wraca do bazy na następnym przęśle. Tak samo działa reszta toru: położenie
  i przypisana pozycja też są własnością waypointu, nie dziedziczą się z poprzedniej.
  Dziedziczenie kusi („od czwartej lecę tak"), ale wtedy sylwetka waypointu 12 zależy od
  tego, co zrobiłeś osiem waypointów wcześniej. Zamiast tego są dwa zasięgi rozprowadzania:
  **„Na wszystkie waypointy"** i **„Od tej w przód"**, a kropka przy numerze waypointu mówi,
  które są ułożone.

- **Kilka waypointów naraz** (`src/anim/section.js`). Shift+klik na osi albo w scenie bierze
  odcinek, Ctrl+klik (⌘) dokłada albo zdejmuje jeden, a „od–do" i „Cały tor" w zakładce
  „Waypoint" robią to samo bez klawiatury. Suwaki, kropka w scenie i klatka na osi ruszają wtedy
  wszystkie zaznaczone o tyle samo, Pozycja i kąt ciała trafiają na wszystkie, a „−" i Delete
  je usuwają. Zmieniają się TYLKO zaznaczone: Pozycja i kurs obowiązują „od waypointu w przód",
  więc waypointy za odcinkiem dostają wpisane wprost to, co po nim dziedziczyły. Tak samo po
  usunięciu, także jednego.
- **Wygładzanie odcinka** (`smoothWaypoints`). Suwak podaje czas: znikają ruchy krótsze niż
  tyle sekund, dłuższe zostają. To splajn wygładzający po czasie, więc liczy się tak samo przy
  gęstym i rzadkim Torze i nie rusza jednostajnego lotu ani jednostajnego obrotu (pełne 360°
  zostaje pełnym). Miejsce, obrót całego ciała i stawy można włączać osobno. Obrót idzie jako
  orientacja złożona, nie kurs i pochylenie z osobna: głową w dół obie liczby skaczą, choć ciało
  obraca się równo. Waypointy spoza zaznaczenia oraz początek i koniec Toru stoją, a suwak
  z powrotem na zero oddaje Tor co do joty. Na szkicach Snake z filmu dobrze zacząć od 0,6–0,8 s.

`heading` to obrót wokół **pionowej osi tunelu**, osobny od `body.yaw`. To nie jest
duplikat: zmierzone, że przy belly zmiana `body.yaw` z 0 na 90° nie obraca głowy, tylko
robi beczkę — kolejność składania obrotów sprawia, że yaw działa przed położeniem ciała.
Przy pozycjach pionowych obie rzeczy się pokrywają i stąd `body.yaw` działa tam jak
In Face / Out Face.

## Trzy warstwy ruchu

Rozdzielone celowo, bo to trzy różne rzeczy:

- **Tor lotu** — flyer wykonuje figurę: carving, orbitę, przelot. Orientacja idzie
  kwaternionem, bo przejście belly-back musi być obrotem wokół osi podłużnej ciała;
  mieszanie `pitch` z +90 na −90 przeprowadziłoby postać przez zero, czyli przez sit-fly.
- **Wiatr** (`windIdle.js`) — mikrokorekty ciała, „on żyje". Przycisk **Wiatr** w nagłówku
  paska edycji: włącznik (domyślnie **wyłączony**, bo przy strojeniu kątów drgania tylko
  przeszkadzają), **Nawiew** (siła strugi; 100% = `NAWIEW_MAX`, trzy razy więcej niż przed
  14.10) i **Bezwładność** (tylko przy odtwarzaniu). Turbulencji (trzepot dłoni, stóp i głowy)
  aplikacja od 14.10 nie daje — została w `windIdle` dla eksportu do Blendera. Każdy flyer formacji drga
  we własnej fazie. Z wczytanym torem drgania chodzą na czasie playera: pauza to
  prawdziwa stopklatka, zwolnione tempo spowalnia też drgania; bez toru model żyje
  na zegarze renderu.
- **Bezwładność** (`anim/inertia.js`) — sprężynowo-tłumiony podążacz pozycji z toru:
  pęd wynosi flyera SZEROKO na zakrętach (filtr 1. rzędu ścinałby je do środka).
  Działa tylko przy odtwarzaniu; scrub i stop snapują na pozycję autorską. Suwak
  0 = bajpas.

## Panel i pasek

Ekran dzieli się wzdłuż jednego pytania: **panel boczny mówi, co mam zapisane, pasek
pod sceną — co właśnie edytuję.**

Panel boczny to biblioteka, sekcje zwijane `<details>` bez stanu w Reakcie —
przeglądarka pamięta otwarcie sama, a zwinięta sekcja w ogóle nie renderuje dzieci:

```
▾ FORMACJA        liczba flyerów, miejsce w szyku, zapisane formacje
▾ POZYCJA         katalog pozycji, zapis i eksport, cue'y na briefing
▾ ODTWARZANIE     zapisane tory
```

Pasek na dole to aktywna edycja. Na jego GÓRNEJ krawędzi siedzi listwa **Kamera**
(`CameraStrip.jsx`). Jest POZA zwijanym ciałem paska, więc kamera zostaje dostępna
zawsze — także przy zwiniętym pasku i na telefonie, gdzie panel siedzi za
hamburgerem.

Ujęcia stoją w dwóch szynach: swobodne (Swobodna / Przód / Bok / Góra) i sędziowskie
(Sideline / Centreline). Sędziowskie są widoczne ZAWSZE i **same zapalają linie** —
wcześniej pojawiały się dopiero po włączeniu przełącznika „Linie", czyli najbardziej
domenowa funkcja aplikacji była odkrywalna przypadkiem. Warstwy sceny siedzą pod
jednym przyciskiem „Warstwy n/6" i rozwijają się w linii listwy, w lewo. Pod spodem
linia statusu tłumaczy bieżące ujęcie — tam przeniosła się treść dawnych tooltipów,
których na dotyku nie ma. Skróty **1-4** przełączają ujęcia swobodne, **5-6**
sędziowskie, **Shift+1..6** warstwy.

Warstwa **Strugi** (domyślnie wyłączona, też w publicznym playerze) pokazuje, jak powietrze opływa ciało: w całym tunelu
ledwo widoczne smugi, przy flyerze cienkie nitki dymu, ciemnoniebieskie tam, gdzie ciało odgina strugę. Flyera znosi w stronę przeciwną do tej,
w którą odrzuca powietrze. To przybliżenie z kształtu ciała (`src/scene/airflow.js`), nie symulacja przepływu ani pomiar.
Nie ma jej w Niebie ani w Przekroju; przy włączonej dym jest też na filmie i zdjęciu.

```
Kamera [ Swobodna · Przód · Bok · Góra ] [ Sideline · Centreline ]   [ Warstwy 4/6 ]
       Sideline — kamera sędziego stoi NA ocenianej linii, na wysokości Ringu
──────────────────────────────────────────────────────────────
[ POZYCJA CIAŁA ] [ TOR ] [ WAYPOINT ]      ← Cofnij   Ponów →
──────────────────────────────────────────────────────────────
  POZYCJA CIAŁA  27 suwaków w czterech partiach: Ciało, Tors, Głowa i ramiona,
                 Biodra i nogi — przyciski w rządku, otwarta jest JEDNA,
                 jej suwaki idą pod nimi w kolumnach (plecy: łuk, skręty,
                 skłony; Ciało: osie X · Y · Z w jednym rzędzie); WIATR to
                 przycisk w nagłówku paska: włącznik · Nawiew · Bezwładność
  TOR            wzorce, wielkość i czas wzorca, liczba waypointów, pętla
  WAYPOINT       zaznaczony waypoint albo kilka naraz: przypisanie pozycji, bok / przód-tył /
                 wysokość, kurs, wygładzanie, usuwanie
──────────────────────────────────────────────────────────────
  player         ◀ + − ▶, oś czasu z numerami, odtwarzanie i tempo
```

Dwie rzeczy są POZA zakładkami, bo dotyczą wszystkich trzech: **cofanie**
(jedna historia obejmuje ciało, tor i waypoint) w wierszu zakładek i **player**
zawsze na dole — przełączenie zakładki nie zabiera kontroli nad czasem. Zakładka przełącza się też sama, kontekstowo — złapanie uchwytu
waypointu w scenie przerzuca na „Waypoint", złapanie kończyny na „Pozycję ciała".

Pasek ma **ustaloną wysokość** (`clamp(260px, 34vh, 350px)`), niezależnie od zakładki
i tego, która partia suwaków jest rozwinięta — scena nad nim dostaje tyle samo
miejsca przez cały czas i nic nie skacze; czego pasek nie zmieści, przewija
zakładka. Przy środku studia ≥ 900 px player stoi w jednym rzędzie. Strzałka ▾
w nagłówku zwija pasek do samego nagłówka, a w widoku „tylko podgląd" (telefon,
w przyszłości strona dla widza) paska edycji nie ma wcale — zostaje sam player."

**Na telefonie startuje sama scena**: pasek jest zwinięty do nagłówka (rozwija go ta
sama strzałka), a panel boczny siedzi pod hamburgerem w lewym górnym rogu. Na 400 px
szerokości każdy piksel oddany sterowaniu jest pikselem zabranym komorze, a po to
otwiera się tę aplikację. Grupy suwaków
startują zwinięte i otwierają się po jednej: otwarcie „Torsa i głowy" zamyka
„Ciało".

## Struktura

```
src/
  scene/
    dimensions.js     wymiary komory — jedyne źródło prawdy
    segments.js       długości segmentów ciała
    rig.js            pozycje i obroty stawów z kątów pozy (czysty three)
    retarget.js       przeniesienie pozy na kości Mixamo
    aim.js            solver chwytania: kierunek -> kąty
    windIdle.js       wiatr: mikrokorekty + trzepot z turbulencją, porywy, desync; NAWIEW_MAX
    Chamber.jsx       szyba, pierścienie, słupki, siatka podłogi, drzwi
    Flyer.jsx         model flyera (avatars.js) z Tripo, lustrzana szybka kasku
    handles.js        które kończyny mają uchwyt i na jakiej kości siadają
    PoseHandles.jsx   uchwyty do chwytania kończyn w scenie
    BodyAxes.jsx      osie X/Y/Z suwaków „Ciała" przy miednicy (rozwinięta partia „Ciało")
    FlightPath.jsx    linia toru, kropki waypointów, uchwyty przesuwania
    CameraRig.jsx     orbita + kanoniczne ujęcia (przód/bok/góra)
    Scene.jsx         kompozycja i światło
  anim/
    clip.js           tor jako dane: waypointy, krzywa, próbkowanie, zacisk
    section.js        edycja kilku waypointów naraz: przesuwanie, obrót, czas, usuwanie, wygładzanie
    clipStore.js      zapis nazwanych torów
    inertia.js        bezwładność lotu: sprężynowy podążacz 2. rzędu
    facing.js         zwrot ciała: który kierunek celuje i pod jakim kątem
    patterns.js       wzorce figur jako zaczyn waypointów
  data/
    store.js          localStorage w try/catch + slug — jedno miejsce
    repo.js           jedyne wejście do zapisanych danych, już asynchroniczne
  poses/
    joints.js         jakie ciało ma stawy i jak się składają ich obroty
    schema.js         definePose / resolvePose — schemat rekordu pozy
    tunable.js        parametry wystawione na suwaki + eksport
    store.js          zapis nazwanych pozycji
    belly/ back/ sit/ head-down/    katalog pozycji
  ui/
    ControlPanel.jsx  panel boczny = biblioteka: katalog, tory, formacje
    Stage.jsx         środek studia: listwa Kamera + scena + player; `viewOnly` = tylko podgląd (telefon)
    EditColumn.jsx    kolumna edycji po prawej: zakładki Pozycja ciała / Tor / Waypoint / Szyk
    PlayerBar.jsx     player pod sceną: nawigacja po waypointach, oś czasu, odtwarzanie
    CameraStrip.jsx   listwa Kamera: szyny ujęć, zwinięte warstwy, status; widoczna zawsze
    WindSection.jsx   wiatr w nagłówku paska edycji: włącznik, Nawiew, Bezwładność
    TrackTab.jsx      zakładka „Tor": wzorce, wielkość, czas, pętla
    WaypointTab.jsx   zakładka „Waypoint": zaznaczanie kilku, pozycja, x/z/wysokość, kurs, wygładzanie
    PoseTuner.jsx     zakładka „Pozycja ciała": suwaki strojenia
    TrackTimeline.jsx oś czasu z numerami waypointów + nawigacja
    waypointPick.js   zaznaczanie kilku waypointów: Shift = odcinek, Ctrl (⌘) = jeden
    useHistory.js     cofanie zmian; całe przeciągnięcie = jeden krok
    useClipPlayer.js  odtwarzanie toru; czas w refie, nie w stanie Reacta
scripts/
  verify-poses.mjs    kontrola pozycji, dźwigni suwaków, retargetu
  gen-schema.mjs      JSON Schema pozycji i toru, generowany z kodu
  glb-skeleton.mjs    czyta hierarchię kości z GLB bez przeglądarki
schema/
  pose.schema.json    kontrakt danych — GENEROWANY, nie edytowany ręcznie
  clip.schema.json
```

`joints.js` opisuje ciało raz, a `rig.js` raz je interpretuje. Ten sam szkielet czyta
weryfikator, retarget i solver chwytania, więc nie mogą się rozjechać. Wcześniej
kolejność obrotów była powtórzona w czterech plikach — dodanie nadgarstka znaczyło cztery
zgodne zmiany albo cichy rozjazd.

## Kontrola bez przeglądarki

Headless Chromium tu nie startuje (brak unprivileged user namespaces), więc screenshotów
nie ma — zamiast oglądać, `npm run verify` mierzy:

- **geometria** — czy poza opisuje to, co ma (łuk, wzrok, zasięg w komorze),
- **dźwignia suwaków** — czy każdą częścią ciała da się ruszyć; ten test złapałby
  martwy suwak „Ramiona w przód" bez uruchamiania przeglądarki,
- **symetria i niezależność stron** — jedna liczba znaczy to samo po obu stronach,
  a nadpisanie lewej nie rusza prawej,
- **chwytanie** — cokolwiek da się ustawić suwakiem, da się ustawić chwytem (192 próby
  na pozycję),
- **uchwyty** — czy każdy uchwyt ma swoją kość w modelu i czy przeciąganie rusza
  TĄ kością; mierzone na kościach, nie na rigu, bo tylko tak widać rozjazd między
  jednym a drugim,
- **retarget** — czy prawdziwy szkielet Mixamo przyjmuje dokładnie tę pozę,
- **tor lotu** — czy waypoint wraca sobą, czy zapieczony carving jest okręgiem, czy pętla
  nie ma szwu, czy zwrot trafia w oś komory we wszystkich czterech pozycjach, czy
  przejście belly-back idzie wzdłuż ciała, a nie przez sit-fly, i czy na granicy lotu
  sylwetka dotyka szyby, nie przebijając jej.

Obowiązuje jedna zasada: **test, który nie potrafi upaść, nie jest testem**. Każdą nową
asercję sprawdzamy kontrolą negatywną — podstawiamy złą implementację i musimy zobaczyć
FAIL. To nie jest formalność: jedna z asercji tego etapu okazała się tautologią
(porównywała próbkę w `t = 0` z próbką w `t = duration`, a czas w pętli zawija się modulo,
więc była to ta sama chwila) i przechodziła nawet na zepsutym mapowaniu.

`npm run build` jest tu drugą bramką: dev Vite przepuszcza złe importy, a brakujący
eksport jest w przeglądarce twardym `SyntaxError`. Rollup traktuje go tylko jako
ostrzeżenie, więc `vite.config.js` podnosi go do błędu.

Ocena wizualna zostaje po stronie człowieka.

## Dane i kontrakt

Pozycja i tor to czysty JSON — liczby i teksty, żadnych funkcji. Krzywa, próbki
i cache'e są **pochodne**: liczą się z waypointów przy każdym wczytaniu, więc nie ma czego
zapisywać. Wzorzec (`carve`, `eagle`) też nie jest daną — po wstawieniu przestaje
istnieć, zostają jego waypointu.

Zapisujemy przez `poseToJSON` / `clipToJSON`, nie przez `poseToSource`. Ten drugi generuje
tekst pliku `.js` i **celowo pomija zera**, żeby plik czytał się jak notatka z briefingu.
Jako zapis do bazy byłoby to stratne: „łokieć 0" i „łokieć nieustawiony" stałyby się
nierozróżnialne.

`schema/*.json` jest **generowane** z `JOINT_GROUPS`, `FACINGS` i `CATEGORIES`
(`npm run schema`), bo ręcznie pisany schemat rozjeżdża się z kodem przy pierwszym nowym
stawie — i to po cichu: serwer przyjąłby pozycję, której przeglądarka nie umie narysować.
`npm run verify` pilnuje świeżości pliku, z kontrolą negatywną: dorzucony staw musi
zmienić schemat.

Cała aplikacja wchodzi do zapisanych danych przez `src/data/repo.js`, i to wejście jest
już asynchroniczne, chociaż pod spodem siedzi localStorage. Gdy stanie backend, zmieni się
wnętrze tego jednego pliku, a nie każde miejsce wołające.

## Eksport wideo

„Eksport wideo” na listwie Kamera (desktop) renderuje to, co gra scena — Tor, Figurę albo
Sekwencję, od początku do końca, z bieżącym tempem i kamerą — do pliku MP4 (H.264, 30 kl./s,
bez dźwięku): pion 1080×1920 albo poziom 1920×1080. Render jest deterministyczny: scena jest
krokowana co 1/30 s (`frameloop="never"` + `advance`), więc film jest równy na każdym sprzęcie.
Przy otwartym oknie scena pokazuje kadr filmu; w kadrze nie ma uchwytów edytora. Wymaga
przeglądarki z kodowaniem H.264 przez WebCodecs (Chrome, Edge). Montaż, dźwięk i napisy — poza
aplikacją. Spec: `docs/superpowers/specs/2026-10-02-eksport-wideo-design.md`.

## Sceneria: Tunel · Niebo

W Tunelu komora stoi w generycznej hali (ośmiokąt 14 m, panele świetlne, dyfuzor nad szybą,
strefa wejścia); na listwie Kamera lista **Sceneria**: Deski (domyślnie), Beton albo Bez hali, a w niej
suwak **Światło** (50–200%, domyślnie 100%) — mnożnik świateł komory, żeby ciemny kombinezon dało się
doświetlić. Oba pamiętane w przeglądarce razem ze scenerią (`tunnel.scenery`), na telefonie schowane
(telefon ogląda zapisany wybór). Hala to prymitywy i dwie tekstury rysowane w kodzie
(`src/scene/Hall.jsx`, wymiary w `HALL` w `dimensions.js`).

Na listwie Kamera przełącznik **Niebo**. Pokazuje ten sam Tor, Figurę albo Sekwencję
w swobodnym spadaniu: proceduralne niebo (drei `<Sky>`), chmury przelatujące w górę i ziemię
w mgle — wszystko rysowane w kodzie, bez plików do pobrania, ładowane dopiero przy pierwszym
włączeniu. Trzy ustawienia nieba (Południe, Zachód słońca, Pochmurno) i suwak **Tempo**
(2–100%, domyślnie 10%): chmury płyną z prędkością spadania Pozycji lidera (`FALL_KMH`
w `src/scene/sky.js`), spowolnioną dla czytelności. Przesunięcie chmur liczy się z czasu
playera — pauza stoi, przewijanie cofa, eksport wideo nagrywa Niebo tak samo jak Tunel; bez
Toru chmury płyną z zegara, jak drgania wiatru. W Niebie nie ma komory: Szyba, Linie i ujęcia
sędziowskie są wyłączone. Na telefonie mniej chmur i niższa rozdzielczość renderu. Wybór
pamięta przeglądarka (`tunnel.scenery`). Wygląd presetów stroi się w jednym miejscu —
`PRESETS` w `sky.js`. Spec: `docs/superpowers/specs/2026-10-07-sceneria-niebo-hala-design.md`.

## Stan i co dalej

Zrobione: komora o poprawnych proporcjach, kamera z presetami i śledzeniem flyera,
przełącznik obudowy, model z Mixamo z retargetem, pełna kontrola nad ułożeniem ciała
(20 kości, każdy staw jako obrót ze skrętem, strony osobno, chwytanie w scenie
i suwaki), zapis i eksport pozycji, zapis nazwanych torów, cztery bazowe orientacje
z taksonomii IBA, tor lotu z wzorcami i odtwarzaniem, przejścia między pozycjami w locie,
JSON Schema jako kontrakt danych.

Cztery pozycje w katalogu to punkt wyjścia do poprawienia, nie gotowiec —
dokładność zna instruktor.

Backend w Django też już stoi: pozycje i tory w bazie, konta instruktorów,
CI z bramką jakości, testy E2E i kontener produkcyjny.

Dalej — roadmapa całości mieszka w [`docs/plan.md`](docs/plan.md). Wielu
flyerów (1/2/4), działy treści jako dane, hala i niebo oraz awatary już są;
przed nami układ menu i biblioteki, publikacja na stronie,
przepływ powietrza — a równolegle wypełnianie
katalogu pozycjami i figurami (komplet 6 pozycji belly to wciąż punkt
wyjścia). Po Tunnel.labie: strona internetowa i pipeline publikacji
na social media.

Znany sufit: zacisk pilnuje waypointów, a krzywa między nimi potrafi wyjść poza komorę
do 294 mm na ciasnym zawrocie przy szybie. Nie zaciskamy próbki krzywej, bo to po cichu
wykrzywiałoby tor, o którego wykrzywienie nikt nie prosił.

Otwarte tematy designu (Q27-Q29 w vaulcie): styl graficzny tunelu, poziom
stylizacji postaci, tryby kamery.
