# Backend: przyjmowanie pozycji i torów z tunnel.lab

Data: 2026-09-10
Status: zaakceptowany, gotowy do planu wdrożenia

## Problem

Aplikacja 3D pozwala ułożyć pozycję i tor, ale wynik żyje w localStorage jednej
przeglądarki. Instruktor nie ma jak wrócić do wczorajszej pracy z innego
komputera ani pokazać jej drugiemu instruktorowi. Potrzebny jest serwer, który
te dane przyjmuje, waliduje i oddaje — z kontem podpisującym każdy rekord.

## Zakres

**W zakresie:** serwer przyjmujący i oddający pozycje (`Pose`) i tory (`Clip`),
logowanie instruktorów kontem Google, przełączenie frontu z localStorage na API,
migracja czterech pozycji z repo do bazy.

**Poza zakresem, świadomie:**

- **Publiczna strona www** (wizytówka, katalog pozycji, SEO). Rozmawialiśmy o niej
  i wnioski są niżej w „Furtki na przyszłość", ale nic z tego nie powstaje teraz.
- **Terminy z FlySpot, formularz kontaktowy, newsletter.** To podsystemy strony www.
- **Render wideo.**
- **Konta dla kursantów.** Auth dotyczy wyłącznie instruktorów.

## Stan wyjściowy

Etap 1 poprzedniego planu jest zrobiony. Front ma już to, czego backend potrzebuje:

- `src/data/repo.js` — jedyne wejście aplikacji do danych, funkcje już `async`.
- `src/data/store.js` — `read`/`write`/`slug` w try/catch.
- `src/anim/clipStore.js`, `src/poses/store.js` — CRUD nad localStorage.
- `schema/pose.schema.json`, `schema/clip.schema.json` — **generowane** przez
  `scripts/gen-schema.mjs` z `JOINT_GROUPS`, `FACINGS`, `CATEGORIES`.
- `npm run verify` pilnuje, że schemat nie jest przeterminowany.

Kształt danych (potwierdzony w kodzie, bez zmian w tym etapie):

```
Pose  { id, name, category, body:{pitch,roll,yaw}, joints:{grupa:{kąt:°}, left?, right?}, cues:[] }
Clip  { id, label, closed, facing, aimAt, keys:[{t, at:{x,y,z}, facing?, heading?, poseId?, tune?}] }
```

## Architektura

Wybrane podejście: **monolit Django na jednym VPS-ie.** Odrzucone: rozdzielona
SPA + API (dokłada drugi pipeline i pytanie „gdzie trzymać token", nic nie kupując
przy dwóch instruktorach) oraz subdomena `studio.` (cross-subdomain cookie i CSRF
do pamiętania przy każdej zmianie).

```
server/
  config/      settings.py (sekrety z env), urls.py, wsgi.py
  library/     Pose, Clip — modele, DRF, admin, import_poses
  accounts/    adapter allauth: allowlista instruktorów
```

Trasy: `/api/poses/`, `/api/clips/`, `/admin`, `/accounts/google/login/`.

**Dev bez CORS.** Vite proxuje `/api` na `localhost:8000`, więc front i API są
same-origin także lokalnie. Odpada `django-cors-headers`, a sesyjna cookie i CSRF
zachowują się w devie tak samo jak na produkcji — czyli nie testujemy innego
układu, niż wdrażamy.

**Stos:** Django + DRF, SQLite lokalnie (Postgres to zmiana jednej zmiennej),
`django-allauth`, `jsonschema`.

## Walidacja: dlaczego `jsonschema`, a nie Pydantic

`schema/*.json` jest **generowany** z `src/poses/joints.js`. Model Pydantic byłby
drugą, ręcznie pisaną definicją tych samych stawów: dodanie stawu do riga
wymagałoby pamiętania o dwóch miejscach, a pierwszy rozjazd ujawniłby się dopiero
odrzuceniem poprawnej pozycji. Django nigdy nie zagląda w środek `data` — to
`JSONField`, serwer jest rurą ze strażnikiem przy wejściu, a do bycia strażnikiem
`jsonschema` czytające wygenerowany plik wystarcza.

Gdyby kiedyś zabolały komunikaty błędów: `datamodel-code-generator` wygeneruje
Pydantica z tego samego JSON Schema i jedno źródło prawdy zostaje. Nie teraz.

## Modele i tożsamość rekordu

```
Pose   slug (unique), name,  category, data (JSONField), author (FK User),
       published (bool), created, updated
Clip   slug (unique), label,           data (JSONField), author (FK User),
       published (bool), created, updated
```

`data` jako JSON, nie tabele relacyjne na stawy: rozbicie nic nie kupuje, a kosztuje
migrację przy każdej zmianie rigu.

### Slug nadaje serwer

Front liczy dziś `id = 'custom-' + slug(name)` (`src/poses/store.js:40`,
`src/anim/clipStore.js:31`). W localStorage to działa, bo każdy ma własną
przeglądarkę. **Na wspólnym serwerze dwóch instruktorów zapisujących „Sit fly"
celuje w ten sam rekord i jeden bezgłośnie nadpisuje pracę drugiego.**

Rozwiązanie: front dalej wysyła `name`, slug liczy serwer i rozstrzyga kolizję
jedną regułą:

- slug zajęty przez **własny** rekord → nadpisanie (dzisiejsze zachowanie
  „zapisz pod tą samą nazwą" zostaje niezmienione);
- slug zajęty przez **cudzy** → doklejenie `-2`, `-3`.

Dzięki temu `poseId` w klipie pozostaje jednym globalnie jednoznacznym stringiem,
więc `schema/clip.schema.json`, `src/anim/clip.js` i cały front nie zmieniają się
ani o linijkę. Odrzucona alternatywa `unique_together(author, slug)` wymuszałaby
złożony klucz obcy w `keys[].poseId` — czyli zmianę schematu i wszystkiego, co go
czyta.

## Walidacja i spójność

1. **Kształt** — `jsonschema` przeciw `schema/*.json`, w `Model.clean()` **i** w
   serializerze DRF. Bez tego literówka w nazwie stawu wpisana w `/admin` wywala
   aplikację dopiero w cudzej przeglądarce, bo `definePose` rzuca wyjątkiem.
2. **`poseId` jest kluczem obcym i serwer go egzekwuje.** Zapis klipu wskazującego
   nieistniejącą lub niewidoczną dla autora pozycję → 400. localStorage tego nigdy
   nie sprawdzał.
3. **Kasowanie pozycji używanej w torze** → 409 z listą torów, zamiast cichego
   osierocenia. Front ma już `clearPoseFromClip` i ma czym zareagować.
   `# ponytail: sprawdzenie w Pythonie, O(n) po klipach autora; indeks JSON gdy będzie ich setki.`

## Logowanie Google i uprawnienia

`django-allauth` z providerem Google. OAuth to nie jest kod, który się pisze
samemu — błąd w walidacji `state` czy `nonce` to przejęcie konta.

**Wyłącznie Google.** Żadnych haseł, żadnej rejestracji; publiczny jest tylko
`/accounts/google/login/`. Konta mają nieużywalne hasło.

**Allowlista bez nowego modelu.** Instruktora zakłada się w `/admin`, wpisując jego
adres Gmail. Adapter allauth robi dwie rzeczy:

1. `is_open_for_signup() → False` — Google nie tworzy nowych kont, nigdy.
2. `pre_social_login()` — szuka `User` o tym adresie; znajdzie → łączy konto
   i wpuszcza, nie znajdzie → odrzuca.

**Warunek bezpieczeństwa, nie do pominięcia:** łączenie po adresie e-mail wolno
zrobić **tylko** gdy Google zwróci `email_verified: true`. Bez tego sprawdzenia
ktoś zakłada konto Google z cudzym adresem i wchodzi jako instruktor. To jawny
warunek w adapterze, nie założenie.

**Uprawnienia:** grupa `instruktorzy` + `is_staff=True` (panel `/admin` dostajemy
gratis, nie budujemy własnego). `author = request.user` na rekordzie. Zapis
i kasowanie: autor albo superuser. `IsAuthenticatedOrReadOnly`; anonim widzi
wyłącznie `published=True`.

**Sesje zamiast tokenów.** DRF na `SessionAuthentication`; front leci `fetch`
z `credentials: 'same-origin'` i tokenem CSRF z cookie. Nic wrażliwego nie ląduje
w localStorage.

**Sekrety** (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SECRET_KEY`) z env,
`.env` poza gitem. Na produkcji `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE`,
`SESSION_COOKIE_SAMESITE='Lax'`. Pierwsze konto: `createsuperuser` na VPS-ie.

## Front przechodzi na API

Zmienia się **wyłącznie `src/data/repo.js`** — po to powstał. Sygnatury zostają,
`App.jsx` nie wie o niczym. Cache w `repo.js` zostaje, wypełnia go odpowiedź serwera.

Dwie rzeczy dochodzą, bo sieć zawodzi tak, jak localStorage nie zawodził:

1. **Nieudany zapis nie kasuje pracy.** Gdy `fetch` padnie, `repo.js` odkłada rekord
   przez istniejące `src/data/store.js` i zwraca błąd. Instruktor widzi „nie zapisano
   na serwerze", ale ma co odzyskać po odświeżeniu. Reużywamy istniejący magazyn,
   zero nowego kodu.
2. **Ekran logowania.** `/api/` odpowiada 403 na anonima → aplikacja pokazuje
   przycisk „Zaloguj przez Google", nie białą stronę.

Współbieżna edycja tego samego rekordu z dwóch kart nie jest obsługiwana:
edytować może wyłącznie autor, więc konflikt wymaga jednej osoby w dwóch miejscach.
Świadomie pominięte.

## Migracja pozycji z repo

`scripts/dump-poses.mjs` zrzuca katalog do JSON, `manage.py import_poses <plik>`
wgrywa do bazy. Pliki `src/poses/*/neutral.js` znikają dopiero po sprawdzeniu, że
runda tam i z powrotem jest wierna. `scripts/verify-poses.mjs` dostaje drugie
źródło: opcjonalny plik JSON (zrzut z API), żeby geometria pozycji z bazy
przechodziła te same testy co pozycje z repo.

## Weryfikacja

- `npm run verify` i `npm run build` zielone.
- `manage.py test`: zapis pozycji przez API i odczyt z powrotem dają ten sam
  obiekt, **razem z zerami**.
- **Kontrole negatywne — bez nich to nie są testy:**
  - POST pozycji z nieistniejącym stawem → **400**, nie 201.
  - Logowanie Googlem z adresu spoza allowlisty → odmowa i **zero nowych `User`**.
  - POST klipu z nieistniejącym `poseId` → **400**.
  - DELETE pozycji używanej w torze → **409**.
- Dwóch instruktorów zapisuje „Sit fly" → dwa rekordy, każdy widzi swój.
- `manage.py import_poses` na zrzucie z repo → cztery pozycje w bazie,
  `verify-poses` na zrzucie z API zielony.
- Serwer wyłączony → aplikacja pokazuje błąd i nie gubi ułożonej pozycji.

## Furtki na przyszłość (nic z tego nie powstaje teraz)

Ustalenia z rozmowy o stronie www, spisane po to, żeby dzisiejsze decyzje jej nie
zablokowały:

- **www będzie w tym samym projekcie Django**, jako katalog `pages/`. Strony
  tekstowe idą szablonami — treść w HTML, więc SEO działa. Aplikacja 3D montuje się
  jako wyspa na `/pozycje/<slug>` i `/studio`, a nie zastępuje strony.
  Dlatego `Pose.slug` i `Pose.published` istnieją już dziś: publiczny katalog
  pozycji to zapytanie do tej samej tabeli.
- **Terminy z FlySpot** — pobierane crawlerem (brak API), `manage.py` + cron na tym
  samym VPS-ie, osobna aplikacja `schedule` z modelem `Slot` i znacznikiem
  `fetched_at`. Strona pokazuje wtedy „dane z <data>", a nie pustkę, gdy FlySpot
  zmieni HTML. Do sprawdzenia: czy regulamin FlySpot na to pozwala.
- **Formularz kontaktowy i newsletter** — aplikacja `contacts`. Newsletter wymaga
  double opt-in i linku wypisu (RODO), a wysyłka musi iść przez usługę transakcyjną:
  świeży IP VPS-a trafia do spamu i potwierdzenia po prostu nie dochodzą.
- **Encja „briefing"** (sekwencja pozycji i torów na jedną sesję) — brakuje jej dziś
  nawet jako pojęcia. Warta rozważenia osobno.
