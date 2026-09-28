# Panel admina A-lite — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Panel `/admin` w stylu aplikacji Chamber: zakładki Biblioteka / Uprawnienia, przełącznik
PL / EN, lista Pozycji z kartą obok (szybka edycja kategorii, blokady, widoczności) i to samo dla
Użytkowników z rolą Redaktor biblioteki.

**Architecture:** Zostajemy przy adminie Django — własny `AdminSite` (grupuje aplikacje w dwie
zakładki), nadpisane szablony (`templates/admin/…`) i jeden arkusz CSS na zmiennych Django. Język:
`gettext_lazy` ze źródłem po angielsku i katalogiem PL, wybierany wyłącznie ciasteczkiem
przełącznika. Karta obok listy to fragment HTML z małego widoku admina + ~60 linii JS.

**Tech Stack:** Django 5.2.17, Python 3.12, DTL (szablony Django, nie Jinja), vanilla JS, CSS.

**Spec:** `PRODUCT.md` (prawda o produkcie) + makiety https://claude.ai/artifact/49m6CyH3AkHByXjEmsnf8Y
(propozycja A; właściciel wybrał wariant „A-lite”: karta tylko dla Pozycji i Użytkowników).

## Global Constraints

- Bez nowych zależności (pip ani npm). `msgfmt` (GNU gettext) nie istnieje ani lokalnie, ani na
  hostingu — `.mo` kompiluje `manage.py compile_po` (Task 1) i jest commitowane.
- Źródłowe napisy w kodzie po angielsku przez `gettext_lazy`; polskie w
  `server/locale/pl/LC_MESSAGES/django.po`. Po każdej zmianie `.po`: `manage.py compile_po`.
- Język domyślny: polski. Język wybiera WYŁĄCZNIE ciasteczko `django_language` ustawiane przez
  `set_language`; nagłówek `Accept-Language` jest ignorowany.
- Nazwy pozycji tunelowych (Belly, Back fly, Head up…) nie są tłumaczone.
- Barwy i fonty z `src/styles/tokens.css`: `#0a0908`, `#191310`, air `#ef3b24`, suit `#f3ece3`,
  muted `#9c9490`; Syne / DM Sans / IBM Plex Mono. Jeden ciemny motyw.
- Front (`src/`) bez zmian; `npm run test:e2e` ma zostać zielone.
- Ruff: linie ≤ 100 znaków (`PYENV_VERSION=tunnel_lab_3.12.11 npm run lint:server`).
- Komentarze po polsku, gęstość jak w otoczeniu.
- Gałąź: `claude/admin-panel` od `claude/usuwanie-pozycji` (lista Pozycji używa `locked`).

## Review Focus

- Przeglądarka po angielsku bez ciasteczka → admin po polsku (Task 1, test).
- Ciasteczko `django_language=de` → polski, bez błędu (Task 1, test).
- Redaktor biblioteki wchodzi na `/admin/auth/user/` → 403, a zakładki Uprawnienia nie widzi (Task 4, test).
- Personel tylko z prawem podglądu wysyła POST karty Pozycji → 403, nic się nie zmienia (Task 6, test).
- Karta użytkownika próbuje odebrać rolę Admin ostatniemu adminowi → błąd w karcie, rola zostaje (Task 7, test).

---

### Task 1: Język — przełącznik z ciasteczka i kompilator `.po`

**Files:**
- Create: `server/config/language.py`, `server/config/po.py`,
  `server/library/management/commands/compile_po.py`,
  `server/locale/pl/LC_MESSAGES/django.po` (+ `.mo`), `server/config/tests/test_i18n.py`
- Modify: `server/config/settings.py` (MIDDLEWARE, LANGUAGES, LOCALE_PATHS), `server/config/urls.py`

**Interfaces:**
- Produces: `config.po.parse_po(text: str) -> dict[str, str]`, `config.po.mo_bytes(catalog) -> bytes`,
  komenda `manage.py compile_po`, URL `set_language` (`/i18n/setlang/`, POST `language`, `next`).

- [ ] **Step 1: Testy (padną — brak modułów i ustawień)** — `server/config/tests/test_i18n.py`:

```python
import gettext
import io
from pathlib import Path

from django.conf import settings
from django.test import SimpleTestCase, TestCase

from config.po import mo_bytes, parse_po

PO = r'''
msgid ""
msgstr ""
"Content-Type: text/plain; charset=UTF-8\n"

#, fuzzy
msgid "Draft"
msgstr "Szkic"

msgid "Pose"
msgstr "Pozycja"

msgid ""
"Long "
"line"
msgstr "Długi \"wiersz\""
'''


class PoCompilerTest(SimpleTestCase):
    def test_round_trip_through_gettext(self):
        t = gettext.GNUTranslations(io.BytesIO(mo_bytes(parse_po(PO))))
        self.assertEqual(t.gettext("Pose"), "Pozycja")
        self.assertEqual(t.gettext("Long line"), 'Długi "wiersz"')

    def test_fuzzy_is_skipped_like_msgfmt(self):
        self.assertNotIn("Draft", parse_po(PO))

    def test_committed_mo_matches_po(self):
        # Zapomniany `compile_po` po edycji .po = stare tłumaczenia na produkcji.
        found = [po for root in settings.LOCALE_PATHS for po in Path(root).glob("*/LC_MESSAGES/*.po")]
        self.assertTrue(found)
        for po in found:
            fresh = mo_bytes(parse_po(po.read_text(encoding="utf-8")))
            self.assertEqual(po.with_suffix(".mo").read_bytes(), fresh, f"{po}: manage.py compile_po")


class LanguageSwitchTest(TestCase):
    def test_default_is_polish_even_for_english_browser(self):
        res = self.client.get("/admin/login/", HTTP_ACCEPT_LANGUAGE="en")
        self.assertContains(res, "Zaloguj się")

    def test_cookie_switches_to_english(self):
        self.client.cookies[settings.LANGUAGE_COOKIE_NAME] = "en"
        self.assertContains(self.client.get("/admin/login/"), "Log in")

    def test_unknown_cookie_falls_back_to_polish(self):
        self.client.cookies[settings.LANGUAGE_COOKIE_NAME] = "de"
        self.assertContains(self.client.get("/admin/login/"), "Zaloguj się")

    def test_set_language_sets_cookie_and_goes_back(self):
        res = self.client.post("/i18n/setlang/", {"language": "en", "next": "/admin/"})
        self.assertRedirects(res, "/admin/", fetch_redirect_response=False)
        self.assertEqual(res.cookies[settings.LANGUAGE_COOKIE_NAME].value, "en")
```

- [ ] **Step 2:** `cd server && .venv/bin/python manage.py test config.tests.test_i18n` → FAIL (`ModuleNotFoundError: config.po`).

- [ ] **Step 3: `server/config/po.py`**

```python
"""
`.po` → `.mo` bez GNU gettext: `msgfmt` nie ma ani lokalnie, ani na hostingu, a `compilemessages`
Django woła właśnie jego. Obsługuje to, czego używa projekt: msgid/msgstr (też wielolinijkowe),
`#, fuzzy` pomijane jak w msgfmt. Liczby mnogiej nie ma — `msgid_plural` wywróci parser głośno.
"""
import ast
import struct


def parse_po(text):
    """Słownik msgid → msgstr; puste i niepewne (`fuzzy`) tłumaczenia wypadają."""
    catalog, entry, fuzzy, key = {}, {}, False, None

    def flush():
        nonlocal entry, fuzzy
        if entry.get("msgstr") and not fuzzy:
            catalog[entry["msgid"]] = entry["msgstr"]
        entry, fuzzy = {}, False

    for raw in [*text.splitlines(), ""]:
        line = raw.strip()
        if not line or line.startswith("#"):
            if "msgstr" in entry:
                flush()
            if line.startswith("#,") and "fuzzy" in line:
                fuzzy = True
            continue
        if line.startswith(("msgid ", "msgstr ")):
            key, _, line = line.partition(" ")
            if key == "msgid" and "msgstr" in entry:
                flush()
            entry[key] = ""
        entry[key] += ast.literal_eval(line)
    return catalog


def mo_bytes(catalog):
    """Format GNU .mo (jak Tools/i18n/msgfmt.py z CPythona): nagłówek, dwie tablice, napisy."""
    keys = sorted(catalog)
    ids = strs = b""
    offsets = []
    for key in keys:
        k, v = key.encode(), catalog[key].encode()
        offsets.append((len(ids), len(k), len(strs), len(v)))
        ids += k + b"\0"
        strs += v + b"\0"
    start = 7 * 4 + 16 * len(keys)
    ktable = b"".join(struct.pack("ii", n, start + o) for o, n, _, _ in offsets)
    vtable = b"".join(
        struct.pack("ii", n, start + len(ids) + o) for _, _, o, n in offsets
    )
    header = struct.pack("Iiiiiii", 0x950412DE, 0, len(keys), 7 * 4, 7 * 4 + 8 * len(keys), 0, 0)
    return header + ktable + vtable + ids + strs
```

- [ ] **Step 4: `server/library/management/commands/compile_po.py`**

```python
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from config.po import mo_bytes, parse_po


class Command(BaseCommand):
    help = "Compiles LOCALE_PATHS/*/LC_MESSAGES/*.po to .mo without GNU gettext."

    def handle(self, *args, **options):
        for root in settings.LOCALE_PATHS:
            for po in sorted(Path(root).glob("*/LC_MESSAGES/*.po")):
                catalog = parse_po(po.read_text(encoding="utf-8"))
                po.with_suffix(".mo").write_bytes(mo_bytes(catalog))
                self.stdout.write(f"{po.with_suffix('.mo')}: {len(catalog) - 1} tłumaczeń")
```

- [ ] **Step 5: `server/config/language.py`**

```python
from django.conf import settings
from django.utils import translation


class CookieLanguageMiddleware:
    """
    Język z ciasteczka przełącznika PL/EN (`set_language`), inaczej `LANGUAGE_CODE`.

    Celowo bez `Accept-Language` (w odróżnieniu od `LocaleMiddleware`): przeglądarka po angielsku
    nie ma dostać angielskich stron, zanim aplikacja jest przetłumaczona (PRODUCT.md) — język
    wybiera człowiek przełącznikiem, nie nagłówek.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        lang = request.COOKIES.get(settings.LANGUAGE_COOKIE_NAME)
        if lang not in dict(settings.LANGUAGES):
            lang = settings.LANGUAGE_CODE
        translation.activate(lang)
        request.LANGUAGE_CODE = lang
        response = self.get_response(request)
        response.headers.setdefault("Content-Language", lang)
        return response
```

- [ ] **Step 6: Ustawienia i URL.** W `settings.py`: w `MIDDLEWARE` zaraz po
  `'django.contrib.sessions.middleware.SessionMiddleware',` wstaw `'config.language.CookieLanguageMiddleware',`.
  Pod `LANGUAGE_CODE = "pl"`:

```python
# Przełącznik w adminie (panel A-lite, 2026-09-28). Źródło napisów po angielsku, katalog PL w
# `locale/` — kompiluje go `manage.py compile_po` (bez GNU gettext).
LANGUAGES = [("pl", "Polski"), ("en", "English")]
LOCALE_PATHS = [BASE_DIR / "locale"]
```

  W `urls.py` w `urlpatterns` przed `path("admin/", …)`: `path("i18n/", include("django.conf.urls.i18n")),`.

- [ ] **Step 7: Katalog PL z nagłówkiem** — `server/locale/pl/LC_MESSAGES/django.po`:

```
# Polskie napisy panelu admina tunnel.lab. Źródło (msgid) po angielsku w kodzie.
# Po edycji: cd server && .venv/bin/python manage.py compile_po
msgid ""
msgstr ""
"Content-Type: text/plain; charset=UTF-8\n"
"Language: pl\n"
"Plural-Forms: nplurals=4; plural=(n==1 ? 0 : (n%10>=2 && n%10<=4) && "
"(n%100<12 || n%100>14) ? 1 : n!=1 && (n%10>=0 && n%10<=1) || (n%10>=5 && "
"n%10<=9) || (n%100>=12 && n%100<=14) ? 2 : 3);\n"
```

  Potem `.venv/bin/python manage.py compile_po`.

- [ ] **Step 8:** `manage.py test config.tests.test_i18n` → PASS (7 testów).
- [ ] **Step 9:** `git add server/config server/library/management server/locale && git commit -m "Admin: przełącznik PL/EN z ciasteczka i kompilator .po bez gettext"`.

### Task 2: Nazwy modeli i pól po angielsku w kodzie, po polsku w katalogu

**Files:**
- Modify: `server/library/apps.py`, `server/library/models.py`, `server/locale/pl/LC_MESSAGES/django.po` (+ `.mo`)
- Create: migracja `server/library/migrations/0010_verbose_names.py` (makemigrations), `server/library/tests/test_names.py`

**Interfaces:**
- Produces: `library` app `verbose_name` = `_("Library")`; modele z `verbose_name(_plural)` jak niżej.

- [ ] **Step 1: Test** — `server/library/tests/test_names.py`:

```python
from django.test import SimpleTestCase
from django.utils import translation

from library.models import Clip, Formation, Pose, PoseKind


class NamesTest(SimpleTestCase):
    def test_polish_names(self):
        with translation.override("pl"):
            self.assertEqual(str(Pose._meta.verbose_name_plural), "Pozycje")
            self.assertEqual(str(Clip._meta.verbose_name_plural), "Tory")
            self.assertEqual(str(Formation._meta.verbose_name_plural), "Figury")
            self.assertEqual(str(PoseKind._meta.verbose_name_plural), "kategorie Pozycji")
            self.assertEqual(
                str(Pose._meta.get_field("locked").verbose_name), "zablokowana przed usunięciem"
            )

    def test_english_names(self):
        with translation.override("en"):
            self.assertEqual(str(Clip._meta.verbose_name_plural), "tracks")
            self.assertEqual(str(Pose._meta.get_field("published").verbose_name), "visible to everyone")
```

- [ ] **Step 2:** `manage.py test library.tests.test_names` → FAIL.
- [ ] **Step 3: Kod.** `library/apps.py`: `from django.utils.translation import gettext_lazy as _` i w klasie
  `verbose_name = _("Library")`. W `models.py` dodaj import `from django.utils.translation import gettext_lazy as _` i:
  - `Discipline`: `slug`/`name`/`order` z `verbose_name=_("slug")`, `_("name")`, `_("order")`; w `Meta` `verbose_name = _("discipline")`, `verbose_name_plural = _("disciplines")`.
  - `PoseKind`: `name` → `_("name")`, `orientation` → `_("orientation")`, `order` → `_("order")`; `Meta`: `_("pose kind")` / `_("pose kinds")` (zamiast polskich literałów).
  - `Record`: `slug` `_("slug")`, `data` `_("data")`, `author` `_("author")`, `published` `_("visible to everyone")`, `created` `_("created")`, `updated` `_("changed")`.
  - `Pose`: `name` `_("name")`, `category` `_("legacy category")`, `orientation` `_("orientation")`, `kind` `verbose_name=_("kind")` i `help_text=_("Also sets the legacy category and the orientation (physics). Empty = a pose from before v2.")`, `locked` `_("locked against deletion")`; dodaj `class Meta(Record.Meta): verbose_name = _("pose"); verbose_name_plural = _("poses")`.
  - `Clip`: `label` `_("name")`; `Meta(Record.Meta)`: `_("track")` / `_("tracks")`.
  - `Formation`: `label` `_("name")`, `group` `_("group")`, `code` `_("code")`, `count` `_("flyers")`, `disciplines` `_("disciplines")`; `Meta(Record.Meta)`: `_("figure")` / `_("figures")`.
  - `Sequence`: `label` `_("name")`, `count` `_("flyers")`, `disciplines` `_("disciplines")`; `Meta(Record.Meta)`: `_("sequence")` / `_("sequences")`.
- [ ] **Step 4: Katalog** — dopisz do `django.po`:

```
msgid "Library"
msgstr "Biblioteka"

msgid "discipline"
msgstr "dyscyplina"

msgid "disciplines"
msgstr "dyscypliny"

msgid "name"
msgstr "nazwa"

msgid "order"
msgstr "kolejność"

msgid "pose kind"
msgstr "kategoria Pozycji"

msgid "pose kinds"
msgstr "kategorie Pozycji"

msgid "orientation"
msgstr "orientacja"

msgid "data"
msgstr "dane"

msgid "author"
msgstr "autor"

msgid "visible to everyone"
msgstr "widoczne dla wszystkich"

msgid "created"
msgstr "utworzono"

msgid "changed"
msgstr "zmieniono"

msgid "legacy category"
msgstr "stara kategoria (lustro orientacji)"

msgid "kind"
msgstr "kategoria"

msgid ""
"Also sets the legacy category and the orientation (physics). Empty = a pose "
"from before v2."
msgstr "Ustawia też starą kategorię i orientację (fizyka). Pusta = Pozycja sprzed v2."

msgid "locked against deletion"
msgstr "zablokowana przed usunięciem"

msgid "pose"
msgstr "Pozycja"

msgid "poses"
msgstr "Pozycje"

msgid "track"
msgstr "Tor"

msgid "tracks"
msgstr "Tory"

msgid "figure"
msgstr "Figura"

msgid "figures"
msgstr "Figury"

msgid "sequence"
msgstr "Sekwencja"

msgid "sequences"
msgstr "Sekwencje"

msgid "group"
msgstr "grupa"

msgid "code"
msgstr "kod"

msgid "flyers"
msgstr "flyerzy"
```

- [ ] **Step 5:** `manage.py compile_po && manage.py makemigrations library --name verbose_names && manage.py migrate`.
- [ ] **Step 6:** `manage.py test library config` → PASS.
- [ ] **Step 7:** commit „Admin: nazwy modeli i pól po angielsku w kodzie, po polsku w katalogu”.

### Task 3: Zakładki Biblioteka / Uprawnienia

**Files:**
- Create: `server/config/admin_site.py`, `server/config/apps.py`, `server/config/tests/test_admin_tabs.py`,
  `server/templates/admin/app_list.html`
- Modify: `server/config/settings.py` (`INSTALLED_APPS`), `django.po` (+ `.mo`)

**Interfaces:**
- Produces: `TunnelAdminSite.get_app_list(request)` → lista „zakładek” `{name, app_label: "library"|"people", app_url, has_module_perms, models: [... + "count"]}`;
  kontekst każdej strony: `admin_tab` (`"library"|"people"`), `tab_apps` (lista z jedną zakładką);
  `config.admin_site.tab_of(app_label) -> str | None`.

- [ ] **Step 1: Test** — `server/config/tests/test_admin_tabs.py`:

```python
from django.contrib.auth.models import User
from django.test import TestCase


class AdminTabsTest(TestCase):
    def setUp(self):
        self.boss = User.objects.create_superuser("boss", "boss@example.com", "haslo")
        self.client.force_login(self.boss)

    def test_index_groups_apps_into_two_tabs(self):
        tabs = self.client.get("/admin/").context["app_list"]
        self.assertEqual([t["app_label"] for t in tabs], ["library", "people"])
        self.assertEqual(
            [m["object_name"] for m in tabs[0]["models"]],
            ["Pose", "PoseKind", "Clip", "Formation", "Sequence", "Discipline"],
        )
        self.assertEqual([m["object_name"] for m in tabs[1]["models"]][:2], ["User", "Group"])
        self.assertEqual(tabs[0]["models"][0]["count"], 0)

    def test_tab_follows_the_page(self):
        self.assertEqual(self.client.get("/admin/auth/user/").context["admin_tab"], "people")
        self.assertEqual(self.client.get("/admin/library/pose/").context["admin_tab"], "library")

    def test_single_app_page_still_works(self):
        self.assertEqual(self.client.get("/admin/auth/").status_code, 200)
```

- [ ] **Step 2:** `manage.py test config.tests.test_admin_tabs` → FAIL.
- [ ] **Step 3: `server/config/admin_site.py`**

```python
from django.contrib import admin
from django.urls import reverse
from django.utils.translation import gettext_lazy as _

# Zakładki panelu (A-lite, 2026-09-28): biblioteka z aplikacji i wszystko o kontach.
TABS = (
    ("library", _("Library"), ("library",)),
    ("people", _("Permissions"), ("auth", "account", "socialaccount", "sites")),
)
# Kolejność w zakładce: łańcuch budowania z aplikacji, potem słowniki; ludzie przed technicznymi.
ORDER = (
    "pose", "posekind", "clip", "formation", "sequence", "discipline",
    "user", "group", "emailaddress", "socialaccount", "socialapp", "socialtoken", "site",
)
# „Grupy” Django pokazujemy jako role (accounts/roles.py).
RENAME = {"group": _("Roles")}


def tab_of(app_label):
    return next((key for key, _name, labels in TABS if app_label in labels), None)


def _rank(model):
    name = model["object_name"].lower()
    return ORDER.index(name) if name in ORDER else len(ORDER)


class TunnelAdminSite(admin.AdminSite):
    site_header = "tunnel.lab"
    site_title = "tunnel.lab admin"
    index_title = _("Library and permissions")

    def get_app_list(self, request, app_label=None):
        # Strona jednej aplikacji (/admin/auth/) zostaje po staremu — zakładki ma lista całości.
        if app_label:
            return super().get_app_list(request, app_label)
        apps = self._build_app_dict(request)
        tabs = []
        for key, name, labels in TABS:
            models = sorted(
                (m for label in labels for m in apps.get(label, {}).get("models", [])), key=_rank
            )
            if not models:
                continue  # Redaktor biblioteki nie widzi zakładki Uprawnienia
            for m in models:
                m["name"] = RENAME.get(m["object_name"].lower(), m["name"])
                # ponytail: COUNT na model przy każdej stronie admina (kilkanaście szybkich
                # zapytań) dla liczników w szynie; cache, gdy tabele urosną.
                m["count"] = m["model"]._default_manager.count()
            tabs.append({
                "name": name,
                "app_label": key,
                "app_url": models[0]["admin_url"] or reverse("admin:index", current_app=self.name),
                "has_module_perms": True,
                "models": models,
            })
        return tabs

    def each_context(self, request):
        context = super().each_context(request)
        tab = self.tab_for(request)
        context["admin_tab"] = tab
        context["tab_apps"] = [a for a in context["available_apps"] if a["app_label"] == tab]
        return context

    def tab_for(self, request):
        """Zakładka z adresu: /admin/<app_label>/… → jej zakładka; strona główna → Biblioteka."""
        rest = request.path.removeprefix(reverse("admin:index", current_app=self.name))
        return tab_of(rest.split("/", 1)[0]) or "library"
```

- [ ] **Step 4: `server/config/apps.py`**

```python
from django.contrib.admin.apps import AdminConfig


class TunnelAdminConfig(AdminConfig):
    """Podmienia `admin.site` na panel z zakładkami; rejestracje (`@admin.register`) bez zmian."""

    default_site = "config.admin_site.TunnelAdminSite"
```

  W `INSTALLED_APPS` zamień `'django.contrib.admin',` na `'config.apps.TunnelAdminConfig',`.

- [ ] **Step 5: `server/templates/admin/app_list.html`** — kopia szablonu Django 5.2 z kolumną licznika:
  w `<thead>` po `Model name` dodaj `<th scope="col">{% translate 'Count' %}</th>`, a w wierszu po `</th>`
  modelu: `<td class="count">{{ model.count }}</td>`. Reszta identyczna jak
  `.venv/lib/python3.12/site-packages/django/contrib/admin/templates/admin/app_list.html`.
- [ ] **Step 6: Katalog:** `msgid "Permissions"`→`"Uprawnienia"`, `"Roles"`→`"Role"`,
  `"Library and permissions"`→`"Biblioteka i uprawnienia"`, `"Count"`→`"Liczba"`; `compile_po`.
- [ ] **Step 7:** `manage.py test config library` → PASS. Commit „Admin: zakładki Biblioteka i Uprawnienia”.

### Task 4: Rola Redaktor biblioteki

**Files:**
- Create: `server/accounts/roles.py`, `server/accounts/migrations/0001_library_editor.py`, `server/accounts/tests/test_roles.py`
- Modify: `django.po` (+ `.mo`)

**Interfaces:**
- Produces: `accounts.roles.LIBRARY_EDITOR = "library-editor"`, `ROLES` (pary `(klucz, etykieta)`),
  `role_of(user) -> "instructor"|"editor"|"admin"`, `set_role(user, role)` (rzuca `ValidationError` przy ostatnim adminie).

- [ ] **Step 1: Test** — `server/accounts/tests/test_roles.py`:

```python
from django.contrib.auth.models import Group, User
from django.core.exceptions import ValidationError
from django.test import TestCase

from accounts.roles import LIBRARY_EDITOR, role_of, set_role


class RolesTest(TestCase):
    def test_editor_group_has_every_library_permission(self):
        group = Group.objects.get(name=LIBRARY_EDITOR)
        # 6 modeli biblioteki × view/add/change/delete.
        self.assertEqual(group.permissions.filter(content_type__app_label="library").count(), 24)

    def test_role_round_trip(self):
        ala = User.objects.create_user("ala")
        self.assertEqual(role_of(ala), "instructor")
        set_role(ala, "editor")
        ala.refresh_from_db()
        self.assertEqual(role_of(ala), "editor")
        self.assertTrue(ala.is_staff)
        set_role(ala, "instructor")
        ala.refresh_from_db()
        self.assertFalse(ala.is_staff)
        self.assertFalse(ala.groups.exists())

    def test_last_admin_keeps_the_role(self):
        boss = User.objects.create_superuser("boss", "boss@example.com", "x")
        with self.assertRaises(ValidationError):
            set_role(boss, "editor")
        boss.refresh_from_db()
        self.assertTrue(boss.is_superuser)

    def test_editor_sees_only_library(self):
        ed = User.objects.create_user("ed", password="x")
        set_role(ed, "editor")
        self.client.force_login(ed)
        self.assertEqual(
            [t["app_label"] for t in self.client.get("/admin/").context["app_list"]], ["library"]
        )
        self.assertEqual(self.client.get("/admin/auth/user/").status_code, 403)
```

- [ ] **Step 2:** `manage.py test accounts.tests.test_roles` → FAIL.
- [ ] **Step 3: `server/accounts/roles.py`**

```python
from django.contrib.auth.models import Group, User
from django.core.exceptions import ValidationError
from django.utils.translation import gettext_lazy as _

# Nazwa grupy w bazie (dane, nie tłumaczone); na ekranie etykieta z `ROLES`.
LIBRARY_EDITOR = "library-editor"
ROLES = (("instructor", _("Instructor")), ("editor", _("Library editor")), ("admin", _("Admin")))


def role_of(user):
    """Instruktor: sama aplikacja. Redaktor: zakładka Biblioteka w adminie. Admin: wszystko."""
    if user.is_superuser:
        return "admin"
    # `.all()`, nie `.filter()` — lista użytkowników ma `prefetch_related("groups")`.
    if user.is_staff and any(g.name == LIBRARY_EDITOR for g in user.groups.all()):
        return "editor"
    return "instructor"


def set_role(user, role):
    """Rola → flagi i grupa. Ostatni admin nie traci roli: nikt nie zarządzałby wtedy kontami."""
    others = User.objects.filter(is_superuser=True).exclude(pk=user.pk)
    if user.is_superuser and role != "admin" and not others.exists():
        raise ValidationError(_("The last admin cannot lose the Admin role."))
    editors = Group.objects.get(name=LIBRARY_EDITOR)
    user.is_superuser = role == "admin"
    user.is_staff = role in ("admin", "editor")
    user.save(update_fields=["is_superuser", "is_staff"])
    if role == "editor":
        user.groups.add(editors)
    else:
        user.groups.remove(editors)
```

- [ ] **Step 4: Migracja** — `server/accounts/migrations/0001_library_editor.py`:

```python
from django.contrib.auth.management import create_permissions
from django.db import migrations


def add_editor(apps, schema_editor):
    # Uprawnienia powstają zwykle dopiero w post_migrate — na świeżej bazie zakładamy je tu.
    library = apps.get_app_config("library")
    library.models_module = True
    create_permissions(library, apps=apps, verbosity=0)
    Group = apps.get_model("auth", "Group")
    Permission = apps.get_model("auth", "Permission")
    group, _ = Group.objects.get_or_create(name="library-editor")
    group.permissions.set(Permission.objects.filter(content_type__app_label="library"))


class Migration(migrations.Migration):
    dependencies = [
        ("auth", "0012_alter_user_first_name_max_length"),
        ("contenttypes", "0002_remove_content_type_name"),
        ("library", "0010_verbose_names"),
    ]

    operations = [migrations.RunPython(add_editor, migrations.RunPython.noop)]
```

- [ ] **Step 5: Katalog:** `"Instructor"`→`"Instruktor"`, `"Library editor"`→`"Redaktor biblioteki"`,
  `"Admin"`→`"Admin"`, `"The last admin cannot lose the Admin role."`→`"Ostatni admin nie może stracić roli Admin."`; `compile_po`, `migrate`.
- [ ] **Step 6:** `manage.py test accounts config library` → PASS. Commit „Admin: rola Redaktor biblioteki”.

### Task 5: Motyw tunnel.lab

**Files:**
- Create: `server/templates/admin/base_site.html`, `server/templates/admin/language_switch.html`,
  `server/templates/admin/color_theme_toggle.html`, `server/templates/admin/nav_sidebar.html`,
  `server/static/tunnel/admin.css`
- Modify: `server/config/settings.py` (`STATICFILES_DIRS`), `server/config/tests/test_admin_tabs.py`, `django.po` (+ `.mo`)

**Interfaces:**
- Consumes: `available_apps`, `admin_tab`, `tab_apps` (Task 3), `set_language` (Task 1).

- [ ] **Step 1: Test** — dopisz do `AdminTabsTest`:

```python
    def test_header_has_tabs_and_language_switch(self):
        res = self.client.get("/admin/library/pose/")
        self.assertContains(res, 'class="tabs__tab tabs__tab--on"')
        self.assertContains(res, 'action="/i18n/setlang/"')
        self.assertContains(res, "tunnel/admin.css")
        self.assertNotContains(res, "dark_mode.css")
```

- [ ] **Step 2:** test → FAIL.
- [ ] **Step 3: `settings.py`** pod `STATIC_URL`: `STATICFILES_DIRS = [BASE_DIR / "static"]  # motyw admina (static/tunnel)`.
- [ ] **Step 4: `templates/admin/base_site.html`**

```django
{% extends "admin/base.html" %}
{% load i18n static %}

{% block title %}{% if subtitle %}{{ subtitle }} | {% endif %}{{ title }} | tunnel.lab{% endblock %}

{# Jeden ciemny świat jak aplikacja — bez dark_mode.css i przełącznika motywu Django. #}
{% block dark-mode-vars %}{% endblock %}

{% block extrastyle %}{{ block.super }}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Syne:wght@600;700&family=DM+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="{% static 'tunnel/admin.css' %}">
{% endblock %}

{% block branding %}
<div id="site-name"><a href="{% url 'admin:index' %}">tunnel.lab <small>admin</small></a></div>
{% if available_apps %}
  <nav class="tabs" aria-label="{% translate 'Sections' %}">
    {% for app in available_apps %}
      <a href="{{ app.app_url }}" class="tabs__tab{% if app.app_label == admin_tab %} tabs__tab--on{% endif %}"{% if app.app_label == admin_tab %} aria-current="true"{% endif %}>{{ app.name }}</a>
    {% endfor %}
  </nav>
{% endif %}
{% include "admin/language_switch.html" %}
{% endblock %}

{% block nav-global %}{% endblock %}
```

- [ ] **Step 5: `templates/admin/language_switch.html`**

```django
{% load i18n %}{% get_current_language as LANG %}
<form class="langswitch" action="{% url 'set_language' %}" method="post" role="group" aria-label="{% translate 'Language' %}">
  {% csrf_token %}
  <input type="hidden" name="next" value="{{ request.get_full_path }}">
  <button type="submit" name="language" value="pl" lang="pl" title="Polski" aria-pressed="{% if LANG == 'pl' %}true{% else %}false{% endif %}">PL</button>
  <button type="submit" name="language" value="en" lang="en" title="English" aria-pressed="{% if LANG == 'en' %}true{% else %}false{% endif %}">EN</button>
</form>
```

- [ ] **Step 6: `templates/admin/color_theme_toggle.html`** — jedna linia: `{# Motyw jest jeden (ciemny, jak aplikacja) — przełącznik Django znika. #}`.
- [ ] **Step 7: `templates/admin/nav_sidebar.html`**

```django
{% load i18n %}
<button class="sticky toggle-nav-sidebar" id="toggle-nav-sidebar" aria-label="{% translate 'Toggle navigation' %}"></button>
<nav class="sticky" id="nav-sidebar" aria-label="{% translate 'Sidebar' %}">
  {# `#nav-filter` musi zostać: nav_sidebar.js Django szuka go bez sprawdzenia. #}
  <input type="search" id="nav-filter" placeholder="{% translate 'Start typing to filter…' %}" aria-label="{% translate 'Filter navigation items' %}">
  {# Tylko modele bieżącej zakładki (TunnelAdminSite.each_context); druga jest w nagłówku. #}
  {% include 'admin/app_list.html' with app_list=tab_apps show_changelinks=False %}
</nav>
```

- [ ] **Step 8: `static/tunnel/admin.css`**

```css
/*
 * Motyw admina tunnel.lab (A-lite, 2026-09-28): zmienne Django z base.css w barwach aplikacji
 * (src/styles/tokens.css). Jeden ciemny świat — dark_mode.css nie jest ładowany.
 */
:root {
  color-scheme: dark;
  --tl-deep: #0a0908;
  --tl-mid: #191310;
  --tl-raise: #221a16;
  --tl-line: #3a302a;
  --tl-line-soft: #2a221d;
  --tl-air: #ef3b24;
  --tl-air-hover: #d62e1a;
  --tl-suit: #f3ece3;
  --tl-suit-2: #cfc6bc;
  --tl-muted: #9c9490;
  --tl-ok: #7fc48a;
  --tl-display: 'Syne', 'Arial Black', system-ui, sans-serif;

  --primary: var(--tl-air);
  --secondary: var(--tl-mid);
  --accent: var(--tl-air);
  --primary-fg: var(--tl-suit);
  --body-fg: var(--tl-suit);
  --body-bg: var(--tl-deep);
  --body-quiet-color: var(--tl-muted);
  --body-medium-color: var(--tl-suit-2);
  --body-loud-color: var(--tl-suit);
  --header-color: var(--tl-suit);
  --header-branding-color: var(--tl-suit);
  --header-bg: var(--tl-mid);
  --header-link-color: var(--tl-suit-2);
  --breadcrumbs-fg: var(--tl-muted);
  --breadcrumbs-link-fg: var(--tl-suit-2);
  --breadcrumbs-bg: var(--tl-deep);
  --link-fg: var(--tl-suit);
  --link-hover-color: #ff8a78;
  --link-selected-fg: var(--tl-suit);
  --hairline-color: var(--tl-line-soft);
  --border-color: var(--tl-line);
  --error-fg: #ff8a78;
  --message-success-bg: #18241a;
  --message-warning-bg: #2a2410;
  --message-error-bg: #2c1410;
  --darkened-bg: var(--tl-mid);
  --selected-bg: var(--tl-raise);
  --selected-row: var(--tl-raise);
  --button-fg: var(--tl-deep);
  --button-bg: var(--tl-suit-2);
  --button-hover-bg: var(--tl-suit);
  --default-button-bg: var(--tl-air);
  --default-button-hover-bg: var(--tl-air-hover);
  --close-button-bg: var(--tl-line);
  --close-button-hover-bg: var(--tl-muted);
  --delete-button-bg: #8f2616;
  --delete-button-hover-bg: var(--tl-air-hover);
  --object-tools-fg: var(--tl-deep);
  --object-tools-bg: var(--tl-suit-2);
  --object-tools-hover-bg: var(--tl-suit);
  --font-family-primary: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
  --font-family-monospace: 'IBM Plex Mono', ui-monospace, Menlo, monospace;
}

:focus-visible { outline: 2px solid var(--tl-air); outline-offset: 2px; }

/* Nagłówek: marka, zakładki, język, użytkownik. */
#header { min-height: 52px; padding: 0 20px; gap: 20px; border-bottom: 1px solid var(--tl-line-soft); }
#branding { display: flex; align-items: stretch; gap: 22px; align-self: stretch; flex: 1; }
#site-name { display: flex; align-items: center; margin: 0; }
#site-name a { font: 700 17px/1 var(--tl-display); color: var(--tl-suit); }
#site-name small { font: 500 10px/1 var(--font-family-monospace); letter-spacing: .16em; text-transform: uppercase; color: var(--tl-air); margin-left: 4px; }
.tabs { display: flex; gap: 2px; }
.tabs__tab { display: flex; align-items: center; padding: 0 14px; font-size: 14px; border-bottom: 2px solid transparent; }
#header .tabs__tab:link, #header .tabs__tab:visited { color: var(--tl-muted); }
#header .tabs__tab:hover { color: var(--tl-suit); text-decoration: none; }
#header .tabs__tab--on:link, #header .tabs__tab--on:visited { color: var(--tl-suit); border-bottom-color: var(--tl-air); }
.langswitch { display: inline-flex; align-self: center; margin-left: auto; border: 1px solid var(--tl-line); border-radius: 999px; padding: 2px; }
.langswitch button { border: 0; background: none; color: var(--tl-muted); padding: 4px 9px; border-radius: 999px; font: 500 10px/1 var(--font-family-monospace); cursor: pointer; }
.langswitch button[aria-pressed="true"] { background: var(--tl-suit); color: var(--tl-deep); }
#user-tools { font-size: 12px; text-transform: none; letter-spacing: 0; }

/* Okruszki i tytuły. */
div.breadcrumbs { border-bottom: 1px solid var(--tl-line-soft); padding: 10px 20px; }
#content h1 { font: 700 26px/1.15 var(--tl-display); }
.module h2, .module caption, .inline-group h2 { background: none; color: var(--tl-muted); font: 500 11px/1.2 var(--font-family-monospace); letter-spacing: .14em; text-transform: uppercase; padding: 12px 10px 8px; }
.module h2 a, .module caption a.section:link, .module caption a.section:visited { color: var(--tl-muted); }
.module td.count { font: 11px/1 var(--font-family-monospace); color: var(--tl-muted); text-align: right; font-variant-numeric: tabular-nums; }

/* Szyna: modele bieżącej zakładki z licznikami. */
#nav-sidebar { background: var(--tl-mid); border-right: 1px solid var(--tl-line-soft); }
#nav-sidebar .module caption { display: none; }
#nav-sidebar .module th, #nav-sidebar .module td { border: 0; }
#nav-sidebar .current-model { background: var(--tl-raise); }
#nav-sidebar .current-model th a { font-weight: 600; }
#nav-filter { background: var(--tl-deep); border: 1px solid var(--tl-line); color: var(--tl-suit); }
.toggle-nav-sidebar { background: var(--tl-mid); border-color: var(--tl-line-soft); color: var(--tl-muted); }

/* Pola i tabele. */
input[type=text], input[type=password], input[type=email], input[type=url], input[type=number],
input[type=search], textarea, select, .vTextField { background: var(--tl-deep); color: var(--tl-suit); border: 1px solid var(--tl-line); border-radius: 8px; }
#result_list thead th { background: var(--tl-deep); color: var(--tl-muted); font: 500 10px/1 var(--font-family-monospace); letter-spacing: .12em; text-transform: uppercase; border-bottom: 1px solid var(--tl-line-soft); }
#result_list thead th a { color: var(--tl-muted); }
#result_list td, #result_list th { border-bottom: 1px solid var(--tl-line-soft); vertical-align: middle; }
.slug { display: block; font: 11px/1.3 var(--font-family-monospace); color: var(--tl-muted); }
.button, input[type=submit], input[type=button], .submit-row input, a.button { border-radius: 8px; }

/* Filtry nad listą jako rzędy chipów (jak w aplikacji) — prawa kolumna należy do karty. */
#changelist { flex-direction: column; align-items: stretch; }
#changelist-filter { order: -1; flex: none; display: flex; flex-direction: column; gap: 6px; background: none; border: 0; margin: 0 0 12px; padding: 0; }
#changelist-filter h2 { display: none; }
#changelist-filter details { display: flex; align-items: baseline; gap: 8px; border: 0; margin: 0; padding: 0; }
#changelist-filter details > summary { list-style: none; min-width: 120px; margin: 0; padding: 0; color: var(--tl-muted); font: 500 10px/1.8 var(--font-family-monospace); letter-spacing: .12em; text-transform: uppercase; }
#changelist-filter details > summary::-webkit-details-marker { display: none; }
#changelist-filter ul { display: flex; flex-wrap: wrap; gap: 4px; margin: 0; padding: 0; border: 0; }
#changelist-filter li { list-style: none; margin: 0; padding: 0; }
#changelist-filter li a { display: inline-block; padding: 4px 9px; border-radius: 999px; border: 1px solid rgb(243 236 227 / .16); color: rgb(243 236 227 / .8); font: 500 11px/1 var(--font-family-monospace); }
#changelist-filter li.selected a { background: rgb(243 236 227 / .14); border-color: rgb(243 236 227 / .34); color: var(--tl-suit); }
#changelist-filter-extra-actions { order: 99; font-size: 12px; }
```

- [ ] **Step 9: Katalog:** `"Sections"`→`"Sekcje"`, `"Language"`→`"Język"`; `compile_po`.
- [ ] **Step 10:** `manage.py test config` → PASS; zrzut `/admin/` i `/admin/library/pose/` (PL i EN) — jedna runda poprawek CSS.
- [ ] **Step 11:** commit „Admin: motyw tunnel.lab (nagłówek z zakładkami, PL/EN, szyna, filtry jako chipy)”.

### Task 6: Lista Pozycji i karta obok

**Files:**
- Modify: `server/library/admin.py`, `server/static/tunnel/admin.css`, `django.po` (+ `.mo`)
- Create: `server/templates/admin/card_change_list.html`, `server/templates/admin/library/pose/change_list.html`,
  `server/templates/admin/library/pose/card.html`, `server/static/tunnel/card.js`, `server/library/tests/test_admin_card.py`

**Interfaces:**
- Produces: URL `admin:library_pose_card` (`/admin/library/pose/<pk>/card/`, GET fragment, POST szybka edycja
  `kind`/`locked`/`published`); szablon `admin/card_change_list.html` (blok treści z `<aside id="card">`), `card.js`
  (karta z `href` linku w wierszu: `…/change/` → `…/card/`).

- [ ] **Step 1: Test** — `server/library/tests/test_admin_card.py`:

```python
from django.contrib.auth.models import Permission, User
from django.test import TestCase

from library.models import Pose
from library.tests.test_validate import POSE_DATA


class PoseCardTest(TestCase):
    def setUp(self):
        self.boss = User.objects.create_superuser("boss", "boss@example.com", "x")
        self.pose = Pose.objects.create(
            slug="ala-ma", name="Ala ma", category="sit", data=POSE_DATA, author=self.boss
        )
        self.url = f"/admin/library/pose/{self.pose.pk}/card/"

    def test_card_shows_the_pose(self):
        self.client.force_login(self.boss)
        self.assertContains(self.client.get(self.url), "Ala ma")

    def test_post_saves_quick_fields(self):
        self.client.force_login(self.boss)
        res = self.client.post(self.url, {"locked": "on"})
        self.assertEqual(res.status_code, 200)
        self.pose.refresh_from_db()
        self.assertTrue(self.pose.locked)
        self.assertFalse(self.pose.published)

    def test_view_only_staff_cannot_post(self):
        viewer = User.objects.create_user("view", password="x", is_staff=True)
        viewer.user_permissions.add(Permission.objects.get(codename="view_pose"))
        self.client.force_login(viewer)
        self.assertEqual(self.client.get(self.url).status_code, 200)
        self.assertEqual(self.client.post(self.url, {"locked": "on"}).status_code, 403)
        self.pose.refresh_from_db()
        self.assertFalse(self.pose.locked)

    def test_missing_pose_is_404(self):
        self.client.force_login(self.boss)
        self.assertEqual(self.client.get("/admin/library/pose/999999/card/").status_code, 404)

    def test_lock_action(self):
        self.client.force_login(self.boss)
        self.client.post(
            "/admin/library/pose/", {"action": "lock", "_selected_action": [self.pose.pk]}
        )
        self.pose.refresh_from_db()
        self.assertTrue(self.pose.locked)

    def test_changelist_has_card_pane_and_one_kind_column(self):
        self.client.force_login(self.boss)
        res = self.client.get("/admin/library/pose/")
        self.assertContains(res, 'id="card"')
        self.assertContains(res, 'class="slug"')
        self.assertNotContains(res, "column-orientation")
```

- [ ] **Step 2:** `manage.py test library.tests.test_admin_card` → FAIL.
- [ ] **Step 3: `library/admin.py`** — nowe importy i `PoseAdmin` (reszta rejestracji bez zmian):

```python
from django import forms
from django.contrib import admin
from django.contrib.admin.utils import construct_change_message, unquote
from django.core.exceptions import PermissionDenied
from django.http import Http404
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils.html import format_html
from django.utils.translation import gettext
from django.utils.translation import gettext_lazy as _

from .models import Clip, Discipline, Formation, Pose, PoseKind, Sequence
from .views import _uses_pose

LOCK = (
    '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">'
    '<rect x="2.5" y="5.5" width="7" height="5" rx="1" fill="none" stroke="currentColor"/>'
    '<path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" fill="none" stroke="currentColor"/></svg>'
)


class PoseCardForm(forms.ModelForm):
    """Szybka edycja w karcie obok listy; pełny formularz (dane JSON) zostaje pod „Edytuj wszystko”."""

    class Meta:
        model = Pose
        fields = ("kind", "locked", "published")


@admin.register(Pose)
class PoseAdmin(admin.ModelAdmin):
    list_display = ("pose", "kind_label", "author", "published", "deletion", "updated")
    list_select_related = ("author", "kind")
    list_filter = ("kind", "locked", "published", "author")
    readonly_fields = ("orientation", "category")
    search_fields = ("slug", "name")
    actions = ("lock", "unlock")

    @admin.display(description=_("pose"), ordering="name")
    def pose(self, obj):
        return format_html('{}<span class="slug">{}</span>', obj.name, obj.slug)

    # Jedna kolumna zamiast trzech (kind, category, orientation): kategoria z panelu, a bez niej
    # orientacja w tym samym zapisie co nazwy kategorii (head-down → Head down).
    @admin.display(description=_("kind"), ordering="orientation")
    def kind_label(self, obj):
        return obj.kind.name if obj.kind else obj.orientation.replace("-", " ").capitalize()

    @admin.display(description=_("deletion"), ordering="locked")
    def deletion(self, obj):
        if obj.locked:
            return format_html('<span class="lock">{}{}</span>', LOCK, gettext("locked"))
        return gettext("allowed")

    @admin.action(description=_("Lock against deletion"), permissions=["change"])
    def lock(self, request, queryset):
        self.message_user(request, gettext("Locked: %(n)d") % {"n": queryset.update(locked=True)})

    @admin.action(description=_("Unlock"), permissions=["change"])
    def unlock(self, request, queryset):
        count = queryset.update(locked=False)
        self.message_user(request, gettext("Unlocked: %(n)d") % {"n": count})

    def get_urls(self):
        # Przed `super()`: jego `<path:object_id>/` łapie wszystko pod rekordem.
        card = path(
            "<path:object_id>/card/",
            self.admin_site.admin_view(self.card_view),
            name="library_pose_card",
        )
        return [card, *super().get_urls()]

    def card_view(self, request, object_id):
        pose = self.get_object(request, unquote(object_id))
        if pose is None:
            raise Http404
        if not self.has_view_permission(request, pose):
            raise PermissionDenied
        can_change = self.has_change_permission(request, pose)
        form, saved = PoseCardForm(instance=pose), False
        if request.method == "POST":
            if not can_change:
                raise PermissionDenied
            form = PoseCardForm(request.POST, instance=pose)
            if form.is_valid():
                form.save()
                self.log_change(request, pose, construct_change_message(form, None, False))
                saved = True
        # ponytail: przegląd torów w Pythonie, jak w PoseViewSet.destroy.
        tracks = sum(_uses_pose(c.data, pose.slug) for c in Clip.objects.only("data"))
        return TemplateResponse(request, "admin/library/pose/card.html", {
            "pose": pose,
            "form": form,
            "saved": saved,
            "tracks": tracks,
            "can_change": can_change,
            "change_url": reverse("admin:library_pose_change", args=[pose.pk]),
        })
```

- [ ] **Step 4: `templates/admin/card_change_list.html`**

```django
{% extends "admin/change_list.html" %}
{% load i18n static %}
{# Lista z kartą obok (A-lite): rozszerzają go listy Pozycji i Użytkowników. #}
{% block extrahead %}{{ block.super }}<script src="{% static 'tunnel/card.js' %}" defer></script>{% endblock %}
{% block content %}
<div class="cardlayout">
  <div class="cardlayout__list">{{ block.super }}</div>
  <aside class="cardlayout__card" id="card" aria-live="polite" aria-label="{% translate 'Card' %}" data-error="{% translate 'Not saved — reload the page and try again.' %}">
    <p class="cardlayout__empty">{% translate 'Pick a row to see its card.' %}</p>
  </aside>
</div>
{% endblock %}
```

  `templates/admin/library/pose/change_list.html`: `{% extends "admin/card_change_list.html" %}`.

- [ ] **Step 5: `templates/admin/library/pose/card.html`**

```django
{% load i18n %}
<div class="card">
  <p class="card__eyebrow">{% translate "pose" %}</p>
  <h2 class="card__title">{{ pose.name }}</h2>
  <p class="slug">{{ pose.slug }}</p>
  <p class="card__meta">
    <span class="chip">{% blocktranslate with name=pose.author %}author: {{ name }}{% endblocktranslate %}</span>
    <span class="chip">{% blocktranslate with n=tracks %}in tracks: {{ n }}{% endblocktranslate %}</span>
  </p>
  <form method="post" action="{% url 'admin:library_pose_card' pose.pk %}" data-card-form>
    {% csrf_token %}
    {{ form.non_field_errors }}
    <label class="card__field">{{ form.kind.label }} {{ form.kind }}</label>
    <label class="card__check">{{ form.locked }} {{ form.locked.label }}</label>
    <label class="card__check">{{ form.published }} {{ form.published.label }}</label>
    {% if pose.locked %}<p class="card__note">{% translate "Nobody can delete it from the app, including you. Unlock it here to allow deletion." %}</p>{% endif %}
    <div class="card__foot">
      {% if saved %}<span class="card__saved" role="status">{% translate "Saved." %}</span>{% endif %}
      <a class="button" href="{{ change_url }}">{% translate "Edit everything" %}</a>
      {% if can_change %}<button type="submit" class="default">{% translate "Save" %}</button>{% endif %}
    </div>
  </form>
</div>
```

- [ ] **Step 6: `static/tunnel/card.js`**

```js
// Karta obok listy (admin A-lite): klik w wiersz ładuje kartę rekordu, zapis karty odświeża
// wiersze. Bez JS lista działa jak zwykła lista Django (link w wierszu → formularz).
(() => {
  const pane = document.getElementById('card');
  const table = document.getElementById('result_list');
  if (!pane || !table) return;
  let current = null;

  const cardUrl = (row) => row.querySelector('a[href*="/change/"]')?.getAttribute('href').replace(/change\/(\?.*)?$/, 'card/');
  const mark = () => table.querySelectorAll('tbody tr').forEach((r) => r.classList.toggle('card-on', cardUrl(r) === current));

  async function show(row) {
    const url = cardUrl(row);
    if (!url) return;
    current = url;
    mark();
    const res = await fetch(url, { credentials: 'same-origin' });
    if (url !== current) return; // szybszy klik w inny wiersz wygrywa
    pane.innerHTML = res.ok ? await res.text() : `<p class="cardlayout__empty">${pane.dataset.error}</p>`;
  }

  table.addEventListener('click', (e) => {
    if (e.target.closest('input, label, .action-checkbox')) return;
    const row = e.target.closest('tbody tr');
    if (!row) return;
    // Ctrl/⌘/środkowy klik w link otwiera formularz w nowej karcie, jak zawsze.
    if (e.target.closest('a') && (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0)) return;
    e.preventDefault();
    show(row);
  });

  pane.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-card-form]');
    if (!form) return;
    e.preventDefault();
    const res = await fetch(form.action, { method: 'POST', body: new FormData(form), credentials: 'same-origin' });
    if (!res.ok) {
      pane.insertAdjacentHTML('beforeend', `<p class="card__error" role="alert">${pane.dataset.error}</p>`);
      return;
    }
    pane.innerHTML = await res.text();
    // Wiersz listy pokazuje stare wartości — świeże tbody z tej samej strony listy.
    const html = await (await fetch(location.href, { credentials: 'same-origin' })).text();
    const fresh = new DOMParser().parseFromString(html, 'text/html').querySelector('#result_list tbody');
    if (fresh) table.tBodies[0].replaceWith(fresh);
    mark();
  });
})();
```

- [ ] **Step 7: CSS** — dopisz do `static/tunnel/admin.css`:

```css
/* Lista z kartą obok (A-lite). */
.cardlayout { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 20px; align-items: start; }
.cardlayout__card { position: sticky; top: 16px; background: var(--tl-mid); border: 1px solid var(--tl-line-soft); border-radius: 12px; padding: 18px; min-height: 220px; }
.cardlayout__empty { color: var(--tl-muted); font-size: 13px; }
#result_list tbody tr { cursor: pointer; }
#result_list tbody tr.card-on td, #result_list tbody tr.card-on th { background: var(--tl-raise); }
#result_list tbody tr.card-on td:first-child { box-shadow: inset 2px 0 0 var(--tl-air); }
.card { display: flex; flex-direction: column; gap: 12px; }
.card__eyebrow { margin: 0; font: 500 10px/1 var(--font-family-monospace); letter-spacing: .14em; text-transform: uppercase; color: var(--tl-muted); }
.card__title { margin: 0; font: 700 22px/1.1 var(--tl-display); color: var(--tl-suit); background: none; padding: 0; text-transform: none; letter-spacing: 0; }
.card__meta { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; }
.chip { display: inline-flex; align-items: center; gap: 5px; font: 500 11px/1 var(--font-family-monospace); padding: 4px 8px; border-radius: 999px; border: 1px solid rgb(243 236 227 / .16); color: rgb(243 236 227 / .8); }
.card form { display: flex; flex-direction: column; gap: 12px; }
.card__field { display: grid; gap: 6px; font: 500 10px/1 var(--font-family-monospace); letter-spacing: .12em; text-transform: uppercase; color: var(--tl-muted); }
.card__field select { font: 13px var(--font-family-primary); text-transform: none; letter-spacing: 0; padding: 7px 8px; }
.card__check { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--tl-suit); }
.card__check input { accent-color: var(--tl-air); width: 16px; height: 16px; }
.card__note { margin: 0; font-size: 12px; color: var(--tl-suit-2); border: 1px dashed var(--tl-line); border-radius: 8px; padding: 8px 10px; }
.card__foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; border-top: 1px solid var(--tl-line-soft); padding-top: 12px; }
.card__saved { margin-right: auto; color: var(--tl-ok); font-size: 12px; }
.card__error { color: #ff8a78; font-size: 12px; }
.lock { display: inline-flex; align-items: center; gap: 5px; font: 500 11px/1 var(--font-family-monospace); color: var(--tl-suit-2); }
@media (max-width: 1024px) { .cardlayout { grid-template-columns: 1fr; } .cardlayout__card { position: static; } }
```

- [ ] **Step 8: Katalog:** `"deletion"`→`"usuwanie"`, `"locked"`→`"zablokowana"`, `"allowed"`→`"można"`,
  `"Lock against deletion"`→`"Zablokuj przed usunięciem"`, `"Unlock"`→`"Odblokuj"`,
  `"Locked: %(n)d"`→`"Zablokowano: %(n)d"`, `"Unlocked: %(n)d"`→`"Odblokowano: %(n)d"`, `"Card"`→`"Karta"`,
  `"Not saved — reload the page and try again."`→`"Nie zapisano — odśwież stronę i spróbuj jeszcze raz."`,
  `"Pick a row to see its card."`→`"Kliknij wiersz, żeby zobaczyć kartę."`, `"author: %(name)s"`→`"autor: %(name)s"`,
  `"in tracks: %(n)s"`→`"w Torach: %(n)s"`,
  `"Nobody can delete it from the app, including you. Unlock it here to allow deletion."`→`"Nikt nie usunie jej z aplikacji, także Ty. Odblokuj tutaj, żeby to umożliwić."`,
  `"Saved."`→`"Zapisano."`, `"Edit everything"`→`"Edytuj wszystko"`, `"Save"`→`"Zapisz"`; `compile_po`.
- [ ] **Step 9:** `manage.py test library config` → PASS; zrzut listy Pozycji z otwartą kartą (PL i EN).
- [ ] **Step 10:** commit „Admin: lista Pozycji z kartą obok, akcje Zablokuj/Odblokuj”.

### Task 7: Użytkownicy z kartą i rolą

**Files:**
- Create: `server/accounts/admin.py`, `server/templates/admin/auth/user/change_list.html`,
  `server/templates/admin/auth/user/card.html`, `server/accounts/tests/test_user_card.py`
- Modify: `server/static/tunnel/admin.css`, `django.po` (+ `.mo`)

**Interfaces:**
- Consumes: `accounts.roles.ROLES`, `role_of`, `set_role` (Task 4), `admin/card_change_list.html`, `card.js` (Task 6).
- Produces: URL `admin:auth_user_card` (`/admin/auth/user/<pk>/card/`).

- [ ] **Step 1: Test** — `server/accounts/tests/test_user_card.py`:

```python
from django.contrib.auth.models import User
from django.test import TestCase

from accounts.roles import role_of, set_role


class UserCardTest(TestCase):
    def setUp(self):
        self.boss = User.objects.create_superuser("boss", "boss@example.com", "x")
        self.ala = User.objects.create_user("ala", password="x")
        self.client.force_login(self.boss)

    def test_list_shows_roles(self):
        res = self.client.get("/admin/auth/user/")
        self.assertContains(res, "Instruktor")
        self.assertContains(res, 'id="card"')

    def test_card_changes_role(self):
        res = self.client.post(f"/admin/auth/user/{self.ala.pk}/card/", {"role": "editor", "is_active": "on"})
        self.assertEqual(res.status_code, 200)
        self.ala.refresh_from_db()
        self.assertEqual(role_of(self.ala), "editor")

    def test_last_admin_cannot_demote_self(self):
        res = self.client.post(f"/admin/auth/user/{self.boss.pk}/card/", {"role": "instructor", "is_active": "on"})
        self.assertContains(res, "Ostatni admin nie może stracić roli Admin.")
        self.boss.refresh_from_db()
        self.assertTrue(self.boss.is_superuser)

    def test_editor_cannot_open_user_card(self):
        ed = User.objects.create_user("ed", password="x")
        set_role(ed, "editor")
        self.client.force_login(ed)
        self.assertEqual(self.client.get(f"/admin/auth/user/{self.ala.pk}/card/").status_code, 403)
```

- [ ] **Step 2:** `manage.py test accounts.tests.test_user_card` → FAIL.
- [ ] **Step 3: `accounts/admin.py`**

```python
from django import forms
from django.contrib import admin
from django.contrib.admin.utils import unquote
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.models import User
from django.core.exceptions import PermissionDenied, ValidationError
from django.http import Http404
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils.translation import gettext
from django.utils.translation import gettext_lazy as _

from .roles import ROLES, role_of, set_role


class RoleForm(forms.Form):
    role = forms.ChoiceField(label=_("role"), choices=ROLES)
    is_active = forms.BooleanField(label=_("can sign in"), required=False)


admin.site.unregister(User)


@admin.register(User)
class TunnelUserAdmin(UserAdmin):
    """Lista ludzi z rolą i sposobem logowania; karta obok zmienia rolę (accounts/roles.py)."""

    list_display = ("username", "role", "sign_in", "last_login")
    list_filter = ("is_superuser", "is_staff", "is_active", "groups")

    def get_queryset(self, request):
        return super().get_queryset(request).prefetch_related("groups", "socialaccount_set")

    @admin.display(description=_("role"))
    def role(self, user):
        return dict(ROLES)[role_of(user)]

    @admin.display(description=_("sign-in"))
    def sign_in(self, user):
        return "Google" if user.socialaccount_set.all() else gettext("password")

    def get_urls(self):
        card = path(
            "<path:object_id>/card/",
            self.admin_site.admin_view(self.card_view),
            name="auth_user_card",
        )
        return [card, *super().get_urls()]

    def card_view(self, request, object_id):
        user = self.get_object(request, unquote(object_id))
        if user is None:
            raise Http404
        if not self.has_view_permission(request, user):
            raise PermissionDenied
        can_change = self.has_change_permission(request, user)
        initial = {"role": role_of(user), "is_active": user.is_active}
        form, saved = RoleForm(initial=initial), False
        if request.method == "POST":
            if not can_change:
                raise PermissionDenied
            form = RoleForm(request.POST, initial=initial)
            if form.is_valid():
                try:
                    set_role(user, form.cleaned_data["role"])
                except ValidationError as exc:
                    form.add_error(None, exc)
                else:
                    user.is_active = form.cleaned_data["is_active"]
                    user.save(update_fields=["is_active"])
                    self.log_change(request, user, [{"changed": {"fields": ["role"]}}])
                    saved = True
        return TemplateResponse(request, "admin/auth/user/card.html", {
            "person": user,
            "form": form,
            "saved": saved,
            "can_change": can_change,
            "google": user.socialaccount_set.exists(),
            "change_url": reverse("admin:auth_user_change", args=[user.pk]),
        })
```

- [ ] **Step 4: Szablony.** `templates/admin/auth/user/change_list.html`: `{% extends "admin/card_change_list.html" %}`.
  `templates/admin/auth/user/card.html`:

```django
{% load i18n %}
<div class="card">
  <p class="card__eyebrow">{% translate "person" %}</p>
  <h2 class="card__title">{{ person.username }}</h2>
  <p class="slug">{{ person.email|default:"—" }}</p>
  <p class="card__meta">
    <span class="chip">{% if google %}{% translate "Google sign-in linked" %}{% else %}{% translate "password only" %}{% endif %}</span>
    <span class="chip">{% blocktranslate with when=person.last_login|date:"d.m.Y H:i"|default:"—" %}last seen: {{ when }}{% endblocktranslate %}</span>
  </p>
  <form method="post" action="{% url 'admin:auth_user_card' person.pk %}" data-card-form>
    {% csrf_token %}
    {{ form.non_field_errors }}
    <label class="card__field">{{ form.role.label }} {{ form.role }}</label>
    <label class="card__check">{{ form.is_active }} {{ form.is_active.label }}</label>
    <div class="card__foot">
      {% if saved %}<span class="card__saved" role="status">{% translate "Saved." %}</span>{% endif %}
      <a class="button" href="{{ change_url }}">{% translate "Edit everything" %}</a>
      {% if can_change %}<button type="submit" class="default">{% translate "Save" %}</button>{% endif %}
    </div>
  </form>
</div>
```

  CSS do `admin.css`: `.card .errornote, .card ul.errorlist { margin: 0; color: #ff8a78; background: none; border: 0; padding: 0; font-size: 12px; }`.

- [ ] **Step 5: Katalog:** `"role"`→`"rola"`, `"can sign in"`→`"może się logować"`, `"sign-in"`→`"logowanie"`,
  `"password"`→`"hasło"`, `"person"`→`"Osoba"`, `"Google sign-in linked"`→`"połączone logowanie Google"`,
  `"password only"`→`"tylko hasło"`, `"last seen: %(when)s"`→`"ostatnio: %(when)s"`; `compile_po`.
- [ ] **Step 6:** `manage.py test accounts config library` → PASS. Commit „Admin: użytkownicy z kartą i rolą”.

### Task 8: Domknięcie

- [ ] `cd server && .venv/bin/python manage.py test` (całość) → PASS; `PYENV_VERSION=tunnel_lab_3.12.11 npm run lint:server` → czysto.
- [ ] `npm run test:front`, `npm run lint`, `npm run build` → bez zmian; `npm run test:e2e` → zielone (logowanie `/login/` zostaje po polsku).
- [ ] Zrzuty (Playwright, sesja superusera): `/admin/`, lista Pozycji z kartą, Użytkownicy z kartą — PL i EN; jedna runda poprawek.
- [ ] `node ~/.claude/skills/impeccable/scripts/detect.mjs --json server/templates/admin` — poprawki mechaniczne.
- [ ] `docs/handoff.md`: sekcja sesji (co jest, jak przełączyć język, `compile_po` po edycji `.po`, rola Redaktor
  biblioteki, `STATICFILES_DIRS` → collectstatic na deployu), `PRODUCT.md` w commicie.
- [ ] Commit „Admin A-lite: handoff”.
