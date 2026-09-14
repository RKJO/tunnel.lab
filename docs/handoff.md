# Handoff — stan przekazania między sesjami

Aktualizowany na koniec każdej sesji. Nowa sesja zaczyna od przeczytania
tego pliku i `docs/plan.md`.

## Ostatnia sesja: 2026-09-14 — wielu flyerów (konfiguracje 1 / 2 / 4)

**Zrobione:**
- Plan mode + 10 pytań do właściciela (zapisane w
  `.claude/plans/eager-stirring-sutherland.md` po stronie asystenta) —
  decyzje: silnik-only na ten etap, nowy rekord `Formation` spinający
  istniejące `Clip`y po slugu, wspólny zegar dla całej formacji, gotowe
  presety rozstawu (side-by-side / diament), zaznaczanie flyera klikiem
  w scenie + zakładką, jeden wspólny stos undo, tory i uchwyty wszystkich
  flyerów widoczne naraz, pełny model Mixamo dla każdego (bez protezy jako
  optymalizacji na ten etap), wspólna biblioteka pozycji/torów, sztywno
  1 / 2 / 4.
- Mid-session research na życzenie właściciela: reguły FAI Dynamic 2W/4W +
  dive poole AXIS Flight School (FS, VFS) — potwierdzone, że przecinanie się
  torów lotu to standardowy, nazwany element wszystkich trzech dyscyplin
  (Dynamic V-6/V-8 „Crossing", bloki FS/VFS z przejściem „Inter") — silnik
  świadomie nie ma logiki antykolizyjnej. Po jednej przykładowej formacji
  z każdej pary dyscyplina×konfiguracja wybrane jako materiał pod przyszłe
  dane demo (FS: Gears / Diamond→Bunyip, Dynamic: V-8 Crossing Layout D2W/D4W,
  VFS: HU-2 Grip / Satellite) — nie wdrożone jako treść, tylko zanotowane.
- Implementacja: `src/anim/clip.js` (zacisk do komory świadomy przesunięcia
  flyera w formacji — `clampToChamber` I `outwardAngle`, nie tylko pierwsza),
  `src/scene/formations.js` (nowy — presety 1/2/4), `src/scene/Scene.jsx`
  (N flyerów naraz: własny cache próbki, wspólny zegar z niezależną długością
  klipu, klik-w-sylwetkę, kolory torów), `src/App.jsx` (stan `{count, flyers}`
  pod jedną historią, uogólnione funkcje edycji, zapis/wczytanie formacji),
  `src/ui/ControlPanel.jsx` + nowy `SavedFormations.jsx` (sekcja „Formacja":
  przełącznik liczby, zakładki flyerów, offset, zapis/wczytanie), backend
  `Formation` (model/serializer/view/schema/migracja) analogicznie do `Clip`.
- Testy: rozszerzony `clip.test.mjs` (zacisk z przesunięciem), nowe testy
  Django dla `Formation` (walidacja, model, API) — **wszystko zielone**:
  54/54 vitest, 75/75 Django, eslint czysty, `npm run build` przechodzi,
  `scripts/verify-poses.mjs` (bramka jakości domeny) przechodzi bez regresji.
- Zcommitowane i wypchnięte na `main`.

**Otwarte:**
- **Ręczne QA w przeglądarce nie zrobione w tej sesji** — automat pokrywa
  logikę, nie wygląd/uczucie: presety rozstawu 1/2/4 na oko, klik-w-sylwetkę,
  FPS przy 4 pełnych modelach naraz, przeciąganie offsetu do ściany, kamera
  `follow` przy zmianie aktywnego flyera, zapis→przeładowanie→wczytanie
  formacji. Zrobić przed pokazaniem etapu jako gotowego.
- **`follow` przy N flyerach to decyzja asystenta, nie właściciela** —
  przyjęte: kamera śledzi aktywnego flyera i przeskakuje razem z zaznaczeniem.
  Jeśli w praktyce lepsze byłoby śledzenie ustalonego flyera niezależnie od
  edycji, to osobna decyzja do podjęcia z właścicielem.
- Uproszczenie: zapis formacji nad istniejącą nazwą zawsze pokazuje
  „Nadpisz" (z potwierdzeniem), nie ma śledzenia „już wczytanej" formacji
  jak przy torach („Aktualizuj"). Dołożyć, jeśli będzie przeszkadzać.
- E2E (Playwright) nie uruchomione — brak `E2E_USER`/`E2E_PASS` i Chromium
  w środowisku, w którym pracował ten etap.
- Notatki w Obsidianie właściciela (Projects / Indoor Skydiving) wciąż
  niedostępne — jeśli coś z nich ma wejść do planu, właściciel wklei je
  w rozmowie.
- Nazwy źródeł do researchu treści spisane ze słuchu („Leo Volkov",
  „Art of Flying") — potwierdzić pisownię przy pierwszym researchu.

## Następna sesja

Najpierw: **ręczne QA w przeglądarce** tego etapu (lista wyżej), zanim
uzna się „wielu flyerów" za zamknięte.

Potem kolejny punkt planu — do wyboru z właścicielem: dokończenie
„cztery działy jako dane" (jeśli jeszcze otwarte) albo „otoczenie i scenerie"
(`docs/plan.md`, część 1, punkty 1 i 3). Równolegle można kontynuować
**research awatarów** i wypełnianie katalogu pozycjami/figurami (bez kodu).

Zasady pracy (ustalone przez właściciela, obowiązują każdą sesję):
1. Start etapu: plan mode + **10 pytań** do właściciela przed implementacją.
2. Koniec sesji: **push** + aktualizacja tego handoffu.
