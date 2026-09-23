# Sekwencja — etap A: model danych, player, edytor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ułożyć, odtworzyć i zapisać Sekwencję Figur (np. Speed Routine D2W) dla 1/2/4 flyerów, z lustrem na kroku i ostrzeżeniami na styku.

**Architecture:** Backend Django dostaje `Discipline`, rozszerzoną `Formation` (= Figura w UI: `group`, `code`, `dt`, dyscypliny), nową `Sequence` i akcję „kopiuj do siebie". Frontend „wypieka" Sekwencję do jednego zwykłego Toru na flyera (`bakeSequence`: lustro, doklejenie, obrót, dolot, lokalne wersje kroków), więc `Scene` odtwarza ją bez zmian w silniku — dochodzi tylko `dt` przy odtwarzaniu pojedynczej Figury i pierścień obrotu kroku. Edytor Sekwencji żyje w panelu bocznym, stan Sekwencji w tej samej historii undo co Figura.

**Tech Stack:** Django 5 + DRF + jsonschema (server/), React 18 + three.js + @react-three/fiber (src/), `node --test`, Playwright.

**Spec:** `docs/superpowers/specs/2026-09-23-sekwencja-figury-design.md` · katalog treści: `docs/katalog-figur.md`

## Global Constraints

- Migracje wstecznie zgodne: rollback = ponowne odpalenie poprzedniego zielonego pipeline'u. Żadnej migracji kasującej lub zmieniającej nazwę kolumny/tabeli.
- **Tabela `library_formation` zostaje.** Klasa modelu i moduły w kodzie zostają `Formation`/`formation.js`; „Figura" to nazwa w UI i dokumentach. (Odejście od specu uzgadniane z właścicielem: rename klasy dotykał ~15 plików bez zysku.)
- Orientacje (lista w kodzie): `belly | back | head-up | head-down | side | door`. Alias odczytu: `sit → head-up`, `dynamic → belly`.
- Grupy Figur (lista w kodzie): `snake | vertical | mixer | transition | entry | exit | random | block | skill | free`. Stary rekord bez `group` = `free`.
- `count` Figury i Sekwencji: `1 | 2 | 4`.
- `dt` ≥ 0, sekundy, domyślnie 0. Brak pola = 0.
- Próg luki w miejscu: `GAP_METERS = 0.3` (stała z komentarzem `ponytail:` do strojenia).
- Lustro = odbicie względem pionowej płaszczyzny Sideline (`COMPETITION.startSidelineAngle`, `src/scene/dimensions.js`).
- Krok Sekwencji: `{ figure, mirror, pinned, rotate /* ° */, lead /* s */, local? }`. Kolejność w playerze: `local` przypięty → gra jak zapisano; inaczej lustro → doklejenie do końca poprzedniego kroku → obrót wokół startu → dolot. `pinned` pomija doklejenie i obrót. Kąt `rotate` w konwencji kursu (`atan2(x, z)`, stopnie).
- Zapisy w Części 1 dalej wysyłają `category` z wartościami sprzed zmiany; `orientation` zapisujemy dopiero w Części 2, **po wdrożeniu Części 1**.
- Komentarze i teksty UI po polsku, w stylu otaczającego kodu. Testy serwera: `cd server && .venv/bin/python manage.py test library`. Testy frontu: `npm run test:front`. Lint: `npm run lint && npm run lint:server`.

## Review Focus

1. Usunięcie Figury użytej w czyjejś Sekwencji — oczekiwane 409 z listą Sekwencji, nie cicho zepsuta Sekwencja (Task 3).
2. „Kopiuj do siebie", gdy użytkownik ma już rekord o tej nazwie — oczekiwane 409, bez nadpisania jego pracy (Task 4).
3. Sekwencja wskazuje Figurę/Tor, którego nie ma w bibliotece — player pokazuje ostrzeżenie `missing`, nie wywraca się (Task 6).
4. Krok z Torem o jednym waypoincie (np. „Door") albo o zerowym czasie — czasy w wypieczonym Torze ściśle rosnące, bez NaN (Task 6).
5. Edycja waypointów kroku Sekwencji — zapisany Tor w bibliotece zostaje nietknięty, zmiana żyje w `step.local` (tylko w tym kroku, przypiętym), a „Aktualizuj/Nadpisz" oryginału jest wtedy zablokowane (Task 3 serwer, Task 6 player, Task 8 przepływ).

(Pętla w Sekwencji — rozwinięcie raz, czasy rosnące — ma własny test w Tasku 6.)

---

# Część 1 — wdrażana razem (bezpieczna dla rollbacku)

### Task 1: Orientacja — tolerancyjny odczyt

**Files:**
- Modify: `src/poses/schema.js:37-60`
- Modify: `src/scene/windIdle.js` (klucz `sit` w `PROFILE`, linia `const p = PROFILE[...]`)
- Modify: `scripts/gen-schema.mjs:82-100`
- Regenerate: `schema/pose.schema.json`
- Test: `src/poses/schema.test.mjs` (nowy), `src/scene/windIdle.test.mjs`

**Interfaces:**
- Produces: `ORIENTATIONS: string[]`, `orientationOf(pose): string` z `src/poses/schema.js`; `definePose` zwraca pozę z polem `orientation` (znormalizowanym).

- [ ] **Step 1: Write the failing test** — `src/poses/schema.test.mjs`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { definePose, orientationOf, ORIENTATIONS } from './schema.js';

const base = { id: 'p', name: 'P', body: { pitch: 0, roll: 0, yaw: 0 }, joints: {} };

test('stara kategoria sit czyta się jako head-up', () => {
  assert.equal(orientationOf({ category: 'sit' }), 'head-up');
  assert.equal(definePose({ ...base, category: 'sit' }).orientation, 'head-up');
});

test('dynamic to dyscyplina, nie orientacja — czyta się jako belly', () => {
  assert.equal(orientationOf({ category: 'dynamic' }), 'belly');
});

test('nowe pole orientation wygrywa z category', () => {
  assert.equal(orientationOf({ orientation: 'head-down', category: 'sit' }), 'head-down');
  assert.equal(definePose({ ...base, orientation: 'side' }).orientation, 'side');
});

test('poza bez category i orientation jest odrzucona', () => {
  assert.throws(() => definePose(base), /orientation/);
});

test('nieznana orientacja jest odrzucona', () => {
  assert.throws(() => definePose({ ...base, orientation: 'layout' }), /layout/);
});

test('lista orientacji jak w specu', () => {
  assert.deepEqual(ORIENTATIONS, ['belly', 'back', 'head-up', 'head-down', 'side', 'door']);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test src/poses/schema.test.mjs`
Expected: FAIL — `orientationOf` / `ORIENTATIONS` nie są eksportowane.

- [ ] **Step 3: Implement** — w `src/poses/schema.js` nad `definePose`:

```js
/**
 * Orientacja ciała do strugi (FAI Annex B, A-1…A-5 + „door" poza strugą).
 * Zastępuje `category`: `sit` to pozycja w orientacji head-up, `dynamic` to
 * dyscyplina. Layout celowo NIE jest orientacją — to sylwetka w przejściu
 * (spec 2026-09-23, ustalenie 1).
 */
export const ORIENTATIONS = ['belly', 'back', 'head-up', 'head-down', 'side', 'door'];

// Odczyt starych rekordów. Zostaje na stałe — tanie, a rollback z Części 2 go wymaga.
const LEGACY_ORIENTATION = { sit: 'head-up', dynamic: 'belly' };

/** Orientacja pozy: nowe pole, a bez niego stara kategoria przez alias. */
export function orientationOf(pose) {
  const raw = pose.orientation ?? pose.category;
  return LEGACY_ORIENTATION[raw] ?? raw;
}
```

W `definePose` zamień dwa sprawdzenia `category` na:

```js
  const orientation = orientationOf(pose);
  if (!orientation) throw new Error(`Poza "${pose.id}": brakuje pola \`orientation\`.`);
  // Ta sama lista, z której `gen-schema.mjs` robi `enum` w JSON Schema.
  if (!ORIENTATIONS.includes(orientation)) {
    throw new Error(
      `Poza "${pose.id}": nieznana orientacja "${orientation}". ` +
        `Dostępne: ${ORIENTATIONS.join(', ')}.`
    );
  }
```

i w obiekcie zwracanym przez `definePose` dopisz `orientation,` obok pozostałych pól (zostaw `category` bez zmian — zapis w Części 1 dalej jej używa). `CATEGORIES` zostaje (używa go `SavePose.jsx` do Części 2).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test src/poses/schema.test.mjs`
Expected: PASS (6 testów).

- [ ] **Step 5: windIdle po orientacji** — w `src/scene/windIdle.js` zmień klucz `sit:` w `PROFILE` na `'head-up':`, dodaj import `orientationOf` z `../poses/schema.js` i linię:

```js
  const p = PROFILE[orientationOf(pose)] ?? DEFAULT_PROFILE;
```

W `src/scene/windIdle.test.mjs:76` zamień listę na `['belly', 'back', 'sit', 'head-up', 'head-down', 'side', 'door']` (sit zostaje — pilnuje aliasu). Dopisz test:

```js
test('sit i head-up dostają ten sam profil wiatru', () => {
  const at = (category) =>
    windIdle(definePose({ id: `w-${category}`, category, joints: {} }), 3.3, { nawiew: 1, turbulencja: 1 }).offset;
  assert.deepEqual(at('sit'), at('head-up'));
});
```

- [ ] **Step 6: Schemat JSON** — w `scripts/gen-schema.mjs` import `ORIENTATIONS`, w `poseSchema` dopisz do `properties`:

```js
      // Część 1: opcjonalne, obok `category`. Część 2 (po wdrożeniu) zamienia wymagane pole.
      orientation: { enum: [...ORIENTATIONS] },
```

Run: `npm run schema && npm run verify && npm run test:front`
Expected: `zapisano schema/pose.schema.json`, verify zielone, wszystkie testy PASS.

- [ ] **Step 7: Commit**

```bash
git add src/poses/schema.js src/poses/schema.test.mjs src/scene/windIdle.js src/scene/windIdle.test.mjs scripts/gen-schema.mjs schema/pose.schema.json
git commit -m "Orientacja pozy: odczyt z aliasem sit→head-up, wiatr po orientacji"
```

---

### Task 2: Serwer — dyscypliny i pola Figury

**Files:**
- Modify: `server/library/models.py`
- Create: `server/library/migrations/0006_discipline_figure_fields.py` (makemigrations + RunPython)
- Modify: `schema/formation.schema.json`
- Modify: `server/library/serializers.py`, `server/library/views.py`, `server/library/admin.py`, `server/config/urls.py:24-33`
- Test: `server/library/tests/test_api_disciplines.py` (nowy), `server/library/tests/test_api_formations.py`, `server/library/tests/test_models.py`

**Interfaces:**
- Produces: model `Discipline(slug, name, order)`; `Formation.group/code/count/disciplines`; `Pose.orientation` (kolumna); API `GET /api/disciplines/` → `[{slug, name, order}]`; `/api/formations/` i alias `/api/figures/` zwracają `disciplines: [slug]` i `mine: bool`; serializery `Pose`/`Clip` też zwracają `mine`.

- [ ] **Step 1: Write the failing tests**

`server/library/tests/test_api_disciplines.py`:

```python
from django.contrib.auth.models import User
from django.test import TestCase


class DisciplineApiTest(TestCase):
    def test_seeded_disciplines_in_order(self):
        res = self.client.get("/api/disciplines/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual([d["slug"] for d in res.json()], ["static", "dynamic", "fs", "vfs"])

    def test_disciplines_are_read_only(self):
        User.objects.create_user("alice", "a@example.com", "haslo")
        self.client.login(username="alice", password="haslo")
        res = self.client.post("/api/disciplines/", {"slug": "x", "name": "X"},
                               content_type="application/json")
        self.assertEqual(res.status_code, 405)
```

Dopisz do `FormationApiTest` w `test_api_formations.py`:

```python
    def test_figure_fields_round_trip(self):
        data = {**FORMATION_DATA, "code": "S-1", "group": "snake",
                "flyers": [{**FORMATION_DATA["flyers"][0], "dt": 0},
                           {**FORMATION_DATA["flyers"][1], "dt": 0.8}]}
        res = self.client.post("/api/formations/",
                               {"label": "S-1 D2W", "data": data, "disciplines": ["dynamic"]},
                               content_type="application/json")
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertEqual(body["disciplines"], ["dynamic"])
        self.assertTrue(body["mine"])
        fig = Formation.objects.get()
        self.assertEqual((fig.group, fig.code, fig.count), ("snake", "S-1", 2))

    def test_old_formation_without_group_reads_as_free(self):
        self.save()
        self.assertEqual(Formation.objects.get().group, "free")

    def test_negative_dt_is_400(self):
        data = {**FORMATION_DATA, "flyers": [{**FORMATION_DATA["flyers"][0], "dt": -1},
                                             FORMATION_DATA["flyers"][1]]}
        self.assertEqual(self.save(data=data).status_code, 400)

    def test_unknown_group_is_400(self):
        self.assertEqual(self.save(data={**FORMATION_DATA, "group": "layout"}).status_code, 400)

    def test_figures_alias_lists_the_same(self):
        self.save()
        self.assertEqual(self.client.get("/api/figures/").json()[0]["slug"], "duo")
```

W `test_models.py` dopisz (z importami `User`, `Pose`, `POSE_DATA`, jeśli ich brak):

```python
class PoseOrientationColumnTest(TestCase):
    def test_sit_category_fills_head_up_column(self):
        alice = User.objects.create_user("alice", "a@example.com", "haslo")
        pose = Pose.objects.create(slug="s", name="S", category="sit",
                                   data={**POSE_DATA, "category": "sit"}, author=alice)
        self.assertEqual(pose.orientation, "head-up")
        # Rollback-safe: `data` bez nowego klucza.
        self.assertNotIn("orientation", pose.data)
```

- [ ] **Step 2: Run to verify fail**

Run: `cd server && .venv/bin/python manage.py test library`
Expected: FAIL — brak `/api/disciplines/`, brak pól.

- [ ] **Step 3: Models** — w `server/library/models.py`:

```python
# Odczyt starych kategorii jako orientacji — lustro `orientationOf` w src/poses/schema.js.
LEGACY_ORIENTATION = {"sit": "head-up", "dynamic": "belly"}


class Discipline(models.Model):
    """Dział treści (docs/plan.md, punkt 1): słownik całej apki, bez autora."""

    slug = models.SlugField(max_length=40, unique=True)
    name = models.CharField(max_length=80)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order", "slug"]

    def __str__(self):
        return self.name
```

W `Pose`:

```python
    # Kopia do zapytań i filtra w adminie. `data` zostaje przy `category` do
    # Części 2 — stary kod po rollbacku musi umieć przeczytać każdy rekord.
    orientation = models.CharField(max_length=20, blank=True)

    def clean(self):
        self.data = {**self.data, "id": self.slug, "name": self.name, "category": self.category}
        raw = self.data.get("orientation") or self.category
        self.orientation = LEGACY_ORIENTATION.get(raw, raw)
        validate_pose(self.data)
```

`Formation` (Figura w UI):

```python
class Formation(Record):
    """Figura (spec 2026-09-23): 1/2/4 flyerów na Torach, z `dt`. Tabela bez zmian."""

    label = models.CharField(max_length=120, blank=True)
    group = models.CharField(max_length=20, default="free")
    code = models.CharField(max_length=20, blank=True)
    count = models.PositiveSmallIntegerField(default=1)
    disciplines = models.ManyToManyField(Discipline, blank=True)

    def clean(self):
        self.data = {**self.data, "id": self.slug, "label": self.label}
        validate_formation(self.data)
        self.group = self.data.get("group", "free")
        self.code = self.data.get("code", "")
        self.count = self.data["count"]
```

- [ ] **Step 4: Migracja** — Run: `cd server && .venv/bin/python manage.py makemigrations library -n discipline_figure_fields`, potem dopisz w wygenerowanym pliku:

```python
DISCIPLINES = [
    ("static", "Body Flight (Static)", 1),
    ("dynamic", "Dynamic", 2),
    ("fs", "FS", 3),
    ("vfs", "VFS", 4),
]
LEGACY = {"sit": "head-up", "dynamic": "belly"}


def seed(apps, schema_editor):
    Discipline = apps.get_model("library", "Discipline")
    for slug, name, order in DISCIPLINES:
        Discipline.objects.update_or_create(slug=slug, defaults={"name": name, "order": order})
    # Kolumny-kopie dla istniejących rekordów. `data` NIE jest ruszane.
    Pose = apps.get_model("library", "Pose")
    for pose in Pose.objects.all():
        raw = pose.data.get("orientation") or pose.category
        pose.orientation = LEGACY.get(raw, raw)
        pose.save(update_fields=["orientation"])
    Formation = apps.get_model("library", "Formation")
    for fig in Formation.objects.all():
        fig.group = fig.data.get("group", "free")
        fig.code = fig.data.get("code", "")
        fig.count = fig.data.get("count", 1)
        fig.save(update_fields=["group", "code", "count"])
```

i jako ostatnią operację: `migrations.RunPython(seed, migrations.RunPython.noop),`.

- [ ] **Step 5: Schemat Figury** — w `schema/formation.schema.json`: `"title": "Figura"`, do `properties`:

```json
    "code": { "type": "string" },
    "group": {
      "enum": ["snake", "vertical", "mixer", "transition", "entry", "exit", "random", "block", "skill", "free"]
    },
```

a w `flyers.items.properties` obok `offset`:

```json
          "dt": { "type": "number", "minimum": 0 }
```

- [ ] **Step 6: Serializery, widoki, adres** — w `serializers.py`:

```python
def _mine(self, obj):
    request = self.context.get("request")
    return bool(request and obj.author_id == request.user.pk)
```

W `PoseSerializer`, `ClipSerializer`, `FormationSerializer`: `mine = serializers.SerializerMethodField()`, `get_mine = _mine`, `"mine"` w `fields` i `read_only_fields`. W `FormationSerializer`:

```python
    disciplines = serializers.SlugRelatedField(
        many=True, slug_field="slug", queryset=Discipline.objects.all(), required=False
    )
```

z `"disciplines"` w `fields`; w `create` przed `update_or_create`: `disciplines = validated.pop("disciplines", None)`, po nim: `if disciplines is not None: obj.disciplines.set(disciplines)`. Dodaj:

```python
class DisciplineSerializer(serializers.ModelSerializer):
    class Meta:
        model = Discipline
        fields = ["slug", "name", "order"]
```

`views.py`:

```python
class DisciplineViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Discipline.objects.all()
    serializer_class = DisciplineSerializer
    lookup_field = "slug"
```

`config/urls.py` obok istniejących `router.register`:

```python
router.register("disciplines", DisciplineViewSet, basename="discipline")
# Figura to w UI nowa nazwa Formacji — alias; stary adres zostaje dla rollbacku.
router.register("figures", FormationViewSet, basename="figure")
```

`admin.py`: `admin.site.register(Discipline)`; `PoseAdmin.list_filter = ("orientation", "published", "author")`; `FormationAdmin.list_display` + `"code", "group", "count"`, `list_filter = ("group", "count", "disciplines", "published", "author")`.

- [ ] **Step 7: Run tests**

Run: `cd server && .venv/bin/python manage.py test library && cd .. && npm run lint:server`
Expected: PASS, ruff czysty.

- [ ] **Step 8: Commit**

```bash
git add server/library schema/formation.schema.json server/config/urls.py
git commit -m "Dyscypliny i pola Figury (group, code, dt) na serwerze"
```

---

### Task 3: Serwer — Sekwencja

**Files:**
- Modify: `server/library/models.py`, `server/library/validate.py`, `server/library/serializers.py`, `server/library/views.py`, `server/library/admin.py`, `server/config/urls.py`
- Create: `schema/sequence.schema.json`, migracja `0007_sequence.py` (makemigrations)
- Test: `server/library/tests/test_api_sequences.py` (nowy)

**Interfaces:**
- Consumes: `Formation.count`, `Discipline` (Task 2).
- Produces: `/api/sequences/` CRUD; `data = {id, label, count, steps: [{figure, mirror?, pinned?, rotate?, lead?, local?: {[flyerIndex]: ClipData}}]}`; odpowiedź z `disciplines`, `mine`. `DELETE /api/formations/<slug>/` → 409 `{"sequences": [...]}`, gdy Figura użyta.

- [ ] **Step 1: Write the failing test** — `server/library/tests/test_api_sequences.py`:

```python
from django.contrib.auth.models import User
from django.test import TestCase

from library.models import Clip, Formation, Sequence
from library.tests.test_validate import CLIP_DATA, FORMATION_DATA

SOLO = {"id": "solo", "count": 1, "flyers": [{"clipId": "carving", "offset": {"x": 0, "z": 0}}]}


class SequenceApiTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "a@example.com", "haslo")
        self.client.force_login(self.alice)
        Clip.objects.create(slug="carving", label="Carving", author=self.alice, data=CLIP_DATA)
        Formation.objects.create(slug="duo", label="Duo", author=self.alice, data=FORMATION_DATA)
        Formation.objects.create(slug="solo", label="Solo", author=self.alice, data=SOLO)

    def save(self, steps, count=2, label="Speed"):
        return self.client.post(
            "/api/sequences/",
            {"label": label, "data": {"id": "x", "count": count, "steps": steps},
             "disciplines": ["dynamic"]},
            content_type="application/json",
        )

    def test_sequence_saves_with_mirror(self):
        res = self.save([{"figure": "duo"}, {"figure": "duo", "mirror": True}])
        self.assertEqual(res.status_code, 201)
        self.assertEqual(Sequence.objects.get().data["steps"][1], {"figure": "duo", "mirror": True})
        self.assertEqual(res.json()["disciplines"], ["dynamic"])

    def test_unknown_figure_is_400(self):
        self.assertEqual(self.save([{"figure": "nie-ma"}]).status_code, 400)

    def test_count_mismatch_is_400(self):
        # Kontrola negatywna: solo w Sekwencji D2W nie ma prawa przejść.
        res = self.save([{"figure": "duo"}, {"figure": "solo"}])
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Sequence.objects.count(), 0)

    def test_empty_steps_is_400(self):
        self.assertEqual(self.save([]).status_code, 400)

    def test_delete_figure_used_by_sequence_is_409(self):
        self.save([{"figure": "duo"}])
        res = self.client.delete("/api/formations/duo/")
        self.assertEqual(res.status_code, 409)
        self.assertEqual(res.json()["sequences"], ["speed"])
        self.assertTrue(Formation.objects.filter(slug="duo").exists())

    def test_unused_figure_still_deletes(self):
        self.assertEqual(self.client.delete("/api/formations/solo/").status_code, 204)

    def local(self, clip):
        step = {"figure": "duo", "pinned": True, "local": {"0": clip}}
        return self.save([step], label="Lokalna")

    def test_local_clip_saves_and_leaves_library_clip_untouched(self):
        before = Clip.objects.get(slug="carving").data
        moved = {**CLIP_DATA, "waypoints": [{"t": 0, "at": {"x": 0.3, "y": 1.2, "z": 0}}]}
        moved.pop("id")
        moved.pop("label")
        self.assertEqual(self.local(moved).status_code, 201)
        self.assertEqual(Clip.objects.get(slug="carving").data, before)
        self.assertEqual(Sequence.objects.get().data["steps"][0]["local"]["0"]["waypoints"][0]["at"]["x"], 0.3)

    def test_local_clip_with_bad_shape_is_400(self):
        self.assertEqual(self.local({"waypoints": [{"t": 0}]}).status_code, 400)

    def test_local_clip_with_unknown_pose_is_400(self):
        bad = {"waypoints": [{"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}, "poseId": "nie-ma"}]}
        self.assertEqual(self.local(bad).status_code, 400)

    def test_step_placement_fields_round_trip(self):
        step = {"figure": "duo", "rotate": 180, "lead": 1}
        self.assertEqual(self.save([step]).status_code, 201)
        self.assertEqual(Sequence.objects.get().data["steps"][0], step)

    def test_negative_lead_is_400(self):
        self.assertEqual(self.save([{"figure": "duo", "lead": -1}]).status_code, 400)
```

- [ ] **Step 2: Run to verify fail**

Run: `cd server && .venv/bin/python manage.py test library.tests.test_api_sequences`
Expected: FAIL — `ImportError: Sequence`.

- [ ] **Step 3: Schemat** — `schema/sequence.schema.json`:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://tunnel.lab/schema/sequence.schema.json",
  "title": "Sekwencja",
  "type": "object",
  "additionalProperties": false,
  "required": ["id", "count", "steps"],
  "properties": {
    "id": { "type": "string", "minLength": 1 },
    "label": { "type": "string" },
    "count": { "enum": [1, 2, 4] },
    "steps": {
      "type": "array",
      "minItems": 1,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["figure"],
        "properties": {
          "figure": { "type": "string", "minLength": 1 },
          "mirror": { "type": "boolean" },
          "pinned": { "type": "boolean" },
          "rotate": { "type": "number" },
          "lead": { "type": "number", "minimum": 0 },
          "local": {
            "description": "Lokalna wersja Torów kroku: numer flyera → Tor tak, jak leci. Kształt Toru sprawdza serializer przez clip.schema.json.",
            "type": "object",
            "propertyNames": { "pattern": "^[0-3]$" },
            "additionalProperties": { "type": "object" }
          }
        }
      }
    }
  }
}
```

`validate.py`:

```python
def validate_sequence(data):
    _check("sequence.schema.json", data)
```

- [ ] **Step 4: Model** — w `models.py` (import `validate_sequence`):

```python
class Sequence(Record):
    """Sekwencja = Routine FAI: Figury po kolei, na styk, z lustrem na kroku."""

    label = models.CharField(max_length=120, blank=True)
    count = models.PositiveSmallIntegerField(default=1)
    disciplines = models.ManyToManyField(Discipline, blank=True)

    def clean(self):
        self.data = {**self.data, "id": self.slug, "label": self.label}
        validate_sequence(self.data)
        self.count = self.data["count"]
```

Run: `cd server && .venv/bin/python manage.py makemigrations library -n sequence`

- [ ] **Step 5: Serializer** — w `serializers.py`:

```python
class SequenceSerializer(serializers.ModelSerializer):
    label = serializers.CharField(max_length=120)
    mine = serializers.SerializerMethodField()
    get_mine = _mine
    disciplines = serializers.SlugRelatedField(
        many=True, slug_field="slug", queryset=Discipline.objects.all(), required=False
    )

    class Meta:
        model = Sequence
        fields = ["slug", "label", "published", "data", "updated", "disciplines", "mine"]
        read_only_fields = ["slug", "updated", "mine"]

    def validate(self, attrs):
        author = self.context["request"].user
        label = attrs.get("label", getattr(self.instance, "label", ""))
        data = attrs.get("data", getattr(self.instance, "data", {}))
        slug = (
            self.instance.slug
            if self.instance
            else unique_slug(Sequence, label, author, name_field="label")
        )
        data = {**data, "id": slug, "label": label}
        try:
            validate_sequence(data)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"data": exc.messages}) from exc

        # Jedyne twarde błędy Sekwencji (spec): Figura istnieje i ma ten sam `count`.
        # Luki i orientacja to ostrzeżenia playera, nie 400.
        wanted = {step["figure"] for step in data["steps"]}
        counts = dict(Formation.objects.filter(slug__in=wanted).values_list("slug", "count"))
        errors = [f"unknown figure: {s}" for s in sorted(wanted - counts.keys())]
        errors += [
            f"figure {s} has {n} flyers, sequence has {data['count']}"
            for s, n in sorted(counts.items())
            if n != data["count"]
        ]
        # Lokalne wersje Torów (spec, ustalenie 10): ten sam kształt i ten sam
        # FK-check `poseId` co zapisany Tor — tylko żyją w Sekwencji, nie w bibliotece.
        poses = set()
        for k, step in enumerate(data["steps"]):
            for idx, clip in step.get("local", {}).items():
                try:
                    validate_clip({**clip, "id": f"krok-{k}@{idx}"})
                except DjangoValidationError as exc:
                    errors += [f"step {k} local {idx}: {m}" for m in exc.messages]
                    continue
                poses |= {w["poseId"] for w in clip.get("waypoints", []) if w.get("poseId")}
        known = set(Pose.objects.filter(slug__in=poses).values_list("slug", flat=True))
        errors += [f"unknown pose: {s}" for s in sorted(poses - known)]
        if errors:
            raise serializers.ValidationError({"data": errors})

        attrs["slug"] = slug
        attrs["label"] = label
        attrs["data"] = data
        return attrs

    def create(self, validated):
        author = validated.pop("author")
        disciplines = validated.pop("disciplines", None)
        obj, _ = Sequence.objects.update_or_create(
            slug=validated.pop("slug"), author=author, defaults=validated
        )
        if disciplines is not None:
            obj.disciplines.set(disciplines)
        return obj
```

- [ ] **Step 6: Widoki** — `views.py`:

```python
class SequenceViewSet(viewsets.ModelViewSet):
    serializer_class = SequenceSerializer
    permission_classes = [IsAuthorOrReadOnly]
    lookup_field = "slug"

    def get_queryset(self):
        qs = Sequence.objects.all()
        return qs if self.request.user.is_authenticated else qs.filter(published=True)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)
```

W `FormationViewSet`:

```python
    def destroy(self, request, *args, **kwargs):
        figure = self.get_object()
        # ponytail: przegląd w Pythonie, O(n) po Sekwencjach — jak w PoseViewSet.
        using = [
            seq.slug
            for seq in Sequence.objects.all()
            if any(step.get("figure") == figure.slug for step in seq.data.get("steps", []))
        ]
        if using:
            return Response(
                {"detail": "Figure is used by sequences.", "sequences": using},
                status=status.HTTP_409_CONFLICT,
            )
        return super().destroy(request, *args, **kwargs)
```

`config/urls.py`: `router.register("sequences", SequenceViewSet, basename="sequence")`. `admin.py`:

```python
@admin.register(Sequence)
class SequenceAdmin(admin.ModelAdmin):
    list_display = ("slug", "label", "count", "author", "published", "updated")
    list_select_related = ("author",)
    list_filter = ("count", "disciplines", "published", "author")
    search_fields = ("slug", "label")
```

- [ ] **Step 7: Run tests**

Run: `cd server && .venv/bin/python manage.py test library && cd .. && npm run lint:server`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add server/library schema/sequence.schema.json server/config/urls.py
git commit -m "Sekwencja na serwerze: model, schemat, API, strażnik usuwania Figury"
```

---

### Task 4: Serwer — „Kopiuj do siebie"

**Files:**
- Modify: `server/library/views.py`
- Test: `server/library/tests/test_api_copy.py` (nowy)

**Interfaces:**
- Produces: `POST /api/{poses,clips,formations,figures,sequences}/<slug>/copy/` → 201 z rekordem kopii; 400 dla własnego rekordu; 409 `{"slug": <istniejący>}`, gdy użytkownik ma rekord o tej nazwie; 403 dla anonima.

- [ ] **Step 1: Write the failing test** — `server/library/tests/test_api_copy.py`:

```python
from django.contrib.auth.models import User
from django.test import TestCase

from library.models import Clip, Discipline, Formation
from library.tests.test_validate import CLIP_DATA, FORMATION_DATA


class CopyApiTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "a@example.com", "haslo")
        self.bob = User.objects.create_user("bob", "b@example.com", "haslo")
        Clip.objects.create(slug="carving", label="Carving", author=self.alice, data=CLIP_DATA)
        fig = Formation.objects.create(slug="duo", label="Duo", author=self.alice,
                                       data=FORMATION_DATA, published=True)
        fig.disciplines.set([Discipline.objects.get(slug="dynamic")])

    def test_bob_copies_alice_figure(self):
        self.client.force_login(self.bob)
        res = self.client.post("/api/formations/duo/copy/")
        self.assertEqual(res.status_code, 201)
        copy = Formation.objects.get(slug=res.json()["slug"])
        self.assertEqual(copy.author, self.bob)
        self.assertEqual(copy.label, "Duo")
        self.assertNotEqual(copy.slug, "duo")
        self.assertEqual(list(copy.disciplines.values_list("slug", flat=True)), ["dynamic"])
        self.assertFalse(copy.published)
        # Kontrola negatywna: oryginał nietknięty.
        self.assertEqual(Formation.objects.get(slug="duo").author, self.alice)

    def test_second_copy_does_not_overwrite_first(self):
        self.client.force_login(self.bob)
        first = self.client.post("/api/formations/duo/copy/").json()["slug"]
        res = self.client.post("/api/formations/duo/copy/")
        self.assertEqual(res.status_code, 409)
        self.assertEqual(res.json()["slug"], first)
        self.assertEqual(Formation.objects.filter(author=self.bob).count(), 1)

    def test_copy_of_own_record_is_400(self):
        self.client.force_login(self.alice)
        self.assertEqual(self.client.post("/api/formations/duo/copy/").status_code, 400)

    def test_anonymous_cannot_copy(self):
        self.assertEqual(self.client.post("/api/formations/duo/copy/").status_code, 403)

    def test_clip_copy_works_too(self):
        self.client.force_login(self.bob)
        self.assertEqual(self.client.post("/api/clips/carving/copy/").status_code, 201)
```

- [ ] **Step 2: Run to verify fail**

Run: `cd server && .venv/bin/python manage.py test library.tests.test_api_copy`
Expected: FAIL — 404/405 na `/copy/`.

- [ ] **Step 3: Implement** — `views.py` (importy: `get_object_or_404` z `django.shortcuts`, `action` z `rest_framework.decorators`, `unique_slug` z `.models`):

```python
class CopyMixin:
    """
    „Kopiuj do siebie" (spec, ustalenie 8): katalog wspólny, edycja przez kopię.
    Kopia jest prywatna (`published=False`) i niesie te same odniesienia — Tory
    i Pozycje zostają cudze, dopóki użytkownik ich też nie skopiuje albo nie
    zapisze pod własną nazwą (unique_slug robi wtedy własny rekord sam).
    """

    name_field = "label"
    copy_fields = ("label",)

    @action(detail=True, methods=["post"])
    def copy(self, request, slug=None):
        # Bez get_object(): uprawnienie obiektowe wpuszcza tylko autora, a kopiuje obcy.
        original = get_object_or_404(self.get_queryset(), slug=slug)
        me = request.user
        if original.author_id == me.pk:
            return Response({"detail": "To już twój rekord."}, status=status.HTTP_400_BAD_REQUEST)
        model = type(original)
        name = getattr(original, self.name_field)
        own = model.objects.filter(author=me, **{self.name_field: name}).first()
        if own:
            # Druga kopia nadpisałaby pracę na pierwszej — głośno zamiast po cichu.
            return Response(
                {"detail": "Masz już rekord o tej nazwie.", "slug": own.slug},
                status=status.HTTP_409_CONFLICT,
            )
        copy = model(
            slug=unique_slug(model, name, me, name_field=self.name_field),
            author=me,
            published=False,
            data={**original.data},
            **{field: getattr(original, field) for field in self.copy_fields},
        )
        copy.save()
        if hasattr(original, "disciplines"):
            copy.disciplines.set(original.disciplines.all())
        return Response(self.get_serializer(copy).data, status=status.HTTP_201_CREATED)
```

`CopyMixin` jako PIERWSZA klasa bazowa w `PoseViewSet` (z `name_field = "name"`, `copy_fields = ("name", "category")`), `ClipViewSet`, `FormationViewSet`, `SequenceViewSet`.

- [ ] **Step 4: Run tests**

Run: `cd server && .venv/bin/python manage.py test library && cd .. && npm run lint:server`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/library
git commit -m "Kopiuj do siebie: kopia cudzej Pozycji, Toru, Figury i Sekwencji"
```

---

### Task 5: Front — dane Figury, Sekwencji, dyscyplin i kopii

**Files:**
- Modify: `src/anim/formation.js`, `src/data/repo.js`
- Create: `src/anim/sequence.js` (na razie tylko `defineSequence`, `sequenceToJSON` — reszta w Tasku 6)
- Test: `src/anim/formation.test.mjs` (nowy), `src/data/repo.test.mjs`

**Interfaces:**
- Consumes: API z Tasków 2–4.
- Produces:
  - `FIGURE_GROUPS: string[]`; `defineFormation(f)` → `{ ..., group, code, flyers: [{clipId, offset, dt}] }`; `formationToJSON(f)` z `group`, `code`, `dt`.
  - `repo.listDisciplines(): Promise<{slug,name,order}[]>`
  - `repo.listFormations()` → Figury z `disciplines: string[]`, `mine: boolean`; `saveFormation({ name, count, flyers, group, code, disciplines })`.
  - `repo.listSequences()`, `repo.saveSequence({ name, count, steps, disciplines }) → { sequences, id }`, `repo.removeSequence(id) → sequences`.
  - `repo.copyRecord(kind, id) → Promise<string>`, `kind ∈ 'poses'|'clips'|'formations'|'sequences'`; unieważnia cache tej listy.
  - `listPoses()`/`listTracks()` dopisują `mine`.

- [ ] **Step 1: Write the failing tests**

`src/anim/formation.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defineFormation, formationToJSON, FIGURE_GROUPS } from './formation.js';

const duo = {
  id: 'duo',
  count: 2,
  flyers: [
    { clipId: 'a', offset: { x: 0, z: 0 } },
    { clipId: 'a', offset: { x: 0, z: 0 }, dt: 0.8 },
  ],
};

test('stara formacja dostaje grupę free, pusty kod i dt 0', () => {
  const f = defineFormation(duo);
  assert.equal(f.group, 'free');
  assert.equal(f.code, '');
  assert.deepEqual(f.flyers.map((s) => s.dt), [0, 0.8]);
});

test('ujemne dt jest odrzucone', () => {
  const bad = { ...duo, flyers: [duo.flyers[0], { ...duo.flyers[1], dt: -1 }] };
  assert.throws(() => defineFormation(bad), /dt/);
});

test('nieznana grupa jest odrzucona', () => {
  assert.throws(() => defineFormation({ ...duo, group: 'layout' }), /layout/);
});

test('zapis niesie group, code i dt', () => {
  const json = formationToJSON(defineFormation({ ...duo, group: 'snake', code: 'S-1' }));
  assert.equal(json.group, 'snake');
  assert.equal(json.code, 'S-1');
  assert.equal(json.flyers[1].dt, 0.8);
});

test('lista grup = enum w schema/formation.schema.json', () => {
  const schema = JSON.parse(readFileSync(new URL('../../schema/formation.schema.json', import.meta.url)));
  assert.deepEqual(schema.properties.group.enum, FIGURE_GROUPS);
});
```

W `src/data/repo.test.mjs` (numery `?N` w imporcie muszą być wolne w pliku — sprawdź i weź kolejne):

```js
test('saveSequence wysyła label, steps i dyscypliny', async () => {
  calls.length = 0;
  const saved = { slug: 'speed', mine: true, disciplines: ['dynamic'],
    data: { id: 'speed', label: 'Speed', count: 2, steps: [{ figure: 'duo', mirror: true }] } };
  stub(async (url, options) =>
    options.method === 'POST' ? { ok: true, status: 201, json: async () => saved } : ok([]));
  const { saveSequence } = await import('./repo.js?50');
  const { id, sequences } = await saveSequence({
    name: 'Speed', count: 2, steps: [{ figure: 'duo', mirror: true }], disciplines: ['dynamic'] });
  assert.equal(id, 'speed');
  assert.equal(sequences[0].mine, true);
  const body = JSON.parse(calls.find((c) => c.options.method === 'POST').options.body);
  assert.equal(body.label, 'Speed');
  assert.deepEqual(body.disciplines, ['dynamic']);
  assert.deepEqual(body.data.steps, [{ figure: 'duo', mirror: true }]);
});

test('copyRecord woła /copy/ i unieważnia cache listy', async () => {
  calls.length = 0;
  let listed = 0;
  stub(async (url, options) => {
    if (options.method === 'POST') return { ok: true, status: 201, json: async () => ({ slug: 'duo-2' }) };
    listed += 1;
    return ok([]);
  });
  const { copyRecord, listFormations } = await import('./repo.js?51');
  await listFormations();
  assert.equal(await copyRecord('formations', 'duo'), 'duo-2');
  await listFormations();
  assert.equal(listed, 2);
  assert.ok(calls.some((c) => c.url === '/api/formations/duo/copy/'));
});

test('listFormations niesie mine i disciplines z rekordu', async () => {
  stub(async () => ok([{ slug: 'duo', mine: false, disciplines: ['dynamic'],
    data: { id: 'duo', count: 1, flyers: [{ clipId: 'a', offset: { x: 0, z: 0 } }] } }]));
  const { listFormations } = await import('./repo.js?52');
  const [f] = await listFormations();
  assert.equal(f.mine, false);
  assert.deepEqual(f.disciplines, ['dynamic']);
});
```

- [ ] **Step 2: Run to verify fail**

Run: `npm run test:front`
Expected: FAIL — brak `FIGURE_GROUPS`, `saveSequence`, `copyRecord`.

- [ ] **Step 3: formation.js** — nad `defineFormation`:

```js
/**
 * Grupy Figur (spec 2026-09-23). Ta sama lista co `group.enum` w
 * schema/formation.schema.json — test pilnuje zgodności.
 * Formation w kodzie = Figura w UI.
 */
export const FIGURE_GROUPS = [
  'snake', 'vertical', 'mixer', 'transition', 'entry', 'exit', 'random', 'block', 'skill', 'free',
];
```

W pętli `for (const [i, slot] …)` w `defineFormation`:

```js
    if (slot.dt !== undefined && !(Number.isFinite(slot.dt) && slot.dt >= 0)) {
      throw new Error(`Formacja "${formation.id}", flyer ${i}: \`dt\` musi być liczbą ≥ 0.`);
    }
```

przed `return`:

```js
  const group = formation.group ?? 'free';
  if (!FIGURE_GROUPS.includes(group)) {
    throw new Error(`Formacja "${formation.id}": nieznana grupa "${group}".`);
  }
```

i zwracany obiekt:

```js
  return {
    label: formation.id,
    code: '',
    ...formation,
    group,
    flyers: flyers.map((slot) => ({ ...slot, dt: slot.dt ?? 0 })),
  };
```

`formationToJSON`:

```js
export function formationToJSON(formation) {
  return {
    id: formation.id,
    count: formation.count,
    group: formation.group ?? 'free',
    ...(formation.code ? { code: formation.code } : {}),
    flyers: formation.flyers.map((f) => ({ clipId: f.clipId, offset: { ...f.offset }, dt: f.dt ?? 0 })),
  };
}
```

- [ ] **Step 4: sequence.js (część)** — utwórz `src/anim/sequence.js` (Task 6 dopisze player):

```js
import { defineClip } from './clip.js';
import { COMPETITION } from '../scene/dimensions.js';
import { FORMATION_COUNTS } from '../scene/formations.js';

/**
 * Sekwencja (spec 2026-09-23) = Routine FAI: Figury po kolei. Player jej nie zna —
 * `bakeSequence` skleja każdemu flyerowi JEDEN zwykły Tor, więc Scene odtwarza
 * Sekwencję tak samo jak pojedynczy Tor.
 */
export function defineSequence(sequence) {
  if (!sequence.id) throw new Error('Sekwencja wymaga pola `id`.');
  if (!FORMATION_COUNTS.includes(sequence.count)) {
    throw new Error(`Sekwencja "${sequence.id}": nieznana liczba flyerów (count) ${sequence.count}.`);
  }
  const steps = (sequence.steps ?? []).map((step, i) => {
    if (!step.figure) throw new Error(`Sekwencja "${sequence.id}", krok ${i}: brak \`figure\`.`);
    if (step.lead !== undefined && !(Number.isFinite(step.lead) && step.lead >= 0)) {
      throw new Error(`Sekwencja "${sequence.id}", krok ${i}: \`lead\` musi być liczbą ≥ 0.`);
    }
    return normalizeStep(step);
  });
  return { label: sequence.id, ...sequence, steps };
}

/**
 * Krok z domyślnymi wartościami (spec, ustalenia 7, 10, 11): lustro, przypięcie,
 * obrót (°), dolot (s), lokalna wersja Torów (numer flyera → Tor tak, jak leci).
 * Przypina `captureLocal` w App przy pierwszej ręcznej zmianie, nie sama obecność `local`
 * — „Odepnij" zostawia kształt i znów dokleja krok.
 */
export const normalizeStep = (step) => ({
  figure: step.figure,
  mirror: Boolean(step.mirror),
  pinned: Boolean(step.pinned),
  rotate: step.rotate ?? 0,
  lead: step.lead ?? 0,
  ...(step.local ? { local: step.local } : {}),
});

/** Zapis: tylko pola różne od domyślnych — krótkie JSON-y, czytelne w adminie. */
export function sequenceToJSON(sequence) {
  return {
    id: sequence.id,
    count: sequence.count,
    steps: sequence.steps.map((raw) => {
      const st = normalizeStep(raw);
      return {
        figure: st.figure,
        ...(st.mirror ? { mirror: true } : {}),
        ...(st.pinned ? { pinned: true } : {}),
        ...(st.rotate ? { rotate: st.rotate } : {}),
        ...(st.lead ? { lead: st.lead } : {}),
        ...(st.local ? { local: st.local } : {}),
      };
    }),
  };
}
```

(`defineClip` i `COMPETITION` zaimportowane już teraz, bo Task 6 dopisuje do tego pliku; jeśli lint krzyczy o nieużywanych importach, dodaj je dopiero w Tasku 6.)

- [ ] **Step 5: repo.js** — (a) w `listPoses`, `listTracks`, `listFormations` i `updateFormationsAfterSave` dopnij pola rekordu, np.:

```js
        return [{ ...defineFormation(r.data), mine: r.mine ?? true, disciplines: r.disciplines ?? [] }];
```

(poza: `[{ ...definePose({ ...r.data, custom: true }), mine: r.mine ?? true }]`; tor analogicznie z `mine`).

(b) `saveFormation({ name, count, flyers, group = 'free', code = '', disciplines = [] })`: `data = formationToJSON({ id: 'nowa', count, flyers, group, code })`, body `{ label: name, data, disciplines }` (tak samo w kopii awaryjnej `PENDING_FORMATION`).

(c) na końcu pliku (import `defineSequence, sequenceToJSON` z `../anim/sequence.js`):

```js
let sequences = null;

export async function listDisciplines() {
  return req('/disciplines/');
}

export async function listSequences() {
  if (!sequences) {
    const records = await req('/sequences/');
    sequences = records.flatMap((r) => {
      try {
        return [{ ...defineSequence(r.data), mine: r.mine ?? true, disciplines: r.disciplines ?? [] }];
      } catch (err) {
        console.error(`Sekwencja ${r.slug ?? r.data?.id} odrzucona przy wczytaniu:`, err);
        return [];
      }
    });
  }
  return sequences;
}

// ponytail: bez kopii awaryjnej — Sekwencja to lista slugów, łatwa do odtworzenia.
// Dołożyć PENDING jak przy Figurze, gdy zapis zacznie ginąć w praktyce.
export async function saveSequence({ name, count, steps, disciplines = [] }) {
  const record = await req('/sequences/', {
    method: 'POST',
    body: JSON.stringify({ label: name, data: sequenceToJSON({ id: 'nowa', count, steps }), disciplines }),
  });
  const saved = { ...defineSequence(record.data), mine: record.mine ?? true, disciplines: record.disciplines ?? [] };
  sequences = [...(await listSequences()).filter((s) => s.id !== saved.id), saved];
  return { sequences, id: saved.id };
}

export async function removeSequence(id) {
  await req(`/sequences/${id}/`, { method: 'DELETE' });
  sequences = (await listSequences()).filter((s) => s.id !== id);
  return sequences;
}

const CACHES = {
  poses: () => { poses = null; },
  clips: () => { clips = null; },
  formations: () => { formations = null; },
  sequences: () => { sequences = null; },
};

/** „Kopiuj do siebie" — zwraca slug kopii; lista tego typu przeładuje się przy następnym list*(). */
export async function copyRecord(kind, id) {
  const record = await req(`/${kind}/${id}/copy/`, { method: 'POST' });
  CACHES[kind]();
  return record.slug;
}
```

- [ ] **Step 6: Run tests**

Run: `npm run test:front && npm run lint`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/anim/formation.js src/anim/formation.test.mjs src/anim/sequence.js src/data/repo.js src/data/repo.test.mjs
git commit -m "Front: pola Figury, Sekwencje, dyscypliny i kopia w warstwie danych"
```

---

### Task 6: Player Sekwencji — wypiekanie, położenie kroku, lustro, ostrzeżenia

**Files:**
- Modify: `src/anim/sequence.js` (z Taska 5 są tam `defineSequence`, `normalizeStep`, `sequenceToJSON` — nie przepisuj ich)
- Test: `src/anim/sequence.test.mjs`

**Interfaces:**
- Consumes: `defineClip`, `clipDuration`, `emptyClip` z `src/anim/clip.js`; `wrap` z `src/anim/orientation.js`; `COMPETITION`, `CHAMBER` z `src/scene/dimensions.js`.
- Produces:
  - `mirrorPoint({x,y,z})`, `mirrorClip(clip, frontOf = (i) => 0)`.
  - `rotateAbout(clip, pivot, deg)` — obrót toru wokół pionu przez `pivot`, kurs `fixed` o ten sam kąt.
  - `throughCenter(pivot, rawEnd) → deg` — kąt `rotate`, przy którym kierunek start→koniec lidera celuje w oś komory.
  - `figureDuration(figure, clipOf)`, `figureOrientation(figure, clipOf, orientationAt) → { entry, exit }`.
  - `bakeSequence({ count, steps }, { figureOf, clipOf, orientationAt, frontOf }) → { flyers: [{ clip, offset: {x:0,z:0} }], starts: number[], placements: ({ pivot, rawEnd } | null)[], stepClips: (Clip[] | null)[], duration, warnings }`
    - `stepClips[k]` — Tory kroku k tam, gdzie lecą (współrzędne komory, offset wliczony, czas własny Toru); edytor otwiera krok właśnie w tej postaci.
    - `placements[k]` — punkt startu lidera po doklejeniu (`pivot`) i koniec lidera przed obrotem (`rawEnd`); dla edytora („Przez środek", pierścień obrotu). `null` dla kroku z `local` albo `missing`.
  - `bakeStep(k, …)` nie jest eksportowany — edytor dostaje wszystko przez `bakeSequence`.
  - `Warning = { kind: 'missing'|'gap'|'orientation'|'late'|'idle'|'shifted'|'outside', step, flyer?, at /* s */, detail? }`
  - `GAP_METERS = 0.3`.
  - Konwencja kąta `rotate`: jak kurs (`heading`) — azymut `atan2(x, z)` w stopniach, `src/anim/orientation.js`.

- [ ] **Step 1: Write the failing test** — `src/anim/sequence.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineClip } from './clip.js';
import { COMPETITION } from '../scene/dimensions.js';
import {
  bakeSequence, mirrorClip, mirrorPoint, rotateAbout, throughCenter,
  figureDuration, figureOrientation, defineSequence, GAP_METERS,
} from './sequence.js';

const Y = 1.5;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const line = (id, from, to, poseId = 'hd') =>
  defineClip({
    id,
    facing: 'fixed',
    waypoints: [
      { t: 0, at: { x: from[0], y: Y, z: from[1] }, poseId, heading: 10 },
      { t: 2, at: { x: to[0], y: Y, z: to[1] }, poseId, heading: 20 },
    ],
  });

const CLIPS = {
  there: line('there', [0, 0], [0.5, 0]),
  back: line('back', [0.5, 0], [0, 0]),
  far: line('far', [0.5, 0.5], [0, 0]),
  hu: line('hu', [0.5, 0], [0, 0], 'hu'),
  dot: defineClip({ id: 'dot', waypoints: [{ t: 0, at: { x: 0, y: Y, z: 0 } }] }),
  loop: defineClip({
    id: 'loop', closed: true,
    waypoints: [
      { t: 0, at: { x: 0, y: Y, z: 0 } },
      { t: 1, at: { x: 0.5, y: Y, z: 0 } },
      { t: 2, at: { x: 0.5, y: Y, z: 0.5 } },
    ],
  }),
};
const solo = (clipId) => ({ count: 1, flyers: [{ clipId, offset: { x: 0, z: 0 }, dt: 0 }] });
const duo = (clipId, dt2) => ({
  count: 2,
  flyers: [
    { clipId, offset: { x: 0, z: 0 }, dt: 0 },
    { clipId, offset: { x: 0, z: 0.3 }, dt: dt2 },
  ],
});
const FIGS = {
  there: solo('there'), back: solo('back'), far: solo('far'), hu: solo('hu'),
  dot: solo('dot'), loop: solo('loop'),
  duoLate: duo('there', 0.5), duoOnTime: duo('back', 0), duoWaits: duo('back', 1),
};
const deps = {
  figureOf: (s) => FIGS[s],
  clipOf: (s) => CLIPS[s],
  orientationAt: (clip, i) => ({ hd: 'head-down', hu: 'head-up' })[clip.waypoints[i]?.poseId] ?? null,
};
const step = (s) => (typeof s === 'string' ? { figure: s } : s);
const bake = (count, ...steps) => bakeSequence({ count, steps: steps.map(step) }, deps);
const strictlyRising = (clip) => clip.waypoints.every((w, i, a) => i === 0 || w.t > a[i - 1].t);
const kinds = (out) => out.warnings.map((w) => w.kind);

test('dwie Figury na styk: jeden tor, czas rośnie, bez ostrzeżeń', () => {
  const out = bake(1, 'there', 'back');
  assert.deepEqual(out.warnings, []);
  assert.equal(out.duration, 4);
  assert.deepEqual(out.starts, [0, 2]);
  assert.ok(strictlyRising(out.flyers[0].clip));
  assert.equal(out.flyers[0].clip.waypoints.length, 3); // styk skleja punkt wspólny
});

test('doklejenie przesuwa kolejny krok na koniec poprzedniego', () => {
  const out = bake(1, 'there', 'far'); // 'far' nagrany od (0.5, 0.5), 'there' kończy w (0.5, 0)
  const ws = out.flyers[0].clip.waypoints;
  assert.ok(near(ws[1].at.z, 0)); // start 'far' przyklejony do (0.5, 0)
  assert.ok(near(ws[2].at.z, -0.5)); // cały tor przesunięty o -0.5 w z
  assert.deepEqual(kinds(out), ['shifted']);
  assert.ok(near(out.warnings[0].detail, 0.5));
  assert.ok(out.warnings[0].detail > GAP_METERS);
});

test('przypięty krok zostaje jak nagrany i pokazuje lukę', () => {
  const out = bake(1, 'there', { figure: 'far', pinned: true });
  const gap = out.warnings.find((w) => w.kind === 'gap');
  assert.ok(gap);
  assert.equal(gap.step, 1);
  assert.ok(near(gap.detail, 0.5));
  assert.ok(near(out.flyers[0].clip.waypoints.at(-1).at.x, 0));
});

test('dolot: luka z lead > 0 to nie ostrzeżenie, a czas się wydłuża', () => {
  const out = bake(1, 'there', { figure: 'far', pinned: true, lead: 1 });
  assert.deepEqual(kinds(out), []);
  assert.deepEqual(out.starts, [0, 3]);
  assert.equal(out.duration, 5);
  assert.ok(strictlyRising(out.flyers[0].clip));
});

test('obrót kroku obraca tor wokół jego startu razem z kursem fixed', () => {
  const out = bake(1, { figure: 'there', rotate: 90 });
  const [a, b] = out.flyers[0].clip.waypoints;
  assert.deepEqual(a.at, { x: 0, y: Y, z: 0 }); // start w miejscu
  // Azymut atan2(x, z): (0.5, 0) ma 90°, po +90° ma 180° → (0, -0.5).
  assert.ok(near(b.at.x, 0) && near(b.at.z, -0.5));
  assert.ok(near(a.heading, 100) && near(b.heading, 110));
});

test('rotateAbout o 360° to tożsamość', () => {
  const back = rotateAbout(CLIPS.there, { x: 0.2, y: Y, z: 0.1 }, 360);
  back.waypoints.forEach((w, i) => {
    assert.ok(near(w.at.x, CLIPS.there.waypoints[i].at.x) && near(w.at.z, CLIPS.there.waypoints[i].at.z));
  });
});

test('„Przez środek": kierunek start→koniec celuje w oś komory', () => {
  const pivot = { x: 0.6, y: Y, z: 0 };
  const rawEnd = { x: 0.6, y: Y, z: 0.5 };
  const deg = throughCenter(pivot, rawEnd);
  const clip = rotateAbout(defineClip({ id: 'c', waypoints: [
    { t: 0, at: pivot }, { t: 1, at: rawEnd },
  ] }), pivot, deg);
  const end = clip.waypoints[1].at;
  // Koniec leży na prostej od startu przez oś (0, 0), po stronie osi.
  assert.ok(near(end.z, 0, 1e-9));
  assert.ok(end.x < pivot.x);
});

test('lokalna wersja gra dokładnie jak zapisana, bez doklejania', () => {
  const local = { 0: { waypoints: [
    { t: 0, at: { x: -0.4, y: Y, z: 0 } },
    { t: 2, at: { x: -0.4, y: Y, z: 0.4 } },
  ] } };
  const out = bake(1, 'there', { figure: 'back', local, pinned: true });
  const ws = out.flyers[0].clip.waypoints;
  assert.ok(near(ws.at(-1).at.z, 0.4) && near(ws.at(-1).at.x, -0.4));
  assert.ok(kinds(out).includes('gap')); // przypięta lokalna wersja nie dokleja się
  assert.ok(near(CLIPS.back.waypoints[0].at.x, 0.5)); // oryginał nietknięty
  assert.equal(out.placements[1], null);
  assert.ok(near(out.stepClips[1][0].waypoints[1].at.z, 0.4));
});

test('odpięta lokalna wersja dokleja się, kształt zostaje', () => {
  const local = { 0: { waypoints: [
    { t: 0, at: { x: -0.4, y: Y, z: 0 } },
    { t: 2, at: { x: -0.4, y: Y, z: 0.4 } },
  ] } };
  const ws = bake(1, 'there', { figure: 'back', local }).flyers[0].clip.waypoints;
  // Start przyklejony do końca 'there' (0.5, 0), kształt (+0.4 w z) zachowany.
  assert.ok(near(ws[1].at.x, 0.5) && near(ws[1].at.z, 0));
  assert.ok(near(ws[2].at.x, 0.5) && near(ws[2].at.z, 0.4));
});

test('niezgodna orientacja na styku daje ostrzeżenie', () => {
  const out = bake(1, 'there', 'hu');
  assert.deepEqual(kinds(out), ['orientation']);
  assert.equal(out.warnings[0].detail, 'head-down → head-up');
});

test('szyk Figury przesuwa się razem z liderem', () => {
  const out = bake(2, 'duoOnTime', 'duoOnTime'); // drugi krok doklejony do (0, 0)
  const p2 = out.flyers[1].clip.waypoints;
  // Flyer 2 ma offset z = 0.3 — po doklejeniu dalej 0.3 od lidera.
  assert.ok(near(p2.at(-1).at.z - out.flyers[0].clip.waypoints.at(-1).at.z, 0.3));
});

test('flyer z dt nie zdąży → late, dokańcza krok', () => {
  const out = bake(2, 'duoLate', 'duoOnTime');
  const late = out.warnings.find((w) => w.kind === 'late');
  assert.equal(late.flyer, 1);
  assert.ok(near(late.detail, 0.5));
  assert.ok(strictlyRising(out.flyers[1].clip));
  assert.equal(out.duration, 4.5);
});

test('flyer czeka na swoje dt → idle', () => {
  const idle = bake(2, 'duoOnTime', 'duoWaits').warnings.find((w) => w.kind === 'idle');
  assert.equal(idle.flyer, 1);
  assert.ok(near(idle.detail, 1));
});

test('brakująca Figura i zły count to missing, nie wyjątek', () => {
  const out = bake(1, 'there', 'nie-ma', 'back');
  assert.deepEqual(kinds(out), ['missing']);
  assert.equal(out.duration, 4);
  assert.equal(bake(1, 'duoOnTime').warnings[0].kind, 'missing');
});

test('Tor z jednym waypointem nie psuje czasu', () => {
  const out = bake(1, 'dot', 'there', 'dot');
  assert.ok(strictlyRising(out.flyers[0].clip));
  assert.ok(out.flyers[0].clip.waypoints.every((w) => Number.isFinite(w.at.x)));
});

test('pętla w Sekwencji rozwija się raz i wraca na start', () => {
  const out = bake(1, 'loop', 'there');
  const ws = out.flyers[0].clip.waypoints;
  assert.ok(strictlyRising(out.flyers[0].clip));
  assert.equal(out.flyers[0].clip.closed, false);
  assert.equal(out.starts[1], 3); // 2 s + średnie przęsło powrotu 1 s
  assert.deepEqual(ws[3].at, { x: 0, y: Y, z: 0 });
});

test('tor za ścianą daje ostrzeżenie outside', () => {
  const local = { 0: { waypoints: [{ t: 0, at: { x: 0, y: Y, z: 0 } }, { t: 2, at: { x: 5, y: Y, z: 0 } }] } };
  const out = bake(1, { figure: 'there', local }).warnings.find((w) => w.kind === 'outside');
  assert.ok(out);
  assert.equal(out.at, 2);
});

test('pusta Sekwencja daje stojący tor na flyera', () => {
  const out = bake(2);
  assert.equal(out.flyers.length, 2);
  assert.equal(out.duration, 0);
});

test('punkt na płaszczyźnie Sideline zostaje w miejscu', () => {
  const a = COMPETITION.startSidelineAngle;
  const m = mirrorPoint({ x: Math.cos(a) * 0.7, y: Y, z: Math.sin(a) * 0.7 });
  assert.ok(near(m.x, Math.cos(a) * 0.7) && near(m.z, Math.sin(a) * 0.7));
});

test('podwójne lustro to tożsamość, także kursu', () => {
  const twice = mirrorClip(mirrorClip(CLIPS.there, () => 30), () => 30);
  twice.waypoints.forEach((w, i) => {
    const o = CLIPS.there.waypoints[i];
    assert.ok(near(w.at.x, o.at.x) && near(w.at.z, o.at.z) && near(w.heading, o.heading));
  });
});

test('lustro odwraca kierunek krążenia', () => {
  const turn = (ws) => {
    const [a, b, c] = ws.map((w) => w.at);
    return Math.sign((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
  };
  assert.equal(turn(mirrorClip(CLIPS.loop).waypoints), -turn(CLIPS.loop.waypoints));
});

test('czas Figury = max(dt + długość toru)', () => {
  assert.equal(figureDuration(FIGS.duoLate, deps.clipOf), 2.5);
});

test('orientacja wejścia i wyjścia z pierwszego flyera', () => {
  assert.deepEqual(figureOrientation(FIGS.hu, deps.clipOf, deps.orientationAt),
    { entry: 'head-up', exit: 'head-up' });
});

test('defineSequence: domyślne pola kroku, złe dane odrzucone', () => {
  const [a, b] = defineSequence({ id: 's', count: 1, steps: [{ figure: 'a' }, { figure: 'b', local: { 0: {} }, pinned: true }] }).steps;
  assert.deepEqual(a, { figure: 'a', mirror: false, pinned: false, rotate: 0, lead: 0 });
  assert.equal(b.pinned, true);
  assert.deepEqual(b.local, { 0: {} });
  assert.throws(() => defineSequence({ id: 's', count: 2, steps: [{}] }), /figure/);
  assert.throws(() => defineSequence({ id: 's', count: 3, steps: [{ figure: 'a' }] }), /count/);
  assert.throws(() => defineSequence({ id: 's', count: 1, steps: [{ figure: 'a', lead: -1 }] }), /lead/);
});
```

- [ ] **Step 2: Run to verify fail**

Run: `node --test src/anim/sequence.test.mjs`
Expected: FAIL — brak `bakeSequence`, `rotateAbout`, `throughCenter`, `mirrorClip`.

- [ ] **Step 3: Implement** — dopisz do `src/anim/sequence.js` (importy na górze pliku uzupełnij o `clipDuration`, `emptyClip`, `wrap`, `CHAMBER`):

(3a) lustro i obrót:

```js
const DEG = 180 / Math.PI;
// Kierunek płaszczyzny Sideline w XZ (konwencja jak AUDIENCE_AT: x=cos, z=sin).
const U = { x: Math.cos(COMPETITION.startSidelineAngle), z: Math.sin(COMPETITION.startSidelineAngle) };
// Azymut w konwencji kursu: atan2(x, z) w stopniach (src/anim/orientation.js).
const azimuth = (dx, dz) => Math.atan2(dx, dz) * DEG;
const SIDELINE_AZIMUTH = azimuth(U.x, U.z);

/** Odbicie punktu względem pionowej płaszczyzny Sideline przez oś komory. */
export function mirrorPoint({ x, y, z }) {
  const d = x * U.x + z * U.z;
  return { x: 2 * d * U.x - x, y, z: 2 * d * U.z - z };
}

/**
 * Tor w lustrze: carving w lewo staje się carvingiem w prawo, start zostaje przy
 * Start Sideline (FAI A1: „right in the second Snake").
 * Kurs `fixed` odbijamy przez azymut CIAŁA (kurs + przód pozy). inface/outface/
 * tangent liczą się z pozycji i odbijają się same.
 * ponytail: lustrem jest tor i kurs, nie sylwetka — lewa ręka zostaje lewą.
 */
export function mirrorClip(clip, frontOf = () => 0) {
  return {
    ...clip,
    waypoints: clip.waypoints.map((w, i) => ({
      ...w,
      at: mirrorPoint(w.at),
      ...(Number.isFinite(w.heading)
        ? { heading: wrap(2 * SIDELINE_AZIMUTH - w.heading - 2 * frontOf(i)) }
        : {}),
    })),
  };
}

/**
 * Obrót toru wokół pionu przez `pivot` o `deg` (spec, ustalenie 11): flyer na
 * starcie kroku wskazuje, dokąd poleci tor. Kurs `fixed` obraca się o ten sam kąt.
 */
export function rotateAbout(clip, pivot, deg) {
  if (!deg) return clip;
  const r = deg / DEG;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return {
    ...clip,
    waypoints: clip.waypoints.map((w) => {
      const dx = w.at.x - pivot.x;
      const dz = w.at.z - pivot.z;
      return {
        ...w,
        // Azymut atan2(x, z) rośnie o `deg`: x = r·sin φ, z = r·cos φ.
        at: { x: pivot.x + dx * cos + dz * sin, y: w.at.y, z: pivot.z + dz * cos - dx * sin },
        ...(Number.isFinite(w.heading) ? { heading: wrap(w.heading + deg) } : {}),
      };
    }),
  };
}

/** Kąt `rotate`, przy którym kierunek start→koniec lidera celuje w oś komory. */
export function throughCenter(pivot, rawEnd) {
  return wrap(azimuth(-pivot.x, -pivot.z) - azimuth(rawEnd.x - pivot.x, rawEnd.z - pivot.z));
}
```

(3b) pomocnicze:

```js
/** Pętla rozwinięta raz: dopisany powrót na start po średnim przęśle. */
function unroll(clip) {
  if (!clip.closed) return clip;
  const first = clip.waypoints[0];
  return { ...clip, closed: false, waypoints: [...clip.waypoints, { ...first, t: first.t + clipDuration(clip) }] };
}

const shift = (clip, d) => ({
  ...clip,
  waypoints: clip.waypoints.map((w) => ({ ...w, at: { x: w.at.x + d.x, y: w.at.y + d.y, z: w.at.z + d.z } })),
});

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function figureDuration(figure, clipOf) {
  return Math.max(
    0,
    ...figure.flyers.map((slot) => {
      const clip = clipOf(slot.clipId);
      return clip ? (slot.dt ?? 0) + clipDuration(clip) : 0;
    })
  );
}

export function figureOrientation(figure, clipOf, orientationAt) {
  const clip = clipOf(figure.flyers[0]?.clipId);
  if (!clip) return { entry: null, exit: null };
  return { entry: orientationAt(clip, 0), exit: orientationAt(clip, clip.closed ? 0 : clip.waypoints.length - 1) };
}
```

(3c) Tory jednego kroku w miejscu, gdzie lecą:

```js
// ponytail: progi ręczne; stroić na pierwszych nagranych Figurach (spec).
export const GAP_METERS = 0.3;
const EPS = 1e-3;

/**
 * Tory kroku we współrzędnych komory (offset wliczony). Kolejność ze specu,
 * ustalenie 11: `local` gra jak zapisano; inaczej lustro → obrót → doklejenie.
 * Zwraca też `placement` dla edytora i przesunięcie doklejenia.
 */
function placeStep(step, figure, sources, prevLeaderEnd, frontOf) {
  if (step.local) {
    let clips = sources.map((src, i) =>
      step.local[i]
        ? defineClip({ id: `${step.figure}@${i}`, ...step.local[i] })
        : shift(unroll(src), { x: figure.flyers[i].offset.x, y: 0, z: figure.flyers[i].offset.z })
    );
    // Przypięta (po ręcznej poprawce) gra jak zapisana. Odpięta („Odepnij") dokleja
    // się do poprzedniego kroku: przesuwa się całość, kształt z ręki zostaje, bez obrotu.
    if (step.pinned || !prevLeaderEnd) return { clips, placement: null, moved: 0 };
    const start = clips[0].waypoints[0].at;
    const d = { x: prevLeaderEnd.x - start.x, y: prevLeaderEnd.y - start.y, z: prevLeaderEnd.z - start.z };
    clips = clips.map((c) => shift(c, d));
    return { clips, placement: null, moved: Math.hypot(d.x, d.y, d.z) };
  }

  let clips = sources.map((src, i) => {
    let clip = unroll(src);
    let off = figure.flyers[i].offset;
    if (step.mirror) {
      clip = mirrorClip(clip, (idx) => frontOf(src, idx % src.waypoints.length));
      off = mirrorPoint({ x: off.x, y: 0, z: off.z });
    }
    return shift(clip, { x: off.x, y: 0, z: off.z });
  });
  if (step.pinned) return { clips, placement: null, moved: 0 };

  // Doklejenie: start lidera → koniec lidera z poprzedniego kroku (szyk zachowany).
  const start = clips[0].waypoints[0].at;
  const d = prevLeaderEnd
    ? { x: prevLeaderEnd.x - start.x, y: prevLeaderEnd.y - start.y, z: prevLeaderEnd.z - start.z }
    : { x: 0, y: 0, z: 0 };
  clips = clips.map((c) => shift(c, d));
  const pivot = clips[0].waypoints[0].at;
  const rawEnd = clips[0].waypoints.at(-1).at;
  clips = clips.map((c) => rotateAbout(c, pivot, step.rotate));
  return { clips, placement: { pivot, rawEnd }, moved: Math.hypot(d.x, d.y, d.z) };
}
```

(3d) wypiekanie:

```js
export function bakeSequence({ count, steps }, { figureOf, clipOf, orientationAt = () => null, frontOf = () => 0 }) {
  const tracks = Array.from({ length: count }, () => []);
  const ends = Array(count).fill(null);
  const warnings = [];
  const starts = [];
  const placements = [];
  const stepClips = [];
  let leaderStart = 0;
  let prevExit = null;

  steps.map(normalizeStep).forEach((step, k) => {
    const figure = figureOf(step.figure);
    const sources = figure?.flyers.map((slot) => clipOf(slot.clipId));
    if (!figure || figure.count !== count || sources.some((c) => !c)) {
      starts.push(leaderStart);
      placements.push(null);
      stepClips.push(null);
      warnings.push({ kind: 'missing', step: k, at: leaderStart, detail: step.figure });
      return;
    }

    if (k > 0 && ends[0] !== null) leaderStart = ends[0] + step.lead;
    starts.push(leaderStart);

    const prevLeaderEnd = tracks[0].at(-1)?.at ?? null;
    const { clips, placement, moved } = placeStep(step, figure, sources, prevLeaderEnd, frontOf);
    placements.push(placement);
    stepClips.push(clips);
    if (moved > GAP_METERS) warnings.push({ kind: 'shifted', step: k, at: leaderStart, detail: moved });

    // Orientacja po liderze i po Torach NAPRAWDĘ granych.
    const lead = clips[0];
    const entry = orientationAt(lead, 0);
    if (prevExit && entry && entry !== prevExit) {
      warnings.push({ kind: 'orientation', step: k, at: leaderStart, detail: `${prevExit} → ${entry}` });
    }
    prevExit = orientationAt(lead, lead.waypoints.length - 1) ?? prevExit;

    clips.forEach((clip, i) => {
      const want = leaderStart + (figure.flyers[i].dt ?? 0);
      let begin = want;
      const end = ends[i];
      if (end !== null && end > want + EPS) {
        warnings.push({ kind: 'late', step: k, flyer: i, at: want, detail: end - want });
        begin = end;
      } else if (end !== null && end < want - EPS && step.lead === 0) {
        // Przestój: przęsło od końca poprzedniego kroku do startu tego trzyma
        // miejsce samo, jeśli nie ma luki — bez dodatkowego waypointu.
        warnings.push({ kind: 'idle', step: k, flyer: i, at: end, detail: want - end });
      }

      const t0 = clip.waypoints[0].t;
      const moved = clip.waypoints.map((w) => ({
        ...w,
        t: begin + (w.t - t0),
        at: { ...w.at },
        // Domyślny zwrot Toru przechodzi na waypointy: sklejony tor ma jeden `facing`.
        facing: w.facing ?? clip.facing,
      }));

      // Przesunięcie i obrót mogą wyprowadzić tor za szybę; ściana, nie FLIGHT_LIMIT.
      const out = moved.find((w) => Math.hypot(w.at.x, w.at.z) > CHAMBER.radius);
      if (out) {
        warnings.push({ kind: 'outside', step: k, flyer: i, at: out.t, detail: Math.hypot(out.at.x, out.at.z) - CHAMBER.radius });
      }

      const track = tracks[i];
      const last = track.at(-1);
      if (last) {
        const gap = dist(moved[0].at, last.at);
        if (gap > GAP_METERS && step.lead === 0) {
          warnings.push({ kind: 'gap', step: k, flyer: i, at: moved[0].t, detail: gap });
        }
        // Styk w czasie: nowy krok przejmuje punkt wspólny (jego poza i zwrot wygrywają).
        if (moved[0].t - last.t < EPS) track.pop();
      }
      track.push(...moved);
      ends[i] = moved.at(-1).t;
    });

  });

  const flyers = tracks.map((waypoints, i) => ({
    clip: waypoints.length
      ? defineClip({ id: `sekwencja-${i}`, closed: false, facing: 'fixed', waypoints })
      : emptyClip(),
    offset: { x: 0, z: 0 },
  }));
  const duration = Math.max(0, ...ends.filter((e) => e !== null));
  return { flyers, starts, placements, stepClips, duration, warnings };
}
```

Uwaga: `leaderStart` kroku k ≥ 1 = koniec lidera w kroku k−1 + `lead` kroku k. Pierwszy krok zaczyna w 0 (jego `lead` nie ma od czego odliczać).

- [ ] **Step 4: Run tests**

Run: `node --test src/anim/sequence.test.mjs && npm run test:front && npm run lint`
Expected: PASS. Pułapki: `lustro odwraca kierunek` z `turn = 0` → winny `mirrorPoint`; `obrót kroku` z odwróconym kierunkiem → znak `sin` w `rotateAbout` niezgodny z konwencją `atan2(x, z)`, popraw kod, nie test.

- [ ] **Step 5: Commit**

```bash
git add src/anim/sequence.js src/anim/sequence.test.mjs
git commit -m "Player Sekwencji: doklejanie, obrót, dolot, lustro, lokalna wersja, ostrzeżenia"
```

---

### Task 7: Figura w edytorze — dt, kod, grupa, dyscypliny, kopiowanie, licznik użyć

**Files:**
- Modify: `src/scene/Scene.jsx:82-125`
- Modify: `src/App.jsx` (`DEFAULT_FLYER`, `setFlyerDt`, `figureMeta`, `saveFormation`, `loadFormation`, `formationProps`, `trackProps`, `flyersView`)
- Modify: `src/ui/ControlPanel.jsx`, `src/ui/SavedFormations.jsx`, `src/ui/SavedTracks.jsx`, `src/ui/useLibrary.js`

**Interfaces:**
- Consumes: `defineFormation`/`saveFormation`/`copyRecord`/`listSequences` (Task 5).
- Produces: flyer w stanie App: `{ poseId, clip, offset, dt }`; `useLibrary()` zwraca dodatkowo `disciplines`, `sequences`, `saveSequence(args) → id`, `removeSequence(id)`, `copy(kind, id) → slug`.

- [ ] **Step 1: Scene — dt przy odtwarzaniu** — w `useFrame`:

```js
    const starts = flyers.map((f) => f.clip.waypoints[0].t + (f.dt ?? 0));
```

w `sampleFlyer`:

```js
      const time = player.time.current - (f.dt ?? 0);
```

- [ ] **Step 2: App — stan dt i metadane Figury** — `DEFAULT_FLYER` zwraca też `dt: 0`. Obok `setFlyerOffset`:

```js
  const setFlyerDt = (i, dt) =>
    edit.commit(
      (v) => ({ ...v, flyers: v.flyers.map((f, fi) => (fi === i ? { ...f, dt: Math.max(0, dt) } : f)) }),
      `dt|${i}`
    );
  // Kod, grupa i dyscypliny wczytanej Figury — poza historią, jak `loadedFormationId`.
  const [figureMeta, setFigureMeta] = useState({ code: '', group: 'free', disciplines: [] });
```

`flyersView` dopisuje `dt: f.dt ?? 0`. `loadFormation`: każdy flyer `dt: slot.dt ?? 0`, plus `setFigureMeta({ code: saved.code ?? '', group: saved.group ?? 'free', disciplines: saved.disciplines ?? [] })`. `saveFormation(name)`:

```js
    const id = await library.saveFormation({
      name,
      count,
      flyers: flyers.map((f, i) => ({ clipId: loadedTrackIds[i], offset: f.offset, dt: f.dt ?? 0 })),
      ...figureMeta,
    });
```

Do `formationProps`: `flyerDt: flyers[activeFlyer].dt ?? 0`, `onFlyerDtChange: (dt) => setFlyerDt(activeFlyer, dt)`, `figureMeta`, `onFigureMetaChange: setFigureMeta`, `disciplines: library.disciplines`, `onFormationCopy: (id) => library.copy('formations', id)`. Do `trackProps`: `onTrackCopy: (id) => library.copy('clips', id)`, `trackUse: (id) => library.formations.filter((f) => f.flyers.some((s) => s.clipId === id)).length`.

- [ ] **Step 3: useLibrary** — w `Promise.all` dopisz `listDisciplines()` i `listSequences()`; stany `disciplines` (`[]`) i `sequences` (`[]`). Funkcje:

```js
  const saveSequence = async (args) => {
    const { sequences: list, id } = await storeSequence(args);
    setSequences(list);
    return id;
  };
  const removeSequence = async (id) => setSequences(await dropSequence(id));
  // Kopia przeładowuje tylko swoją listę — reszta biblioteki się nie zmieniła.
  const copy = async (kind, id) => {
    const slug = await copyRecord(kind, id);
    const reload = { poses: listPoses, clips: listTracks, formations: listFormations, sequences: listSequences };
    const set = { poses: setPoses, clips: setTracks, formations: setFormations, sequences: setSequences };
    set[kind](await reload[kind]());
    return slug;
  };
```

(nazwy setterów poz i torów weź z istniejących `useState` w pliku; importy: `saveSequence as storeSequence`, `removeSequence as dropSequence`, `copyRecord`, `listDisciplines`, `listSequences`). Zwróć nowe pola w obiekcie wynikowym.

- [ ] **Step 4: ControlPanel** — tytuł folda `Formacja` → `Figura` (id `section-formacja` zostaje — kotwica QuickNav). Pod polem „Głąb (z)":

```jsx
            <label className="tuner__row">
              <span className="tuner__name">Opóźnienie (s)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                className="input"
                aria-label="Opóźnienie flyera względem lidera w sekundach"
                value={flyerDt}
                onChange={(e) => onFlyerDtChange(parseFloat(e.target.value) || 0)}
              />
            </label>
```

Przekaż do `SavedFormations`: `figureMeta`, `onFigureMetaChange`, `disciplines`, `onCopy={onFormationCopy}`, `count={formationCount}`; do `SavedTracks`: `onCopy={onTrackCopy}`, `trackUse`.

- [ ] **Step 5: SavedFormations** — nagłówek „Zapisane figury", etykieta `new: 'Zapisz figurę'` (nie koliduje z podciągiem „Zapisz nową"), komunikaty „formację" → „figurę". Stała:

```js
const GROUP_LABEL = {
  snake: 'Snake', vertical: 'Vertical', mixer: 'Mixer', transition: 'Przejście',
  entry: 'Wejście', exit: 'Wyjście', random: 'Random (FS)', block: 'Blok (FS)',
  skill: 'Ćwiczenie IBA', free: 'Dowolna',
};
```

Nad polem nazwy:

```jsx
      <div className="panel__row">
        <input
          type="text"
          className="input"
          placeholder="Kod, np. S-1"
          aria-label="Kod figury z regulaminu"
          value={figureMeta.code}
          onChange={(e) => onFigureMetaChange({ ...figureMeta, code: e.target.value })}
        />
        <select
          className="input"
          aria-label="Grupa figury"
          value={figureMeta.group}
          onChange={(e) => onFigureMetaChange({ ...figureMeta, group: e.target.value })}
        >
          {FIGURE_GROUPS.map((g) => (
            <option key={g} value={g}>{GROUP_LABEL[g]}</option>
          ))}
        </select>
      </div>
      <div className="panel__row">
        {disciplines.map((d) => {
          const on = figureMeta.disciplines.includes(d.slug);
          return (
            <button
              key={d.slug}
              type="button"
              aria-pressed={on}
              className={`btn btn--sm ${on ? 'btn--on' : ''}`}
              onClick={() =>
                onFigureMetaChange({
                  ...figureMeta,
                  disciplines: on
                    ? figureMeta.disciplines.filter((s) => s !== d.slug)
                    : [...figureMeta.disciplines, d.slug],
                })
              }
            >
              {d.name}
            </button>
          );
        })}
      </div>
```

Filtr listy: stan `const [filter, setFilter] = useState('all');`, `<select aria-label="Filtr grupy">` z opcją „Wszystkie" (`all`) i grupami; lista renderuje `formations.filter((f) => f.count === count && (filter === 'all' || f.group === filter))`. Wiersz: przed etykietą `{f.code && <b>{f.code} </b>}`; × tylko dla `f.mine`, a dla `!f.mine`:

```jsx
              <button
                type="button"
                className="btn btn--sm"
                aria-label={`Kopiuj do siebie figurę ${f.label}`}
                onClick={() => onCopy(f.id)}
              >
                Kopiuj
              </button>
```

- [ ] **Step 6: SavedTracks** — dla `!t.mine` ten sam przycisk „Kopiuj" (`aria-label={`Kopiuj do siebie tor ${t.label}`}`, `onClick={() => onCopy(t.id)}`) zamiast ×; za etykietą, gdy `trackUse(t.id) > 1`: `<span className="panel__note"> w {trackUse(t.id)} Figurach</span>`.

- [ ] **Step 7: Run and QA**

Run: `npm run test:front && npm run lint && npm run build`
Expected: PASS. Ręcznie (`npm run dev` + `server/.venv/bin/python server/manage.py runserver`): Figura 2-way z dt 0,8 na drugim flyerze — drugi rusza 0,8 s później; zapis z kodem S-1, grupą Snake i Dynamic, wczytanie przywraca pola.

- [ ] **Step 8: Commit**

```bash
git add src/scene/Scene.jsx src/App.jsx src/ui
git commit -m "Figura w edytorze: opóźnienie flyera, kod, grupa, dyscypliny, kopiowanie"
```

---

### Task 8: Tryb Sekwencji w App — historia, wypiekanie, okruszki

**Files:**
- Modify: `src/App.jsx`
- Create: `src/ui/Breadcrumbs.jsx`
- Modify: `src/ui/tokens.css` (lub plik ze stylem `.hamburger`)

**Interfaces:**
- Consumes: `bakeSequence` (Task 6), `orientationOf` (Task 1), `library.sequences`/`saveSequence` (Task 7).
- Produces w App: wartość historii `{ count, flyers, sequence }`, `sequence = { id: string|null, label: string, count, steps: Step[] } | null`, `Step = { figure, mirror, pinned, rotate, lead, local? }` (Task 5 `normalizeStep`); `focus: 'figure' | 'sequence'`; `baked = { flyers, starts, duration, warnings } | null`; akcje `newSequence()`, `openSequence(saved)`, `setSequenceSteps(steps)`, `setStep(k, patch)`, `openStep(k)`, `backToSequence()`, `unpinStep(k)`, `revertStep(k)`, `applyToRepeats(k)`, `saveSequence(name, disciplines)`; `selectedStep`, `setSelectedStep`.

- [ ] **Step 1: Historia z Sekwencją** — inicjał `useHistory({ count: 1, flyers: [...], sequence: null })`. Znajdź każde `edit.commit` tworzące nowy obiekt bez rozwinięcia `v` (`rg -n "edit.commit\(\(\) =>|return \{ count" src/App.jsx`) i zachowaj `sequence`: w `setFormationCount` `return { ...v, count: n, flyers: nextFlyers };`, w `loadFormation` `edit.commit((v) => ({ ...v, count: saved.count, flyers: nextFlyers }));`. Dalej:

```js
  const { count, flyers, sequence } = edit.value;
  // Co gra scena: otwarta Figura (edycja) albo cała Sekwencja (podgląd).
  const [focus, setFocus] = useState('figure');
  // Który krok Sekwencji jest otwarty jako Figura — dla okruszków.
  const [openStepIndex, setOpenStepIndex] = useState(null);

  const setSequenceSteps = (steps) => edit.commit((v) => ({ ...v, sequence: { ...v.sequence, steps } }));
  const newSequence = () => {
    edit.commit((v) => ({ ...v, sequence: { id: null, label: '', count, steps: [] } }));
    setFocus('sequence');
  };
  const openSequence = (saved) => {
    edit.commit((v) => ({
      ...v,
      sequence: { id: saved.id, label: saved.label, count: saved.count, steps: saved.steps },
    }));
    setFocus('sequence');
    player.seek(0);
  };
```

- [ ] **Step 2: Wypiekanie** — z biblioteki; podczas edycji kroku k jego lokalna wersja to żywe klipy edytora:

```js
  const baked = useMemo(() => {
    if (!sequence) return null;
    const figureOf = (slug) => library.formations.find((f) => f.id === slug);
    const clipOf = (id) => tracks.find((t) => t.id === id);
    const poseAt = (clip, i) => POSES.find((p) => p.id === poseIdAt(clip, i)?.poseId);
    // Edycja kroku z Sekwencji: to, co w edytorze, JEST lokalną wersją kroku (podgląd na żywo).
    const steps =
      openStepIndex === null
        ? sequence.steps
        : sequence.steps.map((st, k) =>
            k === openStepIndex && liveTouched
              ? { ...st, pinned: true, local: Object.fromEntries(flyers.map((f, i) => [i, clipToJSON(f.clip)])) }
              : st
          );
    return bakeSequence({ ...sequence, steps }, {
      figureOf,
      clipOf,
      orientationAt: (clip, i) => {
        const pose = poseAt(clip, i);
        return pose ? orientationOf(pose) : null;
      },
      frontOf: (clip, i) => {
        const pose = poseAt(clip, i);
        return pose ? frontDeg(pose) : 0;
      },
    });
  }, [sequence, library.formations, tracks, flyers, openStepIndex, liveTouched]);
```

gdzie `liveTouched = openStepIndex !== null && flyers.some((f, i) => f.clip !== savedClipByFlyer.current[i])` (policz przed `useMemo`). Importy: `useMemo`, `bakeSequence` z `./anim/sequence.js`, `orientationOf` z `./poses/schema.js`, `frontDeg`, `clipToJSON` z `./anim/clip.js`; `POSES`, `poseIdAt`, `tracks` — nazwy już obecne w App (sprawdź importy na górze).

- [ ] **Step 3: Scena w trybie Sekwencji** — wypieczone tory tylko do oglądania, plus pierścień obrotu zaznaczonego kroku (Task 9, Step 6):

```js
  // Zaznaczony krok w widoku Sekwencji — pierścień obrotu i podświetlenie na liście.
  const [selectedStep, setSelectedStep] = useState(null);
  const sequenceView = baked?.flyers.map((f, i) => {
    const base = baseOf(flyers[i] ?? flyers[0]);
    return { clip: f.clip, offset: f.offset, dt: 0, pose: base, shaped: base, poseOf: (c, idx) => poseOf(c, idx, base) };
  });
  const showingSequence = focus === 'sequence' && Boolean(sequenceView);
  const noop = () => {};
```

W `<Scene …>`: `flyers={showingSequence ? sequenceView : flyersView}`, `handles={showingSequence ? false : handles}`, `onWaypointMove={showingSequence ? noop : moveWaypointFor}`, `onAim={showingSequence ? noop : aimParamFor}`, `onGrab={showingSequence ? noop : grab}`.

- [ ] **Step 4: Krok — wejście do edycji, lokalna wersja, powrót**

```js
  const setStep = (k, patch) =>
    edit.commit(
      (v) => ({ ...v, sequence: { ...v.sequence, steps: v.sequence.steps.map((st, i) => (i === k ? { ...st, ...patch } : st)) } }),
      `step|${k}|${Object.keys(patch).join(',')}`
    );

  /*
   * Klik w krok otwiera go TAM, GDZIE LECI w Sekwencji (spec, ustalenie 10):
   * Tory po lustrze, obrocie i doklejeniu, z offsetem wliczonym w pozycje.
   * Zapisany Tor w bibliotece nie jest ruszany — pierwsza zmiana robi z kroku
   * lokalną wersję i go przypina (`captureLocal`).
   */
  const openStep = (k) => {
    const slug = sequence.steps[k].figure;
    const saved = library.formations.find((f) => f.id === slug);
    const placed = baked?.stepClips[k];
    if (!saved || !placed) return;
    loadFormation({ ...saved, flyers: saved.flyers.map((slot) => ({ ...slot, offset: { x: 0, z: 0 } })) }, placed);
    setOpenStepIndex(k);
    setFocus('figure');
  };

  const captureLocal = () => {
    if (openStepIndex === null || !liveTouched) return;
    setStep(openStepIndex, {
      pinned: true,
      local: Object.fromEntries(flyers.map((f, i) => [i, clipToJSON(f.clip)])),
    });
  };
  const backToSequence = () => {
    captureLocal();
    setOpenStepIndex(null);
    setFocus('sequence');
    player.seek(0);
  };
  const unpinStep = (k) => setStep(k, { pinned: false });
  const revertStep = (k) =>
    edit.commit((v) => ({
      ...v,
      sequence: {
        ...v.sequence,
        steps: v.sequence.steps.map((st, i) => {
          if (i !== k) return st;
          const { local: _dropped, ...rest } = st;
          return { ...rest, pinned: false };
        }),
      },
    }));
  // „Zastosuj do powtórzeń": ta sama lokalna wersja w każdym kroku z tą Figurą;
  // do kroku o innym `mirror` — odbita (spec, ustalenie 10).
  const applyToRepeats = (k) => {
    const src = sequence.steps[k];
    edit.commit((v) => ({
      ...v,
      sequence: {
        ...v.sequence,
        steps: v.sequence.steps.map((st, i) => {
          if (i === k || st.figure !== src.figure || !src.local) return st;
          const flip = Boolean(st.mirror) !== Boolean(src.mirror);
          const local = Object.fromEntries(
            Object.entries(src.local).map(([fi, c]) => [fi, flip ? clipToJSON(mirrorClip(defineClip({ id: 'x', ...c }))) : c])
          );
          return { ...st, pinned: true, local };
        }),
      },
    }));
  };
```

`unpinStep` zostawia `local` (kształt z ręki zostaje, krok znów jest doklejany — przesuwa się całość; patrz `placeStep`, Task 6).

`loadFormation(saved, placedClips = null)` — rozszerz istniejącą funkcję: gdy `placedClips` podane, flyer `i` dostaje `clip: placedClips[i]` zamiast rekordu z `tracks`, a `savedClipByFlyer.current[i] = placedClips[i]` (tożsamość = „nietknięte"). `mirrorClip`, `defineClip` — importy z `./anim/sequence.js` i `./anim/clip.js`.

Blokady w trybie kroku: do `trackProps` i `formationProps` dopisz `editingStep: openStepIndex !== null && focus === 'figure'`. `SavedTracks.jsx` przy `editingStep`: zapis tylko pod NOWĄ nazwą (`mode === 'new'`), pod polem `<p className="panel__note">Edytujesz krok Sekwencji — oryginał zostaje. Zapisz pod nową nazwą, żeby dodać nowy Tor do biblioteki.</p>` (to jest „Zapisz jako nowy Tor"). `SavedFormations.jsx` przy `editingStep`: przycisk zapisu wyłączony z `title="Figura z kroku Sekwencji ma pozycje z Sekwencji — zapisz Tor pod nową nazwą"`.

- [ ] **Step 5: Okruszki** — `src/ui/Breadcrumbs.jsx`:

```jsx
/**
 * Gdzie jestem w drzewie Sekwencja › Figura › Tor flyera (spec, ustalenie 9).
 * Pierwszy okruszek wraca do całej Sekwencji; ostatni to aktywny flyer.
 */
export function Breadcrumbs({ sequenceLabel, stepLabel, flyerNumber, onSequence }) {
  if (!sequenceLabel) return null;
  return (
    <nav className="crumbs" aria-label="Położenie w Sekwencji">
      <button type="button" className="btn btn--sm" onClick={onSequence}>
        Sekwencja „{sequenceLabel}”
      </button>
      {stepLabel && (
        <>
          <span aria-hidden="true">›</span>
          <span>{stepLabel}</span>
          <span aria-hidden="true">›</span>
          <span aria-current="page">Tor P#{flyerNumber}</span>
        </>
      )}
    </nav>
  );
}
```

W App wewnątrz `.scene-wrap`, przed `<Canvas>`:

```jsx
          <Breadcrumbs
            sequenceLabel={sequence ? sequence.label || 'bez nazwy' : null}
            stepLabel={
              focus === 'figure' && openStepIndex !== null
                ? `${library.formations.find((f) => f.id === sequence.steps[openStepIndex].figure)?.label ?? ''}${
                    sequence.steps[openStepIndex].mirror ? ' (w Sekwencji w lustrze)' : ''
                  }`
                : null
            }
            flyerNumber={activeFlyer + 1}
            onSequence={backToSequence}
          />
```

CSS obok `.hamburger` (te same tokeny odstępu, jakich używa `.hamburger`):

```css
.crumbs {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 2;
  display: flex;
  gap: 6px;
  align-items: center;
}
```

- [ ] **Step 6: Zapis Sekwencji**

```js
  const saveSequence = async (name, disciplines) => {
    captureLocal();
    // captureLocal commituje asynchronicznie — kroki z bieżącą edycją liczymy tu wprost.
    const steps = sequence.steps.map((st, k) =>
      k === openStepIndex && liveTouched
        ? { ...st, pinned: true, local: Object.fromEntries(flyers.map((f, i) => [i, clipToJSON(f.clip)])) }
        : st
    );
    const id = await library.saveSequence({ name, count: sequence.count, steps, disciplines });
    edit.replace((v) => ({ ...v, sequence: { ...v.sequence, id, label: name } }));
    return id;
  };
```

(`edit.replace` = zmiana bez wpisu w historii; sprawdź, czy przyjmuje funkcję — jeśli nie, podaj obiekt `{ ...edit.value, sequence: {...} }`).

- [ ] **Step 7: Run and QA**

Run: `npm run test:front && npm run lint && npm run build`
Expected: PASS. Ręcznie: `newSequence()` → pusta scena; Ctrl+Z cofa zmianę listy kroków (po Tasku 9).

- [ ] **Step 8: Commit**

```bash
git add src/App.jsx src/ui/Breadcrumbs.jsx src/ui/tokens.css
git commit -m "Tryb Sekwencji: wypiekanie w App, historia kroków, okruszki"
```

---

### Task 9: Edytor Sekwencji w panelu i pierścień obrotu

**Files:**
- Create: `src/ui/SequenceEditor.jsx`, `src/ui/sequenceSteps.js`, `src/ui/sequenceSteps.test.mjs`, `src/scene/StepRotateRing.jsx`
- Modify: `src/ui/ControlPanel.jsx`, `src/App.jsx`, `src/scene/Scene.jsx`

**Interfaces:**
- Consumes: `sequence`, `baked`, akcje z Taska 8; `library.sequences/formations/disciplines/copy`.
- Produces: `sequenceSteps.js`: `addStep(steps, figure)`, `removeStep(steps, k)`, `moveStep(steps, k, dir)`, `toggleMirror(steps, k)`, `repeatWithMirror(steps, groupOf)`.

- [ ] **Step 1: Write the failing test** — `src/ui/sequenceSteps.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { addStep, removeStep, moveStep, toggleMirror, repeatWithMirror } from './sequenceSteps.js';

const s = (figure, mirror = false) => ({ figure, mirror });

test('dodaj, usuń, przesuń, lustro', () => {
  let steps = addStep([], 'a');
  steps = addStep(steps, 'b');
  assert.deepEqual(moveStep(steps, 1, -1), [s('b'), s('a')]);
  assert.deepEqual(moveStep(steps, 0, -1), steps); // poza zakresem: bez zmian
  assert.deepEqual(toggleMirror(steps, 1), [s('a'), s('b', true)]);
  assert.deepEqual(removeStep(steps, 0), [s('b')]);
});

test('×3 z lustrem w środku: wejście i wyjście zostają raz', () => {
  const round = [s('entry'), s('S-1'), s('V-3'), s('exit')];
  const groupOf = (f) => (f === 'entry' ? 'entry' : f === 'exit' ? 'exit' : 'snake');
  assert.deepEqual(repeatWithMirror(round, groupOf), [
    s('entry'),
    s('S-1'), s('V-3'),
    s('S-1', true), s('V-3', true),
    s('S-1'), s('V-3'),
    s('exit'),
  ]);
});
```

- [ ] **Step 2: Run to verify fail**

Run: `node --test src/ui/sequenceSteps.test.mjs`
Expected: FAIL — brak modułu.

- [ ] **Step 3: Implement** — `src/ui/sequenceSteps.js`:

```js
/**
 * Czyste operacje na krokach Sekwencji — edytor je woła, historia undo trzyma wynik.
 */
export const addStep = (steps, figure) => [...steps, { figure, mirror: false }];
export const removeStep = (steps, k) => steps.filter((_, i) => i !== k);
export const toggleMirror = (steps, k) => steps.map((st, i) => (i === k ? { ...st, mirror: !st.mirror } : st));

export function moveStep(steps, k, dir) {
  const j = k + dir;
  if (j < 0 || j >= steps.length) return steps;
  const next = [...steps];
  [next[k], next[j]] = [next[j], next[k]];
  return next;
}

/**
 * Speed Routine: środek ×3, drugi przebieg w lustrze (FAI A1 „right in the
 * second Snake"). Wejście i wyjście zostają raz, na brzegach.
 */
export function repeatWithMirror(steps, groupOf) {
  const head = steps.filter((st) => groupOf(st.figure) === 'entry');
  const tail = steps.filter((st) => groupOf(st.figure) === 'exit');
  const body = steps.filter((st) => !['entry', 'exit'].includes(groupOf(st.figure)));
  // Odbita kopia gubi lokalną wersję: ta była poprawiana w NIEodbitym kroku.
  // Przeniesienie poprawki robi „Zastosuj do powtórzeń" (odbija ją poprawnie).
  const flip = body.map(({ local: _local, ...st }) => ({ ...st, mirror: !st.mirror }));
  return [...head, ...body, ...flip, ...body, ...tail];
}
```

- [ ] **Step 4: Run test**

Run: `node --test src/ui/sequenceSteps.test.mjs`
Expected: PASS.

- [ ] **Step 5: SequenceEditor** — `src/ui/SequenceEditor.jsx`:

```jsx
import { useState } from 'react';
import { confirmDelete } from './confirmDelete.js';
import { addStep, removeStep, moveStep, toggleMirror, repeatWithMirror } from './sequenceSteps.js';

const WARNING_TEXT = {
  missing: (w) => `Krok ${w.step + 1}: brak Figury „${w.detail}” albo zła liczba flyerów`,
  gap: (w) => `Krok ${w.step + 1}, P#${w.flyer + 1}: luka ${w.detail.toFixed(2)} m`,
  orientation: (w) => `Krok ${w.step + 1}: orientacja ${w.detail} — dołóż przejście`,
  late: (w) => `Krok ${w.step + 1}, P#${w.flyer + 1}: nie zdąży o ${w.detail.toFixed(1)} s`,
  idle: (w) => `Krok ${w.step + 1}, P#${w.flyer + 1}: czeka ${w.detail.toFixed(1)} s`,
  shifted: (w) => `Krok ${w.step + 1} przesunięty o ${w.detail.toFixed(2)} m`,
  outside: (w) => `Krok ${w.step + 1}, P#${w.flyer + 1}: ${w.detail.toFixed(2)} m za ścianą`,
};

/**
 * Sekwencja: kroki (Figury) po kolei, na styk, z lustrem (spec 2026-09-23).
 * Klik w nazwę kroku otwiera Figurę do edycji; klik w ostrzeżenie przewija czas.
 */
export function SequenceEditor({
  sequence, sequences, formations, disciplines, count, warnings,
  onNew, onOpen, onDelete, onCopy, onStepsChange, onOpenStep, onSeek, onSave,
  selectedStep, onSelectStep, onStepChange, onThroughCenter, onUnpin, onRevert, onApplyToRepeats,
}) {
  const [name, setName] = useState('');
  const [picked, setPicked] = useState(() => new Set());
  const [adding, setAdding] = useState('');
  const figureById = (id) => formations.find((f) => f.id === id);
  const groupOf = (id) => figureById(id)?.group ?? 'free';
  const candidates = formations.filter((f) => f.count === (sequence?.count ?? count));

  return (
    <div className="panel__section">
      <div className="panel__stack">
        {sequences.map((s) => (
          <div key={s.id} className="row">
            <button type="button" className="btn row__main" onClick={() => { onOpen(s); setName(s.label); }}>
              {s.label} <span className="panel__note">{s.count}-way</span>
            </button>
            {s.mine ? (
              <button type="button" className="btn btn--icon" aria-label={`Usuń sekwencję ${s.label}`}
                onClick={() => confirmDelete(`sekwencję "${s.label}"`) && onDelete(s.id)}>&times;</button>
            ) : (
              <button type="button" className="btn btn--sm" aria-label={`Kopiuj do siebie sekwencję ${s.label}`}
                onClick={() => onCopy(s.id)}>Kopiuj</button>
            )}
          </div>
        ))}
      </div>
      <button type="button" className="btn btn--sm" onClick={onNew}>Nowa sekwencja ({count}-way)</button>

      {sequence && (
        <>
          <ol className="panel__stack" aria-label="Kroki sekwencji">
            {sequence.steps.map((st, k) => (
              <li key={k} className={`panel__stack ${k === selectedStep ? 'is-selected' : ''}`}>
                <div className="row">
                  <button type="button" className="btn row__main" aria-pressed={k === selectedStep}
                    onClick={() => onSelectStep(k)} onDoubleClick={() => onOpenStep(k)}
                    title="Klik — zaznacz (pierścień obrotu w scenie), dwuklik — edytuj waypointy">
                    {figureById(st.figure)?.code || ''} {figureById(st.figure)?.label ?? st.figure}
                    {st.mirror && ' ⇋'}
                    {st.pinned && ' 📍'}
                    {st.local && <span className="panel__note"> ✎ zmieniony tutaj</span>}
                  </button>
                  <button type="button" className="btn btn--icon" aria-label={`Krok ${k + 1} wyżej`}
                    onClick={() => onStepsChange(moveStep(sequence.steps, k, -1))}>↑</button>
                  <button type="button" className="btn btn--icon" aria-label={`Krok ${k + 1} niżej`}
                    onClick={() => onStepsChange(moveStep(sequence.steps, k, 1))}>↓</button>
                  <button type="button" className="btn btn--icon" aria-label={`Usuń krok ${k + 1}`}
                    onClick={() => onStepsChange(removeStep(sequence.steps, k))}>&times;</button>
                </div>

                {k === selectedStep && (
                  <div className="panel__stack">
                    <div className="panel__row">
                      <button type="button" aria-pressed={st.mirror}
                        className={`btn btn--sm ${st.mirror ? 'btn--on' : ''}`}
                        onClick={() => onStepsChange(toggleMirror(sequence.steps, k))}>⇋ Lustro</button>
                      <button type="button" aria-pressed={st.pinned}
                        className={`btn btn--sm ${st.pinned ? 'btn--on' : ''}`}
                        title="Jak nagrany: bez doklejania do poprzedniego kroku i bez obrotu"
                        onClick={() => (st.pinned ? onUnpin(k) : onStepChange(k, { pinned: true }))}>
                        {st.pinned ? '📍 Odepnij' : '📍 Jak nagrany'}
                      </button>
                      <button type="button" className="btn btn--sm" onClick={() => onOpenStep(k)}>
                        ✎ Edytuj waypointy
                      </button>
                    </div>
                    {!st.pinned && !st.local && (
                      <div className="panel__row">
                        <label className="tuner__row">
                          <span className="tuner__name">Kierunek (°)</span>
                          <input type="number" step="5" className="input" aria-label={`Obrót kroku ${k + 1} w stopniach`}
                            value={st.rotate}
                            onChange={(e) => onStepChange(k, { rotate: parseFloat(e.target.value) || 0 })} />
                        </label>
                        <button type="button" className="btn btn--sm" onClick={() => onThroughCenter(k)}>Przez środek</button>
                        <button type="button" className="btn btn--sm"
                          onClick={() => onStepChange(k, { rotate: ((st.rotate + 180 + 180) % 360) - 180 })}>Odwróć</button>
                      </div>
                    )}
                    <label className="tuner__row">
                      <span className="tuner__name">Dolot (s)</span>
                      <input type="number" step="0.5" min="0" className="input" aria-label={`Dolot kroku ${k + 1} w sekundach`}
                        value={st.lead}
                        onChange={(e) => onStepChange(k, { lead: Math.max(0, parseFloat(e.target.value) || 0) })} />
                    </label>
                    {st.local && (
                      <div className="panel__row">
                        <button type="button" className="btn btn--sm" onClick={() => onRevert(k)}>Przywróć oryginał</button>
                        <button type="button" className="btn btn--sm" onClick={() => onApplyToRepeats(k)}>
                          Zastosuj do powtórzeń
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ol>

          <div className="panel__row">
            <select className="input" aria-label="Figura do dodania" value={adding}
              onChange={(e) => setAdding(e.target.value)}>
              <option value="">— wybierz Figurę —</option>
              {candidates.map((f) => (
                <option key={f.id} value={f.id}>{f.code ? `${f.code} ` : ''}{f.label}</option>
              ))}
            </select>
            <button type="button" className="btn btn--sm" disabled={!adding}
              onClick={() => { onStepsChange(addStep(sequence.steps, adding)); setAdding(''); }}>
              Dodaj krok
            </button>
          </div>
          <button type="button" className="btn btn--sm" disabled={!sequence.steps.length}
            onClick={() => onStepsChange(repeatWithMirror(sequence.steps, groupOf))}>
            Powtórz ×3 z lustrem w środku
          </button>

          {warnings.length > 0 && (
            <ul className="panel__stack" aria-label="Ostrzeżenia sekwencji">
              {warnings.map((w, i) => (
                <li key={i}>
                  <button type="button" className="btn btn--sm btn--warn" onClick={() => onSeek(w.at)}>
                    {WARNING_TEXT[w.kind](w)}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="panel__row">
            {disciplines.map((d) => (
              <button key={d.slug} type="button" aria-pressed={picked.has(d.slug)}
                className={`btn btn--sm ${picked.has(d.slug) ? 'btn--on' : ''}`}
                onClick={() => setPicked((p) => {
                  const next = new Set(p);
                  if (next.has(d.slug)) next.delete(d.slug);
                  else next.add(d.slug);
                  return next;
                })}>
                {d.name}
              </button>
            ))}
          </div>
          <input type="text" className="input" placeholder="np. Speed D2W: S-1 / V-3 / M-5"
            value={name} onChange={(e) => setName(e.target.value)} />
          <button type="button" className="btn btn--sm" disabled={!name.trim() || !sequence.steps.length}
            onClick={() => onSave(name.trim(), [...picked])}>
            Zapisz sekwencję
          </button>
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 6: Wpięcie** — w App:

```js
  const sequenceProps = {
    sequence,
    sequences: library.sequences,
    formations: library.formations,
    disciplines: library.disciplines,
    count,
    warnings: baked?.warnings ?? [],
    onNew: newSequence,
    onOpen: openSequence,
    onDelete: library.removeSequence,
    onCopy: (id) => library.copy('sequences', id),
    onStepsChange: setSequenceSteps,
    onOpenStep: openStep,
    onSeek: (t) => {
      setFocus('sequence');
      player.seek(t);
    },
    onSave: saveSequence,
    selectedStep,
    onSelectStep: (k) => {
      setSelectedStep(k);
      setFocus('sequence');
      if (baked) player.seek(baked.starts[k] ?? 0);
    },
    onStepChange: setStep,
    onThroughCenter: (k) => {
      const place = baked?.placements[k];
      if (place) setStep(k, { rotate: throughCenter(place.pivot, place.rawEnd) });
    },
    onUnpin: unpinStep,
    onRevert: revertStep,
    onApplyToRepeats: applyToRepeats,
  };
```

W `ControlPanel` przyjmij `sequenceProps` i nad Foldem „Figura":

```jsx
      <Fold id="section-sekwencja" title="Sekwencja" open={false}>
        <SequenceEditor {...sequenceProps} />
      </Fold>
```

Jeśli `QuickNav` trzyma listę kotwic — dopisz `section-sekwencja` („Sekwencja").

- [ ] **Step 6b: Pierścień obrotu w scenie** — `src/scene/StepRotateRing.jsx`, wzorzec przeciągania jak w `src/scene/FlightPath.jsx` (`setPointerCapture`, wyłączenie `controls`, gest = jeden krok undo):

```jsx
import { useMemo, useRef, useState, useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const DEG = 180 / Math.PI;
// Azymut jak kurs: atan2(x, z) w stopniach (src/anim/orientation.js).
const azimuth = (dx, dz) => Math.atan2(dx, dz) * DEG;
const wrap = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

/**
 * Pierścień na starcie zaznaczonego kroku (spec, ustalenie 11): obracasz flyera,
 * cały tor kroku obraca się z nim wokół tego punktu. Zmienia tylko `rotate` kroku.
 */
export function StepRotateRing({ pivot, rotate, onRotate, onGestureStart, onGestureEnd }) {
  const controls = useThree((s) => s.controls);
  const [held, setHeld] = useState(false);
  const drag = useRef(null);
  const scratch = useMemo(() => ({ plane: new THREE.Plane(), point: new THREE.Vector3() }), []);

  const angleAt = (e) => {
    scratch.plane.set(UP, -pivot.y);
    if (!e.ray.intersectPlane(scratch.plane, scratch.point)) return null;
    return azimuth(scratch.point.x - pivot.x, scratch.point.z - pivot.z);
  };

  const begin = (e) => {
    e.stopPropagation();
    const a = angleAt(e);
    if (a === null) return;
    e.target.setPointerCapture(e.pointerId);
    if (controls) controls.enabled = false;
    drag.current = { from: a, rotate };
    onGestureStart?.();
    setHeld(true);
  };
  const move = (e) => {
    if (!drag.current) return;
    e.stopPropagation();
    const a = angleAt(e);
    if (a === null) return;
    onRotate(Math.round(wrap(drag.current.rotate + a - drag.current.from)));
  };
  const end = (e) => {
    if (!drag.current) return;
    e.target.releasePointerCapture?.(e.pointerId);
    drag.current = null;
    setHeld(false);
    onGestureEnd?.();
    if (controls) controls.enabled = true;
  };
  useEffect(() => () => onGestureEnd?.(), [onGestureEnd]);

  return (
    <mesh
      position={[pivot.x, pivot.y, pivot.z]}
      rotation={[Math.PI / 2, 0, 0]}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
    >
      <torusGeometry args={[0.35, 0.025, 12, 64]} />
      <meshBasicMaterial color={held ? '#f5c518' : '#ffffff'} transparent opacity={0.8} />
    </mesh>
  );
}
```

`Scene.jsx`: nowy prop `stepRing` (`{ pivot, rotate, onRotate } | null`); gdy podany — `<StepRotateRing {...stepRing} onGestureStart={onGestureStart} onGestureEnd={onGestureEnd} />` obok flyerów. W App:

```js
              stepRing={
                showingSequence && selectedStep !== null && baked?.placements[selectedStep]
                  ? {
                      pivot: baked.placements[selectedStep].pivot,
                      rotate: sequence.steps[selectedStep].rotate ?? 0,
                      onRotate: (deg) => setStep(selectedStep, { rotate: deg }),
                    }
                  : null
              }
```

(`throughCenter` do `onThroughCenter` — import z `./anim/sequence.js`). Pierścienia nie ma przy kroku przypiętym ani z lokalną wersją (`placements[k] === null`).

- [ ] **Step 7: Run and QA**

Run: `npm run test:front && npm run lint && npm run build`
Expected: PASS. Ręcznie: Snake → Layout: Layout doklejony do końca Snake'a; „Przez środek" kieruje go na drugą stronę; pierścień w scenie obraca tor na żywo; „Odwróć" +180°; „Dolot 1 s" — płynne przejście, bez ostrzeżenia o luce; „Jak nagrany" wraca na miejsce z nagrania i pokazuje lukę; „Edytuj waypointy" → przesunięcie waypointu → po powrocie „✎ zmieniony tutaj" + 📍 tylko przy tym kroku, Tor w bibliotece bez zmian (przeładuj i otwórz z listy); „Zastosuj do powtórzeń" przenosi poprawkę na pozostałe kroki z tą Figurą (w lustrzanym — odbitą); „Przywróć oryginał" zdejmuje znacznik; „Aktualizuj" toru niedostępne w trybie kroku; lustro na kroku widać w scenie; „×3" rozwija kroki; klik w krok otwiera Figurę z okruszkami, klik w okruszek wraca; Ctrl+Z cofa zmianę kroków.

- [ ] **Step 8: Commit**

```bash
git add src/ui/SequenceEditor.jsx src/ui/sequenceSteps.js src/ui/sequenceSteps.test.mjs src/ui/ControlPanel.jsx src/App.jsx src/scene/StepRotateRing.jsx src/scene/Scene.jsx
git commit -m "Edytor Sekwencji w panelu: kroki, lustro, ×3, ostrzeżenia, zapis"
```

---

### Task 10: e2e — Sekwencja z luką i bez

**Files:**
- Create: `e2e/sequence.spec.js`
- Modify: `e2e/studio.spec.js` (tylko jeśli szuka tekstów „Formacja"/„Zapisz formację")

**Interfaces:**
- Consumes: API `/api/clips/`, `/api/formations/`; UI z Taska 9; `openStudio` z `e2e/helpers.js`.

- [ ] **Step 1: Write the test**

```js
/*
 * Sekwencja z dwóch Figur: z luką — ostrzeżenie widać i zapis trafia na listę;
 * bez luki — ostrzeżeń nie ma (kontrola negatywna). Dane zakładamy przez API,
 * bo UI Toru i Figury ma już własne scenariusze w studio.spec.js.
 */
import { test, expect } from '@playwright/test';
import { openStudio } from './helpers.js';

const stamp = Date.now();
const clip = (name, from, to) => ({
  label: `${name}-${stamp}`,
  data: {
    id: 'x', label: 'x', closed: false, facing: 'fixed', aimAt: 'axis',
    waypoints: [
      { t: 0, at: { x: from, y: 1.5, z: 0 } },
      { t: 2, at: { x: to, y: 1.5, z: 0 } },
    ],
  },
});

async function post(page, path, body) {
  const csrf = (await page.context().cookies()).find((c) => c.name === 'csrftoken')?.value ?? '';
  const res = await page.request.post(`/api${path}`, { data: body, headers: { 'X-CSRFToken': csrf } });
  expect(res.ok(), await res.text()).toBeTruthy();
  return res.json();
}

async function twoFigures(page, [a, b]) {
  for (const { name, from, to } of [a, b]) {
    const c = await post(page, '/clips/', clip(name, from, to));
    await post(page, '/formations/', {
      label: `${name}-fig-${stamp}`,
      data: { id: 'x', count: 1, group: 'free', flyers: [{ clipId: c.slug, offset: { x: 0, z: 0 }, dt: 0 }] },
    });
  }
  await openStudio(page);
  await page.locator('#section-sekwencja summary').click();
  await page.getByRole('button', { name: /Nowa sekwencja/ }).click();
  for (const { name } of [a, b]) {
    const label = `${name}-fig-${stamp}`;
    await expect(page.getByLabel('Figura do dodania')).toContainText(label);
    await page.getByLabel('Figura do dodania').selectOption({ label });
    await page.getByRole('button', { name: 'Dodaj krok' }).click();
  }
}

test('sekwencja z luką pokazuje ostrzeżenie i zapisuje się', async ({ page }) => {
  await openStudio(page);
  await twoFigures(page, [
    { name: 'tam', from: 0, to: 0.5 },
    { name: 'daleko', from: -0.5, to: 0 },
  ]);
  // Domyślnie drugi krok dokleja się do końca pierwszego — widać przesunięcie, nie lukę.
  await expect(page.getByRole('button', { name: /przesunięty o 1\.00 m/ })).toBeVisible();
  // Przypięty („jak nagrany") zostaje na miejscu z nagrania — wtedy luka.
  await page.getByRole('button', { name: new RegExp(`daleko-fig-${stamp}`) }).click();
  await page.getByRole('button', { name: /Jak nagrany/ }).click();
  await expect(page.getByRole('button', { name: /luka 1\.00 m/ })).toBeVisible();

  await page.getByPlaceholder(/Speed D2W/).fill(`Seq-${stamp}`);
  await page.getByRole('button', { name: 'Zapisz sekwencję' }).click();
  await expect(page.getByRole('button', { name: new RegExp(`Seq-${stamp}`) })).toBeVisible();
});

test('bez luki nie ma ostrzeżeń', async ({ page }) => {
  await openStudio(page);
  await twoFigures(page, [
    { name: 'styk-a', from: 0, to: 0.5 },
    { name: 'styk-b', from: 0.5, to: 0 },
  ]);
  await expect(page.getByRole('list', { name: 'Ostrzeżenia sekwencji' })).toHaveCount(0);
});
```

- [ ] **Step 2: Run**

Run: `npm run test:e2e -- e2e/sequence.spec.js`
Expected: 2 PASS.

- [ ] **Step 3: Pełny zestaw**

Run: `rg -n "ormacj" e2e` (popraw stare teksty na „Figura"/„Zapisz figurę", jeśli któryś test ich szuka), potem `npm run test:front && npm run lint && npm run lint:server && (cd server && .venv/bin/python manage.py test) && npm run test:e2e`
Expected: wszystko PASS.

- [ ] **Step 4: Commit**

```bash
git add e2e
git commit -m "e2e: sekwencja z luką i kontrola bez luki"
```

- [ ] **Step 5: Wdrożenie Części 1** — merge do `main`, push, zielone CI, deploy; sprawdzenie jak w handoffie (hash bundla, 3 endpointy 200) plus `GET /api/disciplines/` = 4 rekordy. **Część 2 dopiero po tym kroku.**

---

# Część 2 — po wdrożeniu Części 1

### Task 11: Orientacja — zapis i migracja danych

**Files:**
- Modify: `src/poses/schema.js` (usunięcie `CATEGORIES`), `src/poses/*/neutral.js`, `src/poses/store.js:20`, `src/ui/SavePose.jsx`, `src/App.jsx:690-693`, `src/ui/useLibrary.js:85-87`, `src/data/repo.js:117-126`
- Modify: `scripts/gen-schema.mjs`, regenerate `schema/pose.schema.json`
- Modify: `server/library/models.py`, `server/library/serializers.py`
- Create: migracja `0008_pose_orientation_data.py`
- Test: `src/data/repo.test.mjs`, `server/library/tests/test_api_poses.py`

**Interfaces:**
- Produces: API pozycji przyjmuje i zwraca `orientation`; `data.orientation` wymagane w schemacie, `data.category` opcjonalne (tylko stare rekordy).

- [ ] **Step 1: Failing tests** — w `test_api_poses.py` (klasa z zalogowanym użytkownikiem):

```python
    def test_pose_saves_with_orientation(self):
        data = {k: v for k, v in POSE_DATA.items() if k != "category"}
        data["orientation"] = "head-up"
        res = self.client.post("/api/poses/", {"name": "Knee fly", "orientation": "head-up", "data": data},
                               content_type="application/json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["orientation"], "head-up")

    def test_legacy_sit_still_accepted(self):
        res = self.client.post("/api/poses/", {"name": "Old", "category": "sit", "data": POSE_DATA},
                               content_type="application/json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["orientation"], "head-up")
```

W `repo.test.mjs`: `savePose({ name, category: 'sit', … })` → `savePose({ name, orientation: 'head-up', … })`, asercja ciała POST: `body.orientation === 'head-up'`.

- [ ] **Step 2: Run to verify fail**

Run: `(cd server && .venv/bin/python manage.py test library.tests.test_api_poses); npm run test:front`
Expected: FAIL.

- [ ] **Step 3: Implement**
  - `gen-schema.mjs`: `required: ['id', 'name', 'orientation', 'body', 'joints']`; `category: { enum: ['belly', 'back', 'sit', 'head-down', 'dynamic', 'door'] }` jako pole opcjonalne (odczyt starych danych); `npm run schema`.
  - `schema.js`: usuń `CATEGORIES`; w `src/poses/*/neutral.js` `category: 'x'` → `orientation: 'x'` (`sit` → `head-up`); `poseToJSON` i `store.js` wypisują `orientation` zamiast `category`.
  - `SavePose.jsx`: stan `orientation` (start `orientationOf(pose)`), przyciski po `ORIENTATIONS` z etykietami `{ belly: 'Belly', back: 'Back', 'head-up': 'Head up', 'head-down': 'Head down', side: 'Side', door: 'Door' }`, `onSave(trimmed, orientation)`.
  - `App.savePose(name, orientation)` → `useLibrary.savePose({ name, orientation, pose })` → `repo.savePose({ name, orientation, pose })`: `poseToJSON({ ...pose, id: 'nowa', name, orientation })`, body `{ name, orientation, data }`.
  - Serwer: `PoseSerializer` — pole `orientation = serializers.CharField(required=False)` w `fields`; w `validate`: `orientation = attrs.get("orientation") or LEGACY_ORIENTATION.get(category, category)`, `data = {**data, "id": slug, "name": name, "orientation": orientation}`, `category` z `attrs.get("category", "")`. `Pose.clean`: `self.data = {**self.data, "id": ..., "name": ...}`, `self.orientation = LEGACY_ORIENTATION.get(raw, raw)` z `raw = self.data.get("orientation") or self.category`, `self.data["orientation"] = self.orientation`. Kolumna `category` zostaje (nie kasujemy).
  - Migracja danych `0008`: każda `Pose` bez `data["orientation"]` dostaje `data["orientation"] = LEGACY.get(category, category)`; `data["category"]` zostaje — rollback do Części 1 czyta obie.

- [ ] **Step 4: Run all**

Run: `npm run schema && npm run verify && npm run test:front && npm run lint && npm run lint:server && (cd server && .venv/bin/python manage.py test) && npm run test:e2e`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src scripts schema server
git commit -m "Orientacja zamiast kategorii przy zapisie pozycji, migracja danych"
```

---

## Handoff

Po Tasku 10 i osobno po Tasku 11 — wpis do `docs/handoff.md`: co wdrożone, odejście od specu (klasa `Formation` zostaje), do strojenia `GAP_METERS` i lustro na pierwszej nagranej Figurze S-1, następny krok = etap C (treść z `docs/katalog-figur.md`, od puli Intermediate D2W), potem etap B (pula + generator).
