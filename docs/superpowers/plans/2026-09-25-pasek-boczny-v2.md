# Pasek boczny v2 — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Po QA właściciela (2026-09-25):
- Pozycje i Tory w jednej zakładce, z kartą pokazującą oba stany edytora naraz;
- jawny zapis „Aktualizuj „X”” albo „Zapisz nową” na bazie tej;
- kategoria Pozycji z listy rozwijanej, a lista rozszerzalna w panelu admina;
- biblioteki w jednej linii na wiersz, z chipami kategorii, szukajkami i grupami.

**Architecture:**
- **Serwer (Task 1).** Słownik `PoseKind`, zrobiony jak `Discipline`, i `Pose.kind` (FK poza
  `data`). `Pose.clean()` wpisuje w starą `category` lustro orientacji kategorii (`head-up → sit`),
  więc `data.category` zostaje na liście, którą czyta każdy stary front. Migracja `0007` tylko
  dodaje.
- **Dane frontu (Task 2).** Czysty moduł `src/data/poseKinds.js` (`kindOf`, `legacyCategory`,
  grupy, Tory danej kategorii). `repo`/`useLibrary` niosą `kind`, a `FALLBACK_KINDS` zastępuje
  listę, gdy API padnie. Stan panelu dalej trzyma poziom (cztery wartości), a nowe pole `lib`
  pamięta widok biblioteki. Czyste funkcje `tabOf`, `normalizePanel`, `hotPart` i `saveTarget`.
- **Panel (Taski 3–6).**
  - `ControlPanel` renderuje trzy zakładki. Wspólna ma jedną kartę z częściami `#card-pose` (u góry) i
    `#card-track` (pod nią; Tor zawsze dotyczy tej Pozycji) oraz przełącznik biblioteki (`#lib-poses` / `#lib-tracks`).
  - Zapis obu części to jeden komponent `SaveActions`.
  - Wiersze bibliotek mają liczby powiązań w kolumnach (`RelCounts`, `ColHead` w
    `Relations.jsx`).
  - Chipy kategorii żyją w `ControlPanel`, obok filtra powiązań.

**Tech Stack:**
- Front: React 18 + Vite, CSS w `src/styles/tokens.css`.
- Serwer: Django 5 + DRF.
- Testy: `node --test` (`*.test.mjs`), Django `TestCase`, e2e Playwright.
- Lint: ESLint 9 z `eslint-plugin-react-hooks` 7, ruff.

**Spec:** `docs/superpowers/specs/2026-09-25-pasek-boczny-v2-design.md` (decyzje D1–D7,
wymagania J, A, KT, W, F, G) na bazie `2026-09-24-pasek-boczny-design.md` (v1).

**Makieta v5:**
`/tmp/claude-1001/-home-rjozwiak-workspace-priv-tunnel-lab/c75c7cd7-0419-495d-b8ba-efed43c327f1/scratchpad/panel-v2/pasek-v5.html`.
Makieta jest wskazówką układu i zachowania. Klas nie przenosimy 1:1: projekt ma własne (`.btn`,
`.row`, `.panel__label`…), a nowe są wypisane w taskach.

## Global Constraints

- **Tylko desktop.** Telefon (≤720 px) zostaje przy szufladzie spod ☰ i służy do oglądania. Nic
  nie projektujemy pod telefon poza celami 44 px w wierszach (W10). Istniejące e2e telefonu mają
  przechodzić bez zmian scenariuszy (zmienia się tylko pomocnik `panelTab`).
- **Serwer zmienia tylko Task 1:** migracja `0007_posekind`, endpoint `/api/pose-kinds/` i pole
  `kind` Pozycji. Nie ruszamy JSON Schema (`schema/*.json`), `validate_pose`, `definePose` ani
  `src/poses/**`. Ten katalog należy do innego agenta, który równolegle pisze szkice Pozycji.
- **Bez nowych zależności.** Style tylko w `src/styles/tokens.css`, bez Tailwinda i shadcn.
- **Rollback:** `data.category` każdej zapisanej Pozycji musi zostać na starej liście `belly,
  back, sit, head-down, dynamic, door`. Pilnuje tego `Pose.clean()` (Task 1).
- **Etykiety, role, id i klasy, po których szuka e2e.** Zostają bez zmian, chyba że task mówi
  inaczej:
  - z v1: „Liczba flyerów”, „Opóźnienie (s)”, „Nazwa Figury”, „Kod Figury”, „Grupa Figury”,
    „Dyscypliny Figury”, „Zapisz Figurę”, „Nazwa Sekwencji”, „Zapisz Sekwencję”, „Nowa sekwencja”,
    „Zapisz nowy tor”, „Zapisz nową” (jedyny przycisk z tym podciągiem), placeholdery `np.
    Carving dwa obroty` i `np. Sit fly, Back fly, Forward`, `aria-label` „Nazwa toru”, `Usuń tor
    …`, `Usuń pozycję …`, `Usuń Figurę …`, `Dodaj … do Sekwencji`, „ · w edytorze” w nazwie
    dostępnej wiersza Toru, Figury i Sekwencji;
  - klasy z v1: `.panel__stack`, `.row`, `.row__main`, `btn--on` (wiersz Pozycji w edytorze),
    `aside#panel.panel`, `.panel__title` („Chamber”), `.panel__rail`, `.panel__dot`, `.pill`,
    `.card__name`, `.filterchip`, `.flyertracks`, `.panel__label`, `[data-save]`;
  - nowe w v2:
    - zakładka „Pozycje i Tory” (`#panel-tab-tracks`, panel `#panel-tracks`);
    - części `#card-track` i `#card-pose`;
    - przełącznik biblioteki `#lib-tab-poses`/`#lib-tab-tracks` z panelami `#lib-poses`/`#lib-tracks`;
    - `.kbd`;
    - przyciski „Aktualizuj „X”” (Pozycja i Tor) i „+ Nowy Tor z „X””;
    - nazwy dostępne: „Kategoria pozycji” (select), „Kategoria” (grupa chipów), „w n Torach /
      Figurach / Sekwencjach” (liczby), „Figura z Toru „X””, „Szukaj Figury”, „Filtr grupy”,
      „Filtr liczby flyerów”, „Kopiuj Figurę X”, „Kopiuj Sekwencję X”.
- **Tekst UI po polsku,** nazwy poziomów wielką literą: Pozycja, Tor, Figura, Sekwencja.
- **Lint:** `react-hooks/refs` (czytanie `ref.current` w renderze) i
  `react-hooks/set-state-in-effect` to błędy. Istniejący wyjątek `trackStates` w `App.jsx` zostaje.
  Nowych wyjątków nie dodajemy.
- **Świadome uproszczenia** oznaczamy komentarzem `ponytail:` z sufitem i drogą rozbudowy.
- **Commity po polsku,** kończone linią
  `Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>`.
- **Polecenia:**
  - front: `npm run lint`, `npm run test:front`, pojedynczy plik `node --test <plik>`,
    `npm run build`;
  - e2e: `npx playwright test <plik>` (serwery 8000/5174 podnosi albo reużywa
    `playwright.config.js`);
  - serwer: `cd server && .venv/bin/python manage.py test library`, `npm run lint:server`
    (`ruff check server`), `cd server && .venv/bin/python manage.py makemigrations --check
    --dry-run`.
- **Numery linii e2e** w taskach dotyczą stanu po commicie `e67e878`. Każdy task mówi, które linie
  zmienia. Po wcześniejszym tasku mogą się przesunąć: szukaj po treści.

## Review Focus

1. **Rollback:**
   - `data.category` po zapisie z `kind` jest zawsze na starej liście;
   - zapis bez `kind` nie czyści `kind`;
   - migracja `0007` niczego nie przepisuje.

   Testy serwera w Tasku 1.
2. **Cel Ctrl+S we wspólnej zakładce:**
   - fokus w części karty wygrywa z dolnym paskiem;
   - wpisana nazwa przestawia główny zapis na „Zapisz nową”;
   - wyłączony przycisk nic nie zapisuje;
   - działa przy zwiniętym panelu.

   Test jednostkowy `saveTarget` w Tasku 2, e2e w Taskach 3 i 4.
3. **„Aktualizuj” przypięte do wczytanego rekordu, nie do pola.** Ta klasa błędów stała za I1 z v1.
   e2e „oryginał bez zmian” w Tasku 4.
4. **Nazwy dostępne wierszy bez zmian dla e2e:**
   - `.row__main` Pozycji to sama nazwa;
   - Tory, Figury i Sekwencje mają „ · w edytorze” jako `.sr-only`;
   - liczby mają `aria-label` ze słowami v1.

   Taski 5 i 6.
5. **Ukryte widoki biblioteki:**
   - `hidden` nie może przegrać z `display` sekcji;
   - liczenia wierszy w e2e są zawężone do `#lib-tracks`.

   Task 3.
6. **Zapis `tunnel.panel` z v1** wczytuje się bez zmian. Test `normalizePanel` w Tasku 2.
7. **Telefon:** szuflada spod ☰ otwiera się, a wspólna zakładka i przełącznik biblioteki działają.
   Istniejące e2e.

---

### Task 1: Serwer — słownik `PoseKind` i `Pose.kind`

**Model:** sonnet

Spełnia KT1–KT5, KT10, KT11. Jedyny task, który zmienia serwer.

**Files:**
- Modify: `server/library/models.py`
- Create: `server/library/migrations/0007_posekind.py` (przez `makemigrations`, potem seed)
- Modify: `server/library/serializers.py`
- Modify: `server/library/views.py`
- Modify: `server/config/urls.py`
- Modify: `server/library/admin.py`
- Test: `server/library/tests/test_api_pose_kinds.py`

**Interfaces:**
- Consumes: `Discipline` i `DisciplineViewSet` jako wzorzec słownika; `Record.save()`
  (`clean()` + `derived`); `CopyMixin.copy_fields`.
- Produces:
  - `GET /api/pose-kinds/` → `[{ slug, name, orientation, order }]` (tylko odczyt, dla każdego);
  - `PoseSerializer`: pole `kind` (slug albo `null`, nieznany → 400);
  - `models.LEGACY_CATEGORY = {"head-up": "sit"}` i `models.legacy_category(orientation)`;
  - seed: `belly`, `back`, `head-up`, `head-down`, `door`.

- [ ] **Step 1: Napisz test (ma paść)**

`server/library/tests/test_api_pose_kinds.py`:

```python
"""Kategorie Pozycji z admina (pasek v2, KT1–KT5, KT10)."""
from django.contrib.auth.models import User
from django.db.models import ProtectedError
from django.test import TestCase

from library.models import Pose, PoseKind
from library.tests.test_validate import POSE_DATA


class PoseKindApiTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.bob = User.objects.create_user("bob", "bob@example.com", "haslo")
        self.client.force_login(self.alice)

    def save(self, name="Sit fly", category="sit", **extra):
        return self.client.post(
            "/api/poses/",
            {"name": name, "category": category, "data": POSE_DATA, **extra},
            content_type="application/json",
        )

    def test_seeded_kinds_in_order_for_anyone(self):
        self.client.logout()
        res = self.client.get("/api/pose-kinds/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(
            [k["slug"] for k in res.json()], ["belly", "back", "head-up", "head-down", "door"]
        )
        self.assertEqual(
            res.json()[2], {"slug": "head-up", "name": "Head up", "orientation": "head-up", "order": 3}
        )

    def test_kinds_are_read_only(self):
        res = self.client.post(
            "/api/pose-kinds/",
            {"slug": "x", "name": "X", "orientation": "belly"},
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 405)

    def test_kind_mirrors_into_legacy_category(self):
        res = self.save(kind="head-up")
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertEqual(body["kind"], "head-up")
        # Stary front (także main sprzed A1) zna tylko starą listę — `head-up` byłby odrzucony.
        self.assertEqual(body["category"], "sit")
        self.assertEqual(body["data"]["category"], "sit")
        self.assertEqual(Pose.objects.get().orientation, "head-up")

    def test_kind_wins_over_client_category(self):
        body = self.save(category="belly", kind="door").json()
        self.assertEqual((body["kind"], body["category"]), ("door", "door"))

    def test_save_without_kind_keeps_kind(self):
        self.save(kind="back")
        body = self.save(category="back").json()  # stary front: bez `kind`
        self.assertEqual(body["kind"], "back")
        self.assertEqual(Pose.objects.count(), 1)

    def test_old_front_new_pose_has_no_kind(self):
        body = self.save(category="dynamic").json()
        self.assertIsNone(body["kind"])
        self.assertEqual(body["category"], "dynamic")

    def test_unknown_kind_is_400(self):
        # Kontrola negatywna: nieznany slug nie wchodzi, rekord nie powstaje.
        res = self.save(kind="skrzydlo")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Pose.objects.count(), 0)

    def test_admin_added_kind_flies_by_its_orientation(self):
        PoseKind.objects.create(slug="knee-fly", name="Knee fly", orientation="head-up", order=9)
        body = self.save(name="Knee Fly", category="belly", kind="knee-fly").json()
        self.assertEqual(body["category"], "sit")
        self.assertEqual(Pose.objects.get(slug=body["slug"]).orientation, "head-up")

    def test_kind_in_use_cannot_be_deleted(self):
        self.save(kind="back")
        with self.assertRaises(ProtectedError):
            PoseKind.objects.get(slug="back").delete()

    def test_copy_keeps_kind(self):
        slug = self.save(kind="head-down").json()["slug"]
        self.client.force_login(self.bob)
        res = self.client.post(f"/api/poses/{slug}/copy/")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["kind"], "head-down")
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `cd server && .venv/bin/python manage.py test library.tests.test_api_pose_kinds`
Expected: FAIL (`ImportError: cannot import name 'PoseKind'`).

- [ ] **Step 3: Model**

W `server/library/models.py`, pod `LEGACY_ORIENTATION` i po klasie `Discipline`:

```python
# Orientacje, które może mieć kategoria (pasek v2, D3). Bez `side`: lustro w starej `category`
# jej nie uniesie — wraca z Taskiem 12 razem z zapisem `data.orientation`.
KIND_ORIENTATIONS = ["belly", "back", "head-up", "head-down", "door"]
# Orientacja → wartość ze starej listy CATEGORIES (front sprzed A1 czyta tylko ją). Odwrotność
# LEGACY_ORIENTATION; lustro `legacyCategory` w src/data/poseKinds.js.
LEGACY_CATEGORY = {"head-up": "sit"}


def legacy_category(orientation):
    return LEGACY_CATEGORY.get(orientation, orientation)


class PoseKind(models.Model):
    """
    Kategoria Pozycji z panelu admina (pasek v2, KT1). `orientation` to fizyka: jedna z
    orientacji, które zna front (`ORIENTATIONS` w src/poses/schema.js).
    """

    slug = models.SlugField(max_length=40, unique=True)
    name = models.CharField(max_length=40)
    orientation = models.CharField(max_length=20, choices=[(o, o) for o in KIND_ORIENTATIONS])
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order", "slug"]
        verbose_name = "kategoria pozycji"
        verbose_name_plural = "kategorie pozycji"

    def __str__(self):
        return self.name
```

W klasie `Pose` dołóż pole i zmień `derived` oraz `clean()`:

```python
    # Kategoria z panelu (KT4). Poza `data`: stary kod po rollbacku tej kolumny nie zna
    # (INSERT bez niej daje NULL), a `data.category` zostaje na starej liście (KT5).
    kind = models.ForeignKey(
        PoseKind,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="poses",
        verbose_name="kategoria",
        help_text="Ustawia też starą `category` i orientację (fizyka). Pusta = Pozycja sprzed v2.",
    )
    derived = ("orientation", "category", "data")

    def clean(self):
        # `kind` wygrywa (KT5): stara `category` to już tylko lustro orientacji dla starego kodu.
        if self.kind_id is not None:
            self.category = legacy_category(self.kind.orientation)
        self.data = {**self.data, "id": self.slug, "name": self.name, "category": self.category}
        raw = self.data.get("orientation") or self.category
        self.orientation = LEGACY_ORIENTATION.get(raw, raw)
        validate_pose(self.data)
```

- [ ] **Step 4: Migracja z seedem**

Run: `cd server && .venv/bin/python manage.py makemigrations library --name posekind`

Otwórz wygenerowany `server/library/migrations/0007_posekind.py` i dopisz seed. `KINDS` dokładnie w
tym formacie, bo test frontu z Tasku 2 czyta te krotki z pliku:

```python
KINDS = [
    ("belly", "Belly", "belly", 1),
    ("back", "Back", "back", 2),
    ("head-up", "Head up", "head-up", 3),
    ("head-down", "Head down", "head-down", 4),
    ("door", "Door", "door", 5),
]


def seed(apps, schema_editor):
    """Pięć kategorii = pięć orientacji. `Pose.kind` zostaje NULL: nic nie przepisujemy (rollback)."""
    PoseKind = apps.get_model("library", "PoseKind")
    for slug, name, orientation, order in KINDS:
        PoseKind.objects.update_or_create(
            slug=slug, defaults={"name": name, "orientation": orientation, "order": order}
        )
```

Na końcu listy `operations` dołóż `migrations.RunPython(seed, migrations.RunPython.noop)`.
Wygenerowanych operacji `CreateModel` i `AddField` nie poprawiaj ręcznie.

- [ ] **Step 5: Serializer, widok, URL, admin**

`serializers.py`: import `PoseKind` i:

```python
class PoseKindSerializer(serializers.ModelSerializer):
    class Meta:
        model = PoseKind
        fields = ["slug", "name", "orientation", "order"]
```

W `PoseSerializer`:
- dodaj pole `kind = serializers.SlugRelatedField(slug_field="slug",
  queryset=PoseKind.objects.all(), required=False, allow_null=True)`;
- dodaj `"kind"` do `Meta.fields` po `"category"`;
- w `validate()`, tuż po odczycie `category`:

```python
        kind = attrs.get("kind", getattr(self.instance, "kind", None))
        if kind is not None:
            # Walidujemy to, co zapisze `Pose.clean()` (KT5), nie to, co przysłał klient.
            category = legacy_category(kind.orientation)
```

(import `legacy_category` z `.models`). Reszta `validate()` i `create()` bez zmian. Brak `kind` w
`attrs` znaczy, że `update_or_create(defaults=…)` nie rusza kolumny (KT4).

`views.py`:
- `PoseViewSet`: `copy_fields = ("name", "category", "kind")` i `prefetch = ("kind",)`.
  Serializer czyta `kind.slug`, a bez prefetch to jedno zapytanie na Pozycję.
- nowy widok:

```python
class PoseKindViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = PoseKind.objects.all()
    serializer_class = PoseKindSerializer
    lookup_field = "slug"
```

`server/config/urls.py`: import `PoseKindViewSet` i
`router.register("pose-kinds", PoseKindViewSet, basename="pose-kind")`.

`admin.py`:

```python
@admin.register(PoseKind)
class PoseKindAdmin(admin.ModelAdmin):
    list_display = ("slug", "name", "orientation", "order")
    prepopulated_fields = {"slug": ("name",)}
```

W `PoseAdmin`:
- `list_display = ("slug", "name", "kind", "category", "orientation", "author", "published", "updated")`;
- `list_select_related = ("author", "kind")`;
- `list_filter = ("kind", "orientation", "published", "author")`.

`kind = NULL` w filtrze to Pozycje do przeglądu (KT11).

- [ ] **Step 6: Uruchom — ma przejść**

Run: `cd server && .venv/bin/python manage.py test library && .venv/bin/python manage.py makemigrations --check --dry-run && cd .. && npm run lint:server`
Expected:
- wszystkie testy PASS (istniejące plus 10 nowych);
- „No changes detected”;
- ruff czysty.

- [ ] **Step 7: Commit**

```bash
git add server/library/models.py server/library/migrations/0007_posekind.py server/library/serializers.py server/library/views.py server/config/urls.py server/library/admin.py server/library/tests/test_api_pose_kinds.py
git commit -m "Serwer: kategorie Pozycji z admina (PoseKind, Pose.kind, /api/pose-kinds/) — v2 KT1–KT5

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: Dane frontu — `poseKinds.js`, `repo`, `useLibrary`, stan panelu

**Model:** sonnet

Spełnia KT6, KT8, KT9 i część J2/J6 (czyste funkcje). UI się jeszcze nie zmienia: `PANEL_TABS`
zostaje czterowartościowe do Tasku 3, a `App.jsx` jeszcze nie wysyła `kind`.

**Files:**
- Create: `src/data/poseKinds.js`
- Test: `src/data/poseKinds.test.mjs`
- Modify: `src/data/repo.js`, test `src/data/repo.test.mjs`
- Modify: `src/ui/useLibrary.js`
- Modify: `src/ui/usePanelState.js`
- Test: `src/ui/usePanelState.test.mjs`

**Interfaces:**
- Consumes: `orientationOf` z `src/poses/schema.js`; `buildGraph` z `src/data/relations.js`
  (`graph.down.tracks`: id Toru → Set `poseId`); `/api/pose-kinds/` i `kind` z Tasku 1.
- Produces:
  - `poseKinds.js`:
    - `FALLBACK_KINDS`, `OTHER = 'inne'`;
    - `legacyCategory(orientation)`;
    - `kindOf(pose, kinds) → slug`;
    - `defaultKind(pose, kinds) → kind`;
    - `kindLabel(kind) → string`;
    - `groupByKind(poses, kinds) → [{ slug, name, rows }]`;
    - `tracksOfKind(graph, poses, kinds, slug) → Set<trackId>`.
  - `repo.js`:
    - `listPoseKinds()`;
    - `savePose({ name, category, kind?, pose })`, które wysyła `kind` tylko, gdy jest;
    - rekordy Pozycji z polem `kind` (`null`, gdy serwer go nie zna).
  - `useLibrary()`: `poseKinds` (z API albo `FALLBACK_KINDS`); `savePose({ name, category, kind,
    pose })`.
  - `usePanelState.js`:
    - `LIBRARY_VIEWS`;
    - `tabOf(level)`;
    - `normalizePanel(saved)`;
    - `hotPart(barTab, focused)`;
    - `saveTarget(level, barTab, focused)`;
    - hook oddaje dodatkowo `lib`.

- [ ] **Step 1: Test `poseKinds` (ma paść)**

`src/data/poseKinds.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGraph } from './relations.js';
import {
  FALLBACK_KINDS,
  OTHER,
  legacyCategory,
  kindOf,
  defaultKind,
  kindLabel,
  groupByKind,
  tracksOfKind,
} from './poseKinds.js';

const EAGLE = { slug: 'eagle', name: 'Eagle', orientation: 'head-up', order: 9 };
const KINDS = [...FALLBACK_KINDS, EAGLE];

test('FALLBACK_KINDS to dokładnie seed migracji 0007 (KT9)', () => {
  const migration = readFileSync(new URL('../../server/library/migrations/0007_posekind.py', import.meta.url), 'utf8');
  for (const k of FALLBACK_KINDS) {
    assert.ok(migration.includes(`("${k.slug}", "${k.name}", "${k.orientation}", ${k.order})`), k.slug);
  }
  assert.equal(FALLBACK_KINDS.length, 5);
});

test('legacyCategory: orientacja na starej liście CATEGORIES (lustro serwera)', () => {
  assert.equal(legacyCategory('head-up'), 'sit');
  for (const o of ['belly', 'back', 'head-down', 'door']) assert.equal(legacyCategory(o), o);
});

test('kindOf: kategoria z bazy, potem orientacja, potem Inne (KT6)', () => {
  assert.equal(kindOf({ kind: 'eagle', category: 'sit' }, KINDS), 'eagle');
  assert.equal(kindOf({ kind: null, category: 'sit' }, KINDS), 'head-up'); // Pozycja sprzed v2
  assert.equal(kindOf({ category: 'dynamic' }, KINDS), 'belly');
  assert.equal(kindOf({ category: 'head-down' }, KINDS), 'head-down'); // szkic z katalogu
  // Lista z API padła: kategoria z admina spada do swojej orientacji, nie do „Inne”.
  assert.equal(kindOf({ kind: 'eagle', category: 'sit' }, FALLBACK_KINDS), 'head-up');
  assert.equal(kindOf({ category: 'side' }, KINDS), OTHER);
});

test('defaultKind: znana kategoria, a spoza słownika pierwsza z tą samą orientacją (KT7)', () => {
  assert.equal(defaultKind({ kind: 'eagle', category: 'sit' }, KINDS), EAGLE);
  const renamed = [{ slug: 'hu', name: 'HU', orientation: 'head-up', order: 1 }, ...FALLBACK_KINDS.filter((k) => k.slug !== 'head-up')];
  assert.equal(defaultKind({ category: 'sit' }, renamed).slug, 'hu');
  assert.equal(defaultKind({ category: 'side' }, KINDS), KINDS[0]);
});

test('kindLabel: dopisek orientacji tylko przy innej nazwie', () => {
  assert.equal(kindLabel(FALLBACK_KINDS[2]), 'Head up');
  assert.equal(kindLabel(EAGLE), 'Eagle (head up)');
});

test('groupByKind: kolejność słownika, puste pominięte, Inne na końcu (W9)', () => {
  const poses = [
    { id: 'x', category: 'side' },
    { id: 'b', category: 'back' },
    { id: 'a', category: 'belly' },
    { id: 'e', kind: 'eagle', category: 'sit' },
  ];
  assert.deepEqual(
    groupByKind(poses, KINDS).map((g) => [g.slug, g.name, g.rows.map((p) => p.id)]),
    [['belly', 'Belly', ['a']], ['back', 'Back', ['b']], ['eagle', 'Eagle', ['e']], [OTHER, 'Inne', ['x']]]
  );
});

test('tracksOfKind: Tory z Pozycją tej kategorii na którymś waypoincie (F2)', () => {
  const poses = [
    { id: 'belly-neutral', category: 'belly' },
    { id: 'back-neutral', category: 'back' },
  ];
  const graph = buildGraph({
    tracks: [
      { id: 't1', waypoints: [{ poseId: 'belly-neutral' }] },
      { id: 't2', waypoints: [{ poseId: 'belly-neutral' }, { poseId: 'back-neutral' }] },
      { id: 't3', waypoints: [{}] },
    ],
  });
  assert.deepEqual([...tracksOfKind(graph, poses, KINDS, 'back')], ['t2']);
  assert.deepEqual([...tracksOfKind(graph, poses, KINDS, 'belly')].sort(), ['t1', 't2']);
  // Kontrola negatywna: kategoria bez Pozycji nie łapie żadnego Toru.
  assert.equal(tracksOfKind(graph, poses, KINDS, 'door').size, 0);
});
```

Run: `node --test src/data/poseKinds.test.mjs`
Expected: FAIL (brak modułu). Test migracji przejdzie dopiero wtedy, gdy Task 1 jest w repo.

- [ ] **Step 2: `src/data/poseKinds.js`**

```js
import { orientationOf } from '../poses/schema.js';

/**
 * Kategorie Pozycji (pasek v2, KT6–KT9): słownik z panelu admina (`/api/pose-kinds/`).
 * Każda kategoria ma orientację ciała do strugi i tę czyta fizyka — przez starą `category`,
 * którą serwer ustawia z kategorii (lustro na starej liście, KT5). Front nie rusza więc
 * `orientationOf`, JSON Schema ani walidatora `definePose`.
 */

/** To samo co seed migracji 0007 — gdy lista z API się nie wczyta (KT9). */
export const FALLBACK_KINDS = [
  { slug: 'belly', name: 'Belly', orientation: 'belly', order: 1 },
  { slug: 'back', name: 'Back', orientation: 'back', order: 2 },
  { slug: 'head-up', name: 'Head up', orientation: 'head-up', order: 3 },
  { slug: 'head-down', name: 'Head down', orientation: 'head-down', order: 4 },
  { slug: 'door', name: 'Door', orientation: 'door', order: 5 },
];

/** Grupa na Pozycje, których kategorii nie ma w słowniku. */
export const OTHER = 'inne';

// Orientacja → wartość ze starej listy CATEGORIES; front sprzed A1 czyta tylko ją.
// Lustro `LEGACY_CATEGORY` w server/library/models.py.
const LEGACY = { 'head-up': 'sit' };
export const legacyCategory = (orientation) => LEGACY[orientation] ?? orientation;

/** Slug kategorii, pod którą Pozycja stoi w bibliotece (KT6). */
export function kindOf(pose, kinds) {
  const known = (slug) => kinds.some((k) => k.slug === slug);
  if (pose.kind && known(pose.kind)) return pose.kind;
  const orientation = orientationOf(pose);
  return known(orientation) ? orientation : OTHER;
}

/** Kategoria wybrana w karcie (KT7): znana, a inaczej pierwsza z tą samą orientacją. */
export function defaultKind(pose, kinds) {
  const slug = kindOf(pose, kinds);
  return (
    kinds.find((k) => k.slug === slug) ??
    kinds.find((k) => k.orientation === orientationOf(pose)) ??
    kinds[0]
  );
}

/** „Eagle (head up)” — gdy nazwa nie mówi, jak kategoria leci. */
export const kindLabel = (kind) =>
  kind.slug === kind.orientation ? kind.name : `${kind.name} (${kind.orientation.replace('-', ' ')})`;

/** Grupy biblioteki w kolejności słownika, puste pominięte, „Inne” na końcu (W9). */
export function groupByKind(poses, kinds) {
  return [...kinds.map((k) => ({ slug: k.slug, name: k.name })), { slug: OTHER, name: 'Inne' }]
    .map((g) => ({ ...g, rows: poses.filter((p) => kindOf(p, kinds) === g.slug) }))
    .filter((g) => g.rows.length > 0);
}

/** Tory z Pozycją tej kategorii na którymś waypoincie — jawne `poseId`, jak R1 (F2). */
export function tracksOfKind(graph, poses, kinds, slug) {
  const ids = new Set(poses.filter((p) => kindOf(p, kinds) === slug).map((p) => p.id));
  return new Set(
    [...graph.down.tracks].filter(([, used]) => [...used].some((id) => ids.has(id))).map(([id]) => id)
  );
}
```

Run: `node --test src/data/poseKinds.test.mjs`
Expected: 7 testów PASS.

- [ ] **Step 3: `repo.js` — `kind` w rekordach i zapisie, lista kategorii**

W `src/data/repo.js`:
- pod `withDisciplines` dodaj
  `const poseMeta = (record) => ({ ...own(record), kind: record.kind ?? null });`;
- w `listPoses` i `updatePosesAfterSave` zamień `...own(r)` / `...own(record)` na
  `...poseMeta(r)` / `...poseMeta(record)`;
- `savePose` przepisz tak, żeby `kind` szedł tylko wtedy, gdy jest. Jawne `null` wyczyściłoby
  kategorię rekordu na serwerze:

```js
export async function savePose({ name, category, kind = null, pose }) {
  const data = poseToJSON({ ...pose, id: 'nowa', name, category });
  // `kind` tylko, gdy jest: jawne `null` wyczyściłoby kategorię rekordu (KT4, KT8).
  const payload = kind ? { name, category, kind, data } : { name, category, data };
  let record;
  try {
    record = await req('/poses/', { method: 'POST', body: JSON.stringify(payload) });
  } catch (err) {
    if (isRetryable(err)) write(PENDING, payload);
    throw err;
  }
  write(PENDING, null);
  return updatePosesAfterSave(record);
}
```

- obok `listDisciplines` dodaj:

```js
export async function listPoseKinds() {
  return req('/pose-kinds/');
}
```

Dopisz na końcu `src/data/repo.test.mjs`:

```js
test('listPoses niesie kategorię z rekordu, stary serwer daje null (KT6)', async () => {
  stub(async () =>
    ok([
      { slug: 'sit-fly', kind: 'head-up', mine: true, data: POSE_DATA },
      { slug: 'stara', data: { ...POSE_DATA, id: 'stara' } },
    ])
  );
  const { listPoses } = await import('./repo.js?kind1');
  const poses = await listPoses();
  assert.equal(poses.find((p) => p.id === 'sit-fly').kind, 'head-up');
  assert.equal(poses.find((p) => p.id === 'stara').kind, null);
});

test('savePose wysyła kind tylko, gdy jest (KT8)', async () => {
  calls.length = 0;
  stub(async (url, options) =>
    options.method === 'POST'
      ? { ok: true, status: 201, json: async () => ({ slug: 'sit-fly', kind: 'head-up', data: POSE_DATA }) }
      : ok([])
  );
  const { savePose } = await import('./repo.js?kind2');
  const { poses } = await savePose({ name: 'Sit fly', category: 'sit', kind: 'head-up', pose: POSE_DATA });
  assert.equal(poses.find((p) => p.id === 'sit-fly').kind, 'head-up');
  await savePose({ name: 'Sit fly', category: 'sit', pose: POSE_DATA });
  const [a, b] = calls.filter((c) => c.options.method === 'POST').map((c) => JSON.parse(c.options.body));
  assert.equal(a.kind, 'head-up');
  // Kontrola negatywna: bez kategorii pole nie idzie — serwer zostawia `kind` rekordu.
  assert.equal('kind' in b, false);
});

test('listPoseKinds czyta /pose-kinds/', async () => {
  calls.length = 0;
  stub(async () => ok([{ slug: 'belly', name: 'Belly', orientation: 'belly', order: 1 }]));
  const { listPoseKinds } = await import('./repo.js?kind3');
  assert.equal((await listPoseKinds())[0].slug, 'belly');
  assert.ok(calls[0].url.endsWith('/api/pose-kinds/'));
});
```

- [ ] **Step 4: `useLibrary` — `poseKinds` i `kind` w zapisie**

W `src/ui/useLibrary.js`:
- zaimportuj `listPoseKinds` z `repo.js` i `FALLBACK_KINDS` z `../data/poseKinds.js`;
- dodaj `const [poseKinds, setPoseKinds] = useState([]);` obok `disciplines`;
- w efekcie z `listDisciplines` dopisz:

```js
    listPoseKinds()
      .then(setPoseKinds)
      .catch((err) => console.error('Nie udało się wczytać kategorii Pozycji:', err));
```

- `savePose` przyjmuje i przekazuje `kind`: `async ({ name, category, kind, pose }) =>` oraz
  `storePose({ name, category, kind, pose })`;
- w zwracanym obiekcie `poseKinds: poseKinds.length ? poseKinds : FALLBACK_KINDS`, z komentarzem
  „KT9: lista zapasowa, gdy API padnie; slugi jak seed, więc zapis dalej działa”.

- [ ] **Step 5: Test stanu panelu (ma paść)**

`src/ui/usePanelState.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePanel, tabOf, hotPart, saveTarget } from './usePanelState.js';

test('zapis z v1 wczytuje się bez zmian (J2)', () => {
  assert.deepEqual(normalizePanel({ tab: 'poses', collapsed: true }), { tab: 'poses', lib: 'poses', collapsed: true });
  assert.deepEqual(normalizePanel({ tab: 'tracks', collapsed: false }), { tab: 'tracks', lib: 'tracks', collapsed: false });
  assert.deepEqual(normalizePanel({ tab: 'figures' }), { tab: 'figures', lib: 'poses', collapsed: false });
});

test('lib z zapisu v2 przeżywa inną zakładkę, a we wspólnej widok to poziom', () => {
  assert.deepEqual(normalizePanel({ tab: 'sequences', lib: 'tracks' }), { tab: 'sequences', lib: 'tracks', collapsed: false });
  assert.deepEqual(normalizePanel({ tab: 'poses', lib: 'tracks' }), { tab: 'poses', lib: 'poses', collapsed: false });
});

test('pusty, zepsuty albo obcy zapis daje domyślne', () => {
  for (const saved of [null, undefined, 'x', 7, { tab: 'garbage', lib: 7, collapsed: 'tak' }]) {
    assert.deepEqual(normalizePanel(saved), { tab: 'poses', lib: 'poses', collapsed: false });
  }
});

test('tabOf: Pozycje i Tory dzielą jedną zakładkę (J1)', () => {
  assert.equal(tabOf('poses'), 'tracks');
  assert.equal(tabOf('tracks'), 'tracks');
  assert.equal(tabOf('figures'), 'figures');
  assert.equal(tabOf('sequences'), 'sequences');
});

test('Ctrl+S: fokus w części karty wygrywa, bez fokusu decyduje dolny pasek (J6)', () => {
  assert.equal(hotPart('cialo', null), 'pose');
  assert.equal(hotPart('waypoint', null), 'track');
  assert.equal(hotPart('cialo', 'track'), 'track');
  assert.equal(saveTarget('poses', 'waypoint'), '#card-track [data-save]');
  assert.equal(saveTarget('tracks', 'cialo'), '#card-pose [data-save]');
  assert.equal(saveTarget('poses', 'szyk', 'pose'), '#card-pose [data-save]');
  // Kontrola negatywna: poza wspólną zakładką pasek i fokus nie mają znaczenia (Z4 v1).
  assert.equal(saveTarget('figures', 'cialo', 'pose'), '#panel-figures [data-save]');
  assert.equal(saveTarget('sequences', 'tor'), '#panel-sequences [data-save]');
});
```

Run: `node --test src/ui/usePanelState.test.mjs`
Expected: FAIL (brak eksportów).

- [ ] **Step 6: `usePanelState.js`**

`PANEL_TABS` zostaje w tym tasku bez zmian, bo zmienia go Task 3. Dopisz:

```js
const LEVELS = ['poses', 'tracks', 'figures', 'sequences'];
const INSIDE = ['poses', 'tracks'];

/** Widoki biblioteki we wspólnej zakładce „Pozycje i Tory” (pasek v2, J4). */
export const LIBRARY_VIEWS = [
  ['poses', 'Pozycje'],
  ['tracks', 'Tory'],
];

/** Zakładka, na której leży poziom: Pozycje i Tory dzielą jedną (J1). */
export const tabOf = (level) => (level === 'poses' ? 'tracks' : level);

/**
 * Stan z `localStorage` → poprawny stan v2 (J2). Zapis z v1 (`{ tab, collapsed }`) ma ten sam
 * kształt, więc wczytuje się bez zmian; `lib` pamięta widok biblioteki, gdy otwarta jest inna
 * zakładka. Śmieci dają domyślne: Pozycje, rozwinięty panel.
 */
export function normalizePanel(saved) {
  const tab = LEVELS.includes(saved?.tab) ? saved.tab : 'poses';
  const lib = INSIDE.includes(tab) ? tab : INSIDE.includes(saved?.lib) ? saved.lib : 'poses';
  return { tab, lib, collapsed: saved?.collapsed === true };
}

/** Część karty, którą zapisze Ctrl+S (J6): fokus wygrywa, bez niego decyduje dolny pasek. */
export const hotPart = (barTab, focused = null) => focused ?? (barTab === 'cialo' ? 'pose' : 'track');

/** Selektor przycisku, który klika Ctrl+S (J6; poza wspólną zakładką jak Z4 v1). */
export function saveTarget(level, barTab, focused = null) {
  const tab = tabOf(level);
  return tab === 'tracks' ? `#card-${hotPart(barTab, focused)} [data-save]` : `#panel-${tab} [data-save]`;
}
```

W hooku:
- stan startowy `useState(() => normalizePanel(read(KEY, null)))`;
- `setTab`:
  `setState((s) => (s.tab === tab ? s : { ...s, tab, lib: INSIDE.includes(tab) ? tab : s.lib }))`;
- w zwracanym obiekcie dodaj `lib: state.lib`.

Zaktualizuj komentarz nad hookiem: „`tab` to poziom (cztery wartości), `lib` to widok biblioteki
wspólnej zakładki”.

- [ ] **Step 7: Uruchom — ma przejść**

Run: `npm run test:front && npm run lint && npm run build`
Expected: wszystkie testy PASS, lint bez błędów, build OK. UI bez zmian.

- [ ] **Step 8: Commit**

```bash
git add src/data/poseKinds.js src/data/poseKinds.test.mjs src/data/repo.js src/data/repo.test.mjs src/ui/useLibrary.js src/ui/usePanelState.js src/ui/usePanelState.test.mjs
git commit -m "Front: kategorie Pozycji w danych i stan panelu v2 (kindOf, FALLBACK_KINDS, saveTarget) — KT6–KT9, J2

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Wspólna zakładka „Pozycje i Tory”

**Model:** opus

Spełnia J1–J10. Karty dostają nowy układ, ale zapis w środku jest jeszcze z v1, bo wymienia go
Task 4. Wiersze bibliotek też są jeszcze z v1 (Task 5).

**Files:**
- Modify: `src/ui/usePanelState.js` (`PANEL_TABS`)
- Modify: `src/ui/ControlPanel.jsx`
- Create: `src/ui/Kbd.jsx`
- Modify: `src/ui/SavePose.jsx`, `src/ui/SavedTracks.jsx` (wyjąć `TrackCard` jako część karty)
- Modify: `src/App.jsx` (propsy `lib`, `barTab`, `where` z liczbą waypointów)
- Modify: `src/styles/tokens.css`
- Modify: `e2e/helpers.js`, `e2e/studio.spec.js`

**Interfaces:**
- Consumes: `tabOf`, `hotPart`, `saveTarget`, `LIBRARY_VIEWS` i `lib` z Tasku 2; `LEVELS` z
  `relations.js`; zakładka dolnego paska `tab` w `App.jsx` (`cialo`, `tor`, `waypoint`, `szyk`).
- Produces:
  - `PANEL_TABS = [['tracks', 'Pozycje i Tory'], ['figures', 'Figury'], ['sequences', 'Sekwencje']]`;
  - `ControlPanel` przyjmuje nowe propsy `lib` i `barTab`;
  - `TrackCard` jest eksportem `SavedTracks.jsx` i renderuje `section.card__part#card-track`;
  - `SavePose` renderuje `section.card__part#card-pose`;
  - obie części przyjmują `hotkey`;
  - `<Kbd />`.

- [ ] **Step 1: Pomocnik i e2e (mają paść)**

`e2e/helpers.js`, całe `panelTab`:

```js
/**
 * Zakładka panelu bocznego (v2: „Pozycje i Tory”, Figury, Sekwencje). „Pozycje” i „Tory” to
 * widoki biblioteki we wspólnej zakładce: klikamy ją, a potem przełącznik biblioteki (J4).
 * Zasięg `#panel` odcina zakładki dolnego paska („Tor”, „Pozycja ciała”).
 */
export async function panelTab(page, name) {
  const panel = page.locator('#panel');
  if (name === 'Pozycje' || name === 'Tory') {
    await panel.locator('#panel-tab-tracks').click();
    await panel.locator(name === 'Pozycje' ? '#lib-tab-poses' : '#lib-tab-tracks').click();
    return;
  }
  await panel.getByRole('tab', { name: new RegExp(`^${name}`) }).click();
}
```

W `e2e/studio.spec.js` przestaw selektory (linie ze stanu `e67e878`):

| linia | było | jest |
|---|---|---|
| 53, 64 | `#panel-poses .pill` | `#card-pose .pill` |
| 54, 65 | `#panel-tab-poses .panel__dot` | `#lib-tab-poses .panel__dot` |
| 263 | `.panel__rail` … `{ name: /^Tory/ }` | `{ name: /^Pozycje i Tory/ }` |
| 278, 347 | `#panel-tracks .row` | `#lib-tracks .row` |
| 283 | `#panel-tracks [data-save]` | `#card-track [data-save]` |
| 292 | `#panel-tracks .pill` | `#card-track .pill` |
| 375, 388 | `#panel-tracks input[aria-label="Nazwa toru"]` | `#card-track input[aria-label="Nazwa toru"]` |
| 385 | `#panel-tracks .card__name` | `#card-track .card__name` |
| 392 | `#panel-poses .card__name` | `#card-pose .card__name` |

Linia 328 (`panel.getByRole('tab', { name: /^Tory/ })`) zostaje. Łapie przełącznik biblioteki
„Tory n”, a zakładka „Pozycje i Tory” nie zaczyna się od „Tory”.

Nowy test w `test.describe('studio')`, po teście Ctrl+S z v1. Do importów dodaj `api` i `drop`,
jeśli ich brak:

```js
  test('Ctrl+S we wspólnej zakładce: fokus w części wygrywa, bez fokusu decyduje dolny pasek (J6, J7)', async ({ page }) => {
    const name = `E2E ctrl-s poza ${Date.now()}`;
    const bar = page.locator('.trackbar');
    try {
      await bar.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await expect(page.locator('#card-pose .kbd')).toBeVisible();
      await bar.getByRole('tab', { name: 'Tor', exact: true }).click();
      await expect(page.locator('#card-track .kbd')).toBeVisible();
      await expect(page.locator('#card-pose .kbd')).toHaveCount(0);
      // Kontrola negatywna: Tor bez nazwy ma wyłączony zapis — Ctrl+S nic nie tworzy.
      await expect(page.locator('#card-track [data-save]')).toBeDisabled();
      await page.keyboard.press('Control+s');
      // Fokus w polu Pozycji wygrywa z paskiem, który dalej stoi na „Tor”.
      await page.fill('input[placeholder="np. Sit fly, Back fly, Forward"]', name);
      await expect(page.locator('#card-pose .kbd')).toBeVisible();
      await page.keyboard.press('Control+s');
      await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
    } finally {
      const poses = await api(page, 'GET', '/poses/');
      for (const p of poses.filter((r) => r.name === name)) await drop(page, 'poses', p.slug);
    }
  });
```

Run: `npx playwright test e2e/studio.spec.js`
Expected: FAIL (brak `#panel-tab-tracks` i `#card-pose`).

- [ ] **Step 2: `PANEL_TABS` i `Kbd`**

`src/ui/usePanelState.js`:

```js
/**
 * Zakładki panelu (pasek v2, J1): trzy. Poziomów danych dalej jest cztery (`relations.js`
 * LEVELS) — Pozycje i Tory dzielą zakładkę `tracks` z przełącznikiem biblioteki (J4).
 */
export const PANEL_TABS = [
  ['tracks', 'Pozycje i Tory'],
  ['figures', 'Figury'],
  ['sequences', 'Sekwencje'],
];
```

`src/ui/Kbd.jsx`:

```jsx
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** Znaczek skrótu przy celu Ctrl+S (pasek v2, J7). Tylko wizualny — czytnik dostaje `aria-keyshortcuts`. */
export const Kbd = () => (
  <kbd className="kbd" aria-hidden="true">
    {MAC ? '⌘S' : 'Ctrl+S'}
  </kbd>
);

/** Atrybuty celu Ctrl+S na przycisku zapisu. */
export const hotkeyProps = (on) => (on ? { 'aria-keyshortcuts': 'Control+S Meta+S' } : {});
```

- [ ] **Step 3: Części karty**

`SavePose.jsx`:
- korzeń to `<section className="card__part" id="card-pose" aria-label="Pozycja w edytorze">`;
- zamiast `<p className="panel__label">W edytorze…</p>` i `card__title` jest jeden rząd:

```jsx
      <div className="card__title">
        <span className="card__lvl">Pozycja</span>
        <p className="card__name" title={pose.name ?? pose.id}>{pose.name ?? pose.id}</p>
        <span className={`pill ${changed ? 'pill--dirty' : ''}`}>{changed ? changesLabel(changed) : 'bez zmian'}</span>
      </div>
```

- prop `where` znika, bo nagłówek karty ma teraz `ControlPanel`;
- dochodzi prop `hotkey = false`;
- przycisk `data-save` ma `className={`btn btn--sm ${mode === 'overwrite' ? 'btn--warn' : hotkey ? 'btn--primary' : ''}`}`
  i `{...hotkeyProps(hotkey)}`, a za nim w tym samym `.panel__row` stoi `{hotkey && <Kbd />}`.

Reszta zostaje, bo zmienia ją Task 4.

`SavedTracks.jsx`:
- `TrackCard` jest eksportowany (`export function TrackCard`);
- jego korzeń to `<section className="card__part" id="card-track" aria-label="Tor w edytorze">`;
- nagłówek w tym samym kształcie: `card__lvl` „Tor”, `card__name` i pill;
- tekst pilla dla `dirty` to „zmiany” z `title="Zmiany niezapisane"` (bez zmian: „bez zmian”,
  nowy: „niezapisany”);
- `hotkey` jak w `SavePose`.

`SavedTracks` nie renderuje już karty, tylko bibliotekę, bo kartę składa `ControlPanel`. `newTrackIn`
jest zawsze obiektem `{ id, name }` (J9), więc przycisk „+ Nowy Tor z „X”” renderuje się bez
warunku.

- [ ] **Step 4: `ControlPanel.jsx`**

Zmiany (reszta pliku zostaje):
- Importy: `LEVELS` z `relations.js`; `tabOf`, `hotPart`, `saveTarget`, `LIBRARY_VIEWS` z
  `usePanelState.js`; `TrackCard` z `SavedTracks.jsx`.
- Propsy: `lib`, `barTab`. `tab` to dalej poziom, a `const top = tabOf(tab);`.
- `rel` i `counts` liczymy po `LEVELS`, nie po `PANEL_TABS`:
  `Object.fromEntries(LEVELS.map((id) => [id, relFor(id)]))`.
- Fokus części karty (J6) to zwykły stan, bez efektu:

```jsx
  // Która część wspólnej karty ma fokus (J6): wygrywa z dolnym paskiem przy Ctrl+S i przy znaczku.
  const [focused, setFocused] = useState(null);
  const hot = hotPart(barTab, focused);
  const trackFocus = (e) =>
    setFocused(e.target.closest('#card-pose') ? 'pose' : e.target.closest('#card-track') ? 'track' : null);
  const dropFocus = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setFocused(null);
  };
```

- Ctrl+S: w efekcie `document.querySelector(saveTarget(tab, barTab, focused))?.click();`, a
  zależności `[tab, barTab, focused]`. Strażnicy `preventDefault` i `e.repeat` bez zmian.
- `panelFor(id)`: `hidden: top !== id`.
- Zakładki (J1, J8) renderuj z `PANEL_TABS`:

```jsx
          {PANEL_TABS.map(([id, label]) => {
            const levels = id === 'tracks' ? ['poses', 'tracks'] : [id];
            const filtered = levels.some((l) => rel[l].visible);
            const isDirty = levels.some((l) => dirty[l]);
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`panel-tab-${id}`}
                aria-selected={top === id}
                aria-controls={`panel-${id}`}
                className={`panel__tab ${top === id ? 'panel__tab--on' : ''} ${filtered ? 'panel__tab--filtered' : ''}`}
                onClick={() => onTabChange(id === 'tracks' ? lib : id)}
              >
                <span>{label}</span>
                <span
                  className="panel__tabcount"
                  aria-label={id === 'tracks' ? `${counts.poses} Pozycji, ${counts.tracks} Torów` : undefined}
                >
                  {levels.map((l) => counts[l]).join(' · ')}
                  {isDirty && <Dot />}
                </span>
              </button>
            );
          })}
```

- Pasek zwinięty (J8): te same trzy wpisy, klik `onTabChange(id === 'tracks' ? lib : id)` i
  `onCollapsedChange(false)`, kropka przy `levels.some((l) => dirty[l])`.
- Wspólny panel zastępuje dwa dawne `<section {...panelFor('poses')}>` i
  `<section {...panelFor('tracks')}>`:

```jsx
          <section {...panelFor('tracks')}>
            <section className="panel__section card" aria-label="W edytorze" onFocus={trackFocus} onBlur={dropFocus}>
              <p className="panel__label">W edytorze{where ? ` · ${where}` : ''}</p>
              {/* Klucz BEZ `pose.custom` — patrz historia pliku (flake „zapisana pozycja…", handoff 2026-09-22). */}
              <SavePose
                key={[pose.id, pose.name, pose.category].join('|')}
                pose={pose}
                poses={poses}
                onSave={onPoseSave}
                changed={changed}
                tracksCount={usedBy(graph, 'poses', pose.id)}
                onShowTracks={() => go('poses', pose.id, 'tracks')}
                hotkey={hot === 'pose'}
              />
              <TrackCard
                key={`${flyerLabel ?? ''}|${loadedTrackId ?? ''}`}
                tracks={tracks}
                loadedTrackId={loadedTrackId}
                onSave={onTrackSave}
                newOnly={newOnly}
                status={status}
                onToFigure={onToFigure}
                hotkey={hot === 'track'}
              />
            </section>

            <div className="libswitch" role="tablist" aria-label="Biblioteka">
              {LIBRARY_VIEWS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`lib-tab-${id}`}
                  aria-controls={`lib-${id}`}
                  aria-selected={tab === id}
                  className={`libswitch__tab ${tab === id ? 'libswitch__tab--on' : ''}`}
                  onClick={() => onTabChange(id)}
                >
                  {label}
                  <span className="libswitch__n">{counts[id]}</span>
                  {dirty[id] && <Dot />}
                </button>
              ))}
            </div>

            <section role="tabpanel" id="lib-poses" aria-labelledby="lib-tab-poses" className="panel__tabpanel" hidden={tab !== 'poses'}>
              <PoseLibrary poses={poses} poseId={poseId} onPick={onPoseChange} onDelete={onPoseDelete} rel={rel.poses} />
            </section>
            <section role="tabpanel" id="lib-tracks" aria-labelledby="lib-tab-tracks" className="panel__tabpanel" hidden={tab !== 'tracks'}>
              <SavedTracks
                tracks={tracks}
                loadedTrackId={loadedTrackId}
                onLoad={onTrackLoad}
                onDelete={onTrackDelete}
                trackIds={trackIds}
                newTrackIn={filter?.level === 'poses' ? { id: filter.id, name: NAME.poses(filterSource) } : { id: pose.id, name: pose.name ?? pose.id }}
                onNewTrackIn={onNewTrackIn}
                onToFigure={onToFigure}
                rel={rel.tracks}
              />
            </section>
          </section>
```

`where` pochodzi z `poseProps` (destrukturyzacja jak dziś).

- [ ] **Step 5: `App.jsx`**

- `<ControlPanel … lib={panel.lib} barTab={tab} …/>`, gdzie `tab` to zakładka dolnego paska;
- `poseProps.where`:
  `` `${count > 1 ? `P#${activeFlyer + 1} · ` : ''}waypoint ${selectedWaypoint + 1}/${clip.waypoints.length}` ``.

- [ ] **Step 6: CSS (`tokens.css`)**

- `.panel__tabs`: `grid-template-columns: 1.35fr 1fr 1fr; padding: 0 8px;`, a
  `.panel__tab > span:first-child { white-space: nowrap; }`.
- Na końcu sekcji panelu dopisz:

```css
/* Wspólna karta „W edytorze” (v2, J3): jedna karta, dwie części — bez karty w karcie. */
.card__part {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.card__part + .card__part {
  border-top: 1px solid color-mix(in srgb, var(--suit) 12%, transparent);
  padding-top: 10px;
}

.card__lvl {
  flex: none;
  width: 58px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
}

.card__part .card__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Przełącznik biblioteki (J4): segment, drugi poziom nawigacji — inny niż zakładki z kreską. */
.libswitch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px;
  padding: 2px;
  border: 1px solid color-mix(in srgb, var(--suit) 18%, transparent);
  border-radius: 10px;
}

.libswitch__tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 28px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--muted);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
}

.libswitch__tab:hover,
.libswitch__tab--on {
  color: var(--suit);
}

.libswitch__tab--on {
  background: color-mix(in srgb, var(--suit) 11%, transparent);
}

.libswitch__tab:focus-visible {
  outline: 2px solid var(--air);
  outline-offset: 1px;
}

.libswitch__n {
  font-family: var(--font-mono);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

/* Cel Ctrl+S (J7): jedyny wypełniony zapis w karcie + znaczek skrótu. */
.btn--primary {
  background: var(--air);
  border-color: var(--air);
  color: var(--bg-deep);
  font-weight: 600;
}

.btn--primary:hover {
  background: #d62e1a;
}

.kbd {
  flex: none;
  align-self: center;
  font-family: var(--font-mono);
  font-size: 9.5px;
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid color-mix(in srgb, var(--suit) 18%, transparent);
  color: var(--muted);
  white-space: nowrap;
}
```

Widoki `#lib-poses` i `#lib-tracks` mają klasę `panel__tabpanel`, więc ukrywa je istniejąca reguła
`.panel__tabpanel[hidden] { display: none; }` (Review Focus 5). Na telefonie nic więcej.

- [ ] **Step 7: Testy**

Run: `npm run lint && npm run test:front && npm run build && npx playwright test`
Expected:
- lint czysty;
- testy jednostkowe PASS;
- build OK;
- e2e PASS (desktop i telefon), w tym nowy test J6/J7.

- [ ] **Step 8: Commit**

```bash
git add src/ui/usePanelState.js src/ui/ControlPanel.jsx src/ui/Kbd.jsx src/ui/SavePose.jsx src/ui/SavedTracks.jsx src/App.jsx src/styles/tokens.css e2e/helpers.js e2e/studio.spec.js
git commit -m "Panel v2: wspólna zakładka „Pozycje i Tory” — karta z Torem i Pozycją, przełącznik biblioteki, cel Ctrl+S (J1–J10)

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: Jawny zapis `SaveActions` i kategoria z listy

**Model:** opus

Spełnia A1–A8, KT7, KT8, G4.

**Files:**
- Create: `src/ui/SaveActions.jsx`
- Modify: `src/ui/SavePose.jsx`, `src/ui/SavedTracks.jsx` (`TrackCard`)
- Modify: `src/ui/ControlPanel.jsx` (klucz `SavePose`, `kinds`)
- Modify: `src/App.jsx` (`savePose(name, kind)`, `poseProps.kinds`)
- Modify: `src/ui/SavedFormations.jsx`, `src/ui/SequenceEditor.jsx` (tylko `btn--primary` na
  głównym zapisie)
- Modify: `src/styles/tokens.css`
- Modify: `e2e/studio.spec.js`

**Interfaces:**
- Consumes: `saveMode` i `slugTaken` z `saveMode.js`; `Kbd` i `hotkeyProps` z Tasku 3;
  `defaultKind`, `kindLabel` i `legacyCategory` z Tasku 2; `library.savePose({ name, category,
  kind, pose })`, `library.poseKinds`.
- Produces:
  - `<SaveActions scope loaded records onSave labels newOnly hotkey />`;
  - `SavePose` przyjmuje `kinds` i woła `onSave(name, kind)` z obiektem kategorii;
  - `App.savePose(name, kind)`.

- [ ] **Step 1: e2e (mają paść)**

W `e2e/studio.spec.js` linia 375 (po Tasku 3: `#card-track input[aria-label="Nazwa toru"]` …
`toHaveValue(`E2E k1 ${stamp}`)`) zamienia się na:

```js
      await expect(panel.getByRole('button', { name: `Aktualizuj „E2E k1 ${stamp}”` })).toBeVisible();
```

Komentarz nad nią: „I1: pole nazwy jest tylko dla nowego Toru (A1), więc sprawdzamy „Aktualizuj”
wczytanego”.

Nowe testy w `test.describe('studio')`:

```js
  test('„Zapisz nową” na bazie Pozycji z bazy tworzy nową, oryginał bez zmian (A1, A6)', async ({ page }) => {
    const base = `E2E baza ${Date.now()}`;
    const copy = `${base} kopia`;
    const field = page.locator('input[placeholder="np. Sit fly, Back fly, Forward"]');
    try {
      await field.fill(base);
      await page.getByRole('button', { name: 'Zapisz nową' }).click();
      // Wczytana własna Pozycja: „Aktualizuj” i pole nowej naraz, pole puste (A1, A8).
      await expect(page.getByRole('button', { name: `Aktualizuj „${base}”` })).toBeVisible();
      await expect(field).toHaveValue('');
      const before = (await api(page, 'GET', '/poses/')).find((p) => p.name === base);

      await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await page.locator('.group__head', { hasText: 'Ciało' }).click();
      const slider = page.getByLabel('Pochylenie przód-tył (X) — suwak');
      await slider.focus();
      await page.keyboard.press('ArrowRight');
      await field.fill(copy);
      // Wpisana nazwa przestawia główny zapis na nową (A6).
      await expect(page.locator('#card-pose [data-save]')).toHaveText('Zapisz nową');
      await page.keyboard.press('Control+s');
      await expect(page.getByRole('button', { name: `Aktualizuj „${copy}”` })).toBeVisible();

      // Kontrola negatywna: oryginał na serwerze bez zmian.
      const after = (await api(page, 'GET', '/poses/')).find((p) => p.name === base);
      expect(after.data).toEqual(before.data);
    } finally {
      const poses = await api(page, 'GET', '/poses/');
      for (const p of poses.filter((r) => r.name.startsWith(base))) await drop(page, 'poses', p.slug);
    }
  });

  test('nowa Pozycja z kategorią „Head up” ma w API kind head-up i category sit (KT5, KT8)', async ({ page }) => {
    const name = `E2E kategoria ${Date.now()}`;
    try {
      await page.getByLabel('Kategoria pozycji').selectOption('head-up');
      await page.fill('input[placeholder="np. Sit fly, Back fly, Forward"]', name);
      await page.getByRole('button', { name: 'Zapisz nową' }).click();
      await expect(page.getByRole('button', { name: `Aktualizuj „${name}”` })).toBeVisible();
      const rec = (await api(page, 'GET', '/poses/')).find((p) => p.name === name);
      expect([rec.kind, rec.category, rec.data.category]).toEqual(['head-up', 'sit', 'sit']);
      await expect(page.getByLabel('Kategoria pozycji')).toHaveValue('head-up');
    } finally {
      const poses = await api(page, 'GET', '/poses/');
      for (const p of poses.filter((r) => r.name === name)) await drop(page, 'poses', p.slug);
    }
  });
```

Run: `npx playwright test e2e/studio.spec.js`
Expected: FAIL (pole nie jest puste po zapisie, brak listy „Kategoria pozycji”).

- [ ] **Step 2: `src/ui/SaveActions.jsx`**

```jsx
import { useState } from 'react';
import { saveMode, slugTaken } from '../data/saveMode.js';
import { Kbd, hotkeyProps } from './Kbd.jsx';

/**
 * Zapis części karty „W edytorze” (pasek v2, A1–A8) — ten sam dla Pozycji i Toru.
 *
 * Dwie jawne drogi zamiast jednej zgadywanej z nazwy (serwer robi upsert po nazwie):
 *  - „Aktualizuj „X””: zawsze WCZYTANY własny rekord, pod jego nazwą — pole się nie liczy;
 *  - pole + „Zapisz nową / nowy tor”: nowy rekord z tego, co jest w edytorze; oryginał zostaje.
 * Wpisana nazwa innego własnego rekordu dalej mówi „Nadpisz „Y”” i pyta (A2).
 *
 * Główny zapis (`data-save`, cel Ctrl+S): przycisk nowego, gdy w polu coś jest — wpisana nazwa
 * to zamiar nowego — a inaczej „Aktualizuj” (A6).
 *
 * Wołający kluczuje rodzica po wczytanym rekordzie (`key`), więc po zapisie nowego pole
 * startuje puste, a „Aktualizuj” wskazuje nowy rekord (A8). Błąd I1 z v1 — Ctrl+S nadpisujący
 * Tor po nazwie, która została w polu — nie ma tu jak wrócić: aktualizacja nie czyta pola.
 */
export function SaveActions({ scope, loaded = null, records, onSave, labels, newOnly = false, hotkey = false }) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const trimmed = name.trim();
  const update = newOnly ? null : loaded;
  const updateName = update ? (update.label ?? update.name) : '';
  const mode = trimmed ? saveMode(name, records, update?.id ?? null) : 'new';
  const hit = records.find((r) => r.mine !== false && (r.label ?? r.name ?? '').trim() === trimmed);
  const taken = newOnly && Boolean(trimmed) && slugTaken(name, records);
  const mainIsNew = Boolean(trimmed) || !update;

  const run = async (target, question) => {
    if (saving) return;
    if (question && !window.confirm(question)) return;
    setSaving(true);
    try {
      await onSave(target);
    } catch {
      // Baner i kopia awaryjna są w App — tu zostaje wpisana nazwa do ponowienia (A7).
    } finally {
      setSaving(false);
    }
  };
  const saveNew = () => {
    if (!trimmed || taken) return;
    const other = hit?.label ?? hit?.name;
    run(trimmed, mode === 'overwrite' ? `Nadpisać ${labels.noun} „${other}”? Poprzedniej wersji nie da się odzyskać.` : null);
  };
  const main = (on) => (on ? { 'data-save': scope, ...hotkeyProps(hotkey) } : {});
  const newText =
    mode === 'overwrite' ? `Nadpisz „${hit.label ?? hit.name}”` : mode === 'update' ? `Aktualizuj „${updateName}”` : labels.create;

  return (
    <>
      {update && (
        <div className="savebar">
          <button
            type="button"
            {...main(!mainIsNew)}
            className={`btn btn--sm btn--wide ${hotkey && !mainIsNew ? 'btn--primary' : ''}`}
            disabled={saving}
            onClick={() => run(updateName)}
            title={`Zapisuje zmiany w „${updateName}”`}
          >
            {saving ? 'Zapisywanie…' : `Aktualizuj „${updateName}”`}
          </button>
          {hotkey && !mainIsNew && <Kbd />}
        </div>
      )}
      <div className="savebar">
        <input
          type="text"
          className="input"
          aria-label={labels.field}
          placeholder={labels.placeholder}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && saveNew()}
        />
        <button
          type="button"
          {...main(mainIsNew)}
          className={`btn btn--sm btn--fit ${mode === 'overwrite' ? 'btn--warn' : hotkey && mainIsNew ? 'btn--primary' : ''}`}
          disabled={!trimmed || saving || taken}
          onClick={saveNew}
          title={
            mode === 'overwrite'
              ? 'Nazwa należy do innego Twojego zapisu — zapis go nadpisze'
              : update
                ? `Nowy zapis na bazie „${updateName}” — oryginał zostaje bez zmian`
                : undefined
          }
        >
          {saving ? 'Zapisywanie…' : newText}
        </button>
        {hotkey && mainIsNew && <Kbd />}
      </div>
      {taken && <p className="panel__note">Ta nazwa jest zajęta.</p>}
    </>
  );
}
```

- [ ] **Step 3: `SavePose` z listą kategorii i `SaveActions`**

W `src/ui/SavePose.jsx`:
- znikają stany `name` i `saving`, `LABEL`, `mode`, `hit`, `save` i rząd przycisków kategorii
  (`CATEGORIES`);
- zostaje `exportFile`;
- dochodzi:

```jsx
export function SavePose({ pose, poses, kinds, onSave, changed = 0, tracksCount = 0, onShowTracks, hotkey = false }) {
  const [kind, setKind] = useState(() => defaultKind(pose, kinds).slug);
  const [exported, setExported] = useState(false);
  const chosen = kinds.find((k) => k.slug === kind) ?? defaultKind(pose, kinds);
  // Aktualizować można tylko własną Pozycję z bazy (A3); szkic z katalogu i cudza — tylko jako nową.
  const loaded = pose.custom && pose.mine !== false ? { id: pose.id, name: pose.name } : null;
```

Pod rzędem `card__title` idzie:

```jsx
      <label className="field">
        <span className="field__lbl">Kategoria</span>
        <select className="input input--sm" aria-label="Kategoria pozycji" value={chosen.slug} onChange={(e) => setKind(e.target.value)}>
          {kinds.map((k) => (
            <option key={k.slug} value={k.slug}>
              {kindLabel(k)}
            </option>
          ))}
        </select>
      </label>
      {!loaded && (
        <p className="panel__note">
          {pose.custom ? 'Cudza Pozycja: zapiszesz ją jako swoją nową.' : 'Pozycja z katalogu: zapiszesz ją tylko jako nową.'}
        </p>
      )}
      <SaveActions
        scope="pose"
        loaded={loaded}
        // Trafienia tylko wśród Pozycji z bazy: szkic z katalogu o tej nazwie nie daje „Nadpisz” (A4).
        records={poses.filter((p) => p.custom)}
        onSave={(name) => onSave(name, chosen)}
        hotkey={hotkey}
        labels={{ create: 'Zapisz nową', field: 'Nazwa pozycji', placeholder: 'np. Sit fly, Back fly, Forward', noun: 'pozycję' }}
      />
      <div className="card__links">
        {tracksCount > 0 ? (
          <button type="button" className="linkbtn" onClick={onShowTracks}>
            Tory tej Pozycji ({tracksCount}) ›
          </button>
        ) : (
          <span className="panel__note">Nie jest jeszcze w żadnym Torze.</span>
        )}
        <button type="button" className="btn btn--sm btn--fit btn--ghost" onClick={exportFile}>
          {exported === 'ok' ? 'Skopiowane' : exported === 'fail' ? 'Nie skopiowano — w konsoli' : 'Eksportuj plik'}
        </button>
      </div>
```

Cue’y w `<details>` zostają bez zmian. Zaktualizuj komentarz nagłówkowy: A1–A4 i KT7 zamiast
opisu upsertu z v1.

- [ ] **Step 4: `TrackCard` na `SaveActions`**

W `SavedTracks.jsx` (`TrackCard`):
- znikają stany `name` i `saving`, `LABEL`, `mode`, `taken`, `hit` i `save`;
- zamiast inputu i rzędu przycisków:

```jsx
      <SaveActions
        scope="track"
        loaded={loaded && loaded.mine !== false ? loaded : null}
        records={tracks}
        onSave={onSave}
        newOnly={newOnly}
        hotkey={hotkey}
        labels={{
          create: newOnly ? 'Zapisz jako nowy Tor' : 'Zapisz nowy tor',
          field: 'Nazwa toru',
          placeholder: 'np. Carving dwa obroty',
          noun: 'tor',
        }}
      />
      {loaded && status === 'clean' && !newOnly && (
        <div className="card__links">
          <button type="button" className="linkbtn" onClick={() => onToFigure(loaded)} title="Nowa Figura 1-way z tego Toru">
            → Figura
          </button>
        </div>
      )}
      {newOnly && (
        <p className="panel__note">W kroku Sekwencji Tor zapiszesz tylko pod nową nazwą — oryginał w bibliotece zostaje nietknięty.</p>
      )}
```

Komentarz nad `TrackCard` (o kluczu slotu i I1) zostaje. Dopisz zdanie, że pole jest teraz tylko
dla nowego (A1).

- [ ] **Step 5: `ControlPanel`, `App`, Figura, Sekwencja**

- `ControlPanel`: z `poseProps` bierze `kinds`, przekazuje `kinds={kinds}` do `SavePose` i zmienia
  klucz na `[pose.id, pose.name, pose.category, pose.kind ?? '', kinds.length].join('|')`
  (komentarz o `pose.custom` zostaje). `kinds.length` wymusza przeliczenie wyboru, gdy lista z
  API dojdzie po `FALLBACK_KINDS`.
- `App.jsx`:
  - import `legacyCategory` z `./data/poseKinds.js`;
  - `poseProps.kinds = library.poseKinds`;
  - `savePose`:

```js
  const savePose = async (name, kind) => {
    // `category` = lustro orientacji kategorii na starej liście (KT5, KT8) — tę czyta stary front.
    const id = await library.savePose({ name, kind: kind.slug, category: legacyCategory(kind.orientation), pose: tuningPose });
```

  (reszta funkcji bez zmian).
- `SavedFormations.jsx`: przycisk `data-save` ma
  `className={`btn btn--sm ${mode === 'overwrite' ? 'btn--warn' : 'btn--primary'}`}`.
- `SequenceEditor.jsx`: `saveAs === 'overwrite' ? 'btn--warn' : 'btn--primary'` (G4).

- [ ] **Step 6: CSS**

```css
/* Zapis części karty (v2, A1): przycisk + pole w jednym rzędzie. */
.savebar {
  display: flex;
  align-items: center;
  gap: 6px;
}

.savebar .input {
  flex: 1;
  min-width: 0;
  padding: 6px 9px;
}

.btn--wide {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.field {
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}

.field__lbl {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
}

.input--sm {
  padding: 6px 9px;
}

.card__links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  font-size: 11.5px;
}
```

`.btn--ghost` jeszcze nie istnieje (sprawdzone przy planowaniu), więc dodaj
`.btn--ghost { background: transparent; border-color: transparent; color: var(--muted); }` i
`.btn--ghost:hover { color: var(--suit); background: transparent; }`.

- [ ] **Step 7: Testy**

Run: `npm run lint && npm run test:front && npm run build && npx playwright test`
Expected: wszystko PASS, w tym dwa nowe testy, test Ctrl+S z Tasku 3, stary test „zapisana pozycja
wchodzi do katalogu” i oba e2e zapisu Toru.

- [ ] **Step 8: Commit**

```bash
git add src/ui/SaveActions.jsx src/ui/SavePose.jsx src/ui/SavedTracks.jsx src/ui/ControlPanel.jsx src/App.jsx src/ui/SavedFormations.jsx src/ui/SequenceEditor.jsx src/styles/tokens.css e2e/studio.spec.js
git commit -m "Panel v2: jawny zapis „Aktualizuj” / „Zapisz nową” dla Pozycji i Toru, kategoria z listy (A1–A8, KT7, KT8)

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 5: Zwarte wiersze Pozycji i Torów, chipy kategorii, grupy

**Model:** opus

Spełnia W1–W11 dla Pozycji i Torów oraz F1, F2, F4–F6. Figury i Sekwencje przechodzą na nowy
wiersz w Tasku 6. `RelLinks` do tego czasu zostaje.

**Files:**
- Modify: `src/ui/Relations.jsx` (`RelCounts`, `ColHead`, `CopyIcon`)
- Modify: `src/ui/ControlPanel.jsx` (`rel.counts`, chipy, `kinds`, `colors`)
- Modify: `src/ui/PoseLibrary.jsx`, `src/ui/SavedTracks.jsx` (biblioteka)
- Modify: `src/styles/tokens.css`
- Modify: `e2e/studio.spec.js`

**Interfaces:**
- Consumes: `usedBy`, `madeOf` i `LEVELS` z `relations.js`; `groupByKind`, `kindOf` i
  `tracksOfKind` z Tasku 2; `formationProps.colors` (`FLYER_COLORS`).
- Produces:
  - `<RelCounts graph level id onGo />` (komórki `.row__n`);
  - `<ColHead level actions />`;
  - `CopyIcon` (SVG, dla Tasku 6);
  - `rel[level].counts(id)`.

- [ ] **Step 1: e2e (ma paść)**

W `e2e/studio.spec.js` linia 348:
`row.getByRole('button', { name: '→ Figura' })` → `row.getByRole('button', { name: /^Figura z Toru/ })`.

Nowy test w `test.describe('studio')`:

```js
  test('chip kategorii zostawia Pozycje i Tory tej kategorii, drugi klik zdejmuje (F1, F2)', async ({ page }) => {
    const stamp = Date.now();
    const belly = await makeTrack(page, `E2E chip belly ${stamp}`, [[0, 1.2, 0]]); // stempel belly-neutral
    const back = (
      await api(page, 'POST', '/clips/', {
        label: `E2E chip back ${stamp}`,
        data: {
          id: 'nowy',
          label: `E2E chip back ${stamp}`,
          closed: false,
          facing: 'fixed',
          waypoints: [{ t: 0, at: { x: 0, y: 1.2, z: 0 }, poseId: 'back-neutral' }],
        },
      })
    ).slug;
    try {
      await openStudio(page);
      const panel = page.locator('#panel');
      const chip = panel.getByRole('group', { name: 'Kategoria' }).getByRole('button', { name: 'Back', exact: true });
      await chip.click();
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
      await expect(panel.getByRole('button', { name: 'Neutral Back', exact: true })).toBeVisible();
      // Kontrola negatywna: Pozycja innej kategorii znika.
      await expect(panel.getByRole('button', { name: 'Neutral Belly', exact: true })).toHaveCount(0);

      await panelTab(page, 'Tory');
      await expect(panel.getByRole('button', { name: `E2E chip back ${stamp}`, exact: true })).toBeVisible();
      await expect(panel.getByRole('button', { name: `E2E chip belly ${stamp}`, exact: true })).toHaveCount(0);

      await chip.click();
      await expect(chip).toHaveAttribute('aria-pressed', 'false');
      await expect(panel.getByRole('button', { name: `E2E chip belly ${stamp}`, exact: true })).toBeVisible();
    } finally {
      await drop(page, 'clips', belly);
      await drop(page, 'clips', back);
    }
  });
```

Run: `npx playwright test e2e/studio.spec.js`
Expected: FAIL (brak grupy „Kategoria” i przycisku „Figura z Toru …”).

- [ ] **Step 2: `Relations.jsx`**

Dopisz, bez usuwania `RelLinks` (Task 6 zrobi to razem z ostatnim użyciem):

```jsx
// W dół: „3 Pozycje w tym Torze” — ta sama odmiana co `DOWN` wyżej (W3).
const DOWN_WHERE = { tracks: 'w tym Torze', figures: 'w tej Figurze', sequences: 'w tej Sekwencji' };

/**
 * Liczby powiązań w wierszu (pasek v2, W2–W3): w dół „‹” (z czego to jest), w górę „›” (kto tego
 * używa). Nazwa dostępna niesie słowa v1 — „w 4 Torach” — więc e2e i czytnik ich nie tracą; na
 * ekranie tłumaczy je nagłówek kolumn (`ColHead`). Zero w górę to nie link, tylko „nieużyty”.
 */
export function RelCounts({ graph, level, id, onGo }) {
  const at = LEVELS.indexOf(level);
  const down = DOWN[level] ? madeOf(graph, level, id) : null;
  const up = UP[level] ? usedBy(graph, level, id) : null;
  return (
    <>
      {down !== null &&
        (down > 0 ? (
          <button
            type="button"
            className="row__n"
            onClick={() => onGo(level, id, LEVELS[at - 1])}
            aria-label={`${down} ${plural(down, DOWN[level])} ${DOWN_WHERE[level]}`}
            title="Pokaż, z czego to jest"
          >
            {down}
          </button>
        ) : (
          <span className="row__n">0</span>
        ))}
      {up !== null &&
        (up > 0 ? (
          <button
            type="button"
            className="row__n"
            onClick={() => onGo(level, id, LEVELS[at + 1])}
            aria-label={`w ${up} ${plural(up, UP[level])}`}
            title="Pokaż, co tego używa"
          >
            {up}
          </button>
        ) : (
          <span className="row__n row__n--zero" role="img" aria-label={UNUSED[level]} title={UNUSED[level]}>
            0
          </span>
        ))}
    </>
  );
}

const COLS = { poses: ['Tory›'], tracks: ['‹Poz', 'Fig›'], figures: ['‹Tory', 'Sekw›'], sequences: ['‹Fig'] };
const FIRST = { poses: 'Pozycja', tracks: 'Tor', figures: 'Figura', sequences: 'Sekwencja' };

/** Nagłówek kolumn nad listą (W2). Tylko wizualny — liczby mają własne nazwy dostępne. */
export function ColHead({ level, actions = 1 }) {
  return (
    <div className="colhead" aria-hidden="true">
      <span className="colhead__first">{FIRST[level]}</span>
      {COLS[level].map((c) => (
        <span key={c} className="colhead__n">
          {c}
        </span>
      ))}
      {Array.from({ length: actions }, (_, i) => (
        <span key={i} className="colhead__a" />
      ))}
    </div>
  );
}

/** Ikona „Kopiuj do siebie” (G2, G3): dwa kwadraty, obrys `currentColor`. */
export const CopyIcon = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" />
    <path d="M8.5 1.5h-5a2 2 0 0 0-2 2v5" fill="none" stroke="currentColor" />
  </svg>
);
```

- [ ] **Step 3: `ControlPanel` — `rel.counts` i chipy kategorii**

- W `relFor` dodaj `counts: (id) => <RelCounts graph={graph} level={level} id={id} onGo={go} />`.
- Chip żyje obok filtra, jako stan panelu bez efektu (F6). Znikająca kategoria sama gaśnie, jak
  `aliveFilter`:

```jsx
  // Chip kategorii (F1): stan panelu, jak filtr powiązań. Kategoria, której już nikt nie ma, gaśnie sama.
  const [rawKind, setKind] = useState(null);
  const kindGroups = groupByKind(poses, kinds);
  const kind = kindGroups.some((g) => g.slug === rawKind) ? rawKind : null;
  const kindTracks = kind ? tracksOfKind(graph, poses, kinds, kind) : null;
```

- Między `.libswitch` a `#lib-poses`:

```jsx
            <div className="chips" role="group" aria-label="Kategoria">
              {kindGroups.map((g) => (
                <button
                  key={g.slug}
                  type="button"
                  className={`chip ${kind === g.slug ? 'chip--on' : ''}`}
                  aria-pressed={kind === g.slug}
                  onClick={() => setKind(kind === g.slug ? null : g.slug)}
                >
                  {g.name}
                </button>
              ))}
            </div>
```

- `PoseLibrary` dostaje `kinds={kinds} kind={kind} onClearKind={() => setKind(null)}`.
- `SavedTracks` dostaje `kindTracks={kindTracks} onClearKind={() => setKind(null)}
  colors={colors}` (`colors` z `formationProps`).

- [ ] **Step 4: `PoseLibrary` — grupy, jedna linia**

```jsx
export function PoseLibrary({ poses, poseId, onPick, onDelete, rel, kinds, kind = null, onClearKind }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const inFilter = visibleRows(poses, rel.visible);
  const shown = inFilter
    .filter((p) => !kind || kindOf(p, kinds) === kind)
    .filter((p) => !q || (p.name ?? p.id).toLowerCase().includes(q));

  return (
    <section className="panel__section" aria-label="Biblioteka pozycji">
      {rel.head(poses.length, inFilter.length)}
      <input type="search" className="input" placeholder="Szukaj pozycji" aria-label="Szukaj pozycji" value={query} onChange={(e) => setQuery(e.target.value)} />
      <ColHead level="poses" actions={1} />
      <div className="panel__stack">
        {groupByKind(shown, kinds).map((g) => (
          <div key={g.slug} className="libgroup" role="group" aria-label={g.name}>
            <p className="libgroup__h">
              {g.name} · {g.rows.length}
            </p>
            {g.rows.map((p) => (
              <div key={p.id} className={`row ${p.id === poseId ? 'row--on' : ''} ${rel.source === p.id ? 'row--source' : ''}`}>
                <button type="button" className={`btn row__main ${p.id === poseId ? 'btn--on' : ''}`} title={p.name} onClick={() => onPick(p.id)}>
                  <span className="row__name">{p.name}</span>
                </button>
                {rel.counts(p.id)}
                {p.custom ? (
                  <button
                    type="button"
                    className="btn btn--icon row__act"
                    title="Usuń pozycję"
                    aria-label={`Usuń pozycję ${p.name}`}
                    onClick={() => confirmDelete(`pozycję "${p.name}"`) && onDelete(p.id)}
                  >
                    &times;
                  </button>
                ) : (
                  <span className="row__slot" />
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
      {shown.length === 0 && (
        <p className="panel__note">
          Nic nie pasuje.{' '}
          <button type="button" className="linkbtn" onClick={() => { setQuery(''); onClearKind(); }}>
            Wyczyść szukajkę i kategorię
          </button>
        </p>
      )}
      <p className="panel__note">Klik ustawia pozycję na zaznaczonym waypoincie. Bez × to szkice z katalogu.</p>
    </section>
  );
}
```

Wiersz Pozycji nie ma „ · w edytorze” (W7). `btn--on` zostaje, bo e2e go sprawdza.

- [ ] **Step 5: `SavedTracks` (biblioteka) — jedna linia**

- Filtr: `const inFilter = visibleRows(tracks, rel.visible);` i
  `const shown = visibleRows(inFilter, kindTracks).filter(…szukajka jak dziś…)`. `visibleRows` z
  `null` oddaje całą listę.
- Szukajka zostaje. Nad listą `<ColHead level="tracks" actions={2} />`.
- „Nic nie pasuje.” jak w Pozycjach, gdy `tracks.length > 0 && shown.length === 0`.
- `holders` oddaje numery flyerów (`trackIds.flatMap((x, i) => (x === id ? [i] : []))` przy
  `trackIds.length > 1`).
- Wiersz:

```jsx
            <div key={t.id} className={`row ${t.id === loadedTrackId ? 'row--on' : ''} ${rel.source === t.id ? 'row--source' : ''}`}>
              <button type="button" className="btn row__main" title={t.label} onClick={() => onLoad(t)}>
                <span className="row__name">{t.label}</span>
                {t.id === loadedTrackId && <span className="sr-only"> · w edytorze</span>}
                {/* aria-hidden: nazwa dostępna wiersza zostaje „X” / „X · w edytorze” (e2e, czytnik). */}
                {holders(t.id).length > 0 && (
                  <span className="row__dots" aria-hidden="true">
                    {holders(t.id).map((i) => (
                      <span key={i} className="row__dot" style={{ background: colors[i % colors.length] }} />
                    ))}
                  </span>
                )}
              </button>
              {rel.counts(t.id)}
              <button
                type="button"
                className="btn btn--icon row__act"
                onClick={() => onToFigure(t)}
                aria-label={`Figura z Toru „${t.label}”`}
                title="→ Figura: nowa Figura 1-way z tego Toru"
              >
                →
              </button>
              <button
                type="button"
                className="btn btn--icon row__act"
                title="Usuń tor"
                aria-label={`Usuń tor ${t.label}`}
                onClick={() => confirmDelete(`tor "${t.label}"`) && onDelete(t.id)}
              >
                &times;
              </button>
            </div>
```

- [ ] **Step 6: CSS**

Dopisz, zawężając do `.panel__stack` (inne listy, np. ostrzeżenia Sekwencji, zostają bez zmian):

```css
/* Wiersz biblioteki w jednej linii (v2, W1–W7): nazwa, liczby w kolumnach, akcje. */
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.panel__stack:has(> .libgroup),
.panel__stack:has(> .row) {
  gap: 0;
}

.panel__stack .row {
  align-items: center;
  gap: 2px;
  min-height: 28px;
  border-radius: 7px;
}

.panel__stack .row:hover {
  background: color-mix(in srgb, var(--suit) 7%, transparent);
}

.panel__stack .row__main,
.panel__stack .row__main:hover {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 8px;
  background: transparent;
  border-color: transparent;
  border-radius: 7px;
  font-size: 13px;
}

.panel__stack .row__main:focus-visible {
  outline-offset: -2px;
}

.panel__stack .row--on,
.panel__stack .row--on:hover {
  background: color-mix(in srgb, var(--suit) 11%, transparent);
}

.panel__stack .row--on .row__name {
  font-weight: 600;
}

/* `btn--on` zostaje na wierszu Pozycji (e2e) — w liście wygląda jak `row--on`, nie jak czerwony przycisk. */
.panel__stack .row__main.btn--on,
.panel__stack .row__main.btn--on:hover {
  background: transparent;
  border-color: transparent;
  color: var(--suit);
}

/* Źródło filtra powiązań (R3): tło, bez kolorowej belki z lewej. */
.panel__stack .row--source,
.panel__stack .row--source:hover {
  background: color-mix(in srgb, var(--air) 13%, transparent);
}

.panel__stack .row--source .row__main {
  box-shadow: none;
}

.row__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row__code,
.row__meta {
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.row__meta {
  flex: none;
}

.row__dots {
  display: inline-flex;
  gap: 3px;
  flex: none;
}

.row__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.row__n {
  flex: none;
  width: 34px;
  height: 24px;
  padding: 0 5px 0 0;
  border: 0;
  border-radius: 5px;
  background: none;
  text-align: right;
  font-family: var(--font-mono);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--muted);
  line-height: 24px;
}

button.row__n {
  cursor: pointer;
}

button.row__n:hover,
button.row__n:focus-visible {
  color: var(--suit);
  text-decoration: underline dotted;
  text-underline-offset: 3px;
}

button.row__n:focus-visible {
  outline: 2px solid var(--air);
  outline-offset: -2px;
}

.row__n--zero {
  color: color-mix(in srgb, var(--warn) 70%, var(--muted));
}

.panel__stack .row__act,
.row__slot {
  flex: none;
  width: 26px;
  height: 24px;
}

.panel__stack .row__act {
  display: grid;
  place-items: center;
  padding: 0;
  background: transparent;
  border-color: transparent;
  border-radius: 6px;
  color: var(--muted);
  font-size: 14px;
  line-height: 1;
  opacity: 0.55;
}

.panel__stack .row:hover .row__act,
.panel__stack .row:focus-within .row__act,
.panel__stack .row__act:focus-visible {
  opacity: 1;
}

.panel__stack .row__act:hover:not(:disabled) {
  color: var(--suit);
  border-color: color-mix(in srgb, var(--suit) 12%, transparent);
}

.colhead {
  display: flex;
  align-items: center;
  gap: 2px;
  height: 16px;
  padding-left: 8px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  color: color-mix(in srgb, var(--muted) 80%, transparent);
}

.colhead__first {
  flex: 1;
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.colhead__n {
  width: 34px;
  padding-right: 4px;
  text-align: right;
  white-space: nowrap;
}

.colhead__a {
  width: 26px;
}

.libgroup {
  display: flex;
  flex-direction: column;
}

.libgroup__h {
  padding: 9px 8px 3px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
}

.libgroup:first-child .libgroup__h {
  padding-top: 2px;
}
```

- `.panel__body`: `padding: 14px 12px 18px 14px;` (W11).
- Stary `.row > .btn--icon, .row > .btn--fit { align-self: flex-start; }` zostaje dla Figur i
  Sekwencji do Tasku 6. Nowe wiersze mają `align-items: center`, więc reguła ich nie rusza, bo
  `.row__act` nadpisuje wysokość.
- Telefon (W10), w bloku `@media (max-width: 720px)`:

```css
  .panel__stack .row__main,
  .row__n,
  .panel__stack .row__act,
  .row__slot {
    min-height: 44px;
  }
```

- [ ] **Step 7: Testy**

Run: `npm run lint && npm run test:front && npm run build && npx playwright test`
Expected: wszystko PASS.
- nowy test chipów przechodzi;
- linki powiązań z v1 (`/^w \d+ Tor/`) dalej łapią przyciski liczb po `aria-label`;
- `openStudio` czeka na `.panel__stack .row__main` i `Usuń pozycję`.

- [ ] **Step 8: Commit**

```bash
git add src/ui/Relations.jsx src/ui/ControlPanel.jsx src/ui/PoseLibrary.jsx src/ui/SavedTracks.jsx src/styles/tokens.css e2e/studio.spec.js
git commit -m "Panel v2: wiersze Pozycji i Torów w jednej linii, liczby w kolumnach, chipy i grupy kategorii (W1–W11, F1–F6)

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 6: Figury i Sekwencje zwarte — szukajka, lista grupy, segment n-way

**Model:** sonnet

Spełnia G1–G3, F3 i W2–W9 dla Figur i Sekwencji. Usuwa `RelLinks`.

**Files:**
- Modify: `src/ui/SavedFormations.jsx` (biblioteka)
- Modify: `src/ui/SavedSequences.jsx`
- Modify: `src/ui/Relations.jsx` (usunąć `RelLinks`), `src/ui/ControlPanel.jsx` (usunąć
  `rel.links`)
- Modify: `src/styles/tokens.css`
- Modify: `e2e/sequence.spec.js`

**Interfaces:**
- Consumes: `RelCounts` (przez `rel.counts`), `ColHead` i `CopyIcon` z Tasku 5; klasy wiersza z
  Tasku 5; `FIGURE_GROUPS`, `FIGURE_GROUP_LABELS`; `stepsWord`.
- Produces: nowe nazwy dostępne „Szukaj Figury”, „Filtr grupy”, „Filtr liczby flyerów”, „1-way” /
  „2-way” / „4-way”, „Kopiuj Figurę X”, „Kopiuj Sekwencję X”.

- [ ] **Step 1: e2e (mają paść)**

W `e2e/sequence.spec.js` linia 127, `await expect(savedRow).toContainText('1-way · 2 kroki');`,
zamienia się na:

```js
    // Sekwencje w grupach n-way (G3): n-way w nagłówku grupy, w wierszu liczba kroków.
    await expect(savedRow).toContainText('2 kroki');
    await expect(page.getByRole('group', { name: '1-way' }).getByRole('button', { name: new RegExp(`E2E sekwencja ${stamp}`) })).toBeVisible();
```

Nowy test na końcu `test.describe('Figura')` (sprzątanie własne, bo `afterEach` czyści tylko
`E2E figura`):

```js
  test('szukajka po kodzie i filtr grupy zostawiają jedną Figurę (F3, G1)', async ({ page }) => {
    await openStudio(page);
    const s = Date.now();
    const t = await makeTrack(page, `E2E fg ${s}`, [[0, 1.2, 0]]);
    const a = await makeFigure(page, `E2E fg snake ${s}`, [t], { group: 'snake', code: `FG-${s}` });
    const b = await makeFigure(page, `E2E fg mixer ${s}`, [t], { group: 'mixer' });
    try {
      await openStudio(page);
      await panelTab(page, 'Figury');
      const figs = page.locator('#panel-figures');
      const snake = figs.locator('.row__main', { hasText: `E2E fg snake ${s}` });
      const mixer = figs.locator('.row__main', { hasText: `E2E fg mixer ${s}` });
      await figs.getByLabel('Szukaj Figury').fill(`E2E fg`);
      await expect(snake).toHaveCount(1);
      await expect(mixer).toHaveCount(1);
      await figs.getByLabel('Filtr grupy').selectOption('snake');
      await expect(snake).toHaveCount(1);
      // Kontrola negatywna: Figura innej grupy znika.
      await expect(mixer).toHaveCount(0);
      await figs.getByLabel('Filtr grupy').selectOption('all');
      await figs.getByLabel('Szukaj Figury').fill(`FG-${s}`);
      await expect(snake).toHaveCount(1);
      await expect(mixer).toHaveCount(0);
      await figs.getByRole('group', { name: 'Filtr liczby flyerów' }).getByRole('button', { name: '2-way' }).click();
      await expect(snake).toHaveCount(0); // 1-way
    } finally {
      await drop(page, 'formations', a);
      await drop(page, 'formations', b);
      await drop(page, 'clips', t);
    }
  });
```

Run: `npx playwright test e2e/sequence.spec.js`
Expected: FAIL (brak „Szukaj Figury” i grup n-way).

- [ ] **Step 2: `SavedFormations` — biblioteka**

Karta bez zmian. W bibliotece:
- stany `query` (`''`), `groupFilter` (`'all'`), `countFilter` (`null`);
- `groupOf = (f) => (FIGURE_GROUPS.includes(f.group) ? f.group : 'free')`;
- filtr: `visibleRows(formations, rel.visible)` ∧ `groupFilter` ∧ `countFilter` ∧ szukajka po
  `` `${f.code ?? ''} ${f.label}` ``, bez rozróżniania wielkości liter;
- dwa rzędy chipów zastępuje:

```jsx
        <input type="search" className="input" placeholder="Szukaj Figury (nazwa albo kod)" aria-label="Szukaj Figury" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="toolbar">
          <select className="input input--sm" aria-label="Filtr grupy" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
            <option value="all">Wszystkie grupy</option>
            {FIGURE_GROUPS.map((g) => (
              <option key={g} value={g}>
                {FIGURE_GROUP_LABELS[g]}
              </option>
            ))}
          </select>
          <div className="seg" role="group" aria-label="Filtr liczby flyerów">
            <span className="seg__lbl" aria-hidden="true">way</span>
            {[1, 2, 4].map((c) => (
              <button
                key={c}
                type="button"
                className={`seg__btn ${countFilter === c ? 'seg__btn--on' : ''}`}
                aria-pressed={countFilter === c}
                aria-label={`${c}-way`}
                onClick={() => setCountFilter(countFilter === c ? null : c)}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <ColHead level="figures" actions={addToSequence ? 2 : 1} />
```

- lista w grupach `FIGURE_GROUPS` (puste pominięte), z tym samym markupem grupy co w Pozycjach
  (`.libgroup`, `role="group"`, `aria-label` = etykieta grupy, nagłówek „Snake · 3”);
- wiersz:

```jsx
              <div key={f.id} className={`row ${f.id === loadedFormationId ? 'row--on' : ''} ${rel.source === f.id ? 'row--source' : ''}`}>
                <button type="button" className="btn row__main" title={f.code ? `${f.code} · ${f.label}` : f.label} onClick={() => load(f)}>
                  <span className="row__name">
                    {f.code && <span className="row__code">{f.code} · </span>}
                    {f.label}
                  </span>
                  {f.id === loadedFormationId && <span className="sr-only"> · w edytorze</span>}
                  <span className="row__meta"> {f.count}-way</span>
                </button>
                {rel.counts(f.id)}
                {addToSequence && (
                  <button
                    type="button"
                    className="btn btn--icon row__act row__act--add"
                    aria-label={`Dodaj ${f.label} do Sekwencji`}
                    title={addToSequence.titleFor(f)}
                    disabled={!addToSequence.canAdd(f)}
                    onClick={() => addToSequence.onAdd(f)}
                  >
                    +
                  </button>
                )}
                {f.mine === false ? (
                  <button type="button" className="btn btn--icon row__act" aria-label={`Kopiuj Figurę ${f.label}`} title="Kopiuj do siebie" onClick={() => onCopy(f.id)}>
                    <CopyIcon />
                  </button>
                ) : (
                  <button type="button" className="btn btn--icon row__act" title="Usuń Figurę" aria-label={`Usuń Figurę ${f.label}`} onClick={() => confirmDelete(`Figurę "${f.label}"`) && onDelete(f.id)}>
                    &times;
                  </button>
                )}
              </div>
```

- pusto po filtrach: „Nic nie pasuje.” z linkiem „Wyczyść filtry”, który zeruje `query`,
  `groupFilter` i `countFilter`;
- „katalog” w metadanych znika (G2).

- [ ] **Step 3: `SavedSequences`**

- Grupy po `s.count` w kolejności `[1, 2, 4]` (puste pominięte), `aria-label` i nagłówek
  „1-way · n”.
- Nad listą `<ColHead level="sequences" actions={1} />`.
- Wiersz:

```jsx
            <div key={s.id} className={`row ${s.id === loadedId ? 'row--on' : ''} ${rel.source === s.id ? 'row--source' : ''}`}>
              <button type="button" className="btn row__main" title={s.label} onClick={() => onOpen(s)}>
                <span className="row__name">{s.label}</span>
                {s.id === loadedId && <span className="sr-only"> · w edytorze</span>}
                <span className="row__meta">
                  {' '}
                  {s.steps.length} {stepsWord(s.steps.length)}
                </span>
              </button>
              {rel.counts(s.id)}
              {s.mine === false ? (
                <button type="button" className="btn btn--icon row__act" aria-label={`Kopiuj Sekwencję ${s.label}`} title="Kopiuj do siebie" onClick={() => onCopy(s.id)}>
                  <CopyIcon />
                </button>
              ) : (
                <button type="button" className="btn btn--icon row__act" title="Usuń Sekwencję" aria-label={`Usuń Sekwencję ${s.label}`} onClick={() => confirmDelete(`Sekwencję "${s.label}"`) && onDelete(s.id)}>
                  &times;
                </button>
              )}
            </div>
```

Puste listy („Brak zapisanych Sekwencji.” i „Ta rzecz nie jest jeszcze w żadnej Sekwencji.”)
zostają.

- [ ] **Step 4: Sprzątanie i CSS**

- `Relations.jsx`: usuń `RelLinks`. `ControlPanel`: usuń `links` z `relFor` i import.
- `tokens.css`:
  - usuń `.row__body`, `.rel`, `.rel button…`, `.rel__none`, `.figrow`, `.figrow__label`,
    `.figrow__meta` i `.row > .btn--icon, .row > .btn--fit`, jeśli `grep` nie znajdzie innych
    użyć;
  - `.row__meta` z Tasku 5 zostaje;
  - dopisz:

```css
.toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
}

.toolbar select {
  flex: 1;
  min-width: 0;
}

/* Segment n-way (G1): dla 3 opcji segment, nie lista — widać wszystkie naraz. */
.seg {
  flex: none;
  display: inline-flex;
  gap: 1px;
  padding: 1px;
  border: 1px solid color-mix(in srgb, var(--suit) 18%, transparent);
  border-radius: 8px;
}

.seg__lbl {
  align-self: center;
  padding: 0 4px 0 6px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  color: var(--muted);
}

.seg__btn {
  min-width: 24px;
  height: 26px;
  padding: 0 7px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: color-mix(in srgb, var(--suit) 75%, transparent);
  cursor: pointer;
}

.seg__btn--on {
  background: color-mix(in srgb, var(--suit) 14%, transparent);
  color: var(--suit);
}

.seg__btn:focus-visible {
  outline: 2px solid var(--air);
  outline-offset: -2px;
}

.panel__stack .row__act--add {
  opacity: 1;
  color: var(--air);
  border-color: color-mix(in srgb, var(--air) 45%, transparent);
  font-size: 15px;
}

.panel__stack .row__act:disabled {
  opacity: 0.25;
  cursor: default;
}

.row__act svg {
  width: 12px;
  height: 12px;
}
```

- [ ] **Step 5: Testy**

Run: `npm run lint && npm run test:front && npm run build && npx playwright test`
Expected: wszystko PASS. W `sequence.spec.js` przechodzą: „+ Dodaj Figurę”, `Dodaj … do Sekwencji`,
`Usuń Figurę …` z banerem 409 i regex kodu `E2E-${stamp}` w nazwie wiersza Figury.

- [ ] **Step 6: Commit**

```bash
git add src/ui/SavedFormations.jsx src/ui/SavedSequences.jsx src/ui/Relations.jsx src/ui/ControlPanel.jsx src/styles/tokens.css e2e/sequence.spec.js
git commit -m "Panel v2: Figury i Sekwencje w jednej linii — szukajka, lista grupy, segment n-way, grupy (G1–G3, F3)

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 7: Handoff

**Model:** sonnet

Bez zmian w kodzie.

**Files:**
- Modify: `docs/handoff.md`

**Interfaces:**
- Consumes: commity Tasków 1–6 (`git log --oneline e67e878..HEAD`).
- Produces: sekcja „Sesja 2026-09-25: pasek boczny v2” na górze pliku, nad „Sesja 2026-09-24
  (wieczór)…”.

- [ ] **Step 1: Nowa sekcja na górze `docs/handoff.md`**

Zawartość (po polsku, krótkie zdania, jak reszta pliku):
- **Stan:** gałąź `claude/sekwencja`, PR #10. Taski 1–6 planu v2 zrobione (SHA z `git log`).
  Spec `docs/superpowers/specs/2026-09-25-pasek-boczny-v2-design.md`, plan
  `docs/superpowers/plans/2026-09-25-pasek-boczny-v2.md`, makieta v5 (ścieżka ze specu).
- **Co się zmieniło** (5 punktów):
  - trzy zakładki, a we wspólnej karta Tor + Pozycja i przełącznik biblioteki;
  - „Aktualizuj” i „Zapisz nową”;
  - kategoria z listy rozwijanej, dodawana w adminie (`/admin/library/posekind/`);
  - wiersze w jednej linii z liczbami w kolumnach;
  - chipy, szukajki i grupy.
- **Wdrożenie:**
  - migracja `0007_posekind` tylko dodaje;
  - kolejność CI bez zmian;
  - ograniczenie okna rollbacku ze specu, „Wdrożenie” pkt 4.
- **Ręczne QA właściciela** (obok 5 punktów A2 z sekcji niżej):
  1. Budowa Toru bez przełączania zakładek: „+ Nowy Tor z „X””, dwa waypointy, na drugim inna
     Pozycja z biblioteki, Ctrl+S zapisuje Tor (znaczek przy Torze).
  2. Poprawianie Pozycji: pasek na „Pozycja ciała”, suwak, Ctrl+S aktualizuje Pozycję; potem
     nowa nazwa w polu i Enter tworzy nową, a oryginał zostaje.
  3. Szkic z katalogu (bez ×): tylko „Zapisz nową”; kategoria z listy; zapis pod tą samą nazwą.
  4. Admin: dodaj kategorię (np. „Knee fly”, orientacja head-up), odśwież studio, wybierz ją,
     zapisz i sprawdź, że postać leci jak sit.
  5. Biblioteka: chip „Back” w Pozycjach i w Torach, liczba „Tory›” → filtr → „pokaż wszystkie”;
     Figury: szukajka po kodzie, lista grupy, „way 2”.
- **Task 12 po v2** (zastępuje listę „Rozpoznanie kodu” w sekcji 2026-09-24 w punktach, które v2
  zmienia):
  - migracja danych to `0008`;
  - przełącznika `ORIENTATIONS` w `SavePose` nie ma, bo orientację daje kategoria;
  - zostaje zapis `data.orientation` z `kind.orientation`, `side` w `KIND_ORIENTATIONS` i
    `LEGACY_CATEGORY` (`side → belly`), uzupełnienie `data.orientation` i przegląd Pozycji z
    `kind = NULL` (filtr w adminie).
- **Szkice Pozycji statycznych** (inny agent, `src/poses/`):
  - `id` szkicu powinien być slugiem nazwy, żeby „Zapisz nową” pod tą samą nazwą zastępował
    szkic;
  - seed produkcyjny osobno, z `category` na starej liście i `kind` (spec, sekcja „Później”).
- **Znane:** co zostało z review Tasków 1–6 (lista z ledgera recenzji). Jeśli nic, napisz „brak”.

W sekcji „Sesja 2026-09-24 (wieczór)…” zmień nagłówek na „— ZAMKNIĘTA (kontynuacja: 2026-09-25)”.
Pięć punktów QA panelu v1 zostaje, bo dalej obowiązują.

- [ ] **Step 2: Sprawdź**

Run: `git diff --stat`
Expected: zmieniony tylko `docs/handoff.md`.

- [ ] **Step 3: Commit**

```bash
git add docs/handoff.md
git commit -m "Handoff: pasek boczny v2 — stan, wdrożenie 0007, QA właściciela, Task 12 po v2

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```
