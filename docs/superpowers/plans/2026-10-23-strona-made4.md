# Strona Made4 v1 — plan budowy i wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pełna strona Made4 na `made4.pl` (główna z makiety v3c, podstrony ofert, Dzieci, O mnie, artykuły z admina, polityka prywatności, formularz-bilet z wolnymi terminami FlySpot) i publiczny player „Loty 3D” na `app.made4.pl`, wydane jednym PR-em.

**Architecture:** Strona to szablony Django w nowej aplikacji `server/www/` (jeden `base.html`), serwowane przez ten sam kod Django, który już stoi na `made4.pl`; o tym, czy domena jest stroną czy studiem, decyduje `STUDIO_URL` przez wybór `ROOT_URLCONF`. Statyki strony idą przez `collectstatic`, wgrane pliki (okładki, zdjęcia artykułów) do wspólnego `MEDIA_ROOT` pod `made4.pl/media/`. Publiczny player to istniejący tryb `viewOnly` studia, włączony dla niezalogowanych.

**Tech Stack:** Django 5.2 + DRF (backend, szablony, admin), stdlib `urllib` (FlySpot), `markdown` (artykuły — jedyna nowa zależność), czysty JS bez bundlera na stronie, React 18 + three.js w studiu, `node --test`, Playwright.

**Spec:** `docs/strona-www.md` od „Sesja pytań 20.10” do „Makieta v3 (23.10)”, `docs/kiedy-lecimy-flyspot.md`; wzorzec wyglądu `site/makieta/v3c.html` (po Tasku 13: `docs/makieta/v3c.html`).

## Decyzje podjęte przy planie (do cofnięcia przez właściciela)

| # | Decyzja | Dlaczego / koszt pomyłki |
|---|---|---|
| D1 | Strona = szablony Django, nie statyczne pliki w `site/` | Nawigacja i stopka raz zamiast 7 kopii; karty 3D i artykuły z bazy bez JS; SEO z serwera. Python na MyDevil nie usypia (23.10: `made4.pl/api/me/` 0,16–0,29 s przy pierwszym żądaniu). Sprawdzić ponownie po wdrożeniu. |
| D2 | `ROOT_URLCONF = "config.urls_site"`, gdy `STUDIO_URL` ustawiony | Ten sam przełącznik co dziś w `views_static.front`, tylko o poziom wyżej; testy przez `override_settings(ROOT_URLCONF=…)`. |
| D3 | Pliki wgrane: `FileField` (bez Pillow), wspólny `MEDIA_ROOT` obu domen w `domains/made4.pl/public_python/public/media`, `MEDIA_URL=https://made4.pl/media/` | Pillow na FreeBSD wymaga kompilacji. Okładka wgrana ze studia (`app.`) ma być widoczna na stronie. Wymaga 2 linii w `.env` obu domen (właściciel). |
| D4 | Bez narzędzia analityki w v1; źródło (UTM, `referrer`) zapisane przy zgłoszeniu | Narzędzie wymaga konta właściciela; najważniejsza miara (skąd zgłoszenia) i tak jest w adminie. Dołożenie skryptu bez cookies = 1 linia w `base.html`. |
| D5 | Fonty Syne + DM Sans lokalnie (woff2, latin + latin-ext) | Google Fonts przekazuje IP odwiedzającego do Google; polityka bez cookies i bez transferów jest prostsza. |
| D6 | Okładka = jeden kadr WebP 4:5 z widocznego płótna; bez pętli wideo | v3c pokazuje kadr, nie pętlę (pętla z decyzji 14 z 20.10 — później). Rozdzielczość = wysokość okna studia. |
| D7 | Jeden PR na całość, base `main` | Publikacja naraz (decyzja 6 z 15.10); stos PR-ów już raz utknął. |
| D8 | Makieta przenosi się do `docs/makieta/`; `site/` zostaje z samym `robots.txt` | `site/` leci rsynciem do korzenia `made4.pl` — makieta nie może tam trafić. |
| D9 | Terminy na 14 dni do przodu, przewijany rząd dni | 7 dni z makiety to za mało, żeby umówić się z wyprzedzeniem; wygląd bez zmian. |
| D10 | Artykuły w Markdownie (`markdown>=3.5`, czysty Python) + zdjęcia jako wiersze w adminie z gotowym kodem `![opis](url)` | Nagłówki, listy, linki, zdjęcia; jedynym autorem jest właściciel (zaufany HTML). |
| D11 | Publikacja Toru/Figury/Sekwencji publikuje jej zależności (kaskada tylko w górę: `published=True`) | Inaczej anonim widzi pustą Figurę (otwarte z `plan.md`, Część 1, pkt 9). Cofnięcie publikacji niczego nie cofa. |
| D12 | Player publiczny = `app.made4.pl/` dla niezalogowanego (zamiast karty logowania), link „Zaloguj się” w rogu | Link „Loty 3D” w bio prowadzi wprost na `https://app.made4.pl/`. Instruktor loguje się jak dotąd. |
| D13 | Zgłoszenia starsze niż 365 dni kasuje każdy nowy zapis zgłoszenia | Polityka prywatności obiecuje 12 miesięcy; bez crona. |
| D14 | Strona nie ustawia ciasteczek (formularz bez CSRF, bez sesji); w stopce jedno zdanie o tym + link do polityki | Bez banera zgód (decyzja 23.10). Test pilnuje braku `Set-Cookie`. |
| D15 | Polityka prywatności: szkic asystenta z faktów (administrator, dane z formularza, WhatsApp/Meta, hosting MyDevil, FlySpot tylko odczyt, 12 mies.) oznaczony do przeczytania przez właściciela | To dokument prawny, ale z faktów, nie z głosu właściciela. |

## Global Constraints

- Paleta z produkcji: ciepła czerń `#0a0908` / `#191310`, czerwień `#ef3b24`, krem `#f3ece3`, szarość `#9c9490`. Ciemny napis na czerwonych przyciskach (5,0:1).
- Kroje: Syne (600/700/800) + DM Sans (400/500/600). **Bez IBM Plex Mono.**
- Treść do 1600 px (`--maxw: 1600px`), marginesy `clamp(16px, 2.2vw, 32px)`; wideo, pasy koloru i stopka od krawędzi do krawędzi.
- Teksty wyłącznie z `docs/strona-www.md` i `site/makieta/v3c.html`; ramki „Do podyktowania” zostają (klasa `.todo`). Nic nie dopisujemy za właściciela poza polityką prywatności (D15).
- Brak IBA wszędzie. Fakty: „Instruktor od 2019”, „1700+ godzin w tunelu”, „20 000+ osób w tunelu”, „Uczę we FlySpot Warszawa”, „Na dłuższe zajęcia też Gdańsk i Katowice”.
- FlySpot tylko jako miejsce, bez logo. Ceny: wszędzie „Napisz o cenę”; przy slotach bez cen FlySpot.
- WhatsApp `48531356412`, Instagram `rafal__jozwiak`. E-mail w stopce: „lecimy@made4.pl (wkrótce)” bez linku.
- Wiadomość WhatsApp (decyzja 11 z 20.10 w brzmieniu v3c): wiersze `Cześć Rafał, chcę umówić zajęcia[: oferta].` / `Poziom: [poziom].` / `Proponowany termin: [slot].` / `[wiadomość]` / `[imię], [telefon]` — puste pomijane, łączone `\n`.
- Dopisek przy formularzu: „To nie jest rezerwacja. Sprawdzę dostępność w tunelu i odezwę się w ciągu 24 godzin, żeby potwierdzić termin.” Przy kalendarzu: „Wolne terminy na podstawie danych FlySpot Warszawa, mogą się zmienić.”
- Oferty (klucz → etykieta w wiadomości): `indywidualne` → „zajęcia indywidualne”, `aff` → „przygotowanie do AFF”, `dzieci` → „lot dziecka”. Poziomy: `first` → „pierwszy raz”, `few` → „latałem kilka razy”, `regular` → „latam regularnie”.
- Strefa czasu dat na stronie: Europe/Warsaw; format `Intl.DateTimeFormat('pl-PL', {weekday:'short', day:'numeric', month:'short'})`.
- Bez nowych zależności poza `markdown`. Komentarze i commity po polsku jak w reszcie repo; bez dopisków o Claude/AI.
- Nowe pola modeli z `db_default` (konwencja rollbacku w `library/models.py`), `verbose_name` po angielsku + tłumaczenie w `server/locale/pl/LC_MESSAGES/django.po`.
- Ruch: tylko wejście sekcji (`.rise`), oś czasu i hero; `prefers-reduced-motion` wyłącza wszystko poza klikiem.

## Review Focus

1. **FlySpot nie odpowiada / zmienił format** — formularz nadal działa: kalendarz znika, pojawia się pole „Preferowany termin”, wiadomość WhatsApp powstaje. Test w Tasku 3 (503 przy wyjątku i przy złym kształcie) + test w Tasku 9 (`fallback` w `booking.js`).
2. **Zapis zgłoszenia się nie udał (sieć, 429, 500)** — link do WhatsAppa i tak się pokazuje; zgłoszenie WhatsAppem jest kanałem głównym. Test w Tasku 9 (`buildInquiry` nie blokuje `waLink`) i ręczny przebieg z wyłączonym backendem.
3. **Niezalogowany otwiera publiczną Figurę z nieopublikowanym Torem** — kaskada D11 publikuje zależności przy zapisie. Testy w Tasku 5.
4. **Strona ustawia ciasteczko** (np. CSRF przez `{% csrf_token %}`) — psuje D14. Test braku `Set-Cookie` na każdej stronie w Tasku 10.
5. **`--delete` rsynca zmiata `public/media/` na `made4.pl`** — okładki i zdjęcia artykułów znikałyby przy każdym wdrożeniu. Testu dla `ci.yml` nie ma; w Tasku 13 sprawdzenie `grep -c "exclude='media/'" .github/workflows/ci.yml` = 2.

---

### Task 1: Przełącznik domeny i media

**Files:**
- Modify: `server/config/urls.py` (lista `shared` + catch-all), `server/config/views_static.py` (studio bez gałęzi `STUDIO_URL`, nowy `lab_redirect`), `server/config/settings.py` (`ROOT_URLCONF`, `MEDIA_*`, `INSTALLED_APPS += "www"`), `vite.config.js` (proxy `/media`)
- Create: `server/config/urls_site.py`, `server/www/__init__.py`, `server/www/apps.py`, `server/www/urls.py` (na razie pusta lista)
- Test: `server/config/tests/test_views_static.py`

**Interfaces:**
- Produces: `config.urls.shared: list` (admin, `admin/i18n/`, `api/`, `accounts/`, `api/me/`, `login/`, `logout/`, w DEBUG media), `config.urls_site.urlpatterns = shared + [path("", include("www.urls")), re_path(r"^lab(?:/(?P<rest>.*))?$", lab_redirect)]`, `views_static.lab_redirect(request, rest="")`, `settings.MEDIA_ROOT: Path` (env `MEDIA_ROOT`, domyślnie `BASE_DIR/"media"`), `settings.MEDIA_URL: str` (env `MEDIA_URL`, domyślnie `"/media/"`). Namespace `www` w `www/urls.py` (`app_name = "www"`).

- [ ] **Step 1: Przepisz testy domeny strony** w `test_views_static.py`: klasa `StronaTests` z `@override_settings(STUDIO_URL="https://app.made4.pl/", ROOT_URLCONF="config.urls_site")`: `test_lab_przekierowuje_z_zapytaniem` (`/lab/x?a=1` → 302 `https://app.made4.pl/x?a=1`), `test_samo_lab` (`/lab` → `https://app.made4.pl/`), `test_api_i_admin_dalej_dzialaja` (`/api/me/` 200, `/admin` 301 na `/admin/`). Studio (`STUDIO_URL=""`) bez zmian. Usuń testy, które sprawdzały stronę przez `front`.
- [ ] **Step 2:** `cd server && .venv/bin/python manage.py test config.tests.test_views_static` → FAIL (brak `config.urls_site`).
- [ ] **Step 3:** Wydziel `shared` w `urls.py`, napisz `urls_site.py`, `lab_redirect` (logika przeniesiona z `front`), `ROOT_URLCONF = "config.urls_site" if STUDIO_URL else "config.urls"`; `MEDIA_*`; w `shared` przy `DEBUG`: `static(MEDIA_URL, document_root=MEDIA_ROOT)` (tylko gdy `MEDIA_URL` zaczyna się od `/`); dodaj `media` do wykluczeń regexu catch-all. Proxy `'/media': API` w `vite.config.js`.
- [ ] **Step 4:** cały backend: `.venv/bin/python manage.py test` → PASS; `ruff check .` → czysto.
- [ ] **Step 5: Commit** `Strona: przełącznik domeny przez ROOT_URLCONF, media wspólne dla obu domen`

### Task 2: Zgłoszenia — model, admin, `POST /api/inquiries/`

**Files:**
- Create: `server/www/models.py`, `server/www/admin.py`, `server/www/api.py`, `server/www/migrations/0001_initial.py` (makemigrations)
- Modify: `server/config/urls.py` (`path("api/inquiries/", inquiries)` w `shared`), `server/locale/pl/LC_MESSAGES/django.po`
- Test: `server/www/tests/__init__.py`, `server/www/tests/test_inquiries.py`

**Interfaces:**
- Produces: `Inquiry` (pola: `created` auto, `name` 80, `phone` 30, `level` choices `first|few|regular` blank, `offer` choices `indywidualne|aff|dzieci` blank, `slot_date` Date null, `slot_from` Time null, `preferred` 120 blank, `message` Text ≤2000 blank, `source` JSON default `dict`, `status` choices `new|contacted|confirmed|rejected` default `new`); `OFFERS: dict[str, str]` i `LEVELS: dict[str, str]` (klucz → etykieta z Global Constraints) w `www/models.py`; widok `inquiries(request)` (DRF `@api_view(["POST"])`, `authentication_classes=[]`, `permission_classes=[AllowAny]`).
- Body JSON: `name, phone` (wymagane), `level, offer, slot_date ("YYYY-MM-DD"), slot_from ("HH:MM"), preferred, message, website` (honeypot), `utm_source, utm_medium, utm_campaign, utm_content, referrer` (do `source`, każde ≤200). Odpowiedź `201 {"ok": true}`.
- Limit: `INQUIRY_LIMIT = 5` na `INQUIRY_WINDOW = 3600` s na IP — `django.core.cache` + `accounts.views.client_ip` (wzorzec `ThrottledLoginView`) → 429.

- [ ] **Step 1: Testy** (`TestCase`, klient bez logowania): `test_zapis_pelnego_zgloszenia` (201, jeden `Inquiry`, `offer=="aff"`, `slot_from==time(17,30)`, `source=={"utm_source": "ig", "referrer": "https://instagram.com/"}`, `status=="new"`); `test_brak_imienia_lub_telefonu_400` (oba przypadki, zero rekordów); `test_telefon_bez_cyfr_400` (`"abc"`; telefon musi mieć ≥9 cyfr, dozwolone `+ ( ) - spacja`); `test_nieznana_oferta_i_poziom_400`; `test_honeypot_udaje_sukces_i_nie_zapisuje` (201, zero rekordów); `test_szosty_w_godzine_429` (`cache.clear()` w `setUp`); `test_bez_ciasteczek` (`response.cookies == {}`); `test_stare_zgloszenia_znikaja` (rekord z `created` sprzed 366 dni usunięty po nowym zapisie, rekord sprzed 300 dni zostaje).
- [ ] **Step 2:** `manage.py test www` → FAIL.
- [ ] **Step 3:** Model + migracja, serializer (`serializers.Serializer` w `api.py`, walidacja pól jak wyżej, `message` przycinany `strip()`), widok, admin: `list_display = ("created", "name", "phone", "offer", "slot_date", "slot_from", "status")`, `list_editable = ("status",)`, `list_filter = ("status", "offer")`, `search_fields = ("name", "phone")`, wszystkie pola poza `status` tylko do odczytu. Tłumaczenia nowych `verbose_name`.
- [ ] **Step 4:** `manage.py test` → PASS, `ruff check .`.
- [ ] **Step 5: Commit** `Strona: zgłoszenia z formularza — model, lista w adminie, POST /api/inquiries/`

### Task 3: Wolne terminy z FlySpot

**Files:**
- Create: `server/www/flyspot.py`
- Modify: `server/www/api.py` (`availability_days`, `availability_slots`), `server/config/urls.py` (`api/availability/days/`, `api/availability/slots/`), `server/config/settings.py` (`FLYSPOT_*`)
- Test: `server/www/tests/test_availability.py`

**Interfaces:**
- Produces: `class FlySpotError(Exception)`; `flyspot.days(start: date, end: date) -> list[dict]` → `[{"date": "2026-10-23", "available": True}]`; `flyspot.slots(day: date) -> list[dict]` → tylko `isAvailable`: `[{"from": "08:00", "to": "08:30", "freeMinutes": 30, "almostFull": False, "event": None}]` (`almostFull = availableMinutes < 10`, `event = eventKind` gdy różne od `"None"`); `flyspot._post(path: str, payload: dict) -> object` (jedyne miejsce z siecią: `urllib.request`, nagłówki `content-type`, `accept`, `x-format: Flyspot`, `timeout=5`). Wyniki w `cache` 300 s (klucz: ścieżka + daty + `FLYSPOT_OFFER_ID`), błędów nie cache'ujemy, `logger.warning(..., exc_info=True)`.
- Settings: `FLYSPOT_URL = "https://be.flyspot.com/api"`, `FLYSPOT_OFFER_ID`, `FLYSPOT_OFFER_VARIANT_ID`, `FLYSPOT_PRODUCT_ID`, `FLYSPOT_LOCATION_ID` z env, domyślnie wartości z `docs/kiedy-lecimy-flyspot.md` §3.
- HTTP: `GET /api/availability/days/?from=YYYY-MM-DD&to=YYYY-MM-DD` (zakres 1–31 dni, `to ≥ from`), `GET /api/availability/slots/?date=YYYY-MM-DD`; 400 przy złych parametrach, 503 `{"detail": "FlySpot niedostępny"}` przy `FlySpotError`.

- [ ] **Step 1: Testy** z `mock.patch("www.flyspot._post")`: `test_dni_upraszcza_status` (`[{"date":"2026-10-23","status":"Available"},{"date":"2026-10-22","status":"Unavailable"}]` → dwa wpisy z `available` True/False), `test_sloty_tylko_wolne_i_ostatnie_miejsca` (3 sloty: wolny 30 min, wolny 5 min z `eventKind: "Halloween"`, zajęty → 2 wpisy, drugi `almostFull: True, event: "Halloween"`, `from == "08:00"`), `test_wyjatek_sieci_daje_503` (`_post` rzuca `OSError`), `test_zly_ksztalt_daje_503` (`_post` zwraca `{"x": 1}`), `test_cache_drugie_wolanie_bez_sieci` (`_post.call_count == 1`), `test_zle_parametry_400` (brak `date`, `to < from`, 40 dni), `test_payload_ma_id_z_ustawien` (sprawdza `offerId`, `offerVariantProducts[0]["id"]`, `date`).
- [ ] **Step 2:** `manage.py test www.tests.test_availability` → FAIL.
- [ ] **Step 3:** Implementacja. `FlySpotError` łapie `OSError`, `ValueError` (JSON), `KeyError`, `TypeError`.
- [ ] **Step 4:** PASS + jednorazowy żywy dym (bez commita): `manage.py shell -c "from datetime import date,timedelta; from www import flyspot; print(len(flyspot.slots(date.today()+timedelta(days=1))))"` → liczba > 0. Wynik do raportu.
- [ ] **Step 5: Commit** `Strona: wolne terminy FlySpot (dni i sloty, cache 5 min, 503 przy awarii)`

### Task 4: Rekord „na głównej”, kolejność i okładka

**Files:**
- Modify: `server/library/models.py` (`Record`), `server/library/serializers.py` (`cover`), `server/library/views.py` (akcja `cover`), `server/library/admin.py`, `server/locale/pl/LC_MESSAGES/django.po`
- Create: `server/library/migrations/0013_record_home_cover.py`
- Test: `server/library/tests/test_api_cover.py`

**Interfaces:**
- Produces na `Record` (wszystkie 4 tabele): `on_home = BooleanField(default=False, db_default=False, verbose_name=_("on the home page"))`, `home_order = PositiveSmallIntegerField(default=0, db_default=0, verbose_name=_("home page order"))`, `cover = FileField(upload_to="covers/", blank=True, default="", db_default="", verbose_name=_("cover"))`. Serializery: `cover` tylko do odczytu, `obj.cover.url` albo `None`. `POST /api/{poses,clips,formations,sequences}/<slug>/cover/` multipart, pole `image`: autor albo superuser (`get_object()` + `IsAuthorOrReadOnly`), ≤ 2 MB, magiczne bajty WebP (`RIFF....WEBP`), JPEG (`\xff\xd8\xff`) lub PNG (`\x89PNG`); stary plik usuwany; odpowiedź = serializer rekordu.
- Admin: `on_home`, `home_order` w `list_display` + `list_editable` list Torów/Figur/Sekwencji i w karcie Pozycji (`fields`), `cover` w formularzach.

- [ ] **Step 1: Testy:** `test_autor_wgrywa_webp` (201/200, `data["cover"]` kończy się `.webp`, plik istnieje w `MEDIA_ROOT` — `override_settings(MEDIA_ROOT=tmp)`), `test_obcy_dostaje_403`, `test_anonim_403`, `test_nie_obraz_400` (`b"hello"`), `test_za_duzy_400` (2 MB + 1 B), `test_nowa_okladka_kasuje_stara`, `test_lista_ma_pole_cover_null`. W `test_admin_published.py`: `on_home` jest w `list_editable` list i w karcie Pozycji.
- [ ] **Step 2:** FAIL → **Step 3:** pola + `makemigrations library -n record_home_cover` (sprawdzić `db_default` w migracji), akcja w `LibraryViewSet`, admin, tłumaczenia → **Step 4:** `manage.py test` PASS, `ruff`.
- [ ] **Step 5: Commit** `Biblioteka: pola „na głównej”, kolejność i okładka rekordu, wgrywanie okładki przez API`

### Task 5: Kaskada publikacji

**Files:**
- Modify: `server/library/models.py`
- Test: `server/library/tests/test_publish_cascade.py`

**Interfaces:**
- Produces: `Record.dependencies(self) -> list[Record]` (domyślnie `[]`); `Clip` → Pozycje z `data.waypoints[].poseId`; `Formation` → Tory z `data.flyers[].clipId`; `Sequence` → Figury z `data.steps[].figure` + Pozycje z `steps[].local.*.waypoints[].poseId`. `Record.save()` po zapisie z `published=True` zapisuje każdą nieopublikowaną zależność z `published=True` (rekurencyjnie przez jej `save`, więc Figura → Tor → Pozycja).

- [ ] **Step 1: Testy:** `test_publikacja_toru_publikuje_pozycje`, `test_publikacja_figury_publikuje_tory_i_pozycje`, `test_publikacja_sekwencji_publikuje_figury_i_lokalne_pozycje`, `test_cofniecie_publikacji_nie_rusza_zaleznosci`, `test_brakujaca_zaleznosc_nie_wywraca_zapisu` (Tor z `poseId`, którego nie ma w bazie → zapis OK).
- [ ] **Step 2:** FAIL → **Step 3:** implementacja (zapytania po `slug__in`, `filter(published=False)`) → **Step 4:** `manage.py test` PASS.
- [ ] **Step 5: Commit** `Biblioteka: publikacja Toru, Figury i Sekwencji publikuje jej zależności`

### Task 6: Szkielet strony i główna z v3c

**Files:**
- Create: `server/www/templates/www/base.html`, `server/www/templates/www/home.html`, `server/www/templates/www/_timeline.html`, `server/www/static/www/site.css`, `server/www/static/www/site.js`, `server/www/static/www/fonts/*.woff2` + `OFL.txt`, `server/www/static/www/img/*` (z `site/makieta/`: `oferta-*.webp`, `dzieci.webp`, `figa.webp`, `om-*.webp`, `poster_*.jpg`, `og.jpg` 1200×630 wycięty z `poster_desktop.jpg`), `server/www/static/www/video/hero_{desktop,mobile}.{mp4,webm}`, `server/www/views.py`, `server/www/context.py`
- Modify: `server/www/urls.py`, `server/config/settings.py` (context processor)
- Test: `server/www/tests/test_pages.py`

**Interfaces:**
- Produces: blok szablonu `{% block title %}`, `{% block description %}`, `{% block og_image %}`, `{% block content %}`; context processor `www.context.site(request) -> {"canonical": str, "og_default": str (absolutny URL og.jpg), "studio_url": settings.STUDIO_URL}`; widok `home` (`name="home"`); `_timeline.html` (oś z 6 ikonami, używana też w Tasku 10); w `base.html` nawigacja z linkami `{% url 'www:home' %}#jak` itd., stopka v3c + zdanie „Strona nie używa ciasteczek. Polityka prywatności” (link do `www:privacy`, Task 10 — do tego czasu `#`), przyklejone „Umów zajęcia”. `site.js` jako `<script type="module">`.
- Wideo: ffmpeg z Remotion (`FF=~/.nvm/versions/node/v22.23.0/lib/node_modules/@remotion/cli/node_modules/@remotion/compositor-linux-x64-gnu`, `LD_LIBRARY_PATH=$FF`). Komputer: `-vf scale=1600:-2 -c:v libx264 -crf 30 -preset slow -an -movflags +faststart`; telefon: `scale=720:-2`, ten sam zestaw; webm: `-c:v libvpx-vp9 -crf 38 -b:v 0 -an`. Cel: suma czterech plików ≤ 10 MB, każdy mp4 ≤ 4 MB — dobrać CRF, zapisać wagi w commicie. Źródło: `site/makieta/hero_*.mp4` (poza gitem).
- Fonty: pobrać CSS z `https://fonts.googleapis.com/css2?family=Syne:wght@600;700;800&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600&display=swap` z nagłówkiem nowoczesnej przeglądarki, zostawić podzbiory `latin` i `latin-ext`, `@font-face` z `font-display: swap` w `site.css`.

- [ ] **Step 1: Testy** (`override_settings(ROOT_URLCONF="config.urls_site", STUDIO_URL="https://app.made4.pl/")`): `test_glowna_200_z_h1` („Naucz się latać”), `test_glowna_bez_ciasteczek`, `test_bez_plex_mono_i_google_fonts` (brak `Plex` i `fonts.googleapis` w HTML i w `site.css`), `test_og_i_canonical` (`og:image` absolutny, kończy się `og.jpg`; `rel="canonical"`), `test_bez_iba` (brak „IBA” w HTML).
- [ ] **Step 2:** FAIL → **Step 3:** przenieś `<style>` v3c do `site.css` (bez `?w=` z makiety), sekcje v3c do `home.html` (karty 3D i dane: Task 7, formularz: Task 9 — na razie markup z makiety), JS hero/menu/`.rise` do `site.js` (źródło wideo: webm, gdy `canPlayType('video/webm; codecs="vp9"')`, inaczej mp4), przekodowanie wideo, fonty, og.jpg.
- [ ] **Step 4:** `manage.py test www` PASS. Zrzut 390 i 1440 px (`$B` z gstack przez `/browse`, runserver z `STUDIO_URL=http://localhost:5174/`) porównany z `v3c.html` — różnice tylko w fontach z dysku. Zrzuty do raportu.
- [ ] **Step 5: Commit** `Strona: szkielet (base.html), główna z makiety v3c, fonty lokalnie, hero przekodowane`

### Task 7: Główna — dane z bazy

**Files:**
- Create: `server/www/home.py`
- Modify: `server/www/views.py`, `server/www/templates/www/home.html`, `server/www/static/www/site.js` (podmiana kadru jak w v3c)
- Test: `server/www/tests/test_home_cards.py`

**Interfaces:**
- Consumes: `Record.on_home/home_order/cover` (Task 4), `Article` (Task 8): link pod osią = `Article.objects.filter(published=True, offer="indywidualne").first()`, brak → linku nie ma.
- Produces: `home.cards(limit: int = 6) -> list[dict]` → `{"name": str, "kind": str, "cover": str | None, "href": str}` z czterech modeli `filter(published=True, on_home=True)`, sort `(home_order, name)`; `kind`: Pozycja → `kind.name` albo orientacja, Tor → „Tor”, Figura → „Figura” + ` · {code}` gdy jest, Sekwencja → „Sekwencja”; `href = f"{STUDIO_URL}?{param}={slug}"` z `param` ∈ `pose|track|figure|sequence`; `name` = `name` albo `label` albo `slug`.
- Szablon: brak kart → sekcja „Zobacz w 3D” pokazuje sam przycisk „Wszystkie loty 3D” (`href = STUDIO_URL`); karta bez okładki → kadr z pierwszej karty, która ją ma; żadna nie ma → figura ukryta. Nota z makiety („Kadry: domyślna kamera…”) wypada.
- Plakat 3D na 1440 px: kadr na wysokość listy nazw (`align-self: stretch; object-fit: cover`), bez pustych 740 px pod kadrem (uwaga inspektora z 23.10).

- [ ] **Step 1: Testy:** `test_tylko_opublikowane_na_glownej`, `test_kolejnosc_i_limit_6`, `test_href_do_playera` (`https://app.made4.pl/?figure=xyz`), `test_rodzaj_pozycji_z_kategorii`, `test_glowna_bez_kart_ma_link_do_lotow`.
- [ ] **Step 2–4:** FAIL → implementacja → PASS; zrzut sekcji na 1440 i 390 z dwiema kartami z okładką.
- [ ] **Step 5: Commit** `Strona: plakat „Zobacz w 3D” z rekordów oznaczonych w adminie`

### Task 8: Artykuły

**Files:**
- Modify: `server/www/models.py` (`Article`, `ArticleImage`), `server/www/admin.py`, `server/www/views.py`, `server/www/urls.py`, `server/requirements.txt` (`markdown>=3.5`)
- Create: `server/www/templates/www/article.html`, `server/www/templates/www/articles.html`, migracja `0002`
- Test: `server/www/tests/test_articles.py`

**Interfaces:**
- Produces: `Article(title 160, slug unique, lead 300 blank, body Text (Markdown), cover FileField upload_to="articles/" blank, offer choices z `OFFERS` blank, published Bool default False, updated auto_now)`, `Article.html() -> SafeString` (`markdown.markdown(body, extensions=["extra"])`), `ArticleImage(article FK CASCADE, file FileField upload_to="articles/", alt 160)` jako inline z polem tylko do odczytu `snippet` = `![alt](url)`. URL-e: `artykuly/` (`name="articles"`), `artykuly/<slug:slug>/` (`name="article"`). Nieopublikowany = 404 (także dla zalogowanego — podgląd przez admina „Zobacz na stronie” później).

- [ ] **Step 1: Testy:** `test_opublikowany_200_z_tytulem_i_html` (`## Nagłówek` → `<h2>`), `test_nieopublikowany_404`, `test_lista_tylko_opublikowane`, `test_snippet_zdjecia_w_adminie`.
- [ ] **Step 2–4:** FAIL → implementacja (`pip install -r requirements.txt` w `.venv`) → PASS.
- [ ] **Step 5: Commit** `Strona: artykuły edytowane w adminie (Markdown, zdjęcia)`

### Task 9: Formularz-bilet z prawdziwymi terminami

**Files:**
- Create: `server/www/static/www/booking.js`, `scripts/site-booking.test.mjs`
- Modify: `server/www/static/www/site.js`, `server/www/templates/www/home.html` (pole `preferred`, `value`-y kluczy w `<select>` poziomu, `data-oferta` = klucze), `package.json` (bez zmian — glob `scripts/**/*.test.mjs` już łapie test)

**Interfaces:**
- Consumes: `/api/availability/days/`, `/api/availability/slots/` (Task 3), `/api/inquiries/` (Task 2).
- Produces (`booking.js`, czyste funkcje, ES module): `OFFERS`, `LEVELS` (jak w Global Constraints); `waMessage({offer, level, slot, message, name, phone}) -> string`; `waLink(text: string) -> string` (`https://wa.me/48531356412?text=…`); `slotLabel(date: string /*YYYY-MM-DD*/, from: string) -> string` („pt, 24 paź, 17:30”); `inquiryBody(fields, slot, search: string, referrer: string) -> object` (body Taska 2; UTM z `search`, w `site.js` wołane z `location.search` i `document.referrer`); `dayRange(today: Date, n = 14) -> {from, to}`.
- `site.js`: dni z `days` (niedostępne `disabled`), klik → `slots`, slot z badge „ostatnie miejsca” / nazwą wydarzenia; błąd lub 503 dowolnego zapytania → `#days`, `#slots` ukryte, widoczne pole „Preferowany termin” (`#f-pref`), dopisek „Nie udało się pobrać terminów z FlySpot — wpisz, kiedy Ci pasuje.”; `?oferta=<klucz>` przy wejściu ustawia ofertę; submit → walidacja imię/telefon (komunikat z v3c) → podgląd + link WhatsApp od razu, `fetch POST /api/inquiries/` w tle (`keepalive: true`), wynik nie wpływa na podgląd.

- [ ] **Step 1: Testy (`node --test`):** `waMessage` pełny (dokładny tekst 5 wierszy z Global Constraints dla oferty `aff`, poziomu `first`, slotu `pt, 24 paź, 17:30`, wiadomości `Hej`, `Jan`, `+48 600 000 000`), bez oferty i slotu (3 wiersze, pierwszy kończy się „zajęcia.”), `waLink` koduje `\n` jako `%0A`; `slotLabel("2026-10-23","17:30")` = „pt, 23 paź, 17:30”; `inquiryBody` bierze `utm_source=ig` z `?utm_source=ig&oferta=aff` i ustawia `slot_date`/`slot_from` z wybranego slotu, `preferred` przy braku slotu; `dayRange(new Date("2026-10-23T10:00:00+02:00"))` = `{from:"2026-10-23", to:"2026-11-05"}`.
- [ ] **Step 2:** `npm run test:front` → FAIL → **Step 3:** implementacja → **Step 4:** PASS.
- [ ] **Step 5: Ręcznie w przeglądarce** (runserver strony + prawdziwy FlySpot): wybór dnia i slotu, wiadomość, zapis w adminie; potem `FLYSPOT_URL=http://127.0.0.1:9` → widok awaryjny i nadal działający WhatsApp. Zrzut telefonu 390 px: przycisk WhatsApp mieści się w ekranie.
- [ ] **Step 6: Commit** `Strona: formularz-bilet z wolnymi terminami FlySpot i zapisem zgłoszenia`

### Task 10: Podstrony, polityka prywatności, mapa strony

**Files:**
- Create: `server/www/templates/www/{indywidualne,aff,dzieci,o_mnie,privacy}.html`, `server/www/templates/www/_cta.html` (przycisk `/?oferta=<klucz>#zgloszenie`), `server/www/templates/www/sitemap.xml`
- Modify: `server/www/urls.py`, `server/www/views.py`, `server/www/templates/www/home.html` (linki „Więcej” z kafli i sekcji), `site/robots.txt`
- Test: `server/www/tests/test_pages.py`

**Interfaces:**
- URL-e (`www:`): `zajecia-indywidualne/` (`indywidualne`), `przygotowanie-do-aff/` (`aff`), `dzieci/` (`dzieci`), `o-mnie/` (`o_mnie`), `polityka-prywatnosci/` (`privacy`), `sitemap.xml` (`sitemap`). Widoki stron to `TemplateView` z kontekstem `articles` = opublikowane `Article` z `offer` strony.
- Treść: Indywidualne = szkic kafla 1 (`strona-www.md` 252–257) + `_timeline.html` + „Napisz o cenę”; AFF = rozwinięcie + kafel 2 ostatecznie (`strona-www.md` 285–296); Dzieci = sekcja Dzieci z v3c (4 tematy, zdjęcie) + ramka kafla; O mnie = sekcja O mnie z v3c + motto („Latanie to praca z ciałem.” / „Tension becomes intention.”); polityka = D15. Na każdej podstronie `_cta.html` i lista `articles`, gdy niepusta.
- `sitemap.xml`: absolutne URL-e (`request.build_absolute_uri`) głównej, 5 podstron, `artykuly/` i opublikowanych artykułów z `<lastmod>`; `content_type="application/xml"`.
- `robots.txt`: `Disallow: /admin/`, `Disallow: /api/`, `Sitemap: https://made4.pl/sitemap.xml` (bez `/lab/`).

- [ ] **Step 1: Testy:** pętla po wszystkich URL-ach strony: 200, brak `Set-Cookie`, unikalny `<title>`, `rel="canonical"`; `test_cta_z_oferta` (strona AFF ma `href="/?oferta=aff#zgloszenie"`); `test_sitemap_ma_strony_i_tylko_opublikowane_artykuly`; `test_polityka_wspomina_whatsapp_i_brak_ciasteczek`.
- [ ] **Step 2–4:** FAIL → szablony → PASS; zrzuty 390/1440 każdej podstrony.
- [ ] **Step 5: Commit** `Strona: podstrony ofert, Dzieci, O mnie, polityka prywatności, sitemap.xml`

### Task 11: Publiczny player „Loty 3D”

**Files:**
- Modify: `src/ui/LoginGate.jsx` (`'obcy'` → `children(null, {viewer: true})`), `src/App.jsx` (`viewer` → `viewOnly = viewer || phone`, deep link, `beforeunload` wyłączony dla widza, przyciski i banery tylko poza widzem), `src/ui/CameraStrip.jsx` (eksport poza `viewOnly`, rząd awatarów dla widza, „Umów zajęcia”, „Zaloguj się”), `src/ui/PoseLibrary.jsx`, `src/ui/SavedFormations.jsx`, `src/ui/SavedSequences.jsx`, `src/ui/ControlPanel.jsx` (bez kosza, „Kopiuj do siebie”, „→ Figura”, „+ Nowy Tor z…”, `PoolGenerator` przy `viewOnly`), `server/config/views_static.py` (og dla rekordu)
- Create: `src/ui/deepLink.js`, `src/ui/deepLink.test.mjs`, `e2e/viewer.spec.js`
- Test: `server/config/tests/test_views_static.py`

**Interfaces:**
- Produces: `deepLink.parse(search: string) -> {type: 'pose'|'track'|'figure'|'sequence', slug: string} | null` (pierwszy znany parametr w tej kolejności); `deepLink.bookingUrl(slug?: string) -> string` = `https://made4.pl/?utm_source=tunnel.lab&utm_medium=player[&utm_content=<slug>]#zgloszenie`. W `Studio` jeden efekt po wczytaniu biblioteki: `pose` → `choosePose`, `track` → `loadTrack`, `figure` → `loadFormation`, `sequence` → `openSequence`; nieznany slug = nic.
- Serwer: `front` (domena studia) przy `?pose|track|figure|sequence=<slug>` opublikowanego rekordu wstrzykuje przed `</head>`: `<meta property="og:title" content="{name} · tunnel.lab">`, `og:description` „Zobacz w 3D, jak lecieć tę pozycję.”, `og:image` = `cover.url` (gdy jest), `og:url` (escape przez `django.utils.html.escape`).

- [ ] **Step 1: Testy:** node: `parse("?figure=abc")`, `parse("?x=1")` → null, `bookingUrl("abc")`; Django: `test_og_dla_opublikowanego_z_okladka`, `test_bez_og_dla_nieopublikowanego`, `test_escape_nazwy` (`<b>` w nazwie); e2e `viewer.spec.js` (nowy kontekst bez sesji, osobny `storageState` bez ciasteczek): biblioteka widoczna, brak kolumny edycji i przycisku eksportu, link „Umów zajęcia” z `utm_source=tunnel.lab`, `?pose=<slug opublikowanej>` otwiera ją (nazwa w okruszkach).
- [ ] **Step 2:** FAIL → **Step 3:** implementacja wg listy plików wyżej. Widz dostaje `onAuthProblem = null` (pusta biblioteka anonima nie może restartować bramki w pętli — `useLibrary.js:83-94` ma to znieść). Scenariusze e2e, które oczekują karty logowania u anonima, dostosować → **Step 4:** `npm run test:front`, `npm run lint`, `manage.py test config`, `npx playwright test e2e/viewer.spec.js` PASS; zrzut playera anonimowo na 390 i 1440.
- [ ] **Step 5: Commit** `Studio: publiczny player dla niezalogowanych (tylko oglądanie, link z adresu, Umów zajęcia, og)`

### Task 12: „Ustaw jako okładkę” w studiu

**Files:**
- Modify: `src/scene/videoExport.js` (`captureStill`), `src/data/repo.js` (`uploadCover`), `src/ui/CameraStrip.jsx` (przycisk obok „Eksport wideo”), `src/App.jsx` (`coverTarget`)
- Test: `src/scene/videoExport.test.mjs` (`coverCrop`), `e2e/studio.spec.js` (jeden scenariusz)

**Interfaces:**
- Produces: `coverCrop(w: number, h: number, aspect = 4/5) -> {sx, sy, sw, sh}` (środkowe cięcie do 4:5); `captureStill(three) -> Promise<Blob>` (`advance()` → `drawImage(gl.domElement, …coverCrop)` na 2D canvas w tym samym zadaniu → `toBlob('image/webp', 0.85)`); `repo.uploadCover(type: 'poses'|'clips'|'formations'|'sequences', slug, blob) -> Promise<record>` (multipart `image`, nagłówek CSRF jak inne zapisy w `repo.js`); `coverTarget()` w `Studio`: otwarta Sekwencja > wczytana Figura > wczytany Tor > bieżąca Pozycja aktywnego flyera; przycisk wyłączony, gdy rekord nie jest zapisany na serwerze albo nie jest Twój (`mine`).
- Komunikat po sukcesie: „Okładka zapisana” (ten sam mechanizm powiadomień co zapis); błąd: treść `detail` z API.

- [ ] **Step 1: Testy:** `coverCrop(1600, 900)` = `{sx: 440, sy: 0, sw: 720, sh: 900}`, `coverCrop(400, 900)` = `{sx: 0, sy: 200, sw: 400, sh: 500}`; e2e: zalogowany autor, wczytany Tor, klik „Ustaw jako okładkę” → `GET /api/clips/<slug>/` ma `cover` kończące się `.webp`.
- [ ] **Step 2–4:** FAIL → implementacja → PASS (`npm run test:front`, `lint`, e2e scenariusz).
- [ ] **Step 5: Commit** `Studio: „Ustaw jako okładkę” — kadr 4:5 z widoku zapisany przy rekordzie`

### Task 13: Wdrożenie i porządki

**Files:**
- Modify: `.github/workflows/ci.yml` (oba rsynci frontu: `--exclude='media/'`; dym: `curl -fsS https://$DOMAIN/ | grep -q 'Naucz się latać'`, `curl -fsS https://$DOMAIN/sitemap.xml | grep -q '<urlset'`, `curl -fsS "https://$DOMAIN/api/inquiries/" -o /dev/null -w '%{http_code}'` = 405), `docs/deploy-mydevil.md` (§8: kroki właściciela przed scaleniem), `README.md` (układ: strona w `server/www`), `docs/strona-www.md` (sekcja „Budowa v1 (23.10)” z decyzjami D1–D15)
- Move: `site/makieta/` → `docs/makieta/` (`git mv` plików śledzonych; nieśledzone `hero_*.mp4` przenieść zwykłym `mv`), `site/index.html` usunięty (`git rm` — zastępuje go `home.html`; decyzja 6 z 15.10)
- §8 dla właściciela (do wklejenia przez `!`): w `.env` obu domen `MEDIA_ROOT=/usr/home/rkjo/domains/made4.pl/public_python/public/media` i `MEDIA_URL=https://made4.pl/media/`, `mkdir -p` tego katalogu; opcjonalnie `FLYSPOT_*`.

- [ ] **Step 1:** zmiany + `grep -c "exclude='media/'" .github/workflows/ci.yml` → `2`; `actionlint` jeśli jest, inaczej `python3 -c "import yaml,sys; yaml.safe_load(open('.github/workflows/ci.yml'))"`.
- [ ] **Step 2: Commit** `Strona: wdrożenie (media poza --delete, dym strony), makieta do docs/, dokumentacja`

### Task 14: Weryfikacja, przegląd, PR

- [ ] **Step 1:** `cd server && .venv/bin/python manage.py test` (całość), `ruff check .`, `npm run lint`, `npm run test:front`, `npm run build`, pełne e2e lokalnie (`npm run test:e2e`; przy zajętym katalogu głównym — worktree wg `reference_e2e_worktree`). Wyniki liczbowo do raportu.
- [ ] **Step 2:** Strona na tablicy do oceny (artefakt): zrzuty 390/1440 głównej, podstron, formularza w obu stanach, playera anonimowo.
- [ ] **Step 3:** `ponytail:ponytail-review` + `code-review` na diffie wobec `main`, poprawki, `bash ~/.claude/skills/mr/mark-reviewed.sh main`.
- [ ] **Step 4:** `git push -u origin claude/strona-www`, `gh pr create --base main` z opisem „Co zobaczy użytkownik” (nowa strona na `made4.pl`, publiczny player zamiast karty logowania na `app.made4.pl`) i krokami §8 przed scaleniem.
- [ ] **Step 5:** `docs/handoff.md` — nowa sekcja na górze; commit `[skip ci]` nie dotyczy (PR).

**Kolejność wykonania:** 1 → 2 → 3 → 4 → 5 → 6 → 8 → 7 → 9 → 10 → 11 → 12 → 13 → 14 (artykuły po szkielecie, bo dziedziczą `base.html`, i przed danymi głównej, bo główna linkuje artykuł pod osią).
