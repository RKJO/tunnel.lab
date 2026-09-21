# Wdrożenie na MyDevil — krok po kroku

Jednorazowa konfiguracja. Potem każdy push do `main` z zielonym CI jedzie
na hosting sam.

> **Zanim cokolwiek ruszysz.** Składnię komend `devil` sprawdź na żywo —
> `devil www`, `devil pgsql`, `devil ssl` bez argumentów wypisują własną
> pomoc. Poniższe warianty są spisane z dokumentacji MyDevil, ale to panel
> hostingu jest źródłem prawdy, nie ten plik.

---

## 0. Czego potrzebuję od Ciebie

| Co | Skąd |
|---|---|
| Domena produkcyjna | ta jedna, pod którą stanie i strona, i `/lab` |
| Login MyDevil i serwer (`sXX.mydevil.net`) | panel albo `hostname` po SSH |
| Poziom konta | `devil www add … django` wymaga **IRC2 lub wyżej** |
| Czy pakiet obejmuje PostgreSQL | na MyDevil bywa zależny od planu |
| Dostępne wersje Pythona | `ls /usr/local/bin/python3*` (Django 5.1 chce ≥3.10) |
| Google OAuth: `client_id`, `client_secret` | Google Cloud Console |
| Nazwa konta instruktora + adres Gmail | do `import_poses` i do allowlisty z `accounts/adapter.py` |
| Treść strony pod `/` | nazwa marki, jedno zdanie, kanał kontaktu (mail? WhatsApp?) |

**Klucza prywatnego SSH nie potrzebuję i nie chcę go widzieć** — generujesz go
u siebie i wklejasz wprost do sekretu w GitHubie (krok 2).

---

## 1. Na serwerze, po SSH

```sh
# ── Wersja Pythona ───────────────────────────────────────────────
ls /usr/local/bin/python3*

# ── Virtualenv PIĘTRO NAD katalogiem wdrożenia ───────────────────
# Nie w public_python/: `rsync --delete` skasowałby go przy pierwszym
# wdrożeniu, a `devil www` ma wpisaną absolutną ścieżkę do tej binarki —
# znikający interpreter to 500 na całej domenie, bez śladu w logu aplikacji.
mkdir -p ~/domains/DOMENA
python3.12 -m venv ~/domains/DOMENA/venv
~/domains/DOMENA/venv/bin/pip install --upgrade pip setuptools wheel

# ── PUNKT WERYFIKACJI: sterownik Postgresa na FreeBSD ────────────
# To jest rzecz, która może nie wyjść. Sprawdź JĄ PIERWSZĄ, przed resztą.
~/domains/DOMENA/venv/bin/pip install "psycopg>=3.2"
~/domains/DOMENA/venv/bin/python -c "import psycopg; print('psycopg OK', psycopg.__version__)"
# Błąd o braku libpq → zatrzymaj się i daj znać, wchodzimy w plan B (sekcja 6).

# ── Baza ─────────────────────────────────────────────────────────
devil pgsql db add tunnel_lab
devil pgsql db list          # spisz HOST i pełne nazwy bazy/użytkownika

# ── Domena jako aplikacja Django (PO utworzeniu venv!) ───────────
devil www add DOMENA django
devil www list               # sprawdź, czy wskazuje python z venv

# ── Katalogi ─────────────────────────────────────────────────────
mkdir -p ~/domains/DOMENA/public_python/public/lab ~/domains/DOMENA/public_python/tmp

# ── Jeden .env dla frontu i backendu ─────────────────────────────
# Wzór ze wszystkimi zmiennymi i komentarzami: .env.example w repo.
vi ~/domains/DOMENA/.env
chmod 600 ~/domains/DOMENA/.env

# Losowy SECRET_KEY:
~/domains/DOMENA/venv/bin/python -c "import secrets; print(secrets.token_urlsafe(64))"

# ── Klucz wdrożeniowy ────────────────────────────────────────────
mkdir -p ~/.ssh && chmod 700 ~/.ssh
cat >> ~/.ssh/authorized_keys      # wklej tunnel-lab-deploy.pub, Ctrl-D
chmod 600 ~/.ssh/authorized_keys

# ── SSL, dopiero gdy DNS wskazuje na serwer ──────────────────────
devil www list                     # odczytaj IP domeny
devil ssl www add <IP> le le DOMENA
```

Minimalny `~/domains/DOMENA/.env` na produkcję (reszta w `.env.example`):

```sh
APP_BASE=/lab/
DEBUG=0
SECRET_KEY=<z komendy wyżej>
ALLOWED_HOSTS=DOMENA
CSRF_TRUSTED_ORIGINS=https://DOMENA
TRUSTED_PROXIES=1
SECURE_SSL_REDIRECT=1

DB_ENGINE=postgresql
DB_NAME=<z devil pgsql db list>
DB_USER=<j.w.>
DB_PASSWORD=<hasło z devil pgsql db add>
DB_HOST=127.0.0.1
DB_PORT=5432

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

STATIC_ROOT=/usr/home/LOGIN/domains/DOMENA/public_python/public/static
POSE_AUTHOR=<nazwa konta instruktora z /admin>
```

---

## 2. U siebie i w GitHubie

```sh
# Klucz osobny dla wdrożenia, bez hasła, TYLKO do tego repo
ssh-keygen -t ed25519 -C "github-actions deploy tunnel.lab" -f ~/.ssh/tunnel-lab-deploy -N ""
cat ~/.ssh/tunnel-lab-deploy       # → sekret MYDEVIL_SSH_KEY
cat ~/.ssh/tunnel-lab-deploy.pub   # → authorized_keys na serwerze (krok 1)

ssh-keyscan -t rsa,ecdsa,ed25519 sXX.mydevil.net   # → sekret MYDEVIL_KNOWN_HOSTS

# Próba przed pierwszym wdrożeniem
ssh -i ~/.ssh/tunnel-lab-deploy LOGIN@sXX.mydevil.net 'echo OK; devil --version'
```

W GitHubie: **Settings → Environments → `production`** (nie sekrety repo —
środowisko daje log wdrożeń i opcję „Required reviewers”).

Secrets:

| Nazwa | Zawartość |
|---|---|
| `MYDEVIL_SSH_KEY` | cały klucz prywatny, od `-----BEGIN` do `-----END OPENSSH PRIVATE KEY-----`, z końcową pustą linią |
| `MYDEVIL_KNOWN_HOSTS` | wyjście `ssh-keyscan` (3 linie) |

Variables (jawne — maskowanie utrudniałoby czytanie logów rsynca):

| Nazwa | Przykład |
|---|---|
| `MYDEVIL_HOST` | `s10.mydevil.net` |
| `MYDEVIL_USER` | `login` |
| `MYDEVIL_DOMAIN` | `tunnel-lab.pl` |

**Czego tu celowo NIE MA:** `SECRET_KEY`, `DB_PASSWORD`, `GOOGLE_CLIENT_SECRET`.
Sekrety aplikacji żyją wyłącznie w `~/domains/DOMENA/.env`. GitHub nie musi ich
znać, żeby wdrożyć kod — a sekret, którego pipeline nie widzi, to sekret,
którego pipeline nie może wypuścić.

---

## 3. Google Cloud Console

W kliencie OAuth 2.0 dopisz:

- **Authorized redirect URIs**: `https://DOMENA/accounts/google/login/callback/`
- **Authorized JavaScript origins**: `https://DOMENA`

Stare wpisy z VPS-a zostaw, dopóki tamten wariant ma działać.

---

## 4. Pierwsze wdrożenie

Push do `main` (albo Actions → CI → „Run workflow”). Pierwszy przebieg
**pominie import katalogu pozycji**, bo konto instruktora jeszcze nie
istnieje — skrypt powie to głośno w logu i nie wywali wdrożenia.

Potem, na serwerze:

```sh
cd ~/domains/DOMENA/public_python
set -a; . ~/domains/DOMENA/.env; set +a
~/domains/DOMENA/venv/bin/python manage.py createsuperuser
```

W `https://DOMENA/admin/`:

- **`Sites` → zamień `example.com` na DOMENA.** `SITE_ID = 1`, a allauth
  buduje adresy z tego rekordu. Świeża baza ma tam wartość przykładową
  i nikt tego nie zauważa, dopóki coś nie wygeneruje złego linku.
- Uzupełnij **adres Gmail** na koncie instruktora — `accounts/adapter.py`
  wpuszcza przez Google wyłącznie istniejące, aktywne konto o dokładnie tym
  adresie.

Następne wdrożenie samo dowiezie katalog pozycji.

---

## 5. Weryfikacja

Kolejność ma znaczenie — każdy punkt zakłada poprzedni.

**Warstwa statyczna (Passenger, bez Pythona)**

```sh
curl -sI https://DOMENA/     | head -1          # 200, strona
curl -sI https://DOMENA/lab/ | head -1          # 200, studio
curl -s -o /dev/null -w '%{http_code} %{size_download}\n' \
     https://DOMENA/lab/models/xbot.glb          # 200, ~2,9 MB
curl -sI https://DOMENA/static/admin/css/base.css | head -1   # 200 (collectstatic)
```

**Aplikacja**

```sh
curl -s -o /dev/null -w '%{http_code}\n' http://DOMENA/api/poses/   # 301 — TAK MA BYĆ
```

`301` po czystym HTTP to **dowód poprawności**, nie awaria: `DEBUG=0` włącza
`SECURE_SSL_REDIRECT`. Dokładnie tak samo zachowuje się wariant kontenerowy
(patrz README, sekcja „Kontener”).

```sh
curl -sIL --max-redirs 5 http://DOMENA/api/me/ | grep -c '^HTTP'   # 2, nie 6
curl -s  https://DOMENA/api/me/                  # {"authenticated": false, …}
curl -sI https://DOMENA/lab/nie-ma-takiej | head -1               # 200 (fallback SPA)
curl -sI https://DOMENA/lab/assets/nie-ma.js | head -1            # 404, NIE 200
```

Wynik `6` w drugiej linii = pętla przekierowań, czyli hosting nie podaje
`X-Forwarded-Proto`. Lek: `SECURE_SSL_REDIRECT=0` w `.env` + `devil www restart`,
a wymuszanie HTTPS przenieść na poziom hostingu.

**W przeglądarce, ścieżka instruktora**

1. `https://DOMENA/` — strona w docelowej typografii, link „Studio” działa.
2. `https://DOMENA/lab/` — bramka logowania, scena się ładuje. W DevTools
   **żadnego 404 na `/lab/models/xbot.glb`** ani na assetach — to sprawdza
   poprawność `APP_BASE`.
3. Klik „Zaloguj się” → `/login/?next=/lab/` → po zalogowaniu wracasz na
   `/lab/`, nie na stronę.
4. **Katalog pozycji niepusty** — jedyny naoczny dowód, że `import_poses`
   przeszło.
5. **Zapis toru** → 201, nie `400 unknown pose`. To jest test kluczowy:
   pierwszy waypoint stempluje się identyfikatorem pozycji, a przy pustej
   tabeli `Pose` serwer go odrzuca.
6. Logowanie Google → powrót na `/lab/` zalogowanym. Kontrola negatywna:
   konto spoza allowlisty ma dostać 403 `access-denied`, a **nie** nowe konto.
7. `TRUSTED_PROXIES` — sprawdź, czy throttle logowania widzi Twój adres,
   a nie adres proxy hostingu (10 błędnych haseł nie może zablokować wszystkich).

**Gdy coś nie wstaje**

```sh
ls -lt ~/domains/DOMENA/logs/
tail -100 ~/domains/DOMENA/logs/*error*
```

Błąd w `passenger_wsgi.py` nie trafia do Django — widać go tylko tutaj.
Sprawdzenie bez przeglądarki:

```sh
cd ~/domains/DOMENA/public_python
~/domains/DOMENA/venv/bin/python passenger_wsgi.py   # cisza = dobrze
```

---

## 6. Ryzyka i plany B

**Sterownik Postgresa na FreeBSD — ryzyko numer jeden.** `psycopg` 3 bez
dodatków w nawiasach to czysty Python, nie wymaga kompilatora — ale i tak
potrzebuje `libpq` w systemie.

- Plan B: `psycopg[c]` albo `psycopg2` z `pg_config` w `PATH` (wymaga
  kompilatora). `ENGINE` zostaje ten sam.
- Plan C: SQLite z bazą poza katalogiem wdrożenia —
  `DB_ENGINE` puste + `DB_PATH=/usr/home/LOGIN/domains/DOMENA/db.sqlite3`.
  Kod tego nie zauważy, WAL zostaje. Przy jednym instruktorze to wystarcza
  na długo.

**Limity hostingu współdzielonego.** Passenger mnoży procesy pod obciążeniem.
Stąd `CONN_MAX_AGE=0` (połączenie ginie z żądaniem), brak gunicorna
i cały 2,9-megabajtowy GLB serwowany poza Pythonem.

**Rollback.** Wdrożenie jest destrukcyjne (rsync po wierzchu), więc cofnięcie
= „Re-run jobs” na poprzednim zielonym przebiegu z `main`. Warunek: **migracje
muszą być wstecznie zgodne**. Migracja kasująca kolumnę zamyka drogę powrotu —
repo ma już precedens twardego cięcia (`0005_keys_to_waypoints`), od teraz to
zasada przy każdej migracji idącej na produkcję.

**Okno niespójności.** Między rsynciem `public/lab/` a restartem otwarta karta
może poprosić o asset, którego już nie ma. Przy jednym–kilku użytkownikach to
sekundy i odświeżenie strony.
