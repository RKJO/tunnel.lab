# Etap B — Pula i generator rund — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Z Puli (tabela w bazie) wylosować albo wybrać ręcznie trójkę Snake / Vertical / Mixer i
jednym klikiem ułożyć z niej Speed Routine D2W/D4W (17 kroków) jako Sekwencję w istniejącym
edytorze — także wtedy, gdy Figur jeszcze nie nagrano.

**Architecture:** Backend dostaje słownik `Pool` na wzór `Discipline`/`PoseKind` (seed w migracji,
API tylko do odczytu, admin z walidacją JSON-a schematem). Cała logika domeny to czyste funkcje
w `src/anim/pool.js` (tabela kodów, losowanie z wstrzykiwanym RNG, budowa rundy, dobór Figur) z
testami `node --test`. UI to cienka sekcja „Generator rund” w zakładce Sekwencje, która woła
jeden handler w `App.jsx` — ten sam przepływ co „Nowa” i otwarcie z biblioteki. Player i
walidacja Sekwencji na serwerze bez zmian: brakująca Figura to krok z kodem zamiast sluga,
który player już dziś pokazuje jako `missing`.

**Tech Stack:** Django 5.2 + DRF + jsonschema (`server/`), React 18 (`src/`), `node --test`,
Playwright.

**Spec:** `docs/superpowers/specs/2026-10-02-etap-b-pula-generator-design.md` (decyzje D1–D18) ·
tło: `docs/superpowers/specs/2026-09-23-sekwencja-figury-design.md`, `docs/katalog-figur.md` §3–§4.

**Złożoność zadań** (orkiestrator dobiera model): `[proste]` — wzorzec z repo albo transkrypcja
kodu z planu; `[złożone]` — reguły domeny albo `App.jsx` (historia, tryb kroku).

## Global Constraints

- Migracje wstecznie zgodne: rollback = ponowne odpalenie poprzedniego zielonego pipeline'u (stary
  kod na NOWYM schemacie). Etap B tylko DODAJE (tabela `library_pool`, uprawnienia) — żadnych zmian
  ani usunięć istniejących kolumn i tabel.
- Kody (stałe — na nich stoi lista Figur Etapu C): `S-1`…`S-8`, `V-1`…`V-8`, `M-1`…`M-9`, `ENT`,
  `T-HD-SV`, `T-HU-SV`, `T-M-HD`, `T-M-HU`, `EXIT-HD`, `EXIT-HU`. Jedno źródło: `CODES` w
  `src/anim/pool.js`; kody Snake/Vertical/Mixer także jako `enum` w `schema/pool.schema.json`
  (test pilnuje zgodności).
- Losowanie: kolejność grup `snake → vertical → mixer` w kodzie (`DRAW`), nie w Puli (Postgres
  `jsonb` nie trzyma kolejności kluczy).
- Krok Sekwencji bez zmian kształtu (`{ figure, mirror, pinned, rotate, lead, local? }`); serwer nie
  zmienia walidacji Sekwencji. Krok bez Figury ma w `figure` KOD (wielkie litery) i nigdy nie
  trafia do zapisu.
- Bez nowych zależności (npm, pip). Bez nowych klas CSS — sekcja generatora używa istniejących
  (`panel__section`, `sectionhead`, `toolbar`, `seg`, `input`, `seq__steps`, `btn`).
- Komentarze i teksty UI po polsku, w stylu otaczającego kodu; nazwy Figur FAI po angielsku (D17).
- Ruff: linie ≤ 100 znaków. Tłumaczenia admina: `.po` ręcznie, potem
  `cd server && .venv/bin/python manage.py compile_po` (GNU gettext nie ma; test pilnuje `.mo`).
- Każdy task zostawia zielone: `npm run test:front`, `npm run lint`,
  `PYENV_VERSION=tunnel_lab_3.12.11 npm run lint:server`, `cd server && .venv/bin/python manage.py test`.
- Gałąź `claude/etap-b-pula` (od `main`). Commity po polsku, zakończone linią
  `Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>`. Bez pusha.
- Bramka GateGuard blokuje pierwsze utworzenie pliku — podaj fakty i ponów tę samą operację.

## Review Focus

1. **Snake head-up** (S-3, S-4, S-6): przejście do Verticala, przejścia z Mixera i wyjście muszą być
   HU — żadnego „HD” w rundzie (Task 4, test „Snake head-up…”).
2. **Kod Figury wpisany po ludzku** („s1”, „T HD SV”): generator ma ją znaleźć, a nie pokazać „?”
   (Task 4, test normalizacji; Task 7, e2e z Figurą o kodzie „s1”).
3. **Enter w polu nazwy przy brakujących Figurach**: wyłączony przycisk nie wystarcza — `onKeyDown`
   woła `save()` wprost; żaden POST nie może wyjść (Task 6, strażnik w `save`; Task 7, e2e).
4. **Sekwencja z samych braków** (np. 4-way, gdy nie ma żadnej Figury 4-way): pieczenie bez wyjątku,
   zaznaczenie brakującego kroku bez błędu strony (Task 4, test pieczenia; Task 7, e2e).
5. **Admin wpisuje do Puli kod spoza tabeli** (V-9, albo V-1 wśród Snake'ów): błąd w formularzu,
   rekord nie powstaje — zepsuta Pula nie dociera do generatora (Task 1, `PoolCleanTest`; Task 2,
   `PoolAdminTest`).

## Mapa plików

| plik | odpowiedzialność | task |
|---|---|---|
| `schema/pool.schema.json` (nowy) | kształt Puli: `counts`, `groups` z `enum` kodów | 1 |
| `server/library/models.py` | model `Pool` + `clean()` | 1 |
| `server/library/validate.py` | `validate_pool` | 1 |
| `server/library/migrations/0011_pool.py` (nowy) | tabela + seed dwóch pul | 1 |
| `server/library/serializers.py`, `views.py`, `server/config/urls.py` | `GET /api/pools/` | 1 |
| `server/library/admin.py`, `server/config/admin_site.py` | Pula w adminie, kolejność w zakładce | 2 |
| `server/accounts/migrations/0002_editor_pool.py` (nowy) | prawa do Puli dla `library-editor` | 2 |
| `server/locale/pl/LC_MESSAGES/django.po` (+ `.mo`) | „Pula”, „Pule”, „grupy” | 2 |
| `.github/workflows/ci.yml` | smoke `/api/pools/` po wdrożeniu | 2 |
| `src/anim/pool.js` (nowy) | `CODES`, `DRAW`, `drawRounds`, `speedRoutine`, `pickFigure`, `composeRoutine`, `routineName` | 3, 4 |
| `src/data/repo.js`, `src/ui/useLibrary.js` | `listPools()`, `published` Figury, `pools` w bibliotece | 5 |
| `src/ui/sequenceMode.js`, `src/ui/SequenceEditor.jsx` | `missingFigures`, blokada zapisu, nazwy kodów, podpowiedziana nazwa | 6 |
| `src/ui/PoolGenerator.jsx` (nowy), `src/ui/ControlPanel.jsx`, `src/App.jsx` | sekcja generatora i „Ułóż Sekwencję” | 7 |
| `e2e/generator.spec.js` (nowy) | scenariusze generatora i podpowiedzi kodu | 7, 8 |
| `src/ui/SavedFormations.jsx` | `<datalist>` kodów, grupa z kodu | 8 |
| `docs/katalog-figur.md`, spec 2026-09-23, `docs/handoff.md` | kody w katalogu, wskazanie, przekazanie | 9 |

---

### Task 1 [proste]: Serwer — model `Pool`, schemat, migracja z seedem, `GET /api/pools/`

**Files:**
- Create: `schema/pool.schema.json`, `server/library/migrations/0011_pool.py`,
  `server/library/tests/test_api_pools.py`
- Modify: `server/library/models.py` (import z `.validate`, klasa `Pool` po `Discipline`),
  `server/library/validate.py`, `server/library/serializers.py`, `server/library/views.py`,
  `server/config/urls.py`

**Interfaces:**
- Produces: model `library.models.Pool(slug, name, order, counts: list[int], groups: dict[str, list[str]])`,
  `Pool.clean()` (rzuca `django.core.exceptions.ValidationError`), `validate_pool(data)`,
  `GET /api/pools/` → `[{"slug", "name", "order", "counts", "groups"}]` w kolejności `order, slug`,
  dla każdego (także anonima); `POST` → 405. Seed: `d2w-d4w` (order 1), `d2w-d4w-intermediate`
  (order 2), oba `counts: [2, 4]`. Plik `schema/pool.schema.json` czyta też test frontu (Task 3).

- [ ] **Step 1: Testy (padną — brak modelu)** — `server/library/tests/test_api_pools.py`:

```python
"""Pula (spec 2026-10-02, D2, D3, D16): słownik jak Discipline — seed, odczyt dla każdego, schemat."""
from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.test import SimpleTestCase, TestCase

from library.models import Pool

OK = {"snake": ["S-1"], "vertical": ["V-1"], "mixer": ["M-1"]}


class PoolApiTest(TestCase):
    def test_seeded_pools_in_order_for_anyone(self):
        res = self.client.get("/api/pools/")
        self.assertEqual(res.status_code, 200)
        pools = res.json()
        self.assertEqual([p["slug"] for p in pools], ["d2w-d4w", "d2w-d4w-intermediate"])
        self.assertEqual(pools[0]["name"], "D2W & D4W")
        self.assertEqual(pools[0]["counts"], [2, 4])
        self.assertEqual(len(pools[0]["groups"]["snake"]), 6)
        self.assertEqual(len(pools[0]["groups"]["vertical"]), 8)
        self.assertEqual(len(pools[0]["groups"]["mixer"]), 9)
        self.assertEqual(
            pools[1]["groups"],
            {
                "snake": ["S-1", "S-3", "S-5"],
                "vertical": ["V-1", "V-3", "V-5", "V-7"],
                "mixer": ["M-1", "M-2", "M-6", "M-9"],
            },
        )

    def test_pools_are_read_only(self):
        User.objects.create_user("alice", "a@example.com", "haslo")
        self.client.login(username="alice", password="haslo")
        res = self.client.post(
            "/api/pools/", {"slug": "x", "name": "X"}, content_type="application/json"
        )
        self.assertEqual(res.status_code, 405)


class PoolCleanTest(SimpleTestCase):
    def pool(self, counts=(2,), **groups):
        return Pool(slug="p", name="P", counts=list(counts), groups={**OK, **groups})

    def test_valid_pool_passes(self):
        self.pool().clean()

    def test_solo_pool_is_not_blocked(self):
        # D1: Solo poza etapem B, ale model go nie blokuje.
        self.pool(counts=(1,), snake=["S-7", "S-8"]).clean()

    def test_unknown_code_is_rejected(self):
        with self.assertRaises(ValidationError):
            self.pool(vertical=["V-9"]).clean()

    def test_code_from_another_group_is_rejected(self):
        with self.assertRaises(ValidationError):
            self.pool(snake=["V-1"]).clean()

    def test_empty_or_missing_group_is_rejected(self):
        with self.assertRaises(ValidationError):
            self.pool(mixer=[]).clean()
        with self.assertRaises(ValidationError):
            Pool(slug="p", name="P", counts=[2], groups={"snake": ["S-1"]}).clean()

    def test_bad_counts_are_rejected(self):
        for counts in ([3], [], [2, 2]):
            with self.subTest(counts=counts), self.assertRaises(ValidationError):
                Pool(slug="p", name="P", counts=counts, groups=OK).clean()
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `cd server && .venv/bin/python manage.py test library.tests.test_api_pools`
Expected: FAIL — `ImportError: cannot import name 'Pool' from 'library.models'`.

- [ ] **Step 3: Schemat** — `schema/pool.schema.json` (pisany ręcznie, jak `formation.schema.json`):

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://tunnel.lab/schema/pool.schema.json",
  "title": "Pula",
  "description": "Kody Figur po grupach (spec 2026-10-02). Lista kodów = CODES w src/anim/pool.js (test frontu pilnuje).",
  "type": "object",
  "additionalProperties": false,
  "required": ["counts", "groups"],
  "properties": {
    "counts": {
      "type": "array",
      "minItems": 1,
      "uniqueItems": true,
      "items": { "enum": [1, 2, 4] }
    },
    "groups": {
      "type": "object",
      "additionalProperties": false,
      "required": ["snake", "vertical", "mixer"],
      "properties": {
        "snake": {
          "type": "array",
          "minItems": 1,
          "uniqueItems": true,
          "items": { "enum": ["S-1", "S-2", "S-3", "S-4", "S-5", "S-6", "S-7", "S-8"] }
        },
        "vertical": {
          "type": "array",
          "minItems": 1,
          "uniqueItems": true,
          "items": { "enum": ["V-1", "V-2", "V-3", "V-4", "V-5", "V-6", "V-7", "V-8"] }
        },
        "mixer": {
          "type": "array",
          "minItems": 1,
          "uniqueItems": true,
          "items": { "enum": ["M-1", "M-2", "M-3", "M-4", "M-5", "M-6", "M-7", "M-8", "M-9"] }
        }
      }
    }
  }
}
```

- [ ] **Step 4: Walidator** — na końcu `server/library/validate.py`:

```python
def validate_pool(data):
    _check("pool.schema.json", data)
```

- [ ] **Step 5: Model** — w `server/library/models.py` import:

```python
from .validate import (
    validate_clip,
    validate_formation,
    validate_pool,
    validate_pose,
    validate_sequence,
)
```

i klasa zaraz po `class Discipline` (przed `KIND_ORIENTATIONS`):

```python
class Pool(models.Model):
    """
    Pula (spec 2026-10-02, etap B): ręcznie wybrany zbiór kodów Figur w grupach, źródło losowania
    rund. Słownik całej apki jak Discipline — bez autora, edycja w adminie (D2). Po KODZIE, nie po
    slugu: ta sama Pula obsługuje D2W i D4W (Figura do rundy = para kod + liczba flyerów).
    Kolejność losowania (Snake → Vertical → Mixer) jest w kodzie frontu — `jsonb` nie trzyma
    kolejności kluczy obiektu (D3).
    """

    slug = models.SlugField(_("slug"), max_length=40, unique=True)
    name = models.CharField(_("name"), max_length=80)
    order = models.PositiveSmallIntegerField(_("order"), default=0)
    counts = models.JSONField(_("flyers"))
    groups = models.JSONField(_("groups"))

    class Meta:
        ordering = ["order", "slug"]
        verbose_name = _("pool")
        verbose_name_plural = _("pools")

    def __str__(self):
        return self.name

    def clean(self):
        # Admin woła clean() przed zapisem: zły JSON wraca jako błąd formularza, nie jako Pula,
        # na której wywróci się generator (D16).
        validate_pool({"counts": self.counts, "groups": self.groups})
```

- [ ] **Step 6: Migracja z seedem** — `server/library/migrations/0011_pool.py`:

```python
from django.db import migrations, models

OPEN = {
    "snake": ["S-1", "S-2", "S-3", "S-4", "S-5", "S-6"],
    "vertical": ["V-1", "V-2", "V-3", "V-4", "V-5", "V-6", "V-7", "V-8"],
    "mixer": ["M-1", "M-2", "M-3", "M-4", "M-5", "M-6", "M-7", "M-8", "M-9"],
}
INTERMEDIATE = {
    "snake": ["S-1", "S-3", "S-5"],
    "vertical": ["V-1", "V-3", "V-5", "V-7"],
    "mixer": ["M-1", "M-2", "M-6", "M-9"],
}
POOLS = [
    ("d2w-d4w", "D2W & D4W", 1, OPEN),
    ("d2w-d4w-intermediate", "D2W & D4W Intermediate", 2, INTERMEDIATE),
]


def seed(apps, schema_editor):
    """Pule z generatora dynamicflying.com (katalog §4). Solo — poza etapem B (spec, D1)."""
    Pool = apps.get_model("library", "Pool")
    for slug, name, order, groups in POOLS:
        Pool.objects.update_or_create(
            slug=slug,
            defaults={"name": name, "order": order, "counts": [2, 4], "groups": groups},
        )


class Migration(migrations.Migration):

    dependencies = [
        ("library", "0010_verbose_names"),
    ]

    operations = [
        migrations.CreateModel(
            name="Pool",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("slug", models.SlugField(max_length=40, unique=True, verbose_name="slug")),
                ("name", models.CharField(max_length=80, verbose_name="name")),
                ("order", models.PositiveSmallIntegerField(default=0, verbose_name="order")),
                ("counts", models.JSONField(verbose_name="flyers")),
                ("groups", models.JSONField(verbose_name="groups")),
            ],
            options={
                "verbose_name": "pool",
                "verbose_name_plural": "pools",
                "ordering": ["order", "slug"],
            },
        ),
        migrations.RunPython(seed, migrations.RunPython.noop),
    ]
```

- [ ] **Step 7: Serializer, widok, URL.**

`server/library/serializers.py` — `Pool` do importu z `.models` (alfabetycznie: `Formation, Pool, Pose`)
i po `PoseKindSerializer`:

```python
class PoolSerializer(serializers.ModelSerializer):
    class Meta:
        model = Pool
        fields = ["slug", "name", "order", "counts", "groups"]
```

`server/library/views.py` — `Pool` do importu z `.models`, `PoolSerializer` do importu z
`.serializers` (alfabetycznie), na końcu pliku:

```python
class PoolViewSet(viewsets.ReadOnlyModelViewSet):
    """Pule (etap B): słownik jak dyscypliny — czyta każdy, zmienia admin."""

    queryset = Pool.objects.all()
    serializer_class = PoolSerializer
    lookup_field = "slug"
```

`server/config/urls.py` — `PoolViewSet` do importu z `library.views` (między `FormationViewSet` a
`PoseKindViewSet`) i po `pose-kinds`:

```python
router.register("pools", PoolViewSet, basename="pool")
```

- [ ] **Step 8: Uruchom — ma przejść; migracje zgodne z modelem**

Run: `cd server && .venv/bin/python manage.py test library.tests.test_api_pools`
Expected: PASS (8 testów).
Run: `cd server && .venv/bin/python manage.py makemigrations --check --dry-run`
Expected: `No changes detected`.

- [ ] **Step 9: Całość serwera i lint**

Run: `cd server && .venv/bin/python manage.py test && cd .. && PYENV_VERSION=tunnel_lab_3.12.11 npm run lint:server`
Expected: OK (`accounts.tests.test_roles` dalej liczy 24 prawa — `accounts/0001` idzie przed
`library/0011`, Pulę dostaje grupa dopiero w Tasku 2); ruff czysty.

- [ ] **Step 10: Commit**

```bash
git add schema/pool.schema.json server/library/models.py server/library/validate.py \
  server/library/migrations/0011_pool.py server/library/serializers.py server/library/views.py \
  server/config/urls.py server/library/tests/test_api_pools.py
git commit -m "Pula: model, schemat, seed D2W & D4W (Open, Intermediate), GET /api/pools/" \
  -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 2 [proste]: Admin — Pula, prawa Redaktora biblioteki, tłumaczenia, smoke w CI

**Files:**
- Create: `server/accounts/migrations/0002_editor_pool.py`, `server/library/tests/test_admin_pool.py`
- Modify: `server/library/admin.py`, `server/config/admin_site.py` (`ORDER`),
  `server/config/tests/test_admin_tabs.py`, `server/accounts/tests/test_roles.py`,
  `server/library/tests/test_names.py`, `server/locale/pl/LC_MESSAGES/django.po` (+ `django.mo`),
  `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: `Pool` i `Pool.clean()` z Taska 1.
- Produces: `/admin/library/pool/` (lista, dodawanie, edycja JSON-a z błędem w formularzu), prawa
  `view/add/change/delete_pool` w grupie `library-editor`.

- [ ] **Step 1: Testy (padną)**

`server/library/tests/test_admin_pool.py`:

```python
"""Pula w adminie (spec 2026-10-02, D16): JSON walidowany schematem, błąd zostaje w formularzu."""
from django.contrib.auth.models import User
from django.test import TestCase

from library.models import Pool

GROUPS = '{"snake": ["S-1"], "vertical": ["V-1"], "mixer": ["M-1"]}'


class PoolAdminTest(TestCase):
    def setUp(self):
        boss = User.objects.create_superuser("boss", "boss@example.com", "haslo")
        self.client.force_login(boss)

    def add(self, groups):
        return self.client.post(
            "/admin/library/pool/add/",
            {"slug": "klub", "name": "Klub", "order": 3, "counts": "[2]", "groups": groups},
        )

    def test_valid_pool_is_saved(self):
        self.assertEqual(self.add(GROUPS).status_code, 302)
        self.assertEqual(Pool.objects.get(slug="klub").groups["snake"], ["S-1"])

    def test_unknown_code_stays_in_the_form(self):
        res = self.add(GROUPS.replace("S-1", "S-9"))
        self.assertEqual(res.status_code, 200)  # formularz z błędem, bez przekierowania
        self.assertTrue(res.context["adminform"].form.errors)
        self.assertFalse(Pool.objects.filter(slug="klub").exists())
```

`server/config/tests/test_admin_tabs.py` — oczekiwana lista modeli zakładki Biblioteka:

```python
            ["Pose", "PoseKind", "Clip", "Formation", "Sequence", "Pool", "Discipline"],
```

`server/accounts/tests/test_roles.py` — `test_editor_group_has_every_library_permission`:

```python
        # 7 modeli biblioteki × view/add/change/delete (Pula od etapu B, accounts/0002).
        self.assertEqual(group.permissions.filter(content_type__app_label="library").count(), 28)
```

`server/library/tests/test_names.py` — `Pool` do importu z `library.models` i w `test_polish_names`:

```python
            self.assertEqual(str(Pool._meta.verbose_name_plural), "Pule")
```

- [ ] **Step 2: Uruchom — mają paść**

Run: `cd server && .venv/bin/python manage.py test library.tests.test_admin_pool config.tests.test_admin_tabs accounts.tests.test_roles library.tests.test_names`
Expected: FAIL — 404 na `/admin/library/pool/add/`, brak „Pool” w zakładce, 24 ≠ 28, „pools” ≠ „Pule”.

- [ ] **Step 3: Admin** — `server/library/admin.py`, import `Pool` z `.models` (alfabetycznie) i po
`DisciplineAdmin`:

```python
@admin.register(Pool)
class PoolAdmin(admin.ModelAdmin):
    # `counts` i `groups` to JSON — walidację robi Pool.clean() (schema/pool.schema.json).
    list_display = ("name", "slug", "counts", "order")
    prepopulated_fields = {"slug": ("name",)}
```

`server/config/admin_site.py` — `ORDER`, Pula po Sekwencjach (łańcuch budowania, potem słowniki):

```python
ORDER = (
    "pose", "posekind", "clip", "formation", "sequence", "pool", "discipline",
    "user", "group", "emailaddress", "socialaccount", "socialapp", "socialtoken", "site",
)
```

- [ ] **Step 4: Prawa Redaktora biblioteki** — `server/accounts/migrations/0002_editor_pool.py`:

```python
from django.contrib.auth.management import create_permissions
from django.db import migrations


def add_pool(apps, schema_editor):
    """
    Redaktor biblioteki dostaje Pule jak resztę biblioteki: 0001 nadała prawa modelom, które wtedy
    istniały. `add`, nie `set` — prawa, które admin grupie świadomie odebrał, zostają odebrane.
    """
    library = apps.get_app_config("library")
    library.models_module = True
    create_permissions(library, apps=apps, verbosity=0)
    Group = apps.get_model("auth", "Group")
    Permission = apps.get_model("auth", "Permission")
    group = Group.objects.filter(name="library-editor").first()
    if group:
        group.permissions.add(
            *Permission.objects.filter(content_type__app_label="library", content_type__model="pool")
        )


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0001_library_editor"),
        ("library", "0011_pool"),
    ]

    operations = [migrations.RunPython(add_pool, migrations.RunPython.noop)]
```

- [ ] **Step 5: Tłumaczenia** — `server/locale/pl/LC_MESSAGES/django.po`, po wpisie `msgid "figures"`:

```
msgid "pool"
msgstr "Pula"

msgid "pools"
msgstr "Pule"

msgid "groups"
msgstr "grupy"
```

Run: `cd server && .venv/bin/python manage.py compile_po`
Expected: `django.mo` przepisany (test `config.tests.test_i18n` pilnuje zgodności z `.po`).

- [ ] **Step 6: Smoke po wdrożeniu** — `.github/workflows/ci.yml`, w „Sprawdzenie po wdrożeniu”, zaraz
po linii z `/api/disciplines/`:

```yaml
          # Seed pul z migracji library/0011 (etap B).
          curl -fsS "https://$DOMAIN/api/pools/" | grep -q '"d2w-d4w"'
```

- [ ] **Step 7: Uruchom — ma przejść**

Run: `cd server && .venv/bin/python manage.py test && .venv/bin/python manage.py makemigrations --check --dry-run && cd .. && PYENV_VERSION=tunnel_lab_3.12.11 npm run lint:server`
Expected: OK, `No changes detected`, ruff czysty.

- [ ] **Step 8: Commit**

```bash
git add server/library/admin.py server/config/admin_site.py server/accounts/migrations/0002_editor_pool.py \
  server/library/tests/test_admin_pool.py server/config/tests/test_admin_tabs.py \
  server/accounts/tests/test_roles.py server/library/tests/test_names.py \
  server/locale/pl/LC_MESSAGES/django.po server/locale/pl/LC_MESSAGES/django.mo .github/workflows/ci.yml
git commit -m "Pula w adminie: walidacja JSON-a, prawa Redaktora biblioteki, tłumaczenia, smoke w CI" \
  -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 3 [proste]: Front — tabela kodów i losowanie rund

**Files:**
- Create: `src/anim/pool.js`, `src/anim/pool.test.mjs`

**Interfaces:**
- Consumes: `schema/pool.schema.json` (Task 1) — tylko w teście.
- Produces:
  - `CODES: Record<string, { group: 'snake'|'vertical'|'mixer'|'entry'|'transition'|'exit', name: string, head?: 'HD'|'HU' }>`
  - `DRAW = ['snake', 'vertical', 'mixer']`
  - `drawRounds(groups: { snake: string[], vertical: string[], mixer: string[] }, n: number, random = Math.random) → Array<{ snake, vertical, mixer }>`

- [ ] **Step 1: Testy (padną — brak modułu)** — `src/anim/pool.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CODES, DRAW, drawRounds } from './pool.js';

// Powtarzalny RNG (LCG): testy nie zależą od Math.random. Iloczyn mieści się w 2^53.
const lcg = (seed) => () => (seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32;
const OPEN = {
  snake: ['S-1', 'S-2', 'S-3', 'S-4', 'S-5', 'S-6'],
  vertical: ['V-1', 'V-2', 'V-3', 'V-4', 'V-5', 'V-6', 'V-7', 'V-8'],
  mixer: ['M-1', 'M-2', 'M-3', 'M-4', 'M-5', 'M-6', 'M-7', 'M-8', 'M-9'],
};
const sorted = (xs) => [...xs].sort();

test('runda: po jednej Figurze z grupy, kolejność Snake → Vertical → Mixer', () => {
  const [r] = drawRounds(OPEN, 1, lcg(1));
  assert.deepEqual(Object.keys(r), DRAW);
  for (const g of DRAW) assert.ok(OPEN[g].includes(r[g]), `${g}: ${r[g]}`);
});

test('worek: Figura nie wraca, dopóki grupa się nie wyczerpie — potem nowy worek (D8)', () => {
  const rounds = drawRounds(OPEN, 18, lcg(7));
  const snakes = rounds.map((r) => r.snake);
  // 6 Snake'ów: rundy 1–6, 7–12 i 13–18 to po jednej permutacji puli.
  for (let k = 0; k < 18; k += 6) assert.deepEqual(sorted(snakes.slice(k, k + 6)), sorted(OPEN.snake));
  // Grupy niezależne: 8 Verticali bez powtórki w rundach 1–8, choć Snake'i zaczęły już drugi worek.
  assert.equal(new Set(rounds.slice(0, 8).map((r) => r.vertical)).size, 8);
});

test('losowanie używa wstrzykniętego RNG i jest nim powtarzalne', () => {
  const low = drawRounds(OPEN, 6, () => 0).map((r) => r.snake);
  const high = drawRounds(OPEN, 6, () => 0.999).map((r) => r.snake);
  assert.notDeepEqual(low, high);
  assert.deepEqual(drawRounds(OPEN, 6, lcg(3)), drawRounds(OPEN, 6, lcg(3)));
});

test('grupa z jedną Figurą i zero rund', () => {
  const one = { snake: ['S-1'], vertical: ['V-1'], mixer: ['M-1'] };
  assert.deepEqual(drawRounds(one, 3, lcg(1)).map((r) => r.snake), ['S-1', 'S-1', 'S-1']);
  assert.deepEqual(drawRounds(OPEN, 0, lcg(1)), []);
});

test('kody Snake/Vertical/Mixer = enum w schema/pool.schema.json', () => {
  const schema = JSON.parse(readFileSync(new URL('../../schema/pool.schema.json', import.meta.url)));
  for (const g of DRAW) {
    assert.deepEqual(
      schema.properties.groups.properties[g].items.enum,
      Object.keys(CODES).filter((c) => CODES[c].group === g)
    );
  }
});

test('każdy Snake ma orientację; przejścia, wejście i wyjście mają swoje grupy', () => {
  for (const [c, v] of Object.entries(CODES)) if (v.group === 'snake') assert.ok(['HD', 'HU'].includes(v.head), c);
  assert.deepEqual(
    ['ENT', 'T-HD-SV', 'T-HU-SV', 'T-M-HD', 'T-M-HU', 'EXIT-HD', 'EXIT-HU'].map((c) => CODES[c].group),
    ['entry', 'transition', 'transition', 'transition', 'transition', 'exit', 'exit']
  );
});
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `node --test src/anim/pool.test.mjs`
Expected: FAIL — `Cannot find module '…/src/anim/pool.js'`.

- [ ] **Step 3: Implementacja** — `src/anim/pool.js`:

```js
/**
 * Pula i Speed Routine D2W/D4W (spec 2026-10-02, etap B). Czyste funkcje: losowanie z
 * wstrzykiwanym RNG, budowa rundy z kodów, dobór Figur z biblioteki — sprawdzane `node --test`,
 * UI (`PoolGenerator.jsx`) tylko je woła.
 */

/**
 * Kody FAI Dynamic 2026 (Annex A, katalog §3) i kody przejść, wejścia i wyjścia (spec, D4) — STAŁE:
 * na nich stoi lista Figur do nagrania (Etap C). `head` — orientacja Snake'a, od której zależą
 * przejścia i wyjście (D5). Snake/Vertical/Mixer = `enum` w schema/pool.schema.json (test pilnuje).
 * Nazwy Figur po angielsku jak w FAI, przejść po polsku (D17).
 */
export const CODES = {
  'S-1': { group: 'snake', name: 'Head-down Inface Snake', head: 'HD' },
  'S-2': { group: 'snake', name: 'Head-down Switching Snake', head: 'HD' },
  'S-3': { group: 'snake', name: 'Head-up Inface Snake', head: 'HU' },
  'S-4': { group: 'snake', name: 'Head-up Switching Snake', head: 'HU' },
  'S-5': { group: 'snake', name: 'Head-down Mixed Snake', head: 'HD' },
  'S-6': { group: 'snake', name: 'Head-up Mixed Snake', head: 'HU' },
  'S-7': { group: 'snake', name: 'Head-down Inface 360 Snake', head: 'HD' },
  'S-8': { group: 'snake', name: 'Head-up Inface 360 Snake', head: 'HU' },
  'V-1': { group: 'vertical', name: 'Back Layout' },
  'V-2': { group: 'vertical', name: 'Butterfly' },
  'V-3': { group: 'vertical', name: 'Classic' },
  'V-4': { group: 'vertical', name: 'Head-down 360°' },
  'V-5': { group: 'vertical', name: 'Head-up 360°' },
  'V-6': { group: 'vertical', name: 'Crossing Classic' },
  'V-7': { group: 'vertical', name: 'Bottom Loop' },
  'V-8': { group: 'vertical', name: 'Crossing Layout' },
  'M-1': { group: 'mixer', name: 'Head-down Inface Circles' },
  'M-2': { group: 'mixer', name: 'Head-up Inface Circles' },
  'M-3': { group: 'mixer', name: 'Mixed Circles' },
  'M-4': { group: 'mixer', name: 'Reverse Mixed Circles' },
  'M-5': { group: 'mixer', name: 'Head-down Shuffler' },
  'M-6': { group: 'mixer', name: 'Head-up Shuffler' },
  'M-7': { group: 'mixer', name: 'Mixed Shuffler' },
  'M-8': { group: 'mixer', name: 'Head-down Inface Shuffler' },
  'M-9': { group: 'mixer', name: 'Head-up Inface Shuffler' },
  ENT: { group: 'entry', name: 'Wejście' },
  'T-HD-SV': { group: 'transition', name: 'Przejście HD Snake → Vertical' },
  'T-HU-SV': { group: 'transition', name: 'Przejście HU Snake → Vertical' },
  'T-M-HD': { group: 'transition', name: 'Przejście Mixer → HD' },
  'T-M-HU': { group: 'transition', name: 'Przejście Mixer → HU' },
  'EXIT-HD': { group: 'exit', name: 'Wyjście HD' },
  'EXIT-HU': { group: 'exit', name: 'Wyjście HU' },
};

/** Grupy rundy w kolejności lotu (FAI 2.10.1). W kodzie, nie w Puli: `jsonb` gubi kolejność kluczy (D3). */
export const DRAW = ['snake', 'vertical', 'mixer'];

/** Fisher–Yates na kopii; `random` jak `Math.random` (0 ≤ x < 1). */
function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Rundy zawodów jak generator dynamicflying.com (D8): każda grupa ma worek — tasowanie bez
 * zwracania, po wyczerpaniu od nowa; grupy niezależne. Figura nie wraca, dopóki worek jej grupy
 * się nie opróżni; na styku worków może wypaść dwa razy z rzędu (jak w oryginale).
 */
export function drawRounds(groups, n, random = Math.random) {
  const bags = Object.fromEntries(DRAW.map((g) => [g, []]));
  return Array.from({ length: n }, () =>
    Object.fromEntries(
      DRAW.map((g) => {
        if (!bags[g].length) bags[g] = shuffle(groups[g], random);
        return [g, bags[g].shift()];
      })
    )
  );
}
```

- [ ] **Step 4: Uruchom — ma przejść**

Run: `node --test src/anim/pool.test.mjs && npm run lint`
Expected: 6 pass; eslint czysty.

- [ ] **Step 5: Commit**

```bash
git add src/anim/pool.js src/anim/pool.test.mjs
git commit -m "Pula: tabela kodów (Annex A + przejścia) i losowanie rund z workiem per grupa" \
  -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 4 [złożone]: Front — Speed Routine z trójki i dobór Figur

**Files:**
- Modify: `src/anim/pool.js` (dopisać na końcu), `src/anim/pool.test.mjs` (dopisać na końcu)

**Interfaces:**
- Consumes: `CODES` (Task 3); `addStep(steps, figure, group)` z `src/anim/sequenceSteps.js`
  (przypina snake/vertical/mixer/exit); `bakeSequence` z `src/anim/sequence.js` (tylko test).
- Produces:
  - `speedRoutine({ snake, vertical, mixer }) → Array<{ code: string, mirror: boolean }>` (17 pozycji;
    nieznany Snake → `Error`)
  - `pickFigure(formations, code, count) → Figure | null` (Figura z `listFormations`: `{ id, code, count, mine, published }`)
  - `composeRoutine(entries, count, formations) → { steps: Step[], missing: string[] }`
  - `routineName({ snake, vertical, mixer }, count) → string` („Speed D2W: S-1 / V-3 / M-5”)

- [ ] **Step 1: Testy (padną — brak eksportów)** — dopisz w `src/anim/pool.test.mjs` (import na górze
rozszerz do `CODES, DRAW, drawRounds, speedRoutine, pickFigure, composeRoutine, routineName` i dodaj
`import { bakeSequence } from './sequence.js';`):

```js
const LINE_BOUND = ['snake', 'vertical', 'mixer', 'exit'];
const fig = (id, code, count, extra = {}) => ({ id, code, count, mine: true, published: false, ...extra });

test('Speed Routine HD: wejście, runda ×3 z przejściami HD, runda 2 w lustrze w całości, wyjście', () => {
  const r = speedRoutine({ snake: 'S-1', vertical: 'V-3', mixer: 'M-5' });
  assert.deepEqual(r.map((e) => e.code), [
    'ENT',
    'S-1', 'T-HD-SV', 'V-3', 'M-5', 'T-M-HD',
    'S-1', 'T-HD-SV', 'V-3', 'M-5', 'T-M-HD',
    'S-1', 'T-HD-SV', 'V-3', 'M-5', 'T-M-HD',
    'EXIT-HD',
  ]);
  // Lustro: cała runda 2 z przejściem do Snake'a 3 (ustalenie 7); wejście i wyjście bez.
  assert.deepEqual(r.map((e) => e.mirror), [
    false, false, false, false, false, false, true, true, true, true, true, false, false, false, false, false, false,
  ]);
});

test('Snake head-up: przejścia i wyjście HU, żadnego HD (D5, D6)', () => {
  for (const snake of ['S-3', 'S-4', 'S-6']) {
    const codes = speedRoutine({ snake, vertical: 'V-1', mixer: 'M-2' }).map((e) => e.code);
    assert.deepEqual([codes[2], codes[5], codes[15], codes[16]], ['T-HU-SV', 'T-M-HU', 'T-M-HU', 'EXIT-HU'], snake);
    assert.ok(!codes.some((c) => c.includes('HD')), snake);
  }
});

test('nieznany Snake → wyjątek zamiast cichej złej trasy', () => {
  assert.throws(() => speedRoutine({ snake: 'V-1', vertical: 'V-1', mixer: 'M-1' }), /Snake/);
});

test('dobór Figury: własna przed opublikowaną cudzą; cudza nieopublikowana i inny count się nie liczą (D9)', () => {
  const theirs = fig('s1-katalog', 'S-1', 2, { mine: false, published: true });
  const mine = fig('s1-moja', 'S-1', 2);
  const hidden = fig('s1-ukryta', 'S-1', 2, { mine: false, published: false });
  assert.equal(pickFigure([theirs, mine], 'S-1', 2), mine);
  assert.equal(pickFigure([hidden, theirs], 'S-1', 2), theirs);
  assert.equal(pickFigure([hidden], 'S-1', 2), null);
  assert.equal(pickFigure([fig('s1-4', 'S-1', 4)], 'S-1', 2), null);
});

test('kod porównany bez wielkości liter, spacji i myślników (D9)', () => {
  assert.equal(pickFigure([fig('a', 's1', 2)], 'S-1', 2)?.id, 'a');
  assert.equal(pickFigure([fig('b', 'T HD SV', 2)], 'T-HD-SV', 2)?.id, 'b');
  assert.equal(pickFigure([fig('c', '', 2)], 'S-1', 2), null);
  assert.equal(pickFigure([fig('d', 'T-HU-SV', 2)], 'T-HD-SV', 2), null);
});

test('ułożenie: Figury po slugu, brakujące jako KOD, przypięcia wg grupy kodu, lustro rundy 2 (D10, D11)', () => {
  const entries = speedRoutine({ snake: 'S-1', vertical: 'V-3', mixer: 'M-5' });
  const formations = [fig('wejscie-2', 'ENT', 2), fig('s1-2', 'S-1', 2), fig('s1-4', 'S-1', 4)];
  const { steps, missing } = composeRoutine(entries, 2, formations);
  assert.equal(steps.length, 17);
  assert.deepEqual(steps.slice(0, 3).map((s) => s.figure), ['wejscie-2', 's1-2', 'T-HD-SV']);
  assert.deepEqual(steps[0], { figure: 'wejscie-2', mirror: false, pinned: false, rotate: 0, lead: 0 });
  assert.deepEqual(steps.map((s) => s.pinned), entries.map((e) => LINE_BOUND.includes(CODES[e.code].group)));
  assert.deepEqual(steps.map((s) => s.mirror), entries.map((e) => e.mirror));
  assert.deepEqual(missing, ['T-HD-SV', 'V-3', 'M-5', 'T-M-HD', 'EXIT-HD']);
});

test('Sekwencja z samych braków piecze się bez wyjątku — każdy brak wskazuje swoje miejsce', () => {
  const { steps, missing } = composeRoutine(speedRoutine({ snake: 'S-3', vertical: 'V-1', mixer: 'M-2' }), 4, []);
  assert.equal(missing.length, 7);
  const baked = bakeSequence({ count: 4, steps }, { figureOf: () => null, clipOf: () => null });
  assert.deepEqual(baked.warnings.map((w) => [w.kind, w.step]), steps.map((_, k) => ['missing', k]));
  assert.equal(baked.duration, 0);
  assert.equal(baked.flyers.length, 4);
});

test('nazwa ułożonej Sekwencji jak w specu Sekwencji', () => {
  assert.equal(routineName({ snake: 'S-1', vertical: 'V-3', mixer: 'M-5' }, 2), 'Speed D2W: S-1 / V-3 / M-5');
  assert.equal(routineName({ snake: 'S-3', vertical: 'V-7', mixer: 'M-2' }, 4), 'Speed D4W: S-3 / V-7 / M-2');
});
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `node --test src/anim/pool.test.mjs`
Expected: FAIL — `speedRoutine` (i reszta) nie jest eksportowane.

- [ ] **Step 3: Implementacja** — w `src/anim/pool.js` import na górze pliku:

```js
import { addStep } from './sequenceSteps.js';
```

i na końcu pliku:

```js
/**
 * Speed Routine D2W/D4W z jednej trójki (FAI 2.10.1, katalog §4): wejście, runda ×3, wyjście.
 * Runda = Snake → przejście do Verticala → Vertical → Mixer → przejście z Mixera (Vertical →
 * Mixer to styk bez przejścia). Przejścia i wyjście wg orientacji Snake'a z tabeli (D5); po
 * trzecim Mixerze to samo przejście prowadzi do wyjścia (D6). Runda 2 w lustrze w CAŁOŚCI, z
 * przejściem do Snake'a 3 (ustalenie 7); wejście i wyjście bez lustra. 17 pozycji.
 */
export function speedRoutine({ snake, vertical, mixer }) {
  const head = CODES[snake]?.head;
  if (!head) throw new Error(`Nieznany Snake „${snake}”.`);
  const round = (mirror) =>
    [snake, `T-${head}-SV`, vertical, mixer, `T-M-${head}`].map((code) => ({ code, mirror }));
  return [
    { code: 'ENT', mirror: false },
    ...round(false),
    ...round(true),
    ...round(false),
    { code: `EXIT-${head}`, mirror: false },
  ];
}

// „s1” = „S1” = „S-1”: kod wpisuje człowiek, a literówka chowałaby Figurę przed generatorem (D9).
const norm = (code) => String(code ?? '').toUpperCase().replace(/[\s-]/g, '');

/**
 * Figura do kodu (D9): para (kod, liczba flyerów); najpierw własna, potem opublikowana cudza;
 * cudza nieopublikowana się nie liczy. Przy kilku — pierwsza na liście (kolejność API, po slugu).
 */
export function pickFigure(formations, code, count) {
  const fits = formations.filter((f) => f.count === count && norm(f.code) === norm(code));
  return fits.find((f) => f.mine !== false) ?? fits.find((f) => f.published) ?? null;
}

/**
 * Kroki Sekwencji z pozycji Speed Routine (D10, D11). Przypięcie jak przy dodaniu kroku
 * (`addStep`), grupa z tabeli kodów — rola kroku w rundzie wynika z kodu, nie z rekordu Figury.
 * Krok bez Figury dostaje KOD zamiast sluga: slug z serwera nie ma wielkich liter, więc kod nie
 * trafi w cudzy rekord, a player pokaże w tym miejscu `missing`. `missing` — kody bez Figury,
 * bez powtórzeń, w kolejności lotu.
 */
export function composeRoutine(entries, count, formations) {
  const steps = entries.map(({ code, mirror }) => {
    const [step] = addStep([], pickFigure(formations, code, count)?.id ?? code, CODES[code].group);
    return mirror ? { ...step, mirror: true } : step;
  });
  const missing = [...new Set(entries.map((e) => e.code))].filter((c) => !pickFigure(formations, c, count));
  return { steps, missing };
}

/** Nazwa podpowiadana ułożonej Sekwencji (D13) — przykład ze specu Sekwencji. */
export const routineName = ({ snake, vertical, mixer }, count) =>
  `Speed D${count}W: ${snake} / ${vertical} / ${mixer}`;
```

- [ ] **Step 4: Uruchom — ma przejść**

Run: `node --test src/anim/pool.test.mjs && npm run test:front && npm run lint`
Expected: 14 pass w `pool.test.mjs`; cały front zielony; eslint czysty.

- [ ] **Step 5: Mutacje (dowód, że testy pilnują)** — po każdej przywróć plik:
  - `round(true)` → `round(false)`: pada „Speed Routine HD…”;
  - `` `EXIT-${head}` `` → `'EXIT-HD'`: pada „Snake head-up…”;
  - w `norm` usuń `.replace(/[\s-]/g, '')`: pada „kod porównany…”;
  - `fits.find((f) => f.published)` → `fits[0]`: pada „dobór Figury…”.

- [ ] **Step 6: Commit**

```bash
git add src/anim/pool.js src/anim/pool.test.mjs
git commit -m "Pula: Speed Routine z trójki (przejścia wg orientacji Snake'a, runda 2 w lustrze) i dobór Figur po kodzie" \
  -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 5 [proste]: Dane — `listPools`, `published` Figury, pule w bibliotece

**Files:**
- Modify: `src/data/repo.js` (`withDisciplines`, nowa `listPools` po `listPoseKinds`),
  `src/data/repo.test.mjs` (nowy test na końcu), `src/ui/useLibrary.js`

**Interfaces:**
- Consumes: `GET /api/pools/` (Task 1).
- Produces: `listPools(): Promise<Pool[]>` (`{ slug, name, order, counts, groups }`); rekordy z
  `listFormations`/`listSequences` niosą `published: boolean`; `useLibrary()` zwraca `pools`
  (pusta tablica, dopóki API nie odpowie albo gdy padnie).

- [ ] **Step 1: Test (padnie)** — na końcu `src/data/repo.test.mjs`:

```js
test('listPools czyta /api/pools/ bez przeróbek; Figury z listy niosą `published` (etap B, D9)', async () => {
  const pool = {
    slug: 'd2w-d4w', name: 'D2W & D4W', order: 1, counts: [2, 4],
    groups: { snake: ['S-1'], vertical: ['V-1'], mixer: ['M-1'] },
  };
  const data = { id: 'x', count: 1, flyers: [{ clipId: 'c', offset: { x: 0, z: 0 } }] };
  stub(async (url) =>
    url.endsWith('/pools/')
      ? ok([pool])
      : ok([
          { slug: 'x', mine: false, published: true, disciplines: [], data },
          // Brak pola (stary backend w oknie wdrożenia) = nieopublikowana.
          { slug: 'y', mine: false, disciplines: [], data: { ...data, id: 'y' } },
        ]));
  const { listPools, listFormations } = await import('./repo.js?57');
  assert.deepEqual(await listPools(), [pool]);
  const formations = await listFormations();
  assert.deepEqual(formations.map((f) => [f.id, f.published]), [['x', true], ['y', false]]);
});
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `node --test src/data/repo.test.mjs`
Expected: FAIL — `listPools is not a function`.

- [ ] **Step 3: Implementacja** — `src/data/repo.js`:

```js
/*
 * Pola rekordu obok `data`: `mine` (czy mój — „Kopiuj do siebie" vs ×), dyscypliny i `published`
 * (generator rund bierze cudzą Figurę tylko opublikowaną — etap B, D9). Brak `mine` (stary backend
 * w oknie wdrożenia) znaczy „mój", jak dotąd; brak `published` — nieopublikowany.
 */
const own = (record) => ({ mine: record.mine ?? true });
const withDisciplines = (record) => ({
  ...own(record),
  disciplines: record.disciplines ?? [],
  published: record.published === true,
});
```

(zastępuje dotychczasowy komentarz i definicje `own`/`withDisciplines`), a po `listPoseKinds`:

```js
/** Pule do generatora rund (etap B) — słownik jak dyscypliny, bez cache. */
export async function listPools() {
  return req('/pools/');
}
```

`src/ui/useLibrary.js` — `listPools` do importu z `../data/repo.js`; stan obok `poseKinds`:

```js
  const [pools, setPools] = useState([]);
```

w drugim `useEffect` (osobno od rdzenia katalogu — awaria nowego endpointu nie kasuje biblioteki, E5):

```js
    listPools()
      .then(setPools)
      .catch((err) => console.error('Nie udało się wczytać pul:', err));
```

i w zwracanym obiekcie, po `disciplines,`:

```js
    pools,
```

- [ ] **Step 4: Uruchom — ma przejść**

Run: `npm run test:front && npm run lint`
Expected: zielono (nowy test pass); eslint czysty.

- [ ] **Step 5: Commit**

```bash
git add src/data/repo.js src/data/repo.test.mjs src/ui/useLibrary.js
git commit -m "Dane: listPools, published przy Figurach, pule w bibliotece" \
  -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 6 [proste]: Edytor Sekwencji — blokada zapisu przy brakach, nazwy kodów, podpowiedziana nazwa

**Files:**
- Modify: `src/ui/sequenceMode.js`, `src/ui/sequenceMode.test.mjs`, `src/ui/SequenceEditor.jsx`

**Interfaces:**
- Consumes: `CODES` (Task 3); ostrzeżenia `bakeSequence` (`{ kind: 'missing', detail: <figure> }`).
- Produces: `missingFigures(warnings) → string[]`; prop `SequenceEditor.draftName: string`
  (domyślnie `''`) — początkowa nazwa nowej Sekwencji (Task 7 podaje ją z generatora).

- [ ] **Step 1: Test (padnie)** — w `src/ui/sequenceMode.test.mjs` dopisz `missingFigures` do importu
z `./sequenceMode.js` i na końcu:

```js
test('missingFigures: brakujące Figury bez powtórzeń, inne ostrzeżenia pominięte (etap B, D10)', () => {
  assert.deepEqual(
    missingFigures([
      { kind: 'missing', step: 2, detail: 'T-HD-SV' },
      { kind: 'gap', step: 3, detail: 0.5 },
      { kind: 'missing', step: 7, detail: 'T-HD-SV' },
      { kind: 'missing', step: 3, detail: 'V-3' },
    ]),
    ['T-HD-SV', 'V-3']
  );
  assert.deepEqual(missingFigures([]), []);
});
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `node --test src/ui/sequenceMode.test.mjs`
Expected: FAIL — `missingFigures is not a function`.

- [ ] **Step 3: `missingFigures`** — w `src/ui/sequenceMode.js`, po `groupWarnings`:

```js
/**
 * Figury, których brakuje (ostrzeżenia `missing`), bez powtórzeń — blokują zapis Sekwencji
 * (etap B, D10): serwer i tak odrzuca nieznaną Figurę, a tak instruktor widzi listę od razu.
 */
export const missingFigures = (warnings) => [
  ...new Set(warnings.filter((w) => w.kind === 'missing').map((w) => w.detail)),
];
```

- [ ] **Step 4: `SequenceEditor.jsx`** — zmiany po kolei:

Importy:

```jsx
import { groupWarnings, warningText, flyersLabel, stepsWord, missingFigures } from './sequenceMode.js';
import { CODES } from '../anim/pool.js';
```

Props — po `record = null,`:

```jsx
  draftName = '',
```

Stan nazwy (podpowiedź z generatora, D13; rodzic przemontowuje panel kluczem, więc nowa podpowiedź
wchodzi przy każdym ułożeniu):

```jsx
  const [name, setName] = useState(record?.label ?? draftName);
```

Pusta karta — notka:

```jsx
          <p className="panel__note">
            Żadna Sekwencja nie jest otwarta. Wczytaj zapisaną z listy „Sekwencje”, zacznij nową albo ułóż Speed
            Routine w „Generatorze rund” niżej.
          </p>
```

Po `const rows = baked ? groupWarnings(baked.warnings) : [];`:

```jsx
  const missing = baked ? missingFigures(baked.warnings) : [];
```

Strażnik w `save` — Enter w polu nazwy woła `save()` wprost, z pominięciem wyłączonego przycisku
(Review Focus 3):

```jsx
    if (!trimmed || saving || !n || missing.length) return;
```

Etykieta kroku — krok bez Figury pokazuje nazwę kodu z generatora (D10):

```jsx
                <span className="seq__label">{fig ? (fig.code ? fig.label : '') : (CODES[st.figure]?.name ?? '')}</span>
```

Przycisk zapisu i notka pod nim (zamiast obecnego `disabled={!trimmed || saving || !n}` i samego
`panel__row` z przyciskiem):

```jsx
        <div className="panel__row">
          <button
            type="button"
            data-save
            className={`btn btn--sm ${saveAs === 'overwrite' ? 'btn--warn' : 'btn--primary'}`}
            disabled={!trimmed || saving || !n || missing.length > 0}
            onClick={save}
          >
            {saving ? 'Zapisywanie…' : LABEL[saveAs]}
          </button>
        </div>
        {missing.length > 0 && (
          <p className="panel__note">
            Zapis po uzupełnieniu Figur: {missing.join(', ')} — nagraj je albo usuń te kroki.
          </p>
        )}
```

- [ ] **Step 5: Uruchom — ma przejść**

Run: `npm run test:front && npm run lint && npm run build`
Expected: zielono; eslint czysty; `vite build` OK.

- [ ] **Step 6: Commit**

```bash
git add src/ui/sequenceMode.js src/ui/sequenceMode.test.mjs src/ui/SequenceEditor.jsx
git commit -m "Sekwencja: zapis zablokowany przy brakujących Figurach, nazwy kodów w krokach, podpowiedziana nazwa" \
  -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 7 [złożone]: Generator rund w panelu i „Ułóż Sekwencję”

**Files:**
- Create: `src/ui/PoolGenerator.jsx`, `e2e/generator.spec.js`
- Modify: `src/App.jsx` (stan `seqDraft` przy `seqEpoch`; `newSequence`/`openSequence` →
  wspólne `loadSequence` + nowe `composeSequence`; `sequenceProps`), `src/ui/ControlPanel.jsx`

**Interfaces:**
- Consumes: `CODES`, `DRAW`, `drawRounds`, `speedRoutine`, `composeRoutine`, `routineName` (Task 3–4);
  `library.pools` (Task 5); `SequenceEditor.draftName`, blokada zapisu (Task 6);
  `FIGURE_GROUP_LABELS` z `src/anim/formation.js`.
- Produces: `<PoolGenerator pools formations onCompose />`; `onCompose({ count, steps, name })` w
  `App.jsx` — otwiera nową, niezapisaną Sekwencję jak „Nowa”.

- [ ] **Step 1: e2e (padnie — brak sekcji)** — `e2e/generator.spec.js`:

```js
import { test, expect } from '@playwright/test';
import { openStudio, panelTab } from './helpers.js';
import { api, makeTrack, makeFigure, drop } from './api.js';

test.describe('Generator rund (etap B)', () => {
  let stamp;
  let track = null;
  let figures = [];

  test.beforeEach(async ({ page }) => {
    await openStudio(page);
    stamp = Date.now();
    track = await makeTrack(page, `E2E G ${stamp}`, [[0, 1.2, 0], [0.5, 1.2, 0]]);
    figures = [
      await makeFigure(page, `E2E ENT ${stamp}`, [track, track], { group: 'entry', code: 'ENT' }),
      // Kod wpisany „po ludzku” — generator ma go rozpoznać jako S-1 (D9, Review Focus 2).
      await makeFigure(page, `E2E S1 ${stamp}`, [track, track], { group: 'snake', code: 's1' }),
    ];
    await openStudio(page); // katalog z nowymi rekordami
  });

  test.afterEach(async ({ page }) => {
    const seqs = await api(page, 'GET', '/sequences/');
    for (const s of seqs.filter((r) => r.label.includes(String(stamp)))) await drop(page, 'sequences', s.slug);
    for (const f of figures) await drop(page, 'formations', f);
    if (track) await drop(page, 'clips', track);
    track = null;
  });

  const generator = async (page) => {
    await panelTab(page, 'Sekwencje');
    const gen = page.getByRole('region', { name: 'Generator rund' });
    await gen.getByRole('button', { name: 'Generator rund' }).click(); // startuje zwinięty (D12)
    return gen;
  };

  test('ręczna trójka → 17 kroków, runda 2 w lustrze, brakujące „?” blokują zapis (D10–D13)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const gen = await generator(page);
    await gen.getByLabel('Snake').selectOption('S-1');
    await gen.getByLabel('Vertical').selectOption('V-3');
    await gen.getByLabel('Mixer').selectOption('M-5');
    // CI: świeża baza — z 7 Figur tej trójki są tylko dwie z tego testu.
    await expect(gen).toContainText('W bibliotece 2 z 7 Figur 2-way');
    await gen.getByRole('button', { name: 'Ułóż Sekwencję' }).click();

    const steps = page.getByRole('list', { name: 'Kroki sekwencji' }).getByRole('listitem');
    await expect(steps).toHaveCount(17);
    await expect(steps.nth(0)).toContainText(`E2E ENT ${stamp}`);
    await expect(steps.nth(1)).toContainText(`E2E S1 ${stamp}`);
    await expect(steps.nth(2)).toContainText('? T-HD-SV');
    await expect(steps.nth(2)).toContainText('Przejście HD Snake → Vertical');
    for (const k of [6, 7, 8, 9, 10]) await expect(steps.nth(k).getByTitle('w lustrze')).toBeVisible();
    await expect(steps.nth(11).getByTitle('w lustrze')).toHaveCount(0);

    const name = page.getByLabel('Nazwa Sekwencji');
    await expect(name).toHaveValue('Speed D2W: S-1 / V-3 / M-5');
    await expect(page.getByRole('button', { name: 'Zapisz Sekwencję', exact: true })).toBeDisabled();
    await expect(page.locator('#panel-sequences')).toContainText('Zapis po uzupełnieniu Figur: T-HD-SV');

    // Review Focus 3: Enter w polu nazwy omija przycisk — nic nie może pójść na serwer.
    await name.fill(`E2E gen ${stamp}`);
    await name.press('Enter');
    const saved = await api(page, 'GET', '/sequences/');
    expect(saved.filter((s) => s.label.includes(String(stamp)))).toEqual([]);

    // Review Focus 4: zaznaczenie brakującego kroku nie wywraca sceny.
    await steps.nth(2).getByRole('button').click();
    expect(errors).toEqual([]);
  });

  test('losowanie: N rund, „Losuj” ustawia rundę 1, klik w rundę ustawia trójkę (D8, D12)', async ({ page }) => {
    const gen = await generator(page);
    await gen.getByLabel('Liczba rund').fill('3');
    await gen.getByRole('button', { name: /Losuj/ }).click();
    const rounds = gen.getByRole('list', { name: 'Wylosowane rundy' }).getByRole('listitem');
    await expect(rounds).toHaveCount(3);
    const codes = async (k) => (await rounds.nth(k).innerText()).match(/S-\d · V-\d · M-\d/)[0].split(' · ');
    const [s1] = await codes(0);
    await expect(gen.getByLabel('Snake')).toHaveValue(s1);
    const [s, v, m] = await codes(1);
    await rounds.nth(1).getByRole('button').click();
    await expect(gen.getByLabel('Snake')).toHaveValue(s);
    await expect(gen.getByLabel('Vertical')).toHaveValue(v);
    await expect(gen.getByLabel('Mixer')).toHaveValue(m);
  });
});
```

Run: `cd server && .venv/bin/python manage.py migrate && cd .. && npx playwright test e2e/generator.spec.js`
(lokalna baza musi mieć `library/0011`; backend z venv — patrz `playwright.config.js`)
Expected: FAIL — brak regionu „Generator rund”.

- [ ] **Step 2: Komponent** — `src/ui/PoolGenerator.jsx`:

```jsx
import { useState } from 'react';
import { CODES, DRAW, drawRounds, speedRoutine, composeRoutine, routineName } from '../anim/pool.js';
import { FIGURE_GROUP_LABELS } from '../anim/formation.js';

// Speed Routine D2W/D4W. Pule z samym 1 flyerem (Solo) generator pomija — poza etapem B (D1).
const SPEED_COUNTS = [2, 4];

/**
 * Generator rund (spec 2026-10-02, D12): Pula → trójka Snake / Vertical / Mixer (wybór ręczny
 * albo losowanie zawodów) → „Ułóż Sekwencję”. Reguły są w `anim/pool.js`; tu tylko formularz.
 * Stan lokalny, niepamiętany (D14) — panel jest zamontowany cały czas (`hidden`), więc przeżywa
 * przełączanie zakładek. Pula/trójka spoza wczytanych danych spada na pierwszą pozycję w renderze.
 */
export function PoolGenerator({ pools: allPools, formations, onCompose }) {
  const pools = allPools.filter((p) => p.counts.some((c) => SPEED_COUNTS.includes(c)));
  const [open, setOpen] = useState(false);
  const [poolSlug, setPoolSlug] = useState(null);
  const [rawCount, setCount] = useState(2);
  const [n, setN] = useState(5);
  const [rounds, setRounds] = useState([]);
  const [rawTrio, setTrio] = useState(null);

  const head = (
    <button type="button" className="panel__label sectionhead" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
      Generator rund
    </button>
  );
  const pool = pools.find((p) => p.slug === poolSlug) ?? pools[0] ?? null;
  if (!pool) {
    return (
      <section className="panel__section" aria-label="Generator rund">
        {head}
        <div className="panel__sectionbody" hidden={!open}>
          <p className="panel__note">Brak pul do losowania — sprawdź połączenie z serwerem.</p>
        </div>
      </section>
    );
  }

  const counts = pool.counts.filter((c) => SPEED_COUNTS.includes(c));
  const count = counts.includes(rawCount) ? rawCount : counts[0];
  const trio =
    rawTrio && DRAW.every((g) => pool.groups[g].includes(rawTrio[g]))
      ? rawTrio
      : Object.fromEntries(DRAW.map((g) => [g, pool.groups[g][0]]));
  const entries = speedRoutine(trio);
  const { steps, missing } = composeRoutine(entries, count, formations);
  const total = new Set(entries.map((e) => e.code)).size;

  const pickPool = (slug) => {
    setPoolSlug(slug);
    setRounds([]); // rundy innej Puli nie pasują do jej list
    setTrio(null);
  };
  const draw = () => {
    const next = drawRounds(pool.groups, n);
    setRounds(next);
    setTrio(next[0]); // D12: „Losuj” od razu ustawia rundę 1
  };

  return (
    <section className="panel__section" aria-label="Generator rund">
      {head}
      <div className="panel__sectionbody" hidden={!open}>
        <div className="toolbar">
          <select className="input input--sm" aria-label="Pula" value={pool.slug} onChange={(e) => pickPool(e.target.value)}>
            {pools.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
          <div className="seg" role="group" aria-label="Liczba flyerów">
            <span className="seg__lbl" aria-hidden="true">way</span>
            {counts.map((c) => (
              <button
                key={c}
                type="button"
                className={`seg__btn ${count === c ? 'seg__btn--on' : ''}`}
                aria-pressed={count === c}
                aria-label={`${c}-way`}
                onClick={() => setCount(c)}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div className="panel__stack">
          {DRAW.map((g) => (
            <select
              key={g}
              className="input"
              aria-label={FIGURE_GROUP_LABELS[g]}
              value={trio[g]}
              onChange={(e) => setTrio({ ...trio, [g]: e.target.value })}
            >
              {pool.groups[g].map((code) => (
                <option key={code} value={code}>
                  {code} · {CODES[code]?.name ?? ''}
                </option>
              ))}
            </select>
          ))}
        </div>
        <p className="panel__note">
          W bibliotece {total - missing.length} z {total} Figur {count}-way
          {missing.length
            ? ` — brakuje: ${missing.join(', ')}. Sekwencja ułoży się z tym, co jest; brakujące kroki pokażą „?”.`
            : '.'}
        </p>
        <div className="panel__row">
          <button
            type="button"
            className="btn btn--sm btn--primary"
            onClick={() => onCompose({ count, steps, name: routineName(trio, count) })}
          >
            Ułóż Sekwencję
          </button>
        </div>

        <h3 className="panel__label panel__label--sub">Losowanie zawodów</h3>
        <div className="panel__row">
          <input
            type="number"
            className="input input--sm"
            aria-label="Liczba rund"
            min={1}
            max={50}
            value={n}
            onChange={(e) => setN(Math.max(1, Math.min(50, Math.round(Number(e.target.value)) || 1)))}
          />
          <button type="button" className="btn btn--sm" onClick={draw}>
            🎲 Losuj
          </button>
        </div>
        {rounds.length > 0 && (
          <ol className="seq__steps" aria-label="Wylosowane rundy">
            {rounds.map((r, i) => {
              const on = DRAW.every((g) => r[g] === trio[g]);
              return (
                <li key={i}>
                  <button
                    type="button"
                    className={`btn seq__step ${on ? 'btn--on' : ''}`}
                    aria-current={on ? 'true' : undefined}
                    onClick={() => setTrio(r)}
                  >
                    <span className="seq__num">{i + 1}</span>{' '}
                    <span className="seq__code">{DRAW.map((g) => r[g]).join(' · ')}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
```

- [ ] **Step 3: `ControlPanel.jsx`** — import:

```jsx
import { PoolGenerator } from './PoolGenerator.jsx';
```

i w `<section {...panelFor('sequences')}>` między `SequenceEditor` a `SavedSequences` (`formations` z
panelu — bez Figury właśnie usuwanej z „Cofnij”):

```jsx
            <PoolGenerator {...sequenceProps.generator} formations={formations} />
```

- [ ] **Step 4: `App.jsx`** — stan zaraz po `const [seqEpoch, setSeqEpoch] = useState(0);`:

```jsx
  // Nazwa podpowiadana Sekwencji z generatora rund (etap B, D13) — każde inne otwarcie ją czyści.
  const [seqDraft, setSeqDraft] = useState('');
```

Zamień `newSequence` i `openSequence` (obecnie dwie funkcje z tym samym ciałem) na:

```jsx
  /** Wspólne wejście Sekwencji do edytora: „Nowa”, otwarcie z biblioteki, ułożenie z generatora. */
  const loadSequence = (seq, draft = '') => {
    panel.setTab('sequences');
    leaveStep();
    edit.commit((v) => ({ ...v, sequence: seq }));
    // Zapisane = te kroki (S7): ułożona Sekwencja nie jest „niezapisana”, da się ułożyć ponownie (D13).
    setSeqSaved(seq.steps);
    setSeqDraft(draft);
    setSeqEpoch((e) => e + 1);
    setSeqSel(0);
    setSeqView('sequence');
    player.seek(0);
  };

  const newSequence = () => {
    if (!discardOk('Zacząć nową Sekwencję?')) return;
    loadSequence(emptySequence());
  };

  const openSequence = (rec) => {
    if (!discardOk('Otworzyć inną Sekwencję?')) return;
    loadSequence(sequenceFromRecord(rec));
  };

  /** „Ułóż Sekwencję” z generatora rund (etap B, D13): nowa, niezapisana, z podpowiedzianą nazwą. */
  const composeSequence = ({ count, steps, name }) => {
    if (!discardOk('Ułożyć nową Sekwencję z generatora?')) return;
    loadSequence({ id: null, count, steps }, name);
  };
```

W `sequenceProps.editor` (po `record: seqRecord,`):

```jsx
      draftName: seqDraft,
```

i w `sequenceProps`, po bloku `saved`:

```jsx
    generator: {
      pools: library.pools,
      onCompose: composeSequence,
    },
```

- [ ] **Step 5: Uruchom — ma przejść**

Run: `npm run test:front && npm run lint && npm run build && npx playwright test e2e/generator.spec.js e2e/sequence.spec.js`
Expected: zielono; oba nowe scenariusze i dotychczasowe Sekwencji przechodzą (refaktor
`loadSequence` nie zmienia „Nowa”/otwarcia).

- [ ] **Step 6: Ręczny przegląd (zrzut, desktop 1440 × 900)** — `./dev.sh`, zakładka Sekwencje →
„Generator rund”: Pula, 2/4, trzy listy, linia „W bibliotece…”, „Ułóż Sekwencję”, losowanie 5 rund.
Zrzut Playwrightem z repo (gstack `browse` nie startuje tu Chromium) do `/tmp`, nie do repo. Na
telefonie (400 px) tylko sprawdzić, że sekcja się nie rozjeżdża (edycja projektowana pod desktop).

- [ ] **Step 7: Commit**

```bash
git add src/ui/PoolGenerator.jsx src/ui/ControlPanel.jsx src/App.jsx e2e/generator.spec.js
git commit -m "Generator rund w zakładce Sekwencje: pula, 2/4-way, wybór ręczny, losowanie, „Ułóż Sekwencję”" \
  -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 8 [proste]: Formularz Figury — podpowiedź kodów, grupa z kodu

**Files:**
- Modify: `src/ui/SavedFormations.jsx` (pole „Kod Figury”), `e2e/generator.spec.js` (nowy `describe` na końcu)

**Interfaces:**
- Consumes: `CODES` (Task 3).
- Produces: `<datalist id="figure-codes">`; wpisanie kodu z tabeli ustawia grupę Figury.

- [ ] **Step 1: e2e (padnie)** — na końcu `e2e/generator.spec.js`:

```js
test.describe('Formularz Figury — kody (etap B, D15)', () => {
  test('kod z tabeli ustawia grupę, nieznany jej nie rusza', async ({ page }) => {
    await openStudio(page);
    await panelTab(page, 'Figury');
    const figura = page.locator('#panel-figures');
    await figura.getByLabel('Kod Figury').fill('T-HD-SV');
    await expect(figura.getByLabel('Grupa Figury')).toHaveValue('transition');
    await figura.getByLabel('Kod Figury').fill('EXIT-HU');
    await expect(figura.getByLabel('Grupa Figury')).toHaveValue('exit');
    await figura.getByLabel('Kod Figury').fill('moja-figura');
    await expect(figura.getByLabel('Grupa Figury')).toHaveValue('exit');
  });
});
```

Run: `npx playwright test e2e/generator.spec.js -g "Formularz Figury"`
Expected: FAIL — grupa zostaje `free`.

- [ ] **Step 2: Implementacja** — `src/ui/SavedFormations.jsx`, import:

```jsx
import { CODES } from '../anim/pool.js';
```

i pole kodu w `.grid2` (zamiast obecnego `<input … aria-label="Kod Figury" …/>`):

```jsx
          <input
            type="text"
            className="input"
            placeholder="Kod, np. S-1"
            aria-label="Kod Figury"
            list="figure-codes"
            value={code}
            disabled={locked}
            onChange={(e) => {
              setCode(e.target.value);
              // Kod z tabeli generatora (etap B, D15) ustawia grupę — rola kroku w rundzie wynika z kodu.
              const known = CODES[e.target.value.trim()];
              if (known) setGroup(known.group);
            }}
          />
          {/* `display: none` — nie zajmuje komórki siatki `.grid2`. */}
          <datalist id="figure-codes">
            {Object.entries(CODES).map(([c, { name }]) => (
              <option key={c} value={c}>
                {name}
              </option>
            ))}
          </datalist>
```

- [ ] **Step 3: Uruchom — ma przejść**

Run: `npm run lint && npm run build && npx playwright test e2e/generator.spec.js e2e/sequence.spec.js`
Expected: zielono (test „kod, grupa i opóźnienie P#2…” wpisuje kod spoza tabeli i wybiera grupę
sam — bez zmian).

- [ ] **Step 4: Commit**

```bash
git add src/ui/SavedFormations.jsx e2e/generator.spec.js
git commit -m "Figura: podpowiedź kodów generatora i grupa ustawiana z kodu" \
  -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 9 [proste]: Domknięcie — katalog, spec Sekwencji, handoff, pełna weryfikacja

**Files:**
- Modify: `docs/katalog-figur.md` (§3 „Przejścia, wejście, wyjście”, §4),
  `docs/superpowers/specs/2026-09-23-sekwencja-figury-design.md` („Pool — etap B”), `docs/handoff.md`

- [ ] **Step 1: Pełna weryfikacja**

Run:
```bash
npm run test:front && npm run lint && npm run build && npm run verify \
  && PYENV_VERSION=tunnel_lab_3.12.11 npm run lint:server \
  && (cd server && .venv/bin/python manage.py test && .venv/bin/python manage.py makemigrations --check --dry-run) \
  && npm run test:e2e
```
Expected: wszystko zielone; zapisz liczby (front, serwer, e2e) do Step 4.

- [ ] **Step 2: Katalog** — `docs/katalog-figur.md` §3, tabela „Przejścia, wejście, wyjście”: pierwsza
kolumna `kod` przed slugiem roboczym:

```markdown
| kod | slug roboczy | grupa | co robi | pasuje po → przed |
|---|---|---|---|---|
| `ENT` | `entrance` | entry | P#1 przed P#2(…P#4) przez płaszczyznę Sideline, przeciwnie do wskazówek zegara w pierwszy Snake | start → Snake |
| `T-HD-SV` | `t-hd-snake-vertical` | transition | cały czas HD, przez Centreline i Start Sideline | S-1/2/5/7 → Vertical |
| `T-HU-SV` | `t-hu-snake-vertical` | transition | HU przez Centreline; na Sideline do HD nogami przez back-down | S-3/4/6/8 → Vertical |
| `T-M-HD` | `t-mixer-hd` | transition | bottom loop przez Sideline do HD, inface carve przez Sideline i Centreline; nagrywać zgodnie z ruchem wskazówek (widok z góry) | Mixer → HD Snake / HD exit |
| `T-M-HU` | `t-mixer-hu` | transition | głową przez belly-down do HU, tyłem przez Sideline i Centreline; nagrywać zgodnie z ruchem wskazówek | Mixer → HU Snake / HU exit |
| `EXIT-HD` | `exit-hd` | exit | HD inface carve w prawo przez Start Sideline, wyjście dalszą stroną (zgodnie z ruchem wskazówek, odwrotnie niż wejście) | HD → koniec |
| `EXIT-HU` | `exit-hu` | exit | HU inface carve w lewo przez Start Sideline, wyjście (zgodnie z ruchem wskazówek) | HU → koniec |
```

i pod tabelą:

```markdown
**Kod jest kluczem generatora rund** (etap B, spec `2026-10-02-etap-b-pula-generator-design.md`):
Figurę do rundy dobiera para (kod, liczba flyerów), więc przy nagrywaniu wpisz kod z tej tabeli
albo z §3 (formularz Figury go podpowiada i ustawia grupę). Wielkość liter, spacje i myślniki nie
mają znaczenia (`s1` = `S-1`).
```

W §4 pod tabelą pul:

```markdown
Pule D2W & D4W (Open i Intermediate) są w bazie (`Pool`, admin → Pule); generator rund jest w
zakładce Sekwencje. Solo — poza etapem B (decyzja właściciela: Mixer 1/2).
```

- [ ] **Step 3: Spec Sekwencji** — `docs/superpowers/specs/2026-09-23-sekwencja-figury-design.md`, na
końcu sekcji „Pool — etap B” (po akapicie o Solo Speed):

```markdown
**Rozstrzygnięte w etapie B:** spec `2026-10-02-etap-b-pula-generator-design.md` — Pula jako
tabela (bez `draw`, `disciplines`), stałe kody przejść/wejścia/wyjścia, budowa rundy, dobór Figur
i brakujące kroki (decyzje D1–D18 do potwierdzenia przez właściciela).
```

- [ ] **Step 4: Handoff** — `docs/handoff.md`, nowa sekcja na górze (pod nagłówkiem pliku), z liczbami
z Step 1:

```markdown
## Sesja 2026-10-02: Etap B — Pula i generator rund — gałąź `claude/etap-b-pula`

**Stan:** zrobione na gałęzi, NIE scalone, NIE wdrożone (właściciel najpierw przegląda). Lokalnie
zielone: front <N> testów, serwer <N>, ruff, eslint, build, e2e <N>/<N>.
Spec: `docs/superpowers/specs/2026-10-02-etap-b-pula-generator-design.md` · plan:
`docs/superpowers/plans/2026-10-02-etap-b-pula-generator.md`.

**Do potwierdzenia przez właściciela** (sesja autonomiczna — decyzje domyślne w specu): przede
wszystkim D2 (Pula w bazie, nie w kodzie), D4 (kody przejść — na nich stoi Etap C), D6 (wyjście w
orientacji Snake'a), D7 (jedno wejście `ENT`), D10 (brak Figury blokuje zapis), D12 (UI bez makiety
— przegląd po fakcie).

**Przy wdrożeniu:** migracje `library/0011_pool` (seed dwóch pul) i `accounts/0002_editor_pool`
(prawa Redaktora biblioteki); smoke `/api/pools/`. Bez ograniczeń okna rollbacku (tylko nowe tabele
i prawa).

**Start następnej sesji:** przegląd właściciela → scalenie i wdrożenie; potem Etap C (nagrywanie
Figur wg kodów — najpierw pełna runda Intermediate D2W: 11 Figur z puli + 7 przejść/wejście/wyjście).
```

Zamień `<N>` na liczby z Step 1 przed commitem (to jedyne miejsce w planie, którego treść znana jest
dopiero po wykonaniu).

- [ ] **Step 5: Commit**

```bash
git add docs/katalog-figur.md docs/superpowers/specs/2026-09-23-sekwencja-figury-design.md docs/handoff.md
git commit -m "Etap B: kody w katalogu, wskazanie w specu Sekwencji, handoff" \
  -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

## Wykonanie

Zalecane: **subagent-driven** (superpowers:subagent-driven-development) — 9 zadań, z czego 4 i 7
niosą reguły domeny i `App.jsx`, a interfejsy między zadaniami są jawne (tabela kodów → budowa →
dane → UI); świeży recenzent po każdym zadaniu łapie błąd w regule rundy, zanim wejdzie w UI.
Kolejność: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 (5 i 6 niezależne od 1–2 poza Taskiem 3; 7 zależy od
4, 5, 6).
