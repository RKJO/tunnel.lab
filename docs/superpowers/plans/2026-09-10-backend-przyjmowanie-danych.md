# Backend przyjmujący pozycje i tory — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Serwer Django przyjmuje, waliduje i oddaje pozycje i tory z aplikacji 3D, a instruktorzy logują się kontem Google.

**Architecture:** Monolit Django na jednym VPS-ie: DRF pod `/api/`, `django-allauth` pod `/accounts/`, panel `/admin`. Front zostaje na Vite i w devie gada z Django przez proxy Vite, więc jest same-origin — bez CORS, na sesyjnej cookie i CSRF. Kształt pozycji i toru waliduje `jsonschema` przeciw `schema/*.json`, które są **generowane** z `src/poses/joints.js`.

**Tech Stack:** Python 3.12, Django 5.x, Django REST Framework, django-allauth 65.x, jsonschema, SQLite. Front: istniejący React + Vite, testy na wbudowanym `node --test`.

**Spec:** `docs/superpowers/specs/2026-09-10-backend-przyjmowanie-danych-design.md`

## Global Constraints

- **Język — identyfikatory po angielsku, proza po polsku.** Nazwy funkcji, klas,
  zmiennych, stałych i metod testowych są **angielskie**, zwięzłe i konkretne:
  `test_same_name_two_authors_two_records`, nie zdanie-potwór ani polska nazwa.
  Docstringi i komentarze zostają **po polsku** — to konwencja tego repo.
- **Teksty dla użytkownika: angielskie w źródle, polskie przez i18n.** Żadnych
  polskich stringów wpisanych na sztywno w `verbose_name`, komunikaty czy szablony.
  Django ma warstwę tłumaczeń i to ona jest właściwym miejscem (Task 10).
  `LANGUAGE_CODE = "pl"` i `USE_I18N = True` włączone od Taska 1, więc panel admina
  jest polski od razu.
- **Python 3.12**, zależności przypięte w `server/requirements.txt`: `Django>=5.0,<6.0`, `djangorestframework>=3.15`, `django-allauth[socialaccount]>=65.0`, `jsonschema>=4.20`.
- **`django-allauth>=65`** jest wymagany, bo plan importuje `allauth.core.exceptions.ImmediateHttpResponse` (starsze wersje trzymają go w `allauth.exceptions`).
- **Testy serwera:** wbudowany runner Django (`python manage.py test`). Żadnego pytest — Django ma runner w zestawie.
- **Testy frontu:** wbudowany `node --test`. Żadnego vitest/jest.
- **Schemat jest generowany, nie pisany.** Nikt nie edytuje `schema/*.json` ręcznie; źródłem jest `src/poses/joints.js` przez `scripts/gen-schema.mjs`.
- **Serwer jest właścicielem sluga.** Front wysyła `name`, nigdy `id`.
- **`data` trzyma KOMPLETNY obiekt pozycji/toru** dokładnie w postaci, jaką produkuje `poseToJSON` / `clipToJSON` — razem z zerami. Pola `slug`, `name`, `category`, `label` na modelu to kopie do zapytań i panelu admina; przy każdym zapisie serwer nadpisuje nimi zawartość `data`.
- **Sekrety wyłącznie z `os.environ`.** Żadnych kluczy w repo.
- **Każde zadanie kończy się commitem.**

---

## Struktura plików

**Nowe, po stronie serwera:**

| Plik | Odpowiedzialność |
|---|---|
| `server/manage.py`, `server/config/` | projekt Django: settings z env, urls, wsgi |
| `server/library/validate.py` | jedyne miejsce, które czyta `schema/*.json` |
| `server/library/models.py` | `Pose`, `Clip`, `unique_slug()` |
| `server/library/serializers.py` | walidacja wejścia i upsert po slugu |
| `server/library/views.py` | ViewSety, uprawnienia, 409 przy zajętej pozycji |
| `server/library/admin.py` | panel dla instruktora |
| `server/library/management/commands/import_poses.py` | wgranie zrzutu z repo |
| `server/accounts/adapter.py` | allowlista instruktorów (`instructor_for`) |
| `server/accounts/views.py` | `GET /api/me/` — kto jest zalogowany + cookie CSRF |
| `server/*/tests/` | testy każdej z powyższych warstw |

**Zmieniane po stronie frontu:**

| Plik | Zmiana |
|---|---|
| `src/data/repo.js` | localStorage → `fetch`; sygnatury bez zmian |
| `src/data/repo.test.mjs` | nowy: testy na podstawionym `fetch` |
| `src/ui/LoginGate.jsx` | nowy: bramka logowania |
| `src/App.jsx` | opakowanie w `LoginGate`, obsługa błędu zapisu |
| `vite.config.js` | proxy `/api` i `/accounts` na `:8000` |
| `scripts/dump-poses.mjs` | nowy: zrzut katalogu pozycji do JSON |
| `scripts/verify-poses.mjs` | drugie źródło pozycji: plik JSON |
| `package.json` | skrypty `test:front`, `dump` |
| `.gitignore` | `.venv`, `db.sqlite3`, `.env`, `*.json` zrzutów |

---

### Task 1: Szkielet serwera i walidator schematu

Walidator jest pierwszy, bo to jedyna nietrywialna logika, od której zależy cała reszta: model, serializer i komenda importu wołają dokładnie te dwie funkcje.

**Files:**
- Create: `server/requirements.txt`, `server/manage.py`, `server/config/settings.py`, `server/config/urls.py`, `server/config/wsgi.py` (trzy ostatnie z `django-admin startproject`)
- Create: `server/library/validate.py`
- Create: `server/library/tests/__init__.py`, `server/library/tests/test_validate.py`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: `schema/pose.schema.json`, `schema/clip.schema.json` (już istnieją w repo)
- Produces: `validate_pose(data) -> None`, `validate_clip(data) -> None` — rzucają `django.core.exceptions.ValidationError` z listą czytelnych komunikatów, zwracają `None` gdy dane są poprawne.

- [ ] **Step 1: Założyć środowisko i szkielet projektu**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
mkdir -p server && cd server
python3 -m venv .venv
cat > requirements.txt <<'REQ'
Django>=5.0,<6.0
djangorestframework>=3.15
django-allauth[socialaccount]>=65.0
jsonschema>=4.20
REQ
.venv/bin/pip install -q -r requirements.txt
.venv/bin/django-admin startproject config .
.venv/bin/python manage.py startapp library
```

- [ ] **Step 2: Dopisać wykluczenia do `.gitignore`**

Dopisz na końcu `/home/rjozwiak/workspace/priv/tunnel.lab/.gitignore`:

```
.venv
db.sqlite3
.env
poses-dump.json
```

- [ ] **Step 3: Wpiąć aplikację i ustawienia z env**

W `server/config/settings.py` zamień linię `SECRET_KEY = ...` oraz `DEBUG = ...` i dopisz `library` do `INSTALLED_APPS`:

```python
import os

SECRET_KEY = os.environ.get("SECRET_KEY", "dev-niebezpieczny-klucz")
DEBUG = os.environ.get("DEBUG", "1") == "1"
ALLOWED_HOSTS = os.environ.get("ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "library",
]
```

Na końcu pliku dopisz — wprost, żeby nikt nie wdrożył produkcji po HTTP:

```python
if not DEBUG:
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SECURE_SSL_REDIRECT = True
```

- [ ] **Step 4: Napisać failujący test walidatora**

Utwórz `server/library/tests/__init__.py` (pusty) i `server/library/tests/test_validate.py`:

```python
"""Walidator jest bramką: przepuszcza poprawną pozycję, odrzuca zmyślony staw."""
from django.core.exceptions import ValidationError
from django.test import SimpleTestCase

from library.validate import validate_clip, validate_pose

POSE_DATA = {
    "id": "belly-neutral",
    "name": "Belly neutral",
    "category": "belly",
    "body": {"pitch": 0, "roll": 0, "yaw": 0},
    "joints": {"elbow": {"bend": 90}},
    "cues": [],
}

CLIP_DATA = {
    "id": "carving",
    "label": "Carving",
    "keys": [{"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}}],
}


class ValidatePoseTest(SimpleTestCase):
    def test_valid_pose_passes(self):
        validate_pose(POSE_DATA)  # brak wyjątku to cały wynik

    def test_unknown_joint_rejected(self):
        # Kontrola negatywna: bez niej test nie potrafi upaść.
        bad = {**POSE_DATA, "joints": {**POSE_DATA["joints"], "skrzydlo": {"bend": 10}}}
        with self.assertRaises(ValidationError):
            validate_pose(bad)

    def test_zero_angles_are_valid(self):
        # Zero to wartość, nie brak — schemat nie ma prawa jej odrzucić.
        validate_pose({**POSE_DATA, "joints": {"elbow": {"bend": 0}}})


class ValidateClipTest(SimpleTestCase):
    def test_valid_clip_passes(self):
        validate_clip(CLIP_DATA)

    def test_clip_without_keys_rejected(self):
        with self.assertRaises(ValidationError):
            validate_clip({**CLIP_DATA, "keys": []})
```

- [ ] **Step 5: Uruchomić test — musi upaść**

```bash
cd server && .venv/bin/python manage.py test library
```

Oczekiwane: `ModuleNotFoundError: No module named 'library.validate'`.

- [ ] **Step 6: Napisać walidator**

Utwórz `server/library/validate.py`:

```python
"""
Bramka kształtu danych.

`schema/*.json` jest GENEROWANY z `src/poses/joints.js` (`npm run schema`),
więc walidacja po stronie serwera i to, co potrafi narysować klient, nie mają
prawa się rozjechać. To jedyne miejsce w projekcie czytające te pliki.

Bez tej bramki literówka w nazwie stawu wpisana w panelu admina przechodzi do
bazy i wywala aplikację dopiero w cudzej przeglądarce, bo `definePose` rzuca
wyjątkiem.
"""
import json
from functools import lru_cache
from pathlib import Path

from django.conf import settings
from django.core.exceptions import ValidationError
from jsonschema import Draft202012Validator

SCHEMA_DIR = Path(settings.BASE_DIR).parent / "schema"


@lru_cache(maxsize=None)
def _validator(name):
    # ponytail: schemat wczytany raz na proces. Po `npm run schema` trzeba
    # zrestartować serwer — dev-serwer i tak przeładowuje się sam.
    schema = json.loads((SCHEMA_DIR / name).read_text(encoding="utf-8"))
    return Draft202012Validator(schema)


def _check(name, data):
    errors = sorted(_validator(name).iter_errors(data), key=lambda e: list(e.path))
    if errors:
        raise ValidationError(
            [f"{'/'.join(str(p) for p in e.path) or '(root)'}: {e.message}" for e in errors]
        )


def validate_pose(data):
    _check("pose.schema.json", data)


def validate_clip(data):
    _check("clip.schema.json", data)
```

- [ ] **Step 7: Uruchomić test — musi przejść**

```bash
cd server && .venv/bin/python manage.py test library
```

Oczekiwane: `OK`, 5 testów.

- [ ] **Step 8: Commit**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
git add .gitignore server/
git commit -m "Szkielet Django i walidator schematu pozycji"
```

---

### Task 2: Modele Pose i Clip, slug nadawany przez serwer

**Files:**
- Create: `server/library/models.py` (nadpisuje pusty plik z `startapp`)
- Create: `server/library/tests/test_models.py`
- Modify: `server/library/admin.py`

**Interfaces:**
- Consumes: `validate_pose(data)`, `validate_clip(data)` z Task 1
- Produces:
  - `unique_slug(model, name, author) -> str`
  - `Pose(slug, name, category, data, author, published, created, updated)`
  - `Clip(slug, label, data, author, published, created, updated)`
  - Oba modele nadpisują `save()` tak, że `data["id"]` zawsze równa się `slug`.

- [ ] **Step 1: Napisać failujące testy modeli**

Utwórz `server/library/tests/test_models.py`:

```python
"""
Tożsamość rekordu nadaje serwer.

Front liczy dziś `id = 'custom-' + slug(name)` (`src/poses/store.js:40`). Na
wspólnej bazie oznacza to, że dwóch instruktorów zapisujących "Sit fly" celuje
w ten sam rekord — jeden bezgłośnie nadpisuje pracę drugiego. Te testy
przypinają regułę, która to rozcina.
"""
from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.test import TestCase

from library.models import Clip, Pose, unique_slug
from library.tests.test_validate import POSE_DATA, CLIP_DATA


class UniqueSlugTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com")
        self.bob = User.objects.create_user("bob", "bob@example.com")

    def test_free_slug_has_no_suffix(self):
        self.assertEqual(unique_slug(Pose, "Sit fly", self.alice), "sit-fly")

    def test_own_slug_stays_same(self):
        # Zapis pod tą samą nazwą ma NADPISAĆ własną pozycję, nie tworzyć drugiej.
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.alice)
        self.assertEqual(unique_slug(Pose, "Sit fly", self.alice), "sit-fly")

    def test_foreign_slug_gets_suffix(self):
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.alice)
        self.assertEqual(unique_slug(Pose, "Sit fly", self.bob), "sit-fly-2")

    def test_suffix_counts_past_taken(self):
        for user, slug in ((self.alice, "sit-fly"), (self.bob, "sit-fly-2")):
            Pose.objects.create(slug=slug, name="Sit fly", category="sit",
                                data=POSE_DATA, author=user)
        carol = User.objects.create_user("carol", "c@example.com")
        self.assertEqual(unique_slug(Pose, "Sit fly", carol), "sit-fly-3")

    def test_diacritics_and_empty_name(self):
        # Kontrola negatywna na "ł": bez POLISH_ASCII slugify daje "cwiczenie-zow",
        # bo "ł" jako jedyna polska litera nie ma dekompozycji NFKD i wypada.
        self.assertEqual(unique_slug(Pose, "Ćwiczenie ŻÓŁW", self.alice), "cwiczenie-zolw")
        self.assertEqual(unique_slug(Pose, "Głowa w dół", self.alice), "glowa-w-dol")
        self.assertEqual(unique_slug(Pose, "!!!", self.alice), "unnamed")


class SaveValidationTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com")

    def test_save_overwrites_id_with_slug(self):
        pose = Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                                   data={**POSE_DATA, "id": "podszyte"}, author=self.alice)
        pose.refresh_from_db()
        self.assertEqual(pose.data["id"], "sit-fly")
        self.assertEqual(pose.data["name"], "Sit fly")

    def test_unknown_joint_not_saved(self):
        # Kontrola negatywna: gdyby `save()` nie wołało `clean()`, to by przeszło.
        with self.assertRaises(ValidationError):
            Pose.objects.create(slug="zly", name="Zły", category="sit",
                                data={**POSE_DATA, "joints": {"skrzydlo": {"bend": 1}}},
                                author=self.alice)

    def test_clip_saves_with_label(self):
        clip = Clip.objects.create(slug="carving", label="Carving", data=CLIP_DATA, author=self.alice)
        clip.refresh_from_db()
        self.assertEqual(clip.data["id"], "carving")
        self.assertEqual(clip.data["label"], "Carving")
```

- [ ] **Step 2: Uruchomić testy — muszą upaść**

```bash
cd server && .venv/bin/python manage.py test library
```

Oczekiwane: `ImportError: cannot import name 'Pose' from 'library.models'`.

- [ ] **Step 3: Napisać modele**

Nadpisz `server/library/models.py`:

```python
"""
Pozycje i tory w bazie.

`data` trzyma KOMPLETNY obiekt w postaci, jaką produkuje `poseToJSON` po
stronie klienta — razem z zerami. Rozbicie stawów na tabele relacyjne nic nie
kupuje, a kosztowałoby migrację przy każdej zmianie rigu.

`slug`, `name`, `category` i `label` to kopie do zapytań i panelu admina.
Kopia potrafi się rozjechać z oryginałem, więc `save()` przy każdym zapisie
nadpisuje nimi zawartość `data` — kierunek jest jeden i zawsze ten sam.
"""
from django.conf import settings
from django.db import models
from django.utils.text import slugify

from .validate import validate_clip, validate_pose


# Django slugify robi NFKD i wyrzuca to, czego nie umie rozłożyć na ASCII.
# Wszystkie polskie znaki poza "ł" mają dekompozycję, więc przechodzą — a "ł"
# WYPADA CAŁKIEM: "Głowa w dół" -> "gowa-w-do", "Łokieć" -> "okiec". Slug ląduje
# w URL-u i jest kluczem obcym w torach, więc podmieniamy jawnie, zamiast liczyć
# na to, co Unicode akurat potrafi rozłożyć.
POLISH_ASCII = str.maketrans("ąćęłńóśźżĄĆĘŁŃÓŚŹŻ", "acelnoszzACELNOSZZ")


def polish_to_ascii(text):
    """Polskie znaki na ich odpowiedniki ASCII: ł->l, ó->o, ż->z."""
    return text.translate(POLISH_ASCII)


def unique_slug(model, name, author):
    """
    Slug wolny dla tego autora.

    Reguła: wolny -> bierzemy; zajęty przez WŁASNY rekord -> bierzemy (zapis pod
    tą samą nazwą nadpisuje własną pracę, jak dotąd w localStorage); zajęty
    przez CUDZY -> doklejamy -2, -3, ...

    Dzięki temu `poseId` w torze zostaje jednym, globalnie jednoznacznym
    stringiem i schemat toru nie musi znać autora.
    """
    base = slugify(polish_to_ascii(name)) or "unnamed"
    candidate, n = base, 1
    while True:
        owner = model.objects.filter(slug=candidate).values_list("author_id", flat=True).first()
        if owner is None or owner == author.pk:
            return candidate
        n += 1
        candidate = f"{base}-{n}"


class Record(models.Model):
    slug = models.SlugField(max_length=120, unique=True)
    data = models.JSONField()
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    published = models.BooleanField(default=False, verbose_name="widoczne publicznie")
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
        ordering = ["slug"]

    def save(self, *args, **kwargs):
        # Walidacja w `save()`, nie tylko w serializerze: panel admina i shell
        # zapisują z pominięciem DRF, a zła nazwa stawu ma być odrzucona wszędzie.
        self.clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.slug


class Pose(Record):
    name = models.CharField(max_length=120)
    category = models.CharField(max_length=20)

    def clean(self):
        self.data = {**self.data, "id": self.slug, "name": self.name, "category": self.category}
        validate_pose(self.data)


class Clip(Record):
    label = models.CharField(max_length=120, blank=True)

    def clean(self):
        self.data = {**self.data, "id": self.slug, "label": self.label}
        validate_clip(self.data)
```

- [ ] **Step 4: Zarejestrować w panelu admina**

Nadpisz `server/library/admin.py`:

```python
from django.contrib import admin

from .models import Clip, Pose


@admin.register(Pose)
class PoseAdmin(admin.ModelAdmin):
    list_display = ("slug", "name", "category", "author", "published", "updated")
    list_filter = ("category", "published", "author")
    search_fields = ("slug", "name")


@admin.register(Clip)
class ClipAdmin(admin.ModelAdmin):
    list_display = ("slug", "label", "author", "published", "updated")
    list_filter = ("published", "author")
    search_fields = ("slug", "label")
```

- [ ] **Step 5: Wygenerować migracje i uruchomić testy**

```bash
cd server && .venv/bin/python manage.py makemigrations library && .venv/bin/python manage.py test library
```

Oczekiwane: migracja `0001_initial`, testy `OK`.

- [ ] **Step 6: Commit**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
git add server/
git commit -m "Modele Pose i Clip; slug nadaje serwer, nie front"
```

---

### Task 3: API pozycji

**Files:**
- Create: `server/library/serializers.py`, `server/library/views.py` (nadpisuje pusty), `server/library/tests/test_api_poses.py`
- Modify: `server/config/settings.py`, `server/config/urls.py`

**Interfaces:**
- Consumes: `Pose`, `unique_slug` z Task 2
- Produces:
  - `PoseSerializer` — pola `slug` (ro), `name`, `category`, `published`, `data`, `updated` (ro)
  - `IsAuthorOrReadOnly` — klasa uprawnień reużywana przez `ClipViewSet` w Task 4
  - `PoseViewSet` pod `/api/poses/`, `lookup_field="slug"`
  - **POST jest upsertem po slugu** — front ma jedną funkcję zapisu i nie wie, czy to nowy rekord.

- [ ] **Step 1: Napisać failujące testy API**

Utwórz `server/library/tests/test_api_poses.py`:

```python
from django.contrib.auth.models import User
from django.test import TestCase

from library.models import Pose
from library.tests.test_validate import POSE_DATA


class PoseApiTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.bob = User.objects.create_user("bob", "bob@example.com", "haslo")

    def save(self, name="Sit fly", category="sit", data=None):
        return self.client.post(
            "/api/poses/",
            {"name": name, "category": category, "data": data or POSE_DATA},
            content_type="application/json",
        )

    def test_anonymous_cannot_save(self):
        self.assertEqual(self.save().status_code, 403)

    def test_authenticated_save_returns_slug(self):
        self.client.force_login(self.alice)
        res = self.save()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["slug"], "sit-fly")
        self.assertEqual(res.json()["data"]["id"], "sit-fly")

    def test_same_name_overwrites(self):
        self.client.force_login(self.alice)
        self.save()
        self.save(data={**POSE_DATA, "joints": {"elbow": {"bend": 45}}})
        self.assertEqual(Pose.objects.count(), 1)
        self.assertEqual(Pose.objects.get().data["joints"]["elbow"]["bend"], 45)

    def test_same_name_two_authors_two_records(self):
        self.client.force_login(self.alice)
        self.save()
        self.client.force_login(self.bob)
        self.assertEqual(self.save().json()["slug"], "sit-fly-2")
        self.assertEqual(Pose.objects.count(), 2)

    def test_unknown_joint_is_400(self):
        # Kontrola negatywna. Test, który nie potrafi upaść, nie jest testem.
        self.client.force_login(self.alice)
        res = self.save(data={**POSE_DATA, "joints": {"skrzydlo": {"bend": 1}}})
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Pose.objects.count(), 0)

    def test_zeros_survive_round_trip(self):
        self.client.force_login(self.alice)
        res = self.save(data={**POSE_DATA, "body": {"pitch": 0, "roll": 0, "yaw": 0}})
        self.assertEqual(res.json()["data"]["body"], {"pitch": 0, "roll": 0, "yaw": 0})

    def test_anonymous_sees_published_only(self):
        Pose.objects.create(slug="jawna", name="Jawna", category="sit",
                            data=POSE_DATA, author=self.alice, published=True)
        Pose.objects.create(slug="skryta", name="Skryta", category="sit",
                            data=POSE_DATA, author=self.alice, published=False)
        slugs = [p["slug"] for p in self.client.get("/api/poses/").json()]
        self.assertEqual(slugs, ["jawna"])

    def test_instructor_sees_all(self):
        Pose.objects.create(slug="skryta", name="Skryta", category="sit",
                            data=POSE_DATA, author=self.alice)
        self.client.force_login(self.bob)
        self.assertEqual(len(self.client.get("/api/poses/").json()), 1)

    def test_cannot_delete_others_pose(self):
        Pose.objects.create(slug="ala-ma", name="Ala ma", category="sit",
                            data=POSE_DATA, author=self.alice)
        self.client.force_login(self.bob)
        self.assertEqual(self.client.delete("/api/poses/ala-ma/").status_code, 403)
        self.assertEqual(Pose.objects.count(), 1)

    def test_can_delete_own_pose(self):
        Pose.objects.create(slug="ala-ma", name="Ala ma", category="sit",
                            data=POSE_DATA, author=self.alice)
        self.client.force_login(self.alice)
        self.assertEqual(self.client.delete("/api/poses/ala-ma/").status_code, 204)
        self.assertEqual(Pose.objects.count(), 0)
```

- [ ] **Step 2: Uruchomić testy — muszą upaść**

```bash
cd server && .venv/bin/python manage.py test library
```

Oczekiwane: 404 na `/api/poses/` (trasy jeszcze nie ma), czyli same `AssertionError`.

- [ ] **Step 3: Wpiąć DRF w ustawienia**

W `server/config/settings.py` dopisz `"rest_framework"` do `INSTALLED_APPS` i dodaj na końcu pliku:

```python
REST_FRAMEWORK = {
    # Monolit i proxy Vite dają same-origin, więc sesja wystarcza —
    # żadnych tokenów w localStorage.
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework.authentication.SessionAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticatedOrReadOnly"],
    # Front wczytuje całą listę naraz; stronicowanie zmusiłoby go do sklejania.
    "DEFAULT_PAGINATION_CLASS": None,
}
```

- [ ] **Step 4: Napisać serializer**

Utwórz `server/library/serializers.py`:

```python
"""
Wejście z aplikacji 3D.

Slug liczy serwer, więc front NIGDY nie wysyła `id` — wysyła `name`. Walidacja
kształtu siedzi tutaj (a nie tylko w modelu), bo `ValidationError` z modelu
wyleciałby z widoku jako 500, a klient ma dostać 400 z listą tego, co jest nie tak.
"""
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import Pose, unique_slug
from .validate import validate_pose


class PoseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Pose
        fields = ["slug", "name", "category", "published", "data", "updated"]
        read_only_fields = ["slug", "updated"]

    def validate(self, attrs):
        author = self.context["request"].user
        # `.get` z zapasem z instancji: PATCH (np. z przeglądarki DRF) przysyła
        # część pól, a KeyError wyleciałby stąd jako 500 zamiast 400.
        name = attrs.get("name", getattr(self.instance, "name", ""))
        category = attrs.get("category", getattr(self.instance, "category", ""))
        data = attrs.get("data", getattr(self.instance, "data", {}))
        slug = self.instance.slug if self.instance else unique_slug(Pose, name, author)
        data = {**data, "id": slug, "name": name, "category": category}
        try:
            validate_pose(data)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"data": exc.messages}) from exc
        attrs["slug"] = slug
        attrs["name"] = name
        attrs["category"] = category
        attrs["data"] = data
        return attrs

    def create(self, validated):
        # POST jest upsertem: front ma jedną funkcję zapisu i nie odróżnia
        # "nowa pozycja" od "ta sama nazwa co wczoraj". `unique_slug` gwarantuje,
        # że trafiamy wyłącznie we własny rekord.
        author = validated.pop("author")
        obj, _ = Pose.objects.update_or_create(
            slug=validated.pop("slug"), defaults={**validated, "author": author}
        )
        return obj
```

- [ ] **Step 5: Napisać widoki i uprawnienia**

Nadpisz `server/library/views.py`:

```python
from rest_framework import viewsets
from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import Pose
from .serializers import PoseSerializer


class IsAuthorOrReadOnly(BasePermission):
    """Czytać może każdy, zmieniać tylko autor rekordu albo superuser."""

    def has_permission(self, request, view):
        return request.method in SAFE_METHODS or request.user.is_authenticated

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True
        return obj.author_id == request.user.pk or request.user.is_superuser


class PoseViewSet(viewsets.ModelViewSet):
    serializer_class = PoseSerializer
    permission_classes = [IsAuthorOrReadOnly]
    lookup_field = "slug"

    def get_queryset(self):
        qs = Pose.objects.select_related("author")
        # Instruktorzy pracują na wspólnej bibliotece i widzą się nawzajem.
        # Anonim (przyszła strona publiczna) widzi wyłącznie to, co wypuszczone.
        return qs if self.request.user.is_authenticated else qs.filter(published=True)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)
```

- [ ] **Step 6: Wpiąć trasy**

Nadpisz `server/config/urls.py`:

```python
from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from library.views import PoseViewSet

router = DefaultRouter()
router.register("poses", PoseViewSet, basename="pose")

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include(router.urls)),
]
```

- [ ] **Step 7: Uruchomić testy — muszą przejść**

```bash
cd server && .venv/bin/python manage.py test library
```

Oczekiwane: `OK`.

- [ ] **Step 8: Commit**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
git add server/
git commit -m "API pozycji: upsert po slugu, uprawnienia autora, 400 na zły staw"
```

---

### Task 4: API torów, `poseId` jako klucz obcy, 409 przy zajętej pozycji

localStorage nigdy nie sprawdzał, czy `poseId` w klatce na coś wskazuje. Baza musi, bo inaczej przyjmie tor, który wywali `definePose` dopiero w cudzej przeglądarce.

**Files:**
- Modify: `server/library/serializers.py`, `server/library/views.py`, `server/config/urls.py`
- Create: `server/library/tests/test_api_clips.py`

**Interfaces:**
- Consumes: `IsAuthorOrReadOnly`, `PoseSerializer` z Task 3
- Produces: `ClipSerializer`, `ClipViewSet` pod `/api/clips/`; `PoseViewSet.destroy` zwracające **409** z `{"detail": ..., "clips": [slug, ...]}`

- [ ] **Step 1: Napisać failujące testy**

Utwórz `server/library/tests/test_api_clips.py`:

```python
from django.contrib.auth.models import User
from django.test import TestCase

from library.models import Clip, Pose
from library.tests.test_validate import POSE_DATA, CLIP_DATA


class ClipApiTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.client.force_login(self.alice)
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.alice)

    def save(self, name="Carving", data=None):
        return self.client.post(
            "/api/clips/",
            {"label": name, "data": data or CLIP_DATA},
            content_type="application/json",
        )

    def test_clip_saves(self):
        res = self.save()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["slug"], "carving")

    def test_key_may_reference_pose(self):
        tor = {**CLIP_DATA, "keys": [{**CLIP_DATA["keys"][0], "poseId": "sit-fly"}]}
        self.assertEqual(self.save(data=tor).status_code, 201)

    def test_unknown_pose_id_is_400(self):
        # Kontrola negatywna: bez sprawdzenia FK to by przeszło jako 201.
        tor = {**CLIP_DATA, "keys": [{**CLIP_DATA["keys"][0], "poseId": "nie-ma-takiej"}]}
        res = self.save(data=tor)
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Clip.objects.count(), 0)

    def test_null_pose_id_allowed(self):
        tor = {**CLIP_DATA, "keys": [{**CLIP_DATA["keys"][0], "poseId": None}]}
        self.assertEqual(self.save(data=tor).status_code, 201)


class DeleteUsedPoseTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.client.force_login(self.alice)
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.alice)

    def test_used_pose_returns_409(self):
        Clip.objects.create(
            slug="carving", label="Carving", author=self.alice,
            data={**CLIP_DATA, "keys": [{**CLIP_DATA["keys"][0], "poseId": "sit-fly"}]},
        )
        res = self.client.delete("/api/poses/sit-fly/")
        self.assertEqual(res.status_code, 409)
        self.assertEqual(res.json()["clips"], ["carving"])
        self.assertEqual(Pose.objects.count(), 1)

    def test_unused_pose_deletes(self):
        Clip.objects.create(slug="carving", label="Carving", author=self.alice, data=CLIP_DATA)
        self.assertEqual(self.client.delete("/api/poses/sit-fly/").status_code, 204)
```

- [ ] **Step 2: Uruchomić testy — muszą upaść**

```bash
cd server && .venv/bin/python manage.py test library
```

Oczekiwane: 404 na `/api/clips/`, 204 zamiast 409 przy kasowaniu.

- [ ] **Step 3: Dopisać serializer toru**

Dopisz na końcu `server/library/serializers.py`:

```python
from .models import Clip
from .validate import validate_clip


class ClipSerializer(serializers.ModelSerializer):
    class Meta:
        model = Clip
        fields = ["slug", "label", "published", "data", "updated"]
        read_only_fields = ["slug", "updated"]

    def validate(self, attrs):
        author = self.context["request"].user
        label = attrs.get("label", getattr(self.instance, "label", ""))
        data = attrs.get("data", getattr(self.instance, "data", {}))
        slug = self.instance.slug if self.instance else unique_slug(Clip, label, author)
        data = {**data, "id": slug, "label": label}
        try:
            validate_clip(data)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"data": exc.messages}) from exc

        # `poseId` to klucz obcy i serwer go egzekwuje. localStorage nigdy tego
        # nie sprawdzał, więc tor z martwym odniesieniem wywalał się dopiero
        # u tego, kto go wczytał.
        wanted = {k["poseId"] for k in data.get("keys", []) if k.get("poseId")}
        known = set(Pose.objects.filter(slug__in=wanted).values_list("slug", flat=True))
        if wanted - known:
            raise serializers.ValidationError(
                {"data": [f"nieznana pozycja: {s}" for s in sorted(wanted - known)]}
            )

        attrs["slug"] = slug
        attrs["label"] = label
        attrs["data"] = data
        return attrs

    def create(self, validated):
        author = validated.pop("author")
        obj, _ = Clip.objects.update_or_create(
            slug=validated.pop("slug"), defaults={**validated, "author": author}
        )
        return obj
```

- [ ] **Step 4: Dopisać widok toru i 409 do kasowania pozycji**

W `server/library/views.py` zamień import i dopisz — całość ma wyglądać tak:

```python
from rest_framework import status, viewsets
from rest_framework.permissions import SAFE_METHODS, BasePermission
from rest_framework.response import Response

from .models import Clip, Pose
from .serializers import ClipSerializer, PoseSerializer


class IsAuthorOrReadOnly(BasePermission):
    """Czytać może każdy, zmieniać tylko autor rekordu albo superuser."""

    def has_permission(self, request, view):
        return request.method in SAFE_METHODS or request.user.is_authenticated

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True
        return obj.author_id == request.user.pk or request.user.is_superuser


class PoseViewSet(viewsets.ModelViewSet):
    serializer_class = PoseSerializer
    permission_classes = [IsAuthorOrReadOnly]
    lookup_field = "slug"

    def get_queryset(self):
        qs = Pose.objects.select_related("author")
        return qs if self.request.user.is_authenticated else qs.filter(published=True)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    def destroy(self, request, *args, **kwargs):
        pose = self.get_object()
        # ponytail: przegląd w Pythonie, O(n) po wszystkich torach.
        # Indeks po JSON dopiero, gdy torów będą setki.
        using = [
            clip.slug
            for clip in Clip.objects.all()
            if any(key.get("poseId") == pose.slug for key in clip.data.get("keys", []))
        ]
        if using:
            return Response(
                {"detail": "Pozycja jest używana w torach.", "clips": using},
                status=status.HTTP_409_CONFLICT,
            )
        return super().destroy(request, *args, **kwargs)


class ClipViewSet(viewsets.ModelViewSet):
    serializer_class = ClipSerializer
    permission_classes = [IsAuthorOrReadOnly]
    lookup_field = "slug"

    def get_queryset(self):
        qs = Clip.objects.select_related("author")
        return qs if self.request.user.is_authenticated else qs.filter(published=True)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)
```

- [ ] **Step 5: Zarejestrować trasę**

W `server/config/urls.py` zamień import i dopisz rejestrację:

```python
from library.views import ClipViewSet, PoseViewSet

router = DefaultRouter()
router.register("poses", PoseViewSet, basename="pose")
router.register("clips", ClipViewSet, basename="clip")
```

- [ ] **Step 6: Uruchomić testy — muszą przejść**

```bash
cd server && .venv/bin/python manage.py test library
```

Oczekiwane: `OK`.

- [ ] **Step 7: Commit**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
git add server/
git commit -m "API torów; poseId egzekwowany jako klucz obcy, 409 na zajętą pozycję"
```

---

### Task 5: Logowanie kontem Google i allowlista instruktorów

**Files:**
- Create: `server/accounts/` (`startapp`), `server/accounts/adapter.py`, `server/accounts/views.py`, `server/accounts/tests/__init__.py`, `server/accounts/tests/test_adapter.py`, `server/templates/accounts/access-denied.html`
- Modify: `server/config/settings.py`, `server/config/urls.py`

**Interfaces:**
- Produces:
  - `instructor_for(extra_data) -> User | None` — czysta decyzja „kogo wpuścić", testowalna bez sieci
  - `InstructorAdapter` — adapter allauth
  - `GET /api/me/` → `{"authenticated": bool, "name": str | None}`, ustawia cookie `csrftoken`

- [ ] **Step 1: Utworzyć aplikację**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab/server
.venv/bin/python manage.py startapp accounts
mkdir -p accounts/tests templates/accounts
touch accounts/tests/__init__.py
rm -f accounts/tests.py
```

- [ ] **Step 2: Napisać failujące testy allowlisty**

Utwórz `server/accounts/tests/test_adapter.py`:

```python
"""
Kto wchodzi jako instruktor.

Konta zakłada się w /admin, wpisując adres Gmail. Google nie ma prawa utworzyć
konta samo. Łączenie po adresie e-mail wolno zrobić WYŁĄCZNIE gdy Google
potwierdzi, że adres jest zweryfikowany — inaczej ktoś zakłada konto Google
z cudzym adresem i wchodzi jako instruktor.
"""
from django.contrib.auth.models import User
from django.test import TestCase

from accounts.adapter import InstructorAdapter, instructor_for


class InstructorForTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com")

    def test_known_verified_email_accepted(self):
        found = instructor_for({"email": "alice@example.com", "email_verified": True})
        self.assertEqual(found, self.alice)

    def test_email_match_is_case_insensitive(self):
        self.assertEqual(
            instructor_for({"email": "ALA@Example.com", "email_verified": True}), self.alice
        )

    def test_unknown_email_rejected(self):
        self.assertIsNone(instructor_for({"email": "obcy@example.com", "email_verified": True}))

    def test_unverified_email_rejected(self):
        # Kontrola negatywna i jednocześnie dziura, przed którą to broni:
        # bez tego warunku wystarczy konto Google z cudzym adresem.
        self.assertIsNone(instructor_for({"email": "alice@example.com", "email_verified": False}))

    def test_missing_email_rejected(self):
        self.assertIsNone(instructor_for({}))

    def test_inactive_account_rejected(self):
        self.alice.is_active = False
        self.alice.save()
        self.assertIsNone(instructor_for({"email": "alice@example.com", "email_verified": True}))


class AdapterTest(TestCase):
    def test_signup_closed(self):
        self.assertFalse(InstructorAdapter().is_open_for_signup(None, None))

    def test_duplicate_email_is_rejected(self):
        # Niejednoznaczny adres ma zamykać drzwi, nie otwierać losowe.
        User.objects.create_user("alice2", "alice@example.com")
        self.assertIsNone(
            instructor_for({"email": "alice@example.com", "email_verified": True})
        )

    def test_local_signup_is_closed(self):
        # Kontrola negatywna na SOCIALACCOUNT_ONLY: bez niego ten POST zakłada
        # konto z pominięciem allowlisty i dostaje zapis do API.
        before = User.objects.count()
        self.client.post("/accounts/signup/", {"username": "obcy", "password1": "x"})
        self.assertEqual(User.objects.count(), before)

    def test_unknown_login_creates_no_user(self):
        before = User.objects.count()
        self.assertIsNone(instructor_for({"email": "obcy@example.com", "email_verified": True}))
        self.assertEqual(User.objects.count(), before)
```

- [ ] **Step 3: Uruchomić testy — muszą upaść**

```bash
cd server && .venv/bin/python manage.py test accounts
```

Oczekiwane: `ModuleNotFoundError: No module named 'accounts.adapter'`.

- [ ] **Step 4: Napisać adapter**

Utwórz `server/accounts/adapter.py`:

```python
"""
Allowlista instruktorów, bez osobnego modelu zaproszeń.

Konto zakłada się w /admin z adresem Gmail instruktora. Logowanie przez Google
tylko ŁĄCZY się z takim kontem — nigdy nie tworzy nowego.
"""
from allauth.core.exceptions import ImmediateHttpResponse
from allauth.socialaccount.adapter import DefaultSocialAccountAdapter
from django.contrib.auth.models import User
from django.shortcuts import render


def instructor_for(extra_data):
    """
    Użytkownik, któremu wolno wejść, albo `None`.

    Czysta decyzja, bez sieci i bez stanu allauth — dzięki temu warunek
    `email_verified` da się przetestować wprost, a nie przez pełny przepływ OAuth.
    """
    data = extra_data or {}
    if not data.get("email_verified"):
        return None
    email = (data.get("email") or "").strip().lower()
    if not email:
        return None
    # Django nie wymusza unikalności `User.email`, a `.first()` na nieposortowanym
    # zapytaniu wybiera po kluczu głównym — czyli po cichu zgaduje. Dwa konta na
    # ten sam adres to odmowa, nie losowanie.
    matches = list(User.objects.filter(email__iexact=email, is_active=True)[:2])
    if len(matches) != 1:
        return None
    return matches[0]


class InstructorAdapter(DefaultSocialAccountAdapter):
    def is_open_for_signup(self, request, sociallogin):
        # Google nie zakłada kont. Nigdy.
        return False

    def pre_social_login(self, request, sociallogin):
        if sociallogin.is_existing:
            return
        user = instructor_for(sociallogin.account.extra_data)
        if user is None:
            raise ImmediateHttpResponse(
                render(request, "accounts/access-denied.html", status=403)
            )
        sociallogin.connect(request, user)
```

- [ ] **Step 5: Napisać stronę odmowy i endpoint `/api/me/`**

Utwórz `server/templates/accounts/access-denied.html`:

```html
<!doctype html>
<meta charset="utf-8">
<title>Brak dostępu — tunnel.lab</title>
<h1>Brak dostępu</h1>
<p>To konto Google nie jest przypisane do żadnego instruktora.</p>
<p>Jeśli to pomyłka, poproś o założenie konta na ten adres.</p>
```

Nadpisz `server/accounts/views.py`:

```python
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@ensure_csrf_cookie
@api_view(["GET"])
@permission_classes([AllowAny])
def me(request):
    """
    Kto jest zalogowany — i przy okazji jedyne miejsce ustawiające cookie
    `csrftoken`. Front woła to na starcie, więc ma token, zanim cokolwiek zapisze.
    """
    user = request.user
    return Response(
        {
            "authenticated": user.is_authenticated,
            "name": (user.get_full_name() or user.get_username()) if user.is_authenticated else None,
        }
    )
```

- [ ] **Step 6: Wpiąć allauth w ustawienia**

W `server/config/settings.py`: dopisz do `INSTALLED_APPS`

```python
    "django.contrib.sites",
    "allauth",
    "allauth.account",
    "allauth.socialaccount",
    "allauth.socialaccount.providers.google",
    "accounts",
```

dopisz do `MIDDLEWARE` (na końcu listy):

```python
    "allauth.account.middleware.AccountMiddleware",
```

w `TEMPLATES[0]["DIRS"]` wpisz `[BASE_DIR / "templates"]`, i dodaj na końcu pliku:

```python
SITE_ID = 1

AUTHENTICATION_BACKENDS = [
    "django.contrib.auth.backends.ModelBackend",
    "allauth.account.auth_backends.AuthenticationBackend",
]

SOCIALACCOUNT_ADAPTER = "accounts.adapter.InstructorAdapter"
# Google jest JEDYNĄ drogą. Bez tego `include("allauth.urls")` montuje też
# /accounts/signup/ i /accounts/login/ — zwykłą rejestrację loginem i hasłem,
# której InstructorAdapter w ogóle nie dotyczy. Ktokolwiek zakłada sobie konto
# i dostaje zapis do API, bo IsAuthorOrReadOnly przepuszcza każdego zalogowanego.
SOCIALACCOUNT_ONLY = True
# Bez formularza pośredniego: klik w "Zaloguj" ma od razu iść do Google.
SOCIALACCOUNT_LOGIN_ON_GET = True
SOCIALACCOUNT_PROVIDERS = {
    "google": {
        "APP": {
            "client_id": os.environ.get("GOOGLE_CLIENT_ID", ""),
            "secret": os.environ.get("GOOGLE_CLIENT_SECRET", ""),
            "key": "",
        },
        "SCOPE": ["profile", "email"],
        "AUTH_PARAMS": {"access_type": "online"},
    }
}

LOGIN_REDIRECT_URL = "/"
ACCOUNT_LOGOUT_REDIRECT_URL = "/"
```

- [ ] **Step 7: Wpiąć trasy**

W `server/config/urls.py` dopisz do `urlpatterns`:

```python
    path("accounts/", include("allauth.urls")),
    path("api/me/", me),
```

i import: `from accounts.views import me`.

- [ ] **Step 8: Uruchomić testy i migracje**

```bash
cd server && .venv/bin/python manage.py migrate && .venv/bin/python manage.py test
```

Oczekiwane: `OK` — testy `library` i `accounts` razem.

- [ ] **Step 9: Założyć konto instruktora i sprawdzić odmowę**

Konto instruktora to zwykły `User` z adresem Gmail i `is_staff=True` — panel
`/admin` jest jedynym narzędziem do zarządzania biblioteką, więc instruktor musi
tam wchodzić.

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab/server
.venv/bin/python manage.py shell -c "
from django.contrib.auth.models import Group, User
grupa, _ = Group.objects.get_or_create(name='instruktorzy')
user, nowy = User.objects.get_or_create(username='rafal', defaults={'email': 'rkjozwiak@gmail.com'})
user.is_staff = True
user.set_unusable_password()
user.save()
user.groups.add(grupa)
print('konto:', user.username, user.email, 'staff:', user.is_staff)
"
```

Oczekiwane: `konto: rafal rkjozwiak@gmail.com staff: True`.

Sprawdź jeszcze raz, że obcy adres nie zakłada konta:

```bash
.venv/bin/python manage.py shell -c "
from django.contrib.auth.models import User
from accounts.adapter import instructor_for
before = User.objects.count()
print('obcy ->', instructor_for({'email': 'obcy@gmail.com', 'email_verified': True}))
print('kont przed/po:', before, User.objects.count())
"
```

Oczekiwane: `obcy -> None` i **ta sama liczba kont przed i po**.

- [ ] **Step 10: Commit**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
git add server/
git commit -m "Logowanie Google z allowlistą instruktorów; endpoint /api/me/"
```

---

### Task 6: Migracja czterech pozycji z repo do bazy

**Files:**
- Create: `scripts/dump-poses.mjs`, `server/library/management/__init__.py`, `server/library/management/commands/__init__.py`, `server/library/management/commands/import_poses.py`, `server/library/tests/test_import.py`
- Modify: `package.json`

**Interfaces:**
- Consumes: `POSES` z `src/poses/index.js`, `poseToJSON` z `src/poses/schema.js`, model `Pose` z Task 2
- Produces: `npm run dump` → plik JSON z tablicą pozycji; `manage.py import_poses <plik> --author <login>`

- [ ] **Step 1: Napisać failujący test komendy**

Utwórz `server/library/tests/test_import.py`:

```python
import json
import tempfile
from pathlib import Path

from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import TestCase

from library.models import Pose
from library.tests.test_validate import POSE_DATA


class ImportPosesTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com")

    def load_dump(self, items):
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
            json.dump(items, fh)
            path = fh.name
        call_command("import_poses", path, author="alice")
        Path(path).unlink()

    def test_imported_pose_is_published(self):
        self.load_dump([POSE_DATA])
        pose = Pose.objects.get(slug="belly-neutral")
        self.assertTrue(pose.published)
        self.assertEqual(pose.author, self.alice)

    def test_round_trip_keeps_zeros(self):
        self.load_dump([POSE_DATA])
        self.assertEqual(Pose.objects.get(slug="belly-neutral").data, POSE_DATA)

    def test_reimport_does_not_duplicate(self):
        self.load_dump([POSE_DATA])
        self.load_dump([POSE_DATA])
        self.assertEqual(Pose.objects.count(), 1)

    def test_unknown_joint_aborts_import(self):
        # Kontrola negatywna: zły zrzut nie ma prawa po cichu wejść do bazy.
        from django.core.exceptions import ValidationError

        with self.assertRaises(ValidationError):
            self.load_dump([{**POSE_DATA, "joints": {"skrzydlo": {"bend": 1}}}])
        self.assertEqual(Pose.objects.count(), 0)
```

- [ ] **Step 2: Uruchomić test — musi upaść**

```bash
cd server && .venv/bin/python manage.py test library.tests.test_import
```

Oczekiwane: `CommandError: Unknown command: 'import_poses'`.

- [ ] **Step 3: Napisać komendę**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab/server
mkdir -p library/management/commands
touch library/management/__init__.py library/management/commands/__init__.py
```

Utwórz `server/library/management/commands/import_poses.py`:

```python
"""
Wgranie katalogu pozycji z repo do bazy.

Po sprawdzeniu, że runda tam i z powrotem jest wierna, pliki
`src/poses/*/neutral.js` mogą zniknąć — baza staje się jedynym źródłem prawdy.
"""
import json
from pathlib import Path

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand

from library.models import Pose


class Command(BaseCommand):
    help = "Wgrywa pozycje ze zrzutu JSON (scripts/dump-poses.mjs)."

    def add_arguments(self, parser):
        parser.add_argument("plik", help="zrzut z npm run dump")
        parser.add_argument("--author", required=True, help="login instruktora-właściciela")

    def handle(self, *args, **options):
        author = User.objects.get(username=options["author"])
        items = json.loads(Path(options["plik"]).read_text(encoding="utf-8"))
        for item in items:
            Pose.objects.update_or_create(
                slug=item["id"],
                defaults={
                    "name": item["name"],
                    "category": item["category"],
                    "data": item,
                    "author": author,
                    # Katalog bazowy jest wspólny — każdy instruktor musi go widzieć.
                    "published": True,
                },
            )
        self.stdout.write(self.style.SUCCESS(f"Wgrano {len(items)} pozycji."))
```

- [ ] **Step 4: Uruchomić test — musi przejść**

```bash
cd server && .venv/bin/python manage.py test library.tests.test_import
```

Oczekiwane: `OK`.

- [ ] **Step 5: Napisać zrzut po stronie frontu**

Utwórz `scripts/dump-poses.mjs`:

```js
/**
 * Zrzut katalogu pozycji z repo do JSON — wejście dla `manage.py import_poses`.
 *
 * Idzie przez `poseToJSON`, nie przez `poseToSource`: generator kodu pomija
 * zera (ładnie w repo, stratnie w bazie — brak klucza to nie to samo co zero).
 *
 *   node scripts/dump-poses.mjs poses-dump.json
 */
import { writeFileSync } from 'node:fs';
import { POSES } from '../src/poses/index.js';
import { poseToJSON } from '../src/poses/schema.js';

const out = process.argv[2] ?? 'poses-dump.json';
writeFileSync(out, `${JSON.stringify(POSES.map(poseToJSON), null, 2)}\n`);
console.log(`${POSES.length} pozycji -> ${out}`);
```

Dopisz do `package.json` w `scripts`:

```json
    "dump": "node scripts/dump-poses.mjs",
```

- [ ] **Step 6: Przejść migrację od początku do końca ręcznie**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
npm run dump
cd server
.venv/bin/python manage.py createsuperuser --username rafal --email rkjozwiak@gmail.com
.venv/bin/python manage.py import_poses ../poses-dump.json --author rafal
.venv/bin/python manage.py shell -c "from library.models import Pose; print(Pose.objects.count(), [p.slug for p in Pose.objects.all()])"
```

Oczekiwane: `4 ['back-neutral', 'belly-neutral', 'head-down-neutral', 'sit-neutral']` (kolejność alfabetyczna, slugi wg `id` z plików).

- [ ] **Step 7: Commit**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
git add scripts/dump-poses.mjs package.json server/
git commit -m "Zrzut katalogu pozycji i komenda import_poses"
```

---

### Task 7: Front przechodzi na API

Zmienia się **wyłącznie `src/data/repo.js`** — po to powstał. Sygnatury zostają, `App.jsx` nie uczy się o sieci.

**Files:**
- Modify: `src/data/repo.js` (przepisanie), `vite.config.js`, `package.json`, `src/App.jsx`
- Create: `src/data/repo.test.mjs`, `src/ui/LoginGate.jsx`

**Interfaces:**
- Consumes: `/api/poses/`, `/api/clips/`, `/api/me/` z Tasks 3-5
- Produces (sygnatury bez zmian wobec dzisiejszych):
  - `listPoses() -> Promise<Pose[]>`, `savePose({name, category, pose}) -> Promise<{poses, id}>`, `removePose(id) -> Promise<Pose[]>`
  - `listClips() -> Promise<Clip[]>`, `saveTrack({name, clip}) -> Promise<{clips, id}>`, `removeTrack(id) -> Promise<Clip[]>`
  - nowe: `whoAmI() -> Promise<{authenticated, name}>`, klasa `ApiError` z polami `status` i `messages`

- [ ] **Step 1: Napisać failujące testy repo na podstawionym `fetch`**

Utwórz `src/data/repo.test.mjs`:

```js
/**
 * Testy warstwy dostępu do danych na podstawionym `fetch`.
 *
 * Bez sieci i bez przeglądarki: sprawdzamy kontrakt, nie serwer. Serwer ma
 * własne testy w `server/library/tests/`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { cookie: 'csrftoken=TOKEN123' };

const calls = [];
const stub = (handler) => {
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    return handler(url, options);
  };
};
const ok = (body) => ({ ok: true, status: 200, json: async () => body });

const POSE_DATA = {
  id: 'sit-fly',
  name: 'Sit fly',
  category: 'sit',
  body: { pitch: 0, roll: 0, yaw: 0 },
  joints: {},
  cues: [],
};

test('listPoses rozpakowuje pole data z rekordów', async () => {
  calls.length = 0;
  stub(async () => ok([{ slug: 'sit-fly', data: POSE_DATA }]));
  const { listPoses } = await import('./repo.js?1');
  const poses = await listPoses();
  assert.equal(poses.length, 1);
  assert.equal(poses[0].id, 'sit-fly');
  assert.equal(calls[0].url, '/api/poses/');
});

test('savePose wysyła name, nie id — slug nadaje serwer', async () => {
  calls.length = 0;
  stub(async (url, options) =>
    options.method === 'POST'
      ? { ok: true, status: 201, json: async () => ({ slug: 'sit-fly-2', data: { ...POSE_DATA, id: 'sit-fly-2' } }) }
      : ok([]),
  );
  const { savePose } = await import('./repo.js?2');
  const { id } = await savePose({ name: 'Sit fly', category: 'sit', pose: POSE_DATA });
  assert.equal(id, 'sit-fly-2');
  const post = calls.find((c) => c.options.method === 'POST');
  const body = JSON.parse(post.options.body);
  assert.equal(body.name, 'Sit fly');
  assert.equal(post.options.headers['X-CSRFToken'], 'TOKEN123');
});

test('błąd serwera leci jako ApiError ze statusem', async () => {
  stub(async () => ({
    ok: false,
    status: 400,
    json: async () => ({ data: ['joints: zmyślony staw'] }),
  }));
  const { savePose, ApiError } = await import('./repo.js?3');
  await assert.rejects(
    () => savePose({ name: 'Zła', category: 'sit', pose: POSE_DATA }),
    (err) => err instanceof ApiError && err.status === 400,
  );
});

test('removePose przy 409 niesie listę torów', async () => {
  stub(async () => ({
    ok: false,
    status: 409,
    json: async () => ({ detail: 'Pozycja jest używana w torach.', clips: ['carving'] }),
  }));
  const { removePose, ApiError } = await import('./repo.js?4');
  await assert.rejects(
    () => removePose('sit-fly'),
    (err) => err instanceof ApiError && err.status === 409 && err.body.clips[0] === 'carving',
  );
});
```

Dopisz do `package.json` w `scripts`:

```json
    "test:front": "node --test src/",
```

- [ ] **Step 2: Uruchomić testy — muszą upaść**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab && npm run test:front
```

Oczekiwane: `savePose` wysyła dziś do localStorage, więc `fetch` nie jest wołany — testy padają na braku wpisu w `calls` i na braku eksportu `ApiError`.

- [ ] **Step 3: Przepisać repo.js**

Nadpisz `src/data/repo.js`:

```js
import { definePose, poseToJSON } from '../poses/schema.js';
import { defineClip, clipToJSON } from '../anim/clip.js';

/**
 * Jedyne wejście aplikacji do zapisanych danych — teraz przez API.
 *
 * Sygnatury są te same, co w wersji na localStorage: `App.jsx` nie wie, że pod
 * spodem zmienił się świat. Po to ten plik powstał.
 *
 * Uwierzytelnianie idzie na sesyjnej cookie, bo front i API są same-origin
 * (w devie przez proxy Vite). Żadnego tokenu w localStorage.
 */
const API = '/api';

/** Błąd z serwera niosący status — 400 to zła poza, 403 brak logowania, 409 zajęta pozycja. */
export class ApiError extends Error {
  constructor(status, body) {
    super(`API ${status}`);
    this.status = status;
    this.body = body;
  }
}

const csrf = () => document.cookie.match(/(?:^|;\s*)csrftoken=([^;]*)/)?.[1] ?? '';

async function req(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf() },
    ...options,
  });
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({})));
  return res.status === 204 ? null : res.json();
}

/*
 * Cache listy zostaje z poprzedniej wersji: wołający dostają tablicę i sami
 * jej nie przeładowują. Teraz wypełnia go odpowiedź serwera.
 */
let poses = null;
let clips = null;

export async function whoAmI() {
  return req('/me/');
}

export async function listPoses() {
  if (!poses) {
    const records = await req('/poses/');
    // definePose waliduje: uszkodzony rekord wypada, reszta zostaje —
    // tak samo, jak robił to store na localStorage.
    poses = records.flatMap((r) => {
      try {
        return [definePose({ ...r.data, custom: true })];
      } catch {
        return [];
      }
    });
  }
  return poses;
}

export async function savePose({ name, category, pose }) {
  const record = await req('/poses/', {
    method: 'POST',
    body: JSON.stringify({
      name,
      category,
      // `id` nadaje serwer — wysyłamy placeholder, którego i tak nadpisze.
      data: poseToJSON({ ...pose, id: 'nowa', name, category }),
    }),
  });
  const saved = definePose({ ...record.data, custom: true });
  poses = [...(await listPoses()).filter((p) => p.id !== saved.id), saved];
  return { poses, id: saved.id };
}

export async function removePose(id) {
  await req(`/poses/${id}/`, { method: 'DELETE' });
  poses = (await listPoses()).filter((p) => p.id !== id);
  return poses;
}

export async function listClips() {
  if (!clips) {
    const records = await req('/clips/');
    clips = records.flatMap((r) => {
      try {
        return [defineClip(r.data)];
      } catch {
        return [];
      }
    });
  }
  return clips;
}

export async function saveTrack({ name, clip }) {
  const record = await req('/clips/', {
    method: 'POST',
    body: JSON.stringify({ label: name, data: clipToJSON({ ...clip, id: 'nowy' }) }),
  });
  const saved = defineClip(record.data);
  clips = [...(await listClips()).filter((c) => c.id !== saved.id), saved];
  return { clips, id: saved.id };
}

export async function removeTrack(id) {
  await req(`/clips/${id}/`, { method: 'DELETE' });
  clips = (await listClips()).filter((c) => c.id !== id);
  return clips;
}
```

- [ ] **Step 4: Uruchomić testy — muszą przejść**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab && npm run test:front
```

Oczekiwane: 4 testy `pass`.

- [ ] **Step 5: Wpiąć proxy w Vite**

W `vite.config.js`, w bloku `server`, dopisz pod `host: true`:

```js
    /*
     * Front i API na jednym origin także w devie. Dzięki temu sesyjna cookie
     * i CSRF zachowują się dokładnie tak, jak na produkcji — i odpada
     * django-cors-headers, którego wtedy nie potrzebujemy nigdzie.
     */
    proxy: {
      '/api': 'http://localhost:8000',
      '/accounts': 'http://localhost:8000',
    },
```

- [ ] **Step 6: Dodać bramkę logowania**

Utwórz `src/ui/LoginGate.jsx`:

```jsx
import { useEffect, useState } from 'react';
import { whoAmI } from '../data/repo.js';

/**
 * Bramka logowania.
 *
 * Bez niej wyłączony serwer albo wygasła sesja dają białą stronę: `listPoses`
 * rzuca, React nie ma co narysować. Tutaj to jest komunikat i przycisk.
 */
export function LoginGate({ children }) {
  const [state, setState] = useState({ status: 'sprawdzam' });

  useEffect(() => {
    whoAmI()
      .then((me) => setState({ status: me.authenticated ? 'wpuszczony' : 'obcy', me }))
      .catch(() => setState({ status: 'brak-serwera' }));
  }, []);

  if (state.status === 'wpuszczony') return children;

  return (
    <div className="gate">
      {state.status === 'sprawdzam' && <p>Sprawdzam sesję…</p>}
      {state.status === 'obcy' && (
        <>
          <h1>tunnel.lab</h1>
          <p>Zaloguj się kontem instruktora.</p>
          <a className="btn" href="/accounts/google/login/">Zaloguj przez Google</a>
        </>
      )}
      {state.status === 'brak-serwera' && (
        <>
          <h1>Serwer nie odpowiada</h1>
          <p>Uruchom backend i odśwież stronę.</p>
        </>
      )}
    </div>
  );
}
```

W `src/App.jsx` opakuj eksportowany komponent. Znajdź `export default function App(` i zmień nazwę na `function Studio(`, a na końcu pliku dopisz:

```jsx
export default function App() {
  return (
    <LoginGate>
      <Studio />
    </LoginGate>
  );
}
```

oraz import na górze pliku:

```jsx
import { LoginGate } from './ui/LoginGate.jsx';
```

- [ ] **Step 7: Sprawdzić w przeglądarce**

```bash
cd server && .venv/bin/python manage.py runserver 8000 &
cd .. && npm run dev
```

Sprawdź trzy stany, po kolei:

1. **Niezalogowany** — `http://localhost:5174/` pokazuje „Zaloguj przez Google".
2. **Zalogowany** — bez konfigurowania Google da się to sprawdzić przez panel:
   nadaj superuserowi hasło (`.venv/bin/python manage.py changepassword rafal`),
   zaloguj się na `http://localhost:5174/admin/` (proxy Vite przepuszcza `/admin`
   dopiero po dopisaniu go do proxy — zamiast tego wejdź na
   `http://localhost:8000/admin/`, cookie sesyjna jest wspólna dla `localhost`),
   po czym wróć na `http://localhost:5174/`. Widać cztery pozycje z bazy.
3. **Serwer wyłączony** — ubij backend i odśwież: ma być „Serwer nie odpowiada",
   nie biała strona.

- [ ] **Step 8: Uruchomić pełną weryfikację i commit**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
npm run verify && npm run build && npm run test:front
git add src/ vite.config.js package.json
git commit -m "Front na API: repo.js na fetch, proxy Vite, bramka logowania"
```

---

### Task 8: Nieudany zapis nie kasuje pracy

Sieć zawodzi tak, jak localStorage nie zawodził. Bez tego jedno kichnięcie Wi-Fi kosztuje instruktora kwadrans przy suwakach.

**Files:**
- Modify: `src/data/repo.js`
- Modify: `src/data/repo.test.mjs`

**Interfaces:**
- Consumes: `read`, `write` z `src/data/store.js` (już istnieją), `ApiError` z Task 7
- Produces: `pendingPose() -> Pose | null` — kopia awaryjna ostatniego nieudanego zapisu pozycji; czyszczona po udanym zapisie

- [ ] **Step 1: Dopisać failujące testy**

Dopisz na końcu `src/data/repo.test.mjs`:

```js
test('nieudany zapis odkłada kopię awaryjną', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  stub(async () => {
    throw new TypeError('Failed to fetch');
  });
  const { savePose, pendingPose } = await import('./repo.js?5');
  await assert.rejects(() => savePose({ name: 'Sit fly', category: 'sit', pose: POSE_DATA }));
  assert.equal(pendingPose().name, 'Sit fly');
});

test('udany zapis czyści kopię awaryjną', async () => {
  const store = new Map([['tunnel-lab.pending.v1', JSON.stringify({ name: 'stara' })]]);
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  stub(async (url, options) =>
    options.method === 'POST'
      ? { ok: true, status: 201, json: async () => ({ slug: 'sit-fly', data: POSE_DATA }) }
      : ok([]),
  );
  const { savePose, pendingPose } = await import('./repo.js?6');
  await savePose({ name: 'Sit fly', category: 'sit', pose: POSE_DATA });
  assert.equal(pendingPose(), null);
});
```

- [ ] **Step 2: Uruchomić testy — muszą upaść**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab && npm run test:front
```

Oczekiwane: `pendingPose is not a function`.

- [ ] **Step 3: Dopisać kopię awaryjną**

W `src/data/repo.js` dopisz import i funkcje:

```js
import { read, write } from './store.js';

/*
 * Kopia awaryjna nieudanego zapisu.
 *
 * localStorage jako brudnopis wraca tu w jedynej roli, jaka mu została:
 * gdy serwer nie odpowiada, ułożona pozycja ma przetrwać zamknięcie karty.
 * Reużywamy istniejący store z `store.js` — zero nowego kodu na zapis.
 */
const PENDING = 'tunnel-lab.pending.v1';

export const pendingPose = () => read(PENDING, null);
```

i owiń ciało `savePose` tak:

```js
export async function savePose({ name, category, pose }) {
  const data = poseToJSON({ ...pose, id: 'nowa', name, category });
  let record;
  try {
    record = await req('/poses/', {
      method: 'POST',
      body: JSON.stringify({ name, category, data }),
    });
  } catch (err) {
    write(PENDING, { name, category, data });
    throw err;
  }
  write(PENDING, null);
  const saved = definePose({ ...record.data, custom: true });
  poses = [...(await listPoses()).filter((p) => p.id !== saved.id), saved];
  return { poses, id: saved.id };
}
```

Uwaga: `read(PENDING, null)` po `write(PENDING, null)` zwróci `null`, bo `JSON.parse('null')` to `null` — testy to przypinają.

- [ ] **Step 4: Uruchomić testy — muszą przejść**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab && npm run test:front
```

Oczekiwane: 6 testów `pass`.

- [ ] **Step 5: Pokazać kopię w UI**

W `src/App.jsx`, w komponencie `Studio`, obok istniejącego `useEffect` wczytującego dane dopisz:

```jsx
  // Nieudany zapis z poprzedniej sesji: instruktor ma wiedzieć, że coś czeka.
  const [pending] = useState(() => pendingPose());
```

i w JSX, tuż nad `<ControlPanel`, wstaw:

```jsx
      {pending && (
        <p className="warning">
          Poprzedni zapis „{pending.name}" nie doszedł do serwera. Ułóż ją ponownie i zapisz.
        </p>
      )}
```

wraz z importem `pendingPose` z `./data/repo.js`.

- [ ] **Step 6: Commit**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
npm run build && npm run test:front
git add src/
git commit -m "Nieudany zapis zostawia kopię awaryjną zamiast gubić pracę"
```

---

### Task 9: `verify-poses` na zrzucie z API

Geometria pozycji z bazy ma przechodzić te same cztery warstwy testów, co pozycje z repo. Bez tego po migracji nikt już niczego nie mierzy.

**Files:**
- Modify: `scripts/verify-poses.mjs`, `README.md`

**Interfaces:**
- Consumes: format zrzutu z Task 6 (tablica obiektów `poseToJSON`)
- Produces: `node scripts/verify-poses.mjs --poses <plik.json>` — te same testy na innym źródle

- [ ] **Step 1: Dopisać drugie źródło pozycji**

W `scripts/verify-poses.mjs` zamień `import { POSES } from '../src/poses/index.js';` na:

```js
import { POSES as REPO_POSES } from '../src/poses/index.js';
import { definePose } from '../src/poses/schema.js';

/*
 * Drugie źródło pozycji: zrzut z API.
 *
 * Po migracji baza jest źródłem prawdy, a repo trzyma najwyżej katalog
 * startowy. Weryfikator musi umieć zmierzyć jedno i drugie, inaczej pozycje
 * ułożone przez instruktorów nigdy nie przechodzą testów geometrii.
 *
 *   node scripts/verify-poses.mjs --poses poses-dump.json
 */
const flag = process.argv.indexOf('--poses');
const POSES =
  flag === -1
    ? REPO_POSES
    : JSON.parse(fs.readFileSync(process.argv[flag + 1], 'utf8')).map(definePose);
```

- [ ] **Step 2: Uruchomić na obu źródłach**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
npm run verify
npm run dump && node scripts/verify-poses.mjs --poses poses-dump.json
```

Oczekiwane: oba przebiegi zielone i **identyczne** w liczbie sprawdzonych pozycji — zrzut jest wierny.

- [ ] **Step 3: Kontrola negatywna**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
python3 - <<'PY'
import json
poses = json.load(open('poses-dump.json'))
poses[0]['body']['pitch'] += 60          # celowo psujemy geometrię
json.dump(poses, open('/tmp/zly-dump.json','w'))
PY
node scripts/verify-poses.mjs --poses /tmp/zly-dump.json; echo "kod wyjścia: $?"
```

Oczekiwane: **niezerowy kod wyjścia** i raport wskazujący zepsutą pozycję. Jeśli przechodzi na zielono, drugie źródło nie jest naprawdę mierzone — napraw, zanim ruszysz dalej.

- [ ] **Step 4: Opisać w README**

Dopisz do `README.md` sekcję:

```markdown
## Backend

Serwer Django (`server/`) trzyma pozycje i tory; instruktorzy logują się kontem Google.

    cd server
    .venv/bin/python manage.py migrate
    .venv/bin/python manage.py runserver 8000

Front (`npm run dev`, port 5174) proxuje `/api` i `/accounts` na `:8000`, więc jest
same-origin i działa na sesyjnej cookie — bez CORS i bez tokenów w localStorage.

Konto instruktora zakłada się w `/admin` z jego adresem Gmail, z `is_staff=True`
i w grupie `instruktorzy`. Logowanie przez Google tylko łączy się z takim kontem
i **nigdy nie tworzy nowego** — a łączy wyłącznie wtedy, gdy Google potwierdzi,
że adres jest zweryfikowany.

Sekrety z env: `SECRET_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOWED_HOSTS`.

Katalog startowy do bazy:

    npm run dump
    cd server && .venv/bin/python manage.py import_poses ../poses-dump.json --author <login>

Weryfikator umie zmierzyć jedno i drugie źródło:

    npm run verify                                        # pozycje z repo
    node scripts/verify-poses.mjs --poses poses-dump.json  # pozycje z bazy
```

- [ ] **Step 5: Commit**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
git add scripts/verify-poses.mjs README.md
git commit -m "Weryfikator mierzy też pozycje ze zrzutu API; README o backendzie"
```

---

## Po wdrożeniu: co zostaje do decyzji

- **Kiedy skasować `src/poses/*/neutral.js`.** Dopiero gdy runda `dump -> import -> API -> verify` przejdzie u Ciebie na oczach. Plan tego nie robi automatycznie, bo to jednokierunkowa decyzja.
- **Postgres zamiast SQLite** — zmiana `DATABASES` w settings, nic więcej.
- **Wdrożenie na VPS** — gunicorn + nginx + systemd, poza tym planem.

---

### Task 10: Tłumaczenia (i18n)

Źródło jest angielskie, instruktor ma widzieć polski. Django robi to warstwą
tłumaczeń, a nie polskimi stringami wpisanymi w kod.

**Files:**
- Modify: `server/config/settings.py`, `server/library/models.py`, `server/library/serializers.py`, `server/library/views.py`, `server/library/management/commands/import_poses.py`, `server/templates/accounts/access-denied.html`
- Create: `server/locale/pl/LC_MESSAGES/django.po` (generowany), `django.mo` (kompilowany)

**Interfaces:**
- Consumes: wszystkie teksty dla użytkownika z Tasks 1-6
- Produces: polski interfejs bez ani jednego polskiego literału w kodzie Pythona

- [ ] **Step 1: Owinąć teksty dla użytkownika**

Każdy string, który zobaczy człowiek, przechodzi przez `gettext_lazy`:

```python
from django.utils.translation import gettext_lazy as _
```

Miejsca do owinięcia (angielskie msgid zostają w kodzie):
- `Record.published` → `verbose_name=_("publicly visible")`
- `ClipSerializer` → `_("unknown pose: %(slug)s")`
- `PoseViewSet.destroy` → `_("Pose is used by clips.")`
- `import_poses` → `_("Imported %(count)d poses.")`
- `access-denied.html` → `{% load i18n %}` i `{% translate "..." %}`

Dopisz też `LOCALE_PATHS = [BASE_DIR / "locale"]` do `settings.py`.

- [ ] **Step 2: Wygenerować katalog i przetłumaczyć**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab/server
mkdir -p locale
.venv/bin/python manage.py makemessages -l pl
```

Uzupełnij `msgstr` w `locale/pl/LC_MESSAGES/django.po` po polsku, po czym:

```bash
.venv/bin/python manage.py compilemessages
```

- [ ] **Step 3: Sprawdzić, że tłumaczenie działa**

```bash
.venv/bin/python manage.py shell -c "
from django.utils.translation import activate, gettext as _
activate('pl')
print(_('Pose is used by clips.'))
"
```

Oczekiwane: polski tekst. Jeśli wraca angielski, `.mo` nie zostało skompilowane
albo `LOCALE_PATHS` nie wskazuje na `server/locale`.

- [ ] **Step 4: Commit**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
git add server/
git commit -m "Polish translations via Django i18n; English msgids in source"
```

---

### Task 11: Backend w kontenerze

Wdrożenie na VPS bez stawiania Pythona i systemd ręcznie. **Nie dotyka kodu
aplikacji** — sam obraz i kompozycja.

**Files:**
- Create: `server/Dockerfile`, `server/.dockerignore`, `compose.yml`
- Modify: `server/requirements.txt` (dochodzi `gunicorn`), `server/config/settings.py` (ścieżka bazy z env), `README.md`

- [ ] **Step 1: Dockerfile**

```dockerfile
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

# gettext jest potrzebny do compilemessages (Task 10)
RUN apt-get update && apt-get install -y --no-install-recommends gettext \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN python manage.py compilemessages

# Baza leży na wolumenie, nie w warstwie obrazu - inaczej ginie przy każdym deployu.
VOLUME /data
ENV DB_PATH=/data/db.sqlite3

CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3"]
```

- [ ] **Step 2: Ścieżka bazy z env**

W `server/config/settings.py` podmień wartość `DATABASES["default"]["NAME"]` na:

```python
"NAME": os.environ.get("DB_PATH", BASE_DIR / "db.sqlite3"),
```

Bez tego kontener pisze do warstwy obrazu i baza znika przy `docker compose up --build`.

- [ ] **Step 3: compose.yml**

```yaml
services:
  api:
    build: ./server
    ports: ["8000:8000"]
    volumes: ["tunnel-db:/data"]
    environment:
      SECRET_KEY: ${SECRET_KEY:?ustaw SECRET_KEY}
      DEBUG: "0"
      ALLOWED_HOSTS: ${ALLOWED_HOSTS:-localhost}
      GOOGLE_CLIENT_ID: ${GOOGLE_CLIENT_ID:?}
      GOOGLE_CLIENT_SECRET: ${GOOGLE_CLIENT_SECRET:?}
    restart: unless-stopped

volumes:
  tunnel-db:
```

`:?` sprawia, że brak sekretu wywala start, zamiast wstać z pustym kluczem.

- [ ] **Step 4: Sprawdzić, że wstaje i przeżywa przebudowę**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
export SECRET_KEY=test GOOGLE_CLIENT_ID=x GOOGLE_CLIENT_SECRET=y
docker compose up -d --build
docker compose exec api python manage.py migrate
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8000/api/poses/
docker compose up -d --build
docker compose exec api python manage.py shell -c "from library.models import Pose; print(Pose.objects.count())"
```

Oczekiwane: `200`, a licznik pozycji **taki sam po przebudowie** — to jest test
wolumenu. Jeśli spada do zera, baza siedzi w obrazie i `VOLUME` / `DB_PATH` są źle wpięte.

- [ ] **Step 5: Commit**

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
git add server/Dockerfile server/.dockerignore compose.yml server/requirements.txt server/config/settings.py README.md
git commit -m "Backend w kontenerze: gunicorn, wolumen na bazę, sekrety z env"
```

---

### Task 12: nginx, TLS z Let's Encrypt i serwowanie frontu

Backend stoi w kontenerze, ale `dist/` nie serwuje nic i nie ma HTTPS. To zadanie
domyka wdrożenie: jeden origin dla frontu i API, certyfikat odnawiany sam.

**Dlaczego nginx, a nie Django z whitenoise:** nginx i tak jest potrzebny do TLS,
bo backend ma już `SECURE_SSL_REDIRECT` i `SECURE_PROXY_SSL_HEADER` i zakłada
proxy terminujące szyfrowanie. Skoro wchodzi, serwowanie `dist/` to pięć linii.

**Odrzucona alternatywa:** Caddy robi ACME sam i miałby jakieś 1/3 tej konfiguracji,
bez certbota i bez pętli odnawiania. Jeśli nie masz przywiązania do nginxa, warto
rozważyć podmianę PRZED wdrożeniem tego zadania — potem migracja kosztuje więcej.

**Files:**
- Create: `web/Dockerfile`, `web/nginx.conf`, `web/.dockerignore`
- Modify: `compose.yml`, `server/config/settings.py`, `README.md`, `.gitignore`

**Interfaces:**
- Consumes: obraz `api` z Taska 11, `dist/` z `npm run build`
- Produces: usługi `web` (nginx) i `certbot`; jeden origin `https://<DOMENA>`

**Wymagania wstępne — bez nich to zadanie nie ma sensu:**
- Domena wskazująca A/AAAA na IP tego VPS-a (Let's Encrypt sprawdza to realnie).
- Porty 80 i 443 otwarte z internetu.
- W Google Cloud Console dopisany redirect URI:
  `https://<DOMENA>/accounts/google/login/callback/`

- [ ] **Step 1: Obraz frontu — build i serwowanie w jednym**

Utwórz `web/Dockerfile`. Dwuetapowy, żeby `dist/` powstawało odtwarzalnie,
a nie było wnoszone z laptopa:

```dockerfile
FROM node:22-slim AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
```

Utwórz `web/.dockerignore` z `node_modules`, `dist`, `server`, `.git`,
`.superpowers` — kontekst budowania to katalog główny repo, więc bez tego
wjedzie tam wszystko.

- [ ] **Step 2: Konfiguracja nginxa**

Utwórz `web/nginx.conf`. Dwa bloki: `:80` obsługuje wyzwanie ACME i przekierowuje
resztę, `:443` robi robotę.

```nginx
server {
    listen 80;
    server_name _;

    # Wyzwanie ACME MUSI iść po HTTP i NIE MOŻE być przekierowane —
    # inaczej certbot nigdy nie potwierdzi domeny.
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl;
    http2 on;
    server_name _;

    ssl_certificate     /etc/letsencrypt/live/DOMENA/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/DOMENA/privkey.pem;

    # Backend rozpoznaje HTTPS wyłącznie po tym nagłówku (SECURE_PROXY_SSL_HEADER).
    # Bez niego Django widzi zwykłe HTTP i przekierowuje w kółko.
    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;

    location /api/      { proxy_pass http://api:8000; }
    location /accounts/ { proxy_pass http://api:8000; }
    location /admin/    { proxy_pass http://api:8000; }
    location /static/   { proxy_pass http://api:8000; }

    # Front na końcu: `try_files` z odwrotem na index.html obsługuje trasy SPA.
    # Ten blok musi być OSTATNI — inaczej połknie /api i klient dostanie HTML
    # zamiast JSON-a.
    location / {
        root /usr/share/nginx/html;
        try_files $uri $uri/ /index.html;
    }
}
```

Podmień `DOMENA` na swoją w obu ścieżkach do certyfikatu.

- [ ] **Step 3: Django musi zaufać domenie**

W `server/config/settings.py`, w bloku `if not DEBUG:`, dopisz:

```python
    # Django 4+ sprawdza Origin przy POST przez HTTPS. Bez tego każdy zapis
    # z przeglądarki wraca jako 403, mimo poprawnego tokenu CSRF.
    CSRF_TRUSTED_ORIGINS = [f"https://{h}" for h in ALLOWED_HOSTS if h not in ("localhost", "127.0.0.1")]
```

`ALLOWED_HOSTS` musi zawierać domenę — ustawiasz je w `compose.yml` przez env.

- [ ] **Step 4: Usługi w compose**

W `compose.yml` dopisz obok `api`:

```yaml
  web:
    build:
      context: .
      dockerfile: web/Dockerfile
    ports: ["80:80", "443:443"]
    volumes:
      - certs:/etc/letsencrypt:ro
      - acme:/var/www/certbot:ro
    depends_on: [api]
    restart: unless-stopped

  certbot:
    image: certbot/certbot:latest
    volumes:
      - certs:/etc/letsencrypt
      - acme:/var/www/certbot
    # Pętla odnawiania: certbot sam sprawdza, czy certyfikat dożywa 30 dni.
    entrypoint: /bin/sh -c 'trap exit TERM; while :; do certbot renew --webroot -w /var/www/certbot --quiet; sleep 12h & wait $${!}; done'
    restart: unless-stopped
```

i do listy `volumes` dopisz `certs:` oraz `acme:`.

`ALLOWED_HOSTS` w usłudze `api` ustaw na swoją domenę.

- [ ] **Step 5: Pierwszy certyfikat — problem jajka i kury**

nginx nie wstanie z blokiem `:443`, bo certyfikatu jeszcze nie ma; certbot nie
wystawi certyfikatu, bo nginx nie odpowiada na wyzwanie. **To jest najczęstszy
sposób, w jaki to wdrożenie się wykłada.** Kolejność, która działa:

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
# 1. Tymczasowo zakomentuj CAŁY blok server :443 w web/nginx.conf
docker compose up -d --build web
# 2. Wystaw certyfikat (podmień domenę i adres e-mail)
docker compose run --rm certbot certonly --webroot -w /var/www/certbot \
  -d <DOMENA> --email <TWÓJ-EMAIL> --agree-tos --no-eff-email
# 3. Odkomentuj blok :443 i przeładuj
docker compose up -d --build web
docker compose up -d api
```

- [ ] **Step 6: Weryfikacja — pięć sprawdzeń, każde potrafi upaść**

```bash
D=<DOMENA>
# 1. HTTP przekierowuje na HTTPS
curl -s -o /dev/null -w "przekierowanie: %{http_code} -> %{redirect_url}\n" http://$D/
# 2. Front się serwuje
curl -s -o /dev/null -w "front: %{http_code} %{content_type}\n" https://$D/
# 3. KONTROLA NEGATYWNA kolejności bloków: API musi zwrócić JSON, nie HTML.
#    Jeśli content_type to text/html, `location /` połknęło /api.
curl -s -o /dev/null -w "api: %{http_code} %{content_type}\n" https://$D/api/poses/
# 4. Style admina (jedyna droga do zakładania kont instruktorów)
curl -s -o /dev/null -w "admin css: %{http_code} %{content_type}\n" https://$D/static/admin/css/base.css
# 5. KONTROLA ODNAWIANIA — bez niej dowiesz się za 90 dni, w najgorszym momencie
docker compose run --rm certbot renew --webroot -w /var/www/certbot --dry-run
```

Oczekiwane: `301` na https, `200 text/html` dla frontu, **`200 application/json`**
dla API, `200 text/css` dla stylów, oraz `Congratulations, all simulated renewals
succeeded` z ostatniego.

Na koniec sprawdź w przeglądarce logowanie Google — to jedyna rzecz, której curl
nie potwierdzi, a redirect URI w Google Cloud Console musi zgadzać się co do znaku.

- [ ] **Step 7: README i commit**

Dopisz do `README.md` sekcję o wdrożeniu: wymagania wstępne, kolejność z kroku 5
(z wyraźnym ostrzeżeniem o jajku i kurze) i pięć sprawdzeń z kroku 6.

```bash
cd /home/rjozwiak/workspace/priv/tunnel.lab
git add web/ compose.yml server/config/settings.py README.md .gitignore
git commit -m "nginx z TLS od Let's Encrypt; front i API na jednym origin"
```

## Czego to zadanie świadomie NIE robi

- **Nie stawia frontu na osobnej domenie ani CDN-ie.** Jeden origin to powód,
  dla którego w całym projekcie nie ma ani linijki CORS-a. Rozdzielenie oznacza
  powrót do `SameSite=None`, konfiguracji CORS i tokenów.
- **Nie automatyzuje pierwszego wystawienia certyfikatu.** Robi się je raz,
  a skrypt do jednorazowej czynności to kod do utrzymywania bez powodu.
- **Nie dokłada monitoringu ani logów.** Osobna decyzja.
