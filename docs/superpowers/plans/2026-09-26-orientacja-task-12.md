# Task 12: zapis `orientation` zamiast kategorii — plan wykonania

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pozycja zapisuje swoją orientację ciała w `data.orientation` (źródło prawdy dla fizyki), a stara
`category` zostaje już tylko lustrem na starej liście dla kodu po rollbacku.

**Architecture:** Serwer liczy orientację jedną regułą (`pose_orientation`): kategoria z admina (`kind`)
wygrywa, potem `data.orientation`, na końcu stara `category` przez alias. Z orientacji liczy lustro
`category = legacy_category(orientation)`. Migracja `0008` dopisuje `data.orientation` istniejącym
rekordom i przywraca `side` do orientacji kategorii. Front wysyła orientację kategorii w
`data.orientation`, a szkice w repo niosą `orientation` zamiast `category`.

**Tech Stack:** Django 5.2 + DRF (serwer, `server/library/`), React + Vite (front), JSON Schema generowany
z `scripts/gen-schema.mjs`, testy: `python manage.py test`, `node --test`, Playwright.

**Spec:** `docs/superpowers/specs/2026-09-23-sekwencja-figury-design.md` (ustalenie 1, „Pose — zmiana”,
„Wdrożenie” pkt 3) i `docs/superpowers/specs/2026-09-25-pasek-boczny-v2-design.md` (D3, KT5, KT11,
„Wdrożenie” pkt 6). Lista wymagań: `docs/superpowers/plans/2026-09-23-sekwencja-etap-a.md`, „Task 12”;
korekty po v2: `docs/handoff.md`, „Task 12 po v2”.

## Global Constraints

- Gałąź `claude/orientacja` od `main` (już założona). Commity po polsku, z linią
  `Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>`.
- Orientacje: `belly | back | head-up | head-down | side | door` (ustalenie 1).
- Lustro na starej liście (`CATEGORIES = belly, back, sit, head-down, dynamic, door`):
  `head-up → sit`, `side → belly`, reszta bez zmian. Kolumna `category` i `data.category` ZAWSZE na tej
  liście — stary kod po rollbacku jej wymaga (spec, „Wdrożenie” pkt 3).
- Rollback = ponowne odpalenie poprzedniego zielonego pipeline'u: stary kod (v3 z `main`) na NOWYM
  schemacie bazy. Stara migracja nie cofa `0008` (nie zna jej).
- Kolejność w CI bez zmian: `migrate` → restart serwera → front.
- `orientationOf`, `definePose` i fizyka (`windIdle.js`) dalej czytają stare rekordy z samą `category`.
- Serwer: linie ≤ 100 znaków (`ruff check server`, migracje wyłączone z ruffa), testy API przez
  `force_login`.
- Komentarze i nazwy po polsku, w stylu otaczającego kodu.

## Review Focus

1. **Stary front v3 w oknie wdrożenia** (otwarta karta) zapisuje Pozycję z `kind` i `category`, ale bez
   `data.orientation` → serwer ma dopisać orientację z `kind`, nie zwracać 400. Test: Task 1,
   `test_old_front_payload_gets_orientation_from_kind`.
2. **Kopia awaryjna sprzed Taska 12** w `localStorage` (`{name, category, data}` bez `kind` i bez
   `orientation`) ponowiona po wdrożeniu → orientacja z aliasu `category` (`sit → head-up`). Test: Task 1,
   `test_pending_copy_without_kind_uses_category_alias`.
3. **Deploy co wdrożenie importuje `poses-dump.json`** na produkcji na rekordy, którym właściciel ustawił
   `kind` w adminie → `kind` wygrywa z orientacją ze zrzutu, a nie jest przez nią nadpisywany. Test:
   Task 1, `test_reimport_keeps_orientation_from_kind`; zrzut ze starą `category`: Task 3,
   `scripts/dump-poses.test.mjs`.
4. **Migracja `0008`** nie rusza `category` (stary front ją czyta) ani `updated` (lista „ostatnio
   zmienione”), a rekord z `kind` dostaje orientację kategorii, nie aliasu. Test: Task 2,
   `test_category_and_updated_untouched`, `test_kind_wins_over_category`.
5. **Kategoria `side` z admina** → `category` „belly” (stary front ją wczyta), `data.orientation`
   „side”. Test: Task 2, `test_side_kind_mirrors_to_belly`.

---

### Task 1: Serwer — `data.orientation` przy każdym zapisie, `category` jako lustro

**Files:**
- Modify: `server/library/models.py:91-100` (`LEGACY_CATEGORY`, nowa `pose_orientation`),
  `server/library/models.py:151-180` (`Pose.orientation` komentarz, `Pose.clean`)
- Modify: `server/library/serializers.py:57-90` (`PoseSerializer.Meta`, `validate`)
- Modify: `server/library/admin.py:17-33` (`category` tylko do odczytu)
- Modify: `server/library/management/commands/import_poses.py:40-50`
- Create: `server/library/tests/test_api_orientation.py`
- Modify tests: `server/library/tests/test_models.py:99-113`, `server/library/tests/test_import.py:32-34`,
  `server/library/tests/test_api_pose_kinds.py:63-66`, `server/library/tests/test_api_formations.py`

**Interfaces:**
- Produces: `library.models.pose_orientation(kind, data, category) -> str` (kind: `PoseKind | None`,
  data: `dict`, category: `str`); `library.models.legacy_category(orientation) -> str` z
  `LEGACY_CATEGORY = {"head-up": "sit", "side": "belly"}`. Po zapisie każdego `Pose`:
  `pose.data["orientation"] == pose.orientation` i `pose.category == legacy_category(pose.orientation)`.

- [ ] **Step 1: Napisz testy, które padną**

Utwórz `server/library/tests/test_api_orientation.py`:

```python
"""Zapis orientacji Pozycji (Task 12): `data.orientation` zawsze, `category` jako lustro."""
import json
import tempfile
from pathlib import Path

from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import TestCase

from library.models import Pose, PoseKind
from library.tests.test_validate import POSE_DATA


class PoseOrientationApiTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.client.force_login(self.alice)

    def save(self, name="Sit fly", **fields):
        # POSE_DATA to dane starego frontu: `category: belly`, bez `orientation`.
        payload = {"name": name, "data": POSE_DATA, **fields}
        return self.client.post("/api/poses/", payload, content_type="application/json")

    def test_new_front_orientation_lands_in_data_and_column(self):
        res = self.save(kind="head-up", data={**POSE_DATA, "orientation": "head-up"})
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertEqual(body["data"]["orientation"], "head-up")
        self.assertEqual((body["category"], body["data"]["category"]), ("sit", "sit"))
        self.assertEqual(Pose.objects.get().orientation, "head-up")

    def test_category_is_optional(self):
        res = self.save(kind="back", data={**POSE_DATA, "orientation": "back"})
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["category"], "back")

    def test_old_front_payload_gets_orientation_from_kind(self):
        # Review Focus 1: v3 wysyła `kind` i `category`, a `data` bez `orientation`.
        body = self.save(category="belly", kind="head-down").json()
        self.assertEqual(body["data"]["orientation"], "head-down")
        self.assertEqual(body["category"], "head-down")

    def test_pending_copy_without_kind_uses_category_alias(self):
        # Review Focus 2: kopia awaryjna sprzed Taska 12 — tylko `category`.
        body = self.save(category="sit", data={**POSE_DATA, "category": "sit"}).json()
        self.assertEqual(body["data"]["orientation"], "head-up")
        self.assertEqual(body["category"], "sit")

    def test_data_orientation_wins_over_category_without_kind(self):
        body = self.save(category="belly", data={**POSE_DATA, "orientation": "back"}).json()
        self.assertEqual((body["category"], body["data"]["orientation"]), ("back", "back"))

    def test_kind_wins_over_data_orientation(self):
        body = self.save(kind="door", data={**POSE_DATA, "orientation": "belly"}).json()
        self.assertEqual(body["data"]["orientation"], "door")

    def test_no_orientation_anywhere_is_400(self):
        # Kontrola negatywna: bez `kind`, `category` i `data.orientation` rekord nie powstaje.
        data = {k: v for k, v in POSE_DATA.items() if k != "category"}
        res = self.save(data=data)
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Pose.objects.count(), 0)

    def test_non_object_data_is_400_not_500(self):
        res = self.save(data=["nie", "obiekt"])
        self.assertEqual(res.status_code, 400)


class PoseOrientationModelTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")

    def test_admin_kind_change_moves_orientation_category_and_data(self):
        # KT11: przegląd Pozycji z `kind = NULL` w adminie — ustawienie kategorii naprawia wszystko.
        pose = Pose.objects.create(slug="hu-inface", name="HU inface", category="belly",
                                   data=POSE_DATA, author=self.alice)
        self.assertEqual(pose.data["orientation"], "belly")
        pose.kind = PoseKind.objects.get(slug="head-up")
        pose.save()
        pose.refresh_from_db()
        self.assertEqual((pose.orientation, pose.category), ("head-up", "sit"))
        self.assertEqual((pose.data["orientation"], pose.data["category"]), ("head-up", "sit"))


class ImportOrientationTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com")

    def load_dump(self, items):
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
            json.dump(items, fh)
            path = fh.name
        try:
            call_command("import_poses", path, author="alice")
        finally:
            Path(path).unlink()

    def test_dump_without_category_imports(self):
        item = {k: v for k, v in POSE_DATA.items() if k != "category"}
        self.load_dump([{**item, "orientation": "head-up"}])
        pose = Pose.objects.get(slug="belly-neutral")
        self.assertEqual((pose.orientation, pose.category), ("head-up", "sit"))

    def test_reimport_keeps_orientation_from_kind(self):
        # Review Focus 3: deploy importuje zrzut co wdrożenie; kategoria z admina zostaje.
        self.load_dump([{**POSE_DATA, "orientation": "belly"}])
        pose = Pose.objects.get()
        pose.kind = PoseKind.objects.get(slug="back")
        pose.save()
        self.load_dump([{**POSE_DATA, "orientation": "belly"}])
        pose.refresh_from_db()
        self.assertEqual((pose.kind.slug, pose.orientation, pose.data["orientation"]),
                         ("back", "back", "back"))
```

Dopisz w `server/library/tests/test_api_formations.py`, w klasie `FormationApiTest`, pod
`test_figure_fields_round_trip` (zaległość M3 z handoffu v3 — „przy następnym dotknięciu serwera”):

```python
    def test_post_without_disciplines_keeps_them(self):
        # Figura w UI nie niesie już dyscyplin (panel v3) — zapis bez klucza ich nie czyści.
        self.client.post("/api/formations/",
                         {"label": "Duo", "data": FORMATION_DATA, "disciplines": ["dynamic"]},
                         content_type="application/json")
        body = self.save().json()
        self.assertEqual(body["disciplines"], ["dynamic"])
```

- [ ] **Step 2: Uruchom testy — mają paść**

Run: `cd server && .venv/bin/python manage.py test library.tests.test_api_orientation -v 2`
Expected: FAIL — m.in. `KeyError: 'orientation'` w `body["data"]["orientation"]` i 400 zamiast 201
w `test_category_is_optional` (`category` wymagane). `test_post_without_disciplines_keeps_them`
powinien już przechodzić (to test zaległy, nie nowe zachowanie) — sprawdź:
`.venv/bin/python manage.py test library.tests.test_api_formations -v 2` → PASS.

- [ ] **Step 3: Model — jedna reguła orientacji**

W `server/library/models.py` zamień blok linii 91-100 na:

```python
# Orientacje, które może mieć kategoria (pasek v2, D3). Bez `side` do migracji 0008 (Task 2).
KIND_ORIENTATIONS = ["belly", "back", "head-up", "head-down", "door"]
# Orientacja → wartość ze starej listy CATEGORIES (stary front po rollbacku czyta tylko ją).
# Odwrotność LEGACY_ORIENTATION; lustro `legacyCategory` w src/poses/schema.js.
LEGACY_CATEGORY = {"head-up": "sit", "side": "belly"}


def legacy_category(orientation):
    return LEGACY_CATEGORY.get(orientation, orientation)


def pose_orientation(kind, data, category):
    """
    Orientacja Pozycji (Task 12): kategoria z admina wygrywa (KT5), potem `data.orientation`
    (nowy front, zrzut katalogu), na końcu stara `category` przez alias (stary front, kopia
    awaryjna sprzed Taska 12).
    """
    if kind is not None:
        return kind.orientation
    raw = data.get("orientation") or category
    return LEGACY_ORIENTATION.get(raw, raw)
```

W klasie `Pose` zmień komentarz nad `orientation` (linie 154-156) na:

```python
    # Kopia do filtrów i admina; źródło prawdy to `data.orientation` (Task 12). `db_default`, bo
    # stary kod po rollbacku robi INSERT bez tej kolumny (Django `default` jest tylko po stronie
    # Pythona).
```

i `clean()` (linie 173-180) na:

```python
    def clean(self):
        self.orientation = pose_orientation(self.kind, self.data, self.category)
        # Stara `category` to już tylko lustro orientacji na starej liście (spec, „Wdrożenie”
        # pkt 3): stary kod po rollbacku wczyta i zapisze każdą Pozycję. `dynamic` → `belly`.
        self.category = legacy_category(self.orientation)
        self.data = {
            **self.data,
            "id": self.slug,
            "name": self.name,
            "category": self.category,
            "orientation": self.orientation,
        }
        validate_pose(self.data)
```

- [ ] **Step 4: Serializer — to samo, co zapisze `clean()`**

W `server/library/serializers.py` dopisz `pose_orientation` do importu z `.models` (alfabetycznie,
po `legacy_category`). W `PoseSerializer.Meta` dopisz:

```python
        # Task 12: orientację niesie `data.orientation` albo `kind`; `category` liczy serwer.
        extra_kwargs = {"category": {"required": False}}
```

i zamień początek `validate` (od `name = ...` do `data = {**data, ...}`) na:

```python
        name = attrs.get("name", getattr(self.instance, "name", ""))
        category = attrs.get("category", getattr(self.instance, "category", ""))
        kind = attrs.get("kind", getattr(self.instance, "kind", None))
        data = attrs.get("data", getattr(self.instance, "data", {}))
        if not isinstance(data, dict):
            raise serializers.ValidationError({"data": ["Oczekiwano obiektu."]})
        # Walidujemy to, co zapisze `Pose.clean()` (KT5, Task 12), nie to, co przysłał klient.
        orientation = pose_orientation(kind, data, category)
        category = legacy_category(orientation)
        slug = self.instance.slug if self.instance else unique_slug(Pose, name, author)
        data = {**data, "id": slug, "name": name, "category": category, "orientation": orientation}
```

Reszta `validate` (try/`validate_pose`, `attrs[...] = ...`) bez zmian.

- [ ] **Step 5: Admin i import**

`server/library/admin.py` — komentarz nad `PoseAdmin` i `readonly_fields`:

```python
# Kolumny-kopie (orientation, group, code, count) mają editable=False: liczy je
# clean() z `data`, więc w adminie są tylko do odczytu. `category` też: od Taska 12 to lustro
# orientacji — Pozycję przestawia się kategorią (`kind`).
```

```python
    readonly_fields = ("orientation", "category")
```

`server/library/management/commands/import_poses.py` — w `defaults`:

```python
                        # Zrzut z Taska 12 niesie `orientation`; `category` liczy Pose.clean().
                        "category": item.get("category", ""),
```

- [ ] **Step 6: Popraw testy, które opisywały stare zachowanie**

`server/library/tests/test_models.py`, `PoseOrientationColumnTest` — zamień linie 108-109:

```python
        # Task 12: orientacja ląduje też w `data`, a `category` zostaje na starej liście.
        self.assertEqual((pose.data["orientation"], pose.category), ("head-up", "sit"))
```

`server/library/tests/test_import.py:34`:

```python
        self.assertEqual(Pose.objects.get(slug="belly-neutral").data,
                         {**POSE_DATA, "orientation": "belly"})
```

`server/library/tests/test_api_pose_kinds.py`, `test_old_front_new_pose_has_no_kind`:

```python
    def test_old_front_new_pose_has_no_kind(self):
        body = self.save(category="dynamic").json()
        self.assertIsNone(body["kind"])
        # `dynamic` to dyscyplina, nie orientacja (ustalenie 1): lustro to jej odczyt, `belly`.
        self.assertEqual(body["category"], "belly")
```

- [ ] **Step 7: Uruchom całe testy serwera i ruffa**

Run: `cd server && .venv/bin/python manage.py test && cd .. && npm run lint:server`
Expected: wszystko PASS, ruff „All checks passed!”. Jeśli pada inny test, który porównuje całe `data`
Pozycji z `POSE_DATA`, dopisz w oczekiwaniu `"orientation"` (to nowe zachowanie, nie regresja) —
wypisz go w raporcie.

- [ ] **Step 8: Commit**

```bash
git add server/library
git commit -m "Task 12: serwer zapisuje data.orientation, category zostaje lustrem na starej liście

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: Migracja `0008` — `data.orientation` dla istniejących Pozycji i `side` w kategoriach

**Files:**
- Modify: `server/library/models.py` (`KIND_ORIENTATIONS` + komentarz)
- Create: `server/library/migrations/0008_pose_orientation.py`
- Create: `server/library/tests/test_migration_0008.py`
- Modify: `server/library/tests/test_api_orientation.py` (test kategorii `side`)

**Interfaces:**
- Consumes: `legacy_category`, `pose_orientation`, `Pose.clean()` z Task 1.
- Produces: `library.migrations.0008_pose_orientation.fill_orientation(apps, schema_editor)`;
  `PoseKind.orientation` przyjmuje `side`.

- [ ] **Step 1: Napisz testy, które padną**

Utwórz `server/library/tests/test_migration_0008.py`:

```python
"""
Migracja 0008 (Task 12): `data.orientation` dla Pozycji zapisanych przed Taskiem 12.

Rekordy powstają przez model historyczny ze stanu 0008 — INSERT bez `clean()`, czyli tak, jak
leżą w bazie produkcyjnej zapisane starym kodem.
"""
from importlib import import_module

from django.contrib.auth.models import User
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase

from library.models import Pose, PoseKind

fill = import_module("library.migrations.0008_pose_orientation").fill_orientation

POSE = {"id": "p", "name": "P", "body": {"pitch": 0, "roll": 0, "yaw": 0}, "joints": {}}


class FillOrientationTest(TestCase):
    def setUp(self):
        state = MigrationExecutor(connection).loader.project_state(
            ("library", "0008_pose_orientation")
        )
        self.apps = state.apps
        self.alice = User.objects.create_user("alice", "a@example.com", "haslo")

    def old(self, slug, category, kind=None, **data):
        OldPose = self.apps.get_model("library", "Pose")
        return OldPose.objects.create(
            slug=slug, name=slug, category=category, author_id=self.alice.pk,
            kind_id=PoseKind.objects.get(slug=kind).pk if kind else None,
            data={**POSE, "id": slug, "name": slug, "category": category, **data},
        )

    def orientations(self):
        return {p.slug: (p.orientation, p.data["orientation"]) for p in Pose.objects.all()}

    def test_alias_from_legacy_category(self):
        self.old("s", "sit")
        self.old("d", "dynamic")
        self.old("b", "back")
        fill(self.apps, None)
        self.assertEqual(self.orientations(), {
            "s": ("head-up", "head-up"), "d": ("belly", "belly"), "b": ("back", "back"),
        })

    def test_kind_wins_over_category(self):
        # Review Focus 4: `hu-inface` z `category: belly` poprawiony w adminie kategorią.
        self.old("hu-inface", "belly", kind="head-up")
        fill(self.apps, None)
        self.assertEqual(self.orientations()["hu-inface"], ("head-up", "head-up"))

    def test_existing_data_orientation_kept(self):
        self.old("x", "belly", orientation="side")
        fill(self.apps, None)
        self.assertEqual(self.orientations()["x"], ("side", "side"))

    def test_category_and_updated_untouched(self):
        # Review Focus 4: stary front czyta `category`, a lista „ostatnio zmienione” — `updated`.
        before = self.old("s", "sit")
        fill(self.apps, None)
        after = Pose.objects.get(slug="s")
        self.assertEqual((after.category, after.data["category"]), ("sit", "sit"))
        self.assertEqual(after.updated, before.updated)
```

Dopisz w `server/library/tests/test_api_orientation.py`, w klasie `PoseOrientationApiTest`:

```python
    def test_side_kind_mirrors_to_belly(self):
        # Review Focus 5: `side` wraca do kategorii (Task 12), stary front czyta `belly`.
        PoseKind.objects.create(slug="sideways", name="Sideways", orientation="side", order=9)
        body = self.save(name="Side fly", kind="sideways").json()
        self.assertEqual((body["category"], body["data"]["category"]), ("belly", "belly"))
        self.assertEqual(body["data"]["orientation"], "side")
        self.assertEqual(Pose.objects.get().orientation, "side")

    def test_kind_orientation_choices_include_side(self):
        from django.core.exceptions import ValidationError

        PoseKind(slug="sideways", name="Sideways", orientation="side", order=9).full_clean()
        # Kontrola negatywna: layout to nie orientacja (ustalenie 1).
        with self.assertRaises(ValidationError):
            PoseKind(slug="lay", name="Lay", orientation="layout", order=9).full_clean()
```

- [ ] **Step 2: Uruchom testy — mają paść**

Run: `cd server && .venv/bin/python manage.py test library.tests.test_migration_0008 library.tests.test_api_orientation -v 2`
Expected: FAIL — `ModuleNotFoundError: library.migrations.0008_pose_orientation` przy imporcie
i `ValidationError` w `test_kind_orientation_choices_include_side` (`side` spoza `choices`).

- [ ] **Step 3: `side` w orientacjach kategorii**

W `server/library/models.py` zamień komentarz nad `KIND_ORIENTATIONS` i samą listę na:

```python
# Orientacje, które może mieć kategoria — `ORIENTATIONS` z src/poses/schema.js. `side` od Taska 12:
# jego lustro w starej `category` to `belly` (LEGACY_CATEGORY).
KIND_ORIENTATIONS = ["belly", "back", "head-up", "head-down", "side", "door"]
```

- [ ] **Step 4: Wygeneruj migrację i dopisz do niej `RunPython`**

Run: `cd server && .venv/bin/python manage.py makemigrations library --name pose_orientation`
Expected: `library/migrations/0008_pose_orientation.py` z jednym `AlterField` na
`posekind.orientation` (nowe `choices` z `side`). Jeśli wygeneruje coś więcej — zatrzymaj się
i opisz to w raporcie: model rozjechał się z migracjami gdzie indziej.

Dopisz do wygenerowanego pliku (nad `class Migration`):

```python
# Kopia z models.py z dnia migracji: migracja nie importuje żywego kodu, który może się zmienić.
LEGACY_ORIENTATION = {"sit": "head-up", "dynamic": "belly"}


def fill_orientation(apps, schema_editor):
    """
    `data.orientation` i kolumna `orientation` dla każdej Pozycji (Task 12), regułą
    `pose_orientation`: kategoria (`kind`) wygrywa, potem istniejące `data.orientation`, na końcu
    stara `category` przez alias. `category` zostaje, jak jest (stary kod po rollbacku czyta tylko
    ją), a `.update()` nie rusza `updated`. Model historyczny nie woła `clean()`.
    """
    Pose = apps.get_model("library", "Pose")
    for pose in Pose.objects.select_related("kind"):
        if pose.kind_id is not None:
            raw = pose.kind.orientation
        else:
            raw = pose.data.get("orientation") or pose.category
        orientation = LEGACY_ORIENTATION.get(raw, raw)
        Pose.objects.filter(pk=pose.pk).update(
            orientation=orientation, data={**pose.data, "orientation": orientation}
        )
```

i na końcu listy `operations`:

```python
        # Reverse noop: `data.orientation` nie przeszkadza staremu kodowi (schemat A1 go przyjmuje).
        migrations.RunPython(fill_orientation, migrations.RunPython.noop),
```

- [ ] **Step 5: Uruchom testy i sprawdź, że model zgadza się z migracjami**

Run: `cd server && .venv/bin/python manage.py test && .venv/bin/python manage.py makemigrations --check --dry-run && cd .. && npm run lint:server`
Expected: testy PASS, `No changes detected`, ruff czysty.

- [ ] **Step 6: Migracja na lokalnej bazie deweloperskiej**

Run: `cd server && .venv/bin/python manage.py migrate && .venv/bin/python manage.py shell -c "from library.models import Pose; print(sorted({(p.category, p.orientation, p.data.get('orientation')) for p in Pose.objects.all()}))"`
Expected: `Applying library.0008_pose_orientation... OK`, a w każdej krotce trzeci element równy
drugiemu (żaden `None`). Wklej wynik do raportu.

- [ ] **Step 7: Commit**

```bash
git add server/library
git commit -m "Task 12: migracja 0008 — data.orientation dla istniejących Pozycji, side w kategoriach

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Front — zapis wysyła orientację kategorii w `data.orientation`

**Files:**
- Modify: `src/poses/schema.js` (`legacyCategory` przeniesione tu, `poseToJSON`)
- Modify: `src/data/poseKinds.js` (usunięte `LEGACY`/`legacyCategory`, komentarz nagłówka)
- Modify: `src/data/repo.js:1`, `src/data/repo.js:127-131` (`savePose`)
- Modify: `src/ui/useLibrary.js:120-122`
- Modify: `src/App.jsx:20`, `src/App.jsx:1096-1099`
- Modify: `src/ui/ControlPanel.jsx:143` (klucz części karty)
- Test: `src/poses/schema.test.mjs`, `src/data/poseKinds.test.mjs`, `src/data/repo.test.mjs`,
  `scripts/dump-poses.test.mjs`, `e2e/studio.spec.js:315-323`

**Interfaces:**
- Consumes: serwer z Task 1 (przyjmuje `data.orientation`, `category` opcjonalne).
- Produces: `legacyCategory(orientation) -> string` eksportowane z `src/poses/schema.js` (NIE z
  `poseKinds.js`); `poseToJSON(pose)` zwraca `{ id, name, orientation, category, body, joints, cues }`
  z `category = legacyCategory(orientationOf(pose))`;
  `repo.savePose({ name, kind = null, pose, orientation = orientationOf(pose) })`;
  `useLibrary().savePose({ name, kind, orientation, pose })`.

- [ ] **Step 1: Napisz testy, które padną**

`src/poses/schema.test.mjs` — zmień import na
`import { CATEGORIES, definePose, legacyCategory, orientationOf, ORIENTATIONS, poseToJSON } from './schema.js';`
i dopisz na końcu:

```js
test('legacyCategory: orientacja na starej liście CATEGORIES (lustro serwera)', () => {
  assert.equal(legacyCategory('head-up'), 'sit');
  assert.equal(legacyCategory('side'), 'belly');
  for (const o of ['belly', 'back', 'head-down', 'door']) assert.equal(legacyCategory(o), o);
  // Stary kod po rollbacku zna tylko starą listę — każda orientacja musi na nią trafić.
  for (const o of ORIENTATIONS) assert.ok(CATEGORIES.includes(legacyCategory(o)), o);
});

test('poseToJSON zapisuje orientation, a category jako lustro (Task 12)', () => {
  const pick = ({ orientation, category }) => ({ orientation, category });
  assert.deepEqual(pick(poseToJSON(definePose({ ...base, category: 'sit' }))), {
    orientation: 'head-up',
    category: 'sit',
  });
  assert.deepEqual(pick(poseToJSON(definePose({ ...base, orientation: 'side' }))), {
    orientation: 'side',
    category: 'belly',
  });
});
```

`src/data/poseKinds.test.mjs` — usuń `legacyCategory` z importu i cały test
`'legacyCategory: orientacja na starej liście CATEGORIES (lustro serwera)'` (przeniesiony wyżej).

`src/data/repo.test.mjs` — usuń `category: 'sit', ` z każdego wywołania `savePose({ ... })` (parametr
znika; wywołania z `kind: 'head-up'` zostają z `kind`). Dopisz za testem z `repo.js?kind2`:

```js
test('savePose wysyła orientację kategorii w data i starą category jako lustro (Task 12)', async () => {
  calls.length = 0;
  stub(async (url, options) =>
    options.method === 'POST'
      ? { ok: true, status: 201, json: async () => ({ slug: 'side-fly', kind: 'sideways', data: { ...POSE_DATA, id: 'side-fly' } }) }
      : ok([])
  );
  const { savePose } = await import('./repo.js?orient');
  await savePose({ name: 'Side fly', kind: 'sideways', orientation: 'side', pose: POSE_DATA });
  await savePose({ name: 'Sit fly', pose: POSE_DATA });
  const [a, b] = calls.filter((c) => c.options.method === 'POST').map((c) => JSON.parse(c.options.body));
  assert.deepEqual([a.data.orientation, a.data.category, a.category, a.kind], ['side', 'belly', 'belly', 'sideways']);
  // Bez `orientation` — orientacja pozy (`POSE_DATA` ma starą `category: 'sit'`).
  assert.deepEqual([b.data.orientation, b.category], ['head-up', 'sit']);
});
```

`scripts/dump-poses.test.mjs` — zmień import na
`import { CATEGORIES, ORIENTATIONS, poseToJSON } from '../src/poses/schema.js';` i dopisz
(Review Focus 3: ten zrzut ląduje na produkcji co wdrożenie):

```js
test('zrzut niesie orientację i category ze starej listy (Task 12, rollback)', () => {
  for (const pose of POSES) {
    const json = poseToJSON(pose);
    assert(ORIENTATIONS.includes(json.orientation), `${pose.id}: orientation ${json.orientation}`);
    assert(CATEGORIES.includes(json.category), `${pose.id}: category ${json.category}`);
  }
});
```

- [ ] **Step 2: Uruchom testy — mają paść**

Run: `npm run test:front`
Expected: FAIL — `legacyCategory` nie jest eksportowane z `schema.js`, `a.data.orientation` to
`undefined`, zrzut bez `orientation`.

- [ ] **Step 3: `schema.js` — `legacyCategory` i `poseToJSON`**

W `src/poses/schema.js` pod `LEGACY_ORIENTATION` (linia 56) dopisz:

```js
// Orientacja → wartość ze starej listy CATEGORIES; stary kod po rollbacku czyta tylko ją.
// Odwrotność LEGACY_ORIENTATION; lustro `LEGACY_CATEGORY` w server/library/models.py.
const LEGACY_CATEGORY = { 'head-up': 'sit', side: 'belly' };
export const legacyCategory = (orientation) => LEGACY_CATEGORY[orientation] ?? orientation;
```

`poseToJSON` (linia ~244) zamień na:

```js
export function poseToJSON(pose) {
  const orientation = orientationOf(pose);
  return {
    id: pose.id,
    name: pose.name,
    orientation,
    // Lustro dla starego kodu (spec 2026-09-23, „Wdrożenie” pkt 3). Serwer liczy je i tak, ale
    // serwer sprzed Taska 12 (rollback, okno wdrożenia) wymaga go w danych.
    category: legacyCategory(orientation),
    body: { pitch: 0, roll: 0, yaw: 0, ...pose.body },
    joints: structuredClone(pose.joints ?? {}),
    cues: [...(pose.cues ?? [])],
  };
}
```

- [ ] **Step 4: `poseKinds.js` bez własnego lustra**

W `src/data/poseKinds.js` usuń komentarz i dwie linie z `LEGACY` i `legacyCategory` (linie 23-26),
a komentarz nagłówka zamień na:

```js
/**
 * Kategorie Pozycji (pasek v2, KT6–KT9): słownik z panelu admina (`/api/pose-kinds/`).
 * Każda kategoria ma orientację ciała do strugi. Zapis wysyła ją w `data.orientation` (Task 12),
 * a starą `category` (lustro dla starego kodu) liczy z niej `legacyCategory` w schema.js.
 */
```

- [ ] **Step 5: Ścieżka zapisu: repo → useLibrary → App**

`src/data/repo.js:1`:

```js
import { definePose, orientationOf, poseToJSON } from '../poses/schema.js';
```

`savePose` (linie 127-130):

```js
export async function savePose({ name, kind = null, pose, orientation = orientationOf(pose) }) {
  const data = poseToJSON({ ...pose, id: 'nowa', name, orientation });
  // `category` z lustra: serwer sprzed Taska 12 (rollback, okno wdrożenia) jej wymaga.
  const base = { name, category: data.category, data };
  // `kind` tylko, gdy jest: jawne `null` wyczyściłoby kategorię rekordu (KT4, KT8).
  const payload = kind ? { ...base, kind } : base;
```

`src/ui/useLibrary.js:120-122`:

```js
  const savePose = async ({ name, kind, orientation, pose }) => {
    try {
      const { poses, id } = await storePose({ name, kind, orientation, pose });
```

`src/App.jsx` — usuń linię 20 (`import { legacyCategory } from './data/poseKinds.js';`), a w
`savePose` zamień komentarz i wywołanie (linie 1098-1099) na:

```js
    // Orientacja kategorii idzie w `data.orientation`; starą `category` liczy z niej repo (Task 12).
    const id = await library.savePose({ name, kind: kind.slug, orientation: kind.orientation, pose: tuningPose });
```

`src/ui/ControlPanel.jsx:143` — usuń `pose.category` z klucza (orientacja Pozycji zmienia się tylko
z jej `id` albo `kind`, które już są w kluczu; szkice od Task 4 nie mają `category`):

```js
    pose: [pose.id, pose.name, pose.kind ?? '', kinds.length].join('|'),
```

- [ ] **Step 6: e2e — zapis z kategorią „Head up” niesie `data.orientation`**

`e2e/studio.spec.js:315` — nazwa testu:
`'nowa Pozycja z kategorią „Head up” ma w API kind head-up, category sit i data.orientation head-up (KT5, KT8, Task 12)'`,
a linia 323:

```js
      expect([rec.kind, rec.category, rec.data.category, rec.data.orientation]).toEqual(['head-up', 'sit', 'sit', 'head-up']);
```

- [ ] **Step 7: Uruchom testy frontu, lint, build i ten scenariusz e2e**

Run: `npm run test:front && npm run lint && npm run build && npx playwright test e2e/studio.spec.js -g "Head up"`
Expected: wszystko PASS. e2e potrzebuje zmigrowanej lokalnej bazy (`0008` z Task 2, Step 6) —
serwery podnosi `webServer` z `playwright.config.js`.

- [ ] **Step 8: Commit**

```bash
git add src scripts/dump-poses.test.mjs e2e/studio.spec.js
git commit -m "Task 12: front zapisuje orientację kategorii w data.orientation, category liczy z niej lustro

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: Katalog i schemat — `orientation` wymagane, szkice bez `category`, handoff

**Files:**
- Modify: `scripts/gen-schema.mjs:95-102`; regenerate: `schema/pose.schema.json`
- Modify: `server/library/tests/test_validate.py:33-45`
- Modify: `src/poses/*/*.js` (25 szkiców: `category:` → `orientation:`)
- Modify: `src/poses/store.js:1-20` (`exportPoseSource`)
- Modify: `scripts/verify-poses.mjs:562,802,1288,1349,1831`
- Modify: `docs/handoff.md` (nowa sekcja na górze)

**Interfaces:**
- Consumes: `poseToJSON` z Task 3 (zawsze wypisuje `orientation`), `Pose.clean()` z Task 1 (zawsze
  dopisuje `data.orientation` przed `validate_pose`).
- Produces: JSON Schema pozy z `required: ['id', 'name', 'orientation', 'body', 'joints']`.

- [ ] **Step 1: Napisz testy, które padną**

`server/library/tests/test_validate.py` — w `ValidatePoseTest` zamień trzy testy na (POSE_DATA
zostaje bez `orientation`, bo inne testy używają go jako danych starego frontu):

```python
class ValidatePoseTest(SimpleTestCase):
    # Task 12: schemat wymaga `orientation`; POSE_DATA to dane starego frontu (sama `category`).
    VALID = {**POSE_DATA, "orientation": "belly"}

    def test_valid_pose_passes(self):
        validate_pose(self.VALID)  # brak wyjątku to cały wynik

    def test_pose_without_orientation_rejected(self):
        # Kontrola negatywna: bez `orientation` fizyka zgadywałaby z aliasu.
        with self.assertRaises(ValidationError):
            validate_pose(POSE_DATA)

    def test_pose_without_category_passes(self):
        validate_pose({k: v for k, v in self.VALID.items() if k != "category"})

    def test_unknown_joint_rejected(self):
        # Kontrola negatywna: bez niej test nie potrafi upaść.
        bad = {**self.VALID, "joints": {**POSE_DATA["joints"], "skrzydlo": {"bend": 10}}}
        with self.assertRaises(ValidationError):
            validate_pose(bad)

    def test_zero_angles_are_valid(self):
        # Zero to wartość, nie brak — schemat nie ma prawa jej odrzucić.
        validate_pose({**self.VALID, "joints": {"elbow": {"bend": 0}}})
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `cd server && .venv/bin/python manage.py test library.tests.test_validate -v 2`
Expected: FAIL w `test_pose_without_orientation_rejected` i `test_pose_without_category_passes`
(schemat wymaga dziś `category`, nie `orientation`).

- [ ] **Step 3: Schemat — `orientation` wymagane**

`scripts/gen-schema.mjs` — w schemacie pozy:

```js
    required: ['id', 'name', 'orientation', 'body', 'joints'],
    properties: {
      id: { type: 'string', minLength: 1 },
      name: { type: 'string', minLength: 1 },
      // Task 12: `orientation` wymagane (fizyka). `category` opcjonalne — lustro dla starego kodu,
      // które serwer i tak liczy; przyjmuje obie listy jak od A1, bo tyle zapisują stare rekordy.
      category: { enum: [...new Set([...categories, ...ORIENTATIONS])] },
      orientation: { enum: [...ORIENTATIONS] },
```

Run: `npm run schema && node scripts/gen-schema.mjs --check`
Expected: `schema/pose.schema.json` ma w `required` `orientation` zamiast `category`; `--check`
wypisuje „schematy świeże”.

- [ ] **Step 4: Szkice i eksport pliku niosą `orientation`**

Run:

```bash
sed -i "s/^  category: '/  orientation: '/" src/poses/*/*.js
sed -i "s/^  orientation: 'sit',/  orientation: 'head-up',/" src/poses/sit/neutral.js
grep -rn "category" src/poses/*/ ; grep -rn "^  orientation:" src/poses/*/ | wc -l
```

Expected: pierwszy `grep` pusty, licznik `25`.

`src/poses/store.js` — dopisz import `import { orientationOf } from './schema.js';`, w komentarzach
`poses/<kategoria>/<nazwa>.js` zamień na `poses/<orientacja>/<nazwa>.js` (dwa miejsca), a linię z
`category` na:

```js
    `  orientation: '${orientationOf(pose)}',`,
```

`scripts/verify-poses.mjs` — w liniach 562, 802, 1288, 1349 i 1831 zamień `pose.category` /
`p.category` na `pose.orientation` / `p.orientation` (`definePose` zawsze ustawia `orientation`;
szkice nie mają już `category`).

- [ ] **Step 5: Pełna bramka jak w CI**

Run:

```bash
npm run lint && npm run test:front && npm run verify && node scripts/gen-schema.mjs --check && npm run build
(cd server && .venv/bin/python manage.py test) && npm run lint:server
npm run dump && (cd server && .venv/bin/python manage.py import_poses ../poses-dump.json --author demo)
npx playwright test
```

Expected: wszystko PASS; `import_poses` wypisuje `Imported 25 poses.` (lokalna baza ma konto `demo`).
Pełne e2e trwa kilka minut.

- [ ] **Step 6: Handoff**

W `docs/handoff.md` dopisz na górze (pod akapitem wstępu, nad sekcją „Sesja 2026-09-25 (wieczór)”):

```markdown
## Sesja 2026-09-26: Task 12 — zapis orientacji Pozycji

**Stan:** gałąź `claude/orientacja`, plan `docs/superpowers/plans/2026-09-26-orientacja-task-12.md`.

**Co się zmieniło:**
- Pozycja zapisuje orientację w `data.orientation` (i kolumnie `orientation`). Reguła serwera
  `pose_orientation`: kategoria (`kind`) wygrywa, potem `data.orientation`, na końcu alias starej
  `category`. `category` (kolumna i `data.category`) to już tylko lustro na starej liście:
  `head-up → sit`, `side → belly`, `dynamic → belly` przy następnym zapisie.
- `category` w API jest opcjonalne; w adminie tylko do odczytu — Pozycję przestawia się kategorią.
- Kategoria z admina może mieć orientację `side` (lustro `belly`).
- Szkice w `src/poses/` niosą `orientation`; JSON Schema wymaga `orientation`, `category` opcjonalne.

**Wdrożenie:** migracja `0008_pose_orientation` — `AlterField` (`side` w `choices` kategorii) i
`RunPython`: `data.orientation` + kolumna dla każdej Pozycji, `category` i `updated` nietknięte,
reverse noop. Kolejność CI bez zmian.

**Ograniczenia okna rollbacku** (stary kod v3 na bazie po `0008`):
- zmiana kategorii (`kind`) albo `category` w adminie v3 nie zmienia fizyki Pozycji, która ma już
  `data.orientation` (v3 czyta najpierw ją) — trzeba też usunąć klucz `orientation` z pola `data`
  w adminie albo zapisać Pozycję w studiu;
- kategorii z orientacją `side` nie da się edytować w adminie v3 (`side` spoza jego `choices`).

**Do właściciela po wdrożeniu:** przegląd Pozycji z pustą kategorią w adminie (filtr „kategoria”)
i ustawienie właściwej (np. `hu-inface` → Head up). Ustawienie kategorii poprawia naraz orientację,
`category` i `data.orientation`.

**Ręczne QA:**
1. Nowa Pozycja w kategorii „Back”: zapis, odśwież, postać leci na plecach; w adminie `category`
   „back”, `data` z `"orientation": "back"`.
2. Admin: kategoria „Sideways” z orientacją side; Pozycja w niej — w adminie `category` „belly”,
   orientacja „side”, w studiu stoi w grupie „Sideways”.
3. Admin: Pozycja bez kategorii → ustaw „Head up” → w studiu leci jak sit.
```

- [ ] **Step 7: Commit**

```bash
git add scripts/gen-schema.mjs schema/pose.schema.json server/library/tests/test_validate.py \
  src/poses scripts/verify-poses.mjs docs/handoff.md
git commit -m "Task 12: orientation wymagane w schemacie, szkice bez category, handoff

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

## Decyzje w planie (rulings)

- **Przegląd Pozycji z niepasującą kategorią nie blokuje migracji.** Handoff A2 chciał listy od
  właściciela przed migracją, ale od v2 właściciel poprawia to w adminie kategorią (`kind`), która
  wygrywa w `pose_orientation` i w `fill_orientation`. Migracja wpisuje alias, a przegląd idzie po
  wdrożeniu. Koszt, jeśli źle: do czasu przeglądu źle skategoryzowana Pozycja leci jak dziś (alias),
  czyli bez regresji.
- **`dynamic` → `belly` w `category` przy zapisie.** Jedna reguła lustra zamiast wyjątku dla starych
  wartości. Żaden front z okna rollbacku (v3) nie wysyła `dynamic`. Koszt, jeśli źle: stary rekord
  „dynamic” traci tę etykietę w kolumnie `category` po pierwszym zapisie; fizyka bez zmian (już belly).
- **Front dalej wysyła `category`** (lustro z `poseToJSON`), choć serwer go nie potrzebuje: w oknie
  rollbacku stary serwer v3 wymaga go w żądaniu i w `data`. Koszt: jedno pole więcej w żądaniu.
- **Klucz części karty bez `pose.category`** (ControlPanel) — orientacja zmienia się tylko z `id`
  albo `kind`, które są w kluczu. Koszt, jeśli źle: karta nie przemontuje się przy zmianie
  orientacji bez zmiany `kind` — dziś niemożliwe.
