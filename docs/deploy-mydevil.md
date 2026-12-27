# Wdrożenie na MyDevil — krok po kroku

Jednorazowa konfiguracja. Potem każdy push do `main` z zielonym CI jedzie
na hosting sam.

> **Zanim cokolwiek ruszysz.** Składnię komend `devil` sprawdź na żywo —
> `devil www`, `devil pgsql`, `devil ssl` bez argumentów wypisują własną
> pomoc. Poniższe warianty są spisane z dokumentacji MyDevil, ale to panel
> hostingu jest źródłem prawdy, nie ten plik.

---

## 0. Dane produkcyjne

| Co | Wartość |
|---|---|
| Domena | **made4.pl** (i `www.made4.pl`) |
| Serwer | **s84.mydevil.net**, panel `panel84.mydevil.net` |
| Login | **rkjo** |
| Katalog domeny | `/usr/home/rkjo/domains/made4.pl` |
| Konto instruktora | **rjozwiak** |
| Baza | PostgreSQL z panelu |

**DNS jest już ustawiony** — `made4.pl` i `www.made4.pl` wskazują na
`web84.mydevil.net` (185.36.169.188). Krok `devil dns add` odpada, a certyfikat
Let's Encrypt można zakładać od razu.

Co zostało otwarte:

- **Klucz SSH do wdrożenia** — generujesz u siebie (sekcja 2). Klucza
  prywatnego nie potrzebuję i nie chcę widzieć.
- **Dane bazy** — wpisujesz wprost do `.env` na serwerze, nie do GitHuba.
- **Google OAuth** — świadomie odłożone. Na start działa logowanie hasłem
  przez `/login/`; dopisanie klienta później nie wymaga zmian w kodzie.
- **Treść strony pod `/`** — `site/index.html` stoi w docelowej typografii,
  ale z zastępczym adresem kontaktowym (`TODO` w pliku). Do uzupełnienia,
  zanim ktokolwiek zobaczy domenę.

> **Składnię komend `devil` sprawdź na żywo** — `devil www`, `devil pgsql`,
> `devil ssl` bez argumentów wypisują własną pomoc. Poniższe warianty są
> spisane z dokumentacji MyDevil, ale to panel hostingu jest źródłem prawdy,
> nie ten plik.

---

## 1. Na serwerze, po SSH

```sh
# ── Wersja Pythona ───────────────────────────────────────────────
ls /usr/local/bin/python3*

# ── Virtualenv PIĘTRO NAD katalogiem wdrożenia ───────────────────
# Nie w public_python/: `rsync --delete` skasowałby go przy pierwszym
# wdrożeniu, a `devil www` ma wpisaną absolutną ścieżkę do tej binarki —
# znikający interpreter to 500 na całej domenie, bez śladu w logu aplikacji.
mkdir -p ~/domains/made4.pl
python3.12 -m venv ~/domains/made4.pl/venv
~/domains/made4.pl/venv/bin/pip install --upgrade pip setuptools wheel

# ── PUNKT WERYFIKACJI: sterownik Postgresa na FreeBSD ────────────
# To jest rzecz, która może nie wyjść. Sprawdź JĄ PIERWSZĄ, przed resztą.
~/domains/made4.pl/venv/bin/pip install "psycopg>=3.2"
~/domains/made4.pl/venv/bin/python -c "import psycopg; print('psycopg OK', psycopg.__version__)"
# Błąd o braku libpq → zatrzymaj się i daj znać, wchodzimy w plan B (sekcja 6).

# ── Baza ─────────────────────────────────────────────────────────
devil pgsql db add tunnel_lab
devil pgsql db list          # spisz HOST i pełne nazwy bazy/użytkownika

# ── Domena jako aplikacja Django ─────────────────────────────────
# Kolejność względem venv NIE ma już znaczenia: `passenger_wsgi.py` sam
# przełącza się na interpreter z `~/domains/made4.pl/venv`, nawet gdy wpis
# WWW pamięta innego. Wcześniej odwrotna kolejność kończyła się 500
# „Web application could not be started" i `No module named 'django'`.
# made4.pl JUŻ stoi na web84, więc wpis WWW istnieje — najpewniej typu PHP.
# Najpierw zobacz, co tam jest; `devil www del` kasuje public_html, więc rób
# to dopiero po upewnieniu się, że nie ma tam nic wartego zachowania.
devil www list
devil www del made4.pl
devil www add made4.pl python ~/domains/made4.pl/venv/bin/python production
devil www list               # sprawdź, czy wskazuje python z venv

# ── www.made4.pl jako PRZEKIEROWANIE, nie drugi adres aplikacji ──
# Cookie sesji z made4.pl nie jest widoczna na www.made4.pl — instruktor
# zalogowany pod jednym adresem wygląda tam na wylogowanego. Do tego Google
# OAuth rejestruje redirect URI dla jednego hosta. Stąd przekierowanie,
# a nie druga kopia aplikacji. Sprawdź w `devil www` nazwę typu.
devil www add www.made4.pl redirect https://made4.pl

# ── Katalogi ─────────────────────────────────────────────────────
mkdir -p ~/domains/made4.pl/public_python/public/lab ~/domains/made4.pl/public_python/tmp

# ── Jeden .env dla frontu i backendu ─────────────────────────────
# Wzór ze wszystkimi zmiennymi i komentarzami: .env.example w repo.
nano ~/domains/made4.pl/.env
chmod 600 ~/domains/made4.pl/.env

# Losowy SECRET_KEY:
~/domains/made4.pl/venv/bin/python -c "import secrets; print(secrets.token_urlsafe(64))"

# ── Klucz wdrożeniowy ────────────────────────────────────────────
mkdir -p ~/.ssh && chmod 700 ~/.ssh
cat >> ~/.ssh/authorized_keys      # wklej tunnel-lab-deploy.pub, Ctrl-D
chmod 600 ~/.ssh/authorized_keys

# ── SSL — DNS już wskazuje na web84, więc można od razu ──────────
devil www list                     # odczytaj IP domeny
devil ssl www add <IP> le le made4.pl
```

Minimalny `~/domains/made4.pl/.env` na produkcję (reszta w `.env.example`):

```sh
APP_BASE=/lab/
DEBUG=0
SECRET_KEY=<z komendy wyżej>
ALLOWED_HOSTS=made4.pl,www.made4.pl
CSRF_TRUSTED_ORIGINS=https://made4.pl,https://www.made4.pl
TRUSTED_PROXIES=1
SECURE_SSL_REDIRECT=1

DB_ENGINE=postgresql
DB_NAME=<z devil pgsql db list>
DB_USER=<j.w.>
DB_PASSWORD=<hasło z devil pgsql db add>
DB_HOST=127.0.0.1
DB_PORT=5432

# Puste świadomie — logowanie hasłem wystarcza do pierwszego wdrożenia.
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

STATIC_ROOT=/usr/home/rkjo/domains/made4.pl/public_python/public/static
POSE_AUTHOR=rjozwiak
```

---

## 2. U siebie i w GitHubie

> **Nie pamiętasz, jak się robi klucz SSH?** `docs/klucz-ssh.md` prowadzi za
> rękę: każdy krok z komendą do wklejenia i opisem, co ma się pojawić na
> ekranie, plus cztery typowe pułapki z objawami. Poniżej jest skrót dla tych,
> którzy pamiętają.

```sh
# Klucz osobny dla wdrożenia, bez hasła, TYLKO do tego repo
ssh-keygen -t ed25519 -C "github-actions deploy tunnel.lab" -f ~/.ssh/tunnel-lab-deploy -N ""
ssh-copy-id -i ~/.ssh/tunnel-lab-deploy.pub rkjo@s84.mydevil.net

cat ~/.ssh/tunnel-lab-deploy                       # → sekret MYDEVIL_SSH_KEY
ssh-keyscan -t rsa,ecdsa,ed25519 s84.mydevil.net   # → sekret MYDEVIL_KNOWN_HOSTS

# Próba przed pierwszym wdrożeniem — BatchMode udaje runnera
ssh -i ~/.ssh/tunnel-lab-deploy -o BatchMode=yes rkjo@s84.mydevil.net 'devil --version'
```

W GitHubie: **Settings → Environments → `production`** (nie sekrety repo —
środowisko daje log wdrożeń i opcję „Required reviewers”).

Secrets:

| Nazwa | Zawartość |
|---|---|
| `MYDEVIL_SSH_KEY` | cały klucz prywatny, od `-----BEGIN` do `-----END OPENSSH PRIVATE KEY-----`, z końcową pustą linią |
| `MYDEVIL_KNOWN_HOSTS` | wyjście `ssh-keyscan` (3 linie) |

**I to wszystko.** Domena, login i host siedzą w `ci.yml` jako wartości
domyślne (`made4.pl`, `rkjo`, `s84.mydevil.net`) — nie są sekretami, widać je
w DNS-ie i w nagłówkach HTTP. Nic więcej nie trzeba ustawiać.

Gdyby kiedyś trzeba było wdrożyć gdzie indziej, nadpisują je zmienne
`MYDEVIL_HOST`, `MYDEVIL_USER` i `MYDEVIL_DOMAIN` — same, bez zmian w kodzie.

**Czego tu celowo NIE MA:** `SECRET_KEY`, `DB_PASSWORD`, `GOOGLE_CLIENT_SECRET`.
Sekrety aplikacji żyją wyłącznie w `~/domains/made4.pl/.env`. GitHub nie musi ich
znać, żeby wdrożyć kod — a sekret, którego pipeline nie widzi, to sekret,
którego pipeline nie może wypuścić.

---

## 3. Google Cloud Console — ODŁOŻONE

Logowanie Google **nie jest potrzebne do pierwszego wdrożenia ani do QA** —
`/login/` sprawdza hasło konta założonego w `/admin` i zakłada sesję sam.
`GOOGLE_CLIENT_ID` i `GOOGLE_CLIENT_SECRET` zostają puste; kod jest gotowy
i nic w nim nie trzeba zmieniać, kiedy przyjdzie pora.

Wtedy, w kliencie OAuth 2.0:

- **Authorized redirect URIs**: `https://made4.pl/accounts/google/login/callback/`
- **Authorized JavaScript origins**: `https://made4.pl`

Do tego czasu przycisk logowania przez Google po prostu nie zadziała — to
oczekiwane, nie awaria.

---

## 4. Pierwsze wdrożenie

Skrypt zdalny sprawdza na wejściu trzy rzeczy — kod, venv i `.env` — i przy
braku którejkolwiek **odmawia wdrożenia**, wypisując pełną listę braków wraz
z komendami naprawczymi. Nie dostawia niczego sam: wdrożenie, które po cichu
tworzy brakujące elementy środowiska, ukrywa fakt, że serwer nie jest gotowy.

Brak `.env` jest tu twardy nie z powodu samych sekretów: bez niego nie ma
`DB_ENGINE`, więc Django wchodzi w gałąź SQLite i `migrate` zmigrowałby
lokalną bazę SQLite zamiast Postgresa, kończąc wdrożenie „sukcesem" na
niewłaściwej bazie. Gdy zmienne podajesz z zewnątrz, pomija to
`ALLOW_MISSING_ENV=1`.

Bramkę można sprawdzić bez serwera: `sh server/deploy/test-remote-deploy.sh`.


Push do `main` (albo Actions → CI → „Run workflow”). Pierwszy przebieg
**pominie import katalogu pozycji**, bo konto instruktora jeszcze nie
istnieje — skrypt powie to głośno w logu i nie wywali wdrożenia.

Potem, na serwerze:

```sh
cd ~/domains/made4.pl/public_python
set -a; . ~/domains/made4.pl/.env; set +a
~/domains/made4.pl/venv/bin/python manage.py createsuperuser
# nazwa użytkownika: rjozwiak — musi się zgadzać z POSE_AUTHOR w .env,
# inaczej wdrożenie pominie import katalogu pozycji
```

W `https://made4.pl/admin/`:

- **`Sites` → zamień `example.com` na made4.pl.** `SITE_ID = 1`, a allauth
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
curl -sI https://made4.pl/     | head -1          # 200, strona
curl -sI https://made4.pl/lab/ | head -1          # 200, studio
curl -s -o /dev/null -w '%{http_code} %{size_download}\n' \
     https://made4.pl/lab/models/xbot.glb          # 200, ~2,9 MB
curl -sI https://made4.pl/static/admin/css/base.css | head -1   # 200 (collectstatic)
```

**Aplikacja**

```sh
curl -s -o /dev/null -w '%{http_code}\n' http://made4.pl/api/poses/   # 301 — TAK MA BYĆ
```

`301` po czystym HTTP to **dowód poprawności**, nie awaria: `DEBUG=0` włącza
`SECURE_SSL_REDIRECT`. Dokładnie tak samo zachowuje się wariant kontenerowy
(patrz README, sekcja „Kontener”).

```sh
curl -sIL --max-redirs 5 http://made4.pl/api/me/ | grep -c '^HTTP'   # 2, nie 6
curl -s  https://made4.pl/api/me/                  # {"authenticated": false, …}
curl -sI https://made4.pl/lab/nie-ma-takiej | head -1               # 200 (fallback SPA)
curl -sI https://made4.pl/lab/assets/nie-ma.js | head -1            # 404, NIE 200
```

Wynik `6` w drugiej linii = pętla przekierowań, czyli hosting nie podaje
`X-Forwarded-Proto`. Lek: `SECURE_SSL_REDIRECT=0` w `.env` + `devil www restart`,
a wymuszanie HTTPS przenieść na poziom hostingu.

**W przeglądarce, ścieżka instruktora**

1. `https://made4.pl/` — strona w docelowej typografii, link „Studio” działa.
2. `https://made4.pl/lab/` — bramka logowania, scena się ładuje. W DevTools
   **żadnego 404 na `/lab/models/xbot.glb`** ani na assetach — to sprawdza
   poprawność `APP_BASE`.
3. Klik „Zaloguj się” → `/login/` → po zalogowaniu ekran wyboru `/start/`;
   konto, które ma tylko Lab, trafia od razu do studia.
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
ls -lt ~/domains/made4.pl/logs/
tail -100 ~/domains/made4.pl/logs/*error*
```

Błąd w `passenger_wsgi.py` nie trafia do Django — widać go tylko tutaj.

`No module named 'django'` w tym logu, przy działającym `manage.py`, oznacza
że Passenger woła inny interpreter niż venv. Od 2026-09-22 `passenger_wsgi.py`
sam się na niego przełącza, więc nie powinno to już wystąpić; gdyby wróciło,
sprawdź, czy venv stoi dokładnie w `~/domains/made4.pl/venv`.
Test bez serwera: `sh server/deploy/test-passenger-wsgi.sh`.
Sprawdzenie bez przeglądarki:

```sh
cd ~/domains/made4.pl/public_python
~/domains/made4.pl/venv/bin/python passenger_wsgi.py   # cisza = dobrze
```

---

## 6. Ryzyka i plany B

**Sterownik Postgresa na FreeBSD — ryzyko numer jeden.** `psycopg` 3 bez
dodatków w nawiasach to czysty Python, nie wymaga kompilatora — ale i tak
potrzebuje `libpq` w systemie.

- Plan B: `psycopg[c]` albo `psycopg2` z `pg_config` w `PATH` (wymaga
  kompilatora). `ENGINE` zostaje ten sam.
- Plan C: SQLite z bazą poza katalogiem wdrożenia —
  `DB_ENGINE` puste + `DB_PATH=/usr/home/rkjo/domains/made4.pl/db.sqlite3`.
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

**GitHub Actions nie działa** (2026-10-26: wyczerpane minuty). Wdrożenie z własnego komputera:
`scripts/deploy-local.sh` — kopia joba `deploy` z `ci.yml` (te same wykluczenia `--delete`, ta sama kolejność),
wdraża czystą kopię `origin/main` z osobnego worktree, po bramce CI bez e2e i bez rundy na Postgresie.
Klucz `~/.ssh/tunnel-lab-deploy`. Warunek: to, co idzie na produkcję, jest już w `main` — inaczej pierwsze
wdrożenie z CI cofnie produkcję do `main`. Rollback tak samo: `scripts/deploy-local.sh <poprzedni commit main>`.

**Okno niespójności.** Między rsynciem `public/lab/` a restartem otwarta karta
może poprosić o asset, którego już nie ma. Przy jednym–kilku użytkownikach to
sekundy i odświeżenie strony.

---

## 7. Studio na `app.made4.pl` (etap 6, 2026-10-23)

Od tej zmiany `made4.pl` to sama strona, a studio stoi w korzeniu `app.made4.pl`.
Obie domeny to osobne aplikacje Passengera z **tym samym kodem Django i tą samą
bazą**; każda ma własny venv i plik konfiguracyjny w `~/domains/<domena>/`.
CI wdraża najpierw `app.made4.pl`, potem `made4.pl`. Stare zakładki
`made4.pl/lab/…` przekierowują do studia (`STUDIO_URL`, `config/views_static.py`).
Sekcje 1–5 opisują układ sprzed tej zmiany (studio pod `/lab/`).

DNS nie wymaga zmian: strefa ma wildcard `* CNAME made4.pl`, więc `app.made4.pl`
już wskazuje na web84.

**Kolejność: najpierw ta sekcja na serwerze, dopiero potem scalenie PR-a.** Bez
venv i konfiguracji dla `app.made4.pl` wdrożenie stanie na pierwszej domenie,
a `made4.pl` zostanie wtedy ze starym kodem, bez szkody.

```sh
ssh rkjo@s84.mydevil.net

# ── 1. Venv drugiej aplikacji (jak w sekcji 1, inna domena) ──────
mkdir -p ~/domains/app.made4.pl
python3.12 -m venv ~/domains/app.made4.pl/venv
~/domains/app.made4.pl/venv/bin/pip install --upgrade pip setuptools wheel

# ── 2. Wpis WWW — typ `python`, jak made4.pl (`devil www list`) ──
devil www list
devil www add app.made4.pl python ~/domains/app.made4.pl/venv/bin/python production
mkdir -p ~/domains/app.made4.pl/public_python/public ~/domains/app.made4.pl/public_python/tmp

# ── 3. Konfiguracja: kopia z made4.pl, zmienione linie ───────────
cp ~/domains/made4.pl/.env ~/domains/app.made4.pl/.env
chmod 600 ~/domains/app.made4.pl/.env
nano ~/domains/app.made4.pl/.env
#   APP_BASE=/
#   ALLOWED_HOSTS=app.made4.pl
#   CSRF_TRUSTED_ORIGINS=https://app.made4.pl
#   STATIC_ROOT=/usr/home/rkjo/domains/app.made4.pl/public_python/public/static
#   SECURE_SSL_REDIRECT=0      ← tylko na czas wystawiania certyfikatu
# Baza, SECRET_KEY i POSE_AUTHOR zostają jak w made4.pl (wspólna baza).

# ── 4. made4.pl: dokąd przekierować /lab/ ────────────────────────
nano ~/domains/made4.pl/.env
#   STUDIO_URL=https://app.made4.pl/
#   APP_BASE=/      ← zamiast /lab/; inaczej logowanie na made4.pl odsyła pod /lab/,
#                     a stamtąd na app.made4.pl, gdzie sesji z made4.pl nie ma
# Stary kod STUDIO_URL nie czyta, więc obie linie można zmienić przed scaleniem
# (APP_BASE wpływa tylko na powrót po logowaniu).

# ── 5. Certyfikat (pułapki z sekcji 1: LE puka po czystym HTTP) ──
devil ssl www add 185.36.169.188 le le app.made4.pl
#   po sukcesie: SECURE_SSL_REDIRECT=1 w konfiguracji app.made4.pl
devil www restart app.made4.pl
```

Jeśli Let's Encrypt nie przejdzie, bo pod `app.made4.pl` nie ma jeszcze kodu
(Passenger bez `passenger_wsgi.py`), wystaw certyfikat po pierwszym wdrożeniu
i odpal job `deploy` ponownie (`workflow_dispatch`). Smoke check sprawdza
`https://app.made4.pl`, więc bez certyfikatu pierwszy przebieg będzie czerwony.

Po scaleniu i zielonym wdrożeniu:
- `https://app.made4.pl/` → studio. Logowanie hasłem jak dotąd; sesja z
  `made4.pl` nie przechodzi, więc trzeba zalogować się raz na nowej domenie.
- `https://made4.pl/lab/…` → przekierowanie 302 na tę samą ścieżkę w studiu.
- `https://made4.pl/` → strona. Stary katalog `public/lab/` znika przy pierwszym
  wdrożeniu, bo rsync strony już go nie wyklucza.

Odłożone, dopisać przy potrzebie: `SESSION_COOKIE_DOMAIN=.made4.pl` (dopiero gdy
strona ma wiedzieć, kto jest zalogowany w studiu), Google OAuth (redirect URI od
razu na `app.made4.pl`), rekord `Site` w adminie (dziś `made4.pl`; ważny dopiero
dla OAuth i maili), komentarze o `/lab/` we wzorze konfiguracji w repo.

## 8. Strona Made4 v1 (etap 6, 2026-10-23)

Strona na `made4.pl` to szablony Django z aplikacji `server/www/` (ten sam kod co studio;
`STUDIO_URL` w konfiguracji `made4.pl` wybiera `config.urls_site`). Pliki strony (CSS, JS, fonty,
zdjęcia, hero) idą przez `collectstatic` do `public/static/`; w korzeniu domeny z `site/` zostaje
samo `robots.txt`. Plan: `docs/superpowers/plans/2026-10-23-strona-made4.md`.

**Właściciel na serwerze, raz** (wklej przez `!`):

```sh
ssh rkjo@s84.mydevil.net sh -s <<'EOF'
M=$HOME/domains/made4.pl/public_python/public/media
mkdir -p "$M"
for D in made4.pl app.made4.pl; do
  printf '\nMEDIA_ROOT=%s\nMEDIA_URL=https://made4.pl/media/\n' "$M" >> ~/domains/$D/.env
  T=~/domains/$D/public_python/tmp
  devil www restart $D || { mkdir -p $T && touch $T/restart.txt; }
done
EOF
```

Po co: okładki rekordów (wgrywane ze studia na `app.made4.pl`) i zdjęcia artykułów (z panelu na
dowolnej domenie) mają lądować w jednym katalogu, który `made4.pl` oddaje bez Pythona. Bez tych
dwóch linii pliki trafią do `public_python/media` każdej domeny osobno i strona ich nie pokaże
(404 na `/media/…`); reszta strony działa normalnie. `sh -s`, bo powłoka logowania bywa tcsh;
restart, bo aplikacja czyta konfigurację przy starcie.

Opcjonalnie, gdy ma się zmienić oferta FlySpot, z której biorą się wolne terminy (domyślnie „Loty dla
osoby dorosłej”, wariant „2 loty”, Warszawa — `docs/kiedy-lecimy-flyspot.md` §3): `FLYSPOT_OFFER_ID`,
`FLYSPOT_OFFER_VARIANT_ID`, `FLYSPOT_PRODUCT_ID`, `FLYSPOT_LOCATION_ID` w konfiguracji `made4.pl`.

**Co zobaczy użytkownik po scaleniu i zielonym wdrożeniu:**
- `https://made4.pl/` — nowa strona z makiety v3c (hero z nagrań, „Zobacz w 3D”, oferty, Dzieci,
  O mnie, FAQ, formularz „Kiedy lecimy?” z wolnymi terminami FlySpot i wiadomością WhatsApp).
  Ramki „Do podyktowania” są widoczne, dopóki nie przyjdą teksty.
- Plakat „Zobacz w 3D” ma sam przycisk „Wszystkie loty 3D”, dopóki w adminie nie zaznaczysz
  rekordów „na głównej” (muszą być też „widoczne dla oglądającego”). Okładkę ustawiasz w studiu
  w trybie „Okładka” (ramka 4:5, „Zapisz okładkę”) albo wgrywasz w adminie.
- `/zajecia-indywidualne/`, `/przygotowanie-do-aff/`, `/dzieci/`, `/o-mnie/`,
  `/polityka-prywatnosci/` (szkic do przeczytania), `/artykuly/`, `/sitemap.xml`.
- `https://app.made4.pl/` dla niezalogowanego to publiczny player (tylko oglądanie, „Umów zajęcia”,
  „Zaloguj się” w listwie) zamiast karty logowania. Zalogowany widzi studio jak dotąd.
- Admin: nowe sekcje „Zgłoszenia” (lista z formularza, status) i „Artykuły” (Markdown, zdjęcia).

Po wdrożeniu sprawdzić, czy Python na MyDevil nie usypia (pierwsze wejście po przerwie):
`curl -s -o /dev/null -w '%{time_starttransfer}\n' https://made4.pl/` — 23.10 przy statycznej
stronie było 0,16–0,29 s. Jeśli pierwsze żądanie po godzinie przerwy trwa sekundy, rozważyć cron
co kilka minut na `/api/me/`.

### Mail „Faktury do wystawienia” (pierwszy dzień miesiąca)

Listę wysyła na `VOUCHER_ORDERS_EMAIL` (domyślnie lecimy@made4.pl) polecenie `mail_invoices`. Raz,
na serwerze, `crontab -e` i jedna linia (`config/env.py` sam wczytuje konfigurację domeny):

```
0 7 1 * * cd $HOME/domains/made4.pl/public_python && $HOME/domains/made4.pl/venv/bin/python manage.py mail_invoices
```

Próba od ręki: to samo polecenie bez `0 7 1 * *`; ma wypisać „Faktury do wystawienia: N, mail do …”.
Mail wychodzi też przy pustej liście, więc brak maila pierwszego dnia miesiąca znaczy, że cron nie działa.

### Przypomnienie przed końcem ważności vouchera (codziennie)

`mail_reminders` wysyła jeden mail na voucher, gdy do końca ważności zostało najwyżej 30 dni, a lot
nie jest umówiony. Treść: panel, „Sklep z voucherami”. Druga linia w `crontab -e`:

```
0 9 * * * cd $HOME/domains/made4.pl/public_python && $HOME/domains/made4.pl/venv/bin/python manage.py mail_reminders
```

Od ręki, bez `0 9 * * *`, wypisuje „Przypomnienia o voucherach: wysłane N, nieudane N”. To nie próba
na sucho: maile wychodzą. Nieudane idą jeszcze raz następnego dnia.
