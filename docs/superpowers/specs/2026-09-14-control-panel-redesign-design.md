# Przeprojektowanie panelu sterowania (ControlPanel)

Data: 2026-09-14 · gałąź: `main` · dotyczy `src/ui/ControlPanel.jsx` + `src/styles/tokens.css`

## Problem

`ControlPanel.jsx` ma dziś 429 linii i 7 sekcji (`Fold`), z czego 6 jest
domyślnie rozwiniętych naraz — dodanie sekcji „Formacja" (multi-flyer) na
samej górze przesunęło resztę w dół i panel przestał dawać instruktorowi
odpowiedź na „gdzie jestem i co robi ten element" bez szukania. Właściciel
zgłosił to sam po wdrożeniu formacji (`docs/handoff.md`, sesja
2026-09-14), z celem: **łatwiejsze sterowanie i lepsza orientacja**.

Sesja zaczęła się od plan mode + 10 pytań (zasada z `docs/plan.md`,
"Zasady pracy"), potem rundy doprecyzowania po uwagach właściciela o tym,
gdzie faktycznie spędza czas pracy (strojenie ciała + klatki toru) i
pytaniu o model zapisu pozycji. Odpowiedzi poniżej są ostateczne.

## Sprostowanie znalezione po drodze (poza zakresem tej zmiany)

Właściciel zapytał, czy kategorie zapisu pozycji (`belly/back/sit/
head-down/dynamic`, `src/poses/schema.js:37`) to to samo co przyszłe
"działy" (Body Flight Positions/Dynamic/FS/VFS, `docs/plan.md` część 1
punkt 1). **To dwie różne, niepowiązane rzeczy**: `category` to orientacja
ciała względem strugi, ustalona i używana już dziś przy zapisie pozycji;
"działy" to nieistniejąca jeszcze warstwa danych (osobne zadanie z
`docs/plan.md`). Nazwa `dynamic` koliduje słownie z dyscypliną Dynamic, ale
to przypadek nazewniczy, nie ten sam byt. Panel dziś poprawnie obsługuje
(1) i nic tu nie wymaga zmiany.

Model przypisania pozy do klatki toru też już działa zgodnie z
oczekiwaniem właściciela: katalog pozycji jest jedną wspólną biblioteką,
klatka może mieć własny `poseId` (`onKeyPoseAssign`) albo dziedziczyć
pozycję z panelu jako fallback (`App.jsx:456-458`), a strojenie suwakami
jest osobną warstwą per klatka (`setKeyTune`). Problem był wyłącznie w
układzie UI, nie w modelu danych.

## Zablokowane decyzje

1. **Zakres**: tylko warstwa UI/CSS (`ControlPanel.jsx`, nowe małe
   komponenty, `tokens.css`) — zero zmian w kształcie stanu `App.jsx`.
2. **Priorytet urządzenia**: desktop/tablet w studiu (praca myszką,
   oglądanie flyera z każdej strony) — telefon jest drugorzędny.
3. **Tor lotu opuszcza panel boczny całkowicie** i staje się osobnym,
   pełnoszerokościowym paskiem na dole całego ekranu (pod panelem bocznym
   i sceną 3D razem) — jak timeline w edytorze wideo. **Panel boczny i pasek
   toru sąsiadują, nie nakładają się** — pasek zajmuje własny, stały wiersz
   layoutu (flex-column, pasek jako `flex: none` na końcu, panel boczny +
   scena jako `flex: 1` nad nim), więc panel boczny nigdy nie chowa się
   „pod" paskiem, tylko robi mu miejsce, przycinając WYSOKOŚĆ swojego
   scrollowanego obszaru (`.panel__scroll` ma już dziś `overflow-y: auto`
   — nic w panelu nie znika, dłuższe sekcje po prostu przewijasz).
   **Pasek toru ma minimalizację** (przycisk/uchwyt zwijający go do
   wąskiego paska z samym podsumowaniem — „Tor lotu · klatka 2/4 · 1,4s"),
   żeby oddać panelowi bocznemu więcej wysokości, gdy szczegóły toru nie są
   akurat potrzebne — ale **nie ma trybu do włączania**: pasek startuje
   rozwinięty, widoczny od razu, minimalizacja jest opcją użytkownika, nie
   wymogiem żeby cokolwiek zobaczyć. **Chowa się całkiem tylko, gdy klip ma
   1 klatkę** (nie ma czego planować) — przeniesienie istniejącego warunku
   `duration <= 0` z `AnimationSection.jsx:19` na cały pasek zamiast samego
   playera. Panel boczny w rdzeniu zostaje z: **Pozycja ciała → Pozycja →
   Odtwarzanie**, w tej kolejności, każda nadal jako dzisiejszy `Fold`.
   - **Klatki mają widoczne numery** nad znacznikami na timeline (nie
     same kropki) i to samo zaznaczenie synchronizuje się z kliknięciem
     numerowanego znacznika **w scenie 3D** — `FlightPath.jsx` już dziś
     ma klikalne kropki klatek (`onKeySelect`), tu tylko dodajemy numer
     jako etykietę i współdzielone `selectedKey` steruje podświetleniem
     w obu miejscach naraz. Żadnej nowej logiki wyboru.
   - **Skalowanie do wielu klatek** (wzorce w `FlightPathSection`
     potrafią wygenerować kilkadziesiąt punktów, brak twardego limitu):
     przy ≤20 klatkach — pojedyncze, numerowane, klikalne znaczniki na
     timeline. Powyżej — znaczniki zlewają się w nieklikalną kreskę, więc
     zamiast nich pasek gęstości + strzałki ◀/▶ do kroku po jednej klatce
     + rozwijalna, numerowana lista jako fallback do operacji wymagających
     dokładnego indeksu (np. zakres dla wzorca). Próg 20 to stała do
     dostrojenia przy implementacji, nie twardy wymóg.
   - **Suwaki „Pozycja ciała" edytują klatkę, na której stoi playhead**
     paska na dole — dokładnie ten sam mechanizm co dziś
     (`selectedKey`), tylko źródło zaznaczenia przeniesione z Fold-a w
     panelu do paska na dole ekranu.
4. **Foldy nie stają się prawdziwym akordeonem** — zostaje „wiele otwartych
   naraz", dochodzi tylko szybka nawigacja (kotwice) do sekcji.
5. **Formacja** zostaje w panelu bocznym jako krok setupu:
   `open={formationCount === 1}` — rozwinięta dopóki nic nie
   skonfigurowano, zwija się sama po wybraniu 2/4.
6. **Widok** (kamery, linie sędziowskie, wiatr, przełączniki
   szyba/uchwyty/tor/śledzenie) zostaje w rdzeniu jako **zwykły,
   domyślnie zwinięty `Fold`** — bez żadnej szuflady/BottomSheet. Właściciel
   zweryfikował pomysł BottomSheet-a i odrzucił go dla Widoku: „to jest
   zarazem kilka przycisków" — nie warte osobnego mechanizmu. (Koncepcja
   pełnoszerokościowego wysuwanego paska **przeniosła się** na Tor lotu,
   patrz decyzja #3 — tam było to uzasadnione realną potrzebą, tu nie.)
7. **Stały wskaźnik orientacji**: sticky pasek pod nagłówkiem, zawsze
   widoczny niezależnie od scrolla (aktywny flyer + sekcja/klatka +
   licznik zmian).
8. **Interakcje mogą się zmienić**, jeśli poprawiają UX — `StatusBar`,
   `QuickNav` i pasek toru na dole to nowe wzorce, nieobecne dziś w panelu.
9. **Mobile (≤720px)**: istniejąca reguła CSS (cały panel jako dolna
   szuflada, `max-height: 48%`) **zostaje bez zmian** dla panelu bocznego
   — telefon jest drugorzędny (decyzja #2), głębsza weryfikacja tego
   ekranu nie jest w zakresie tej sesji. Otwarte do ręcznego QA: jak pasek
   toru (też zakotwiczony u dołu ekranu) współistnieje wizualnie z
   mobilną szufladą panelu — jeśli się nakładają w nieczytelny sposób,
   to osobna poprawka, nie blokuje tej sesji.
10. **Zakres etapu**: pełne wdrożenie w tej sesji. Przed kodem docelowym —
    klikalna makieta (artifact, kilka iteracji po uwagach właściciela —
    link w historii sesji), **priorytetowo widok desktop**, zatwierdzona.
    Weryfikacja: `npm run build`, `npm run lint`, `npx vitest run`,
    `scripts/verify-poses.mjs`, ręczne QA w przeglądarce (`/browse`,
    desktop + wąskie okno) przed zamknięciem sesji.
11. **„Pozycja ciała" (`PoseTuner`) zostaje w pełni nierozszczuplona** —
    właściciel podkreślił to wprost po zobaczeniu makiety (która z braku
    miejsca pokazywała tylko 3 przykładowe suwaki): realny komponent, z
    pełnym zestawem stawów (tors, barki, łokcie, nadgarstki, biodra,
    kolana, kostki, osobno L/P), przenosi się bez żadnego okrojenia —
    zgodne z decyzją #1 (zero zmian wewnątrz `PoseTuner`).

## Architektura

Cztery nowe, małe komponenty w `src/ui/`. `PoseTuner`, `SavePose`,
`SavedTracks`, `SavedFormations` — bez zmian wewnętrznych, przenoszą się
jako całe bloki. `FlightPathSection` i `AnimationSection` **znikają jako
osobne Fold-y w panelu** — ich odpowiedzialność (lista/wybór klatek,
play/scrub) przejmuje nowy `TrackBar`, złożony z ich już istniejącej
logiki (żadnych nowych algorytmów — `player.seek`, `onKeySelect`,
`onKeyAdd`/`onKeyRemove` to te same propy co dziś).

### `StatusBar.jsx` (nowy, ~30 linii)

Czysto prezentacyjny, dane już są w propsach `ControlPanel`:

```jsx
function StatusBar({ activeFlyer, allFlyers, formationCount, flyerColors, tunedKeyNumber, changed }) {
  // "● Flyer 2 · 3 zmiany" albo "● Wszyscy naraz" gdy formationCount > 1 && allFlyers
}
```

CSS: `position: sticky; top: 0; z-index: 1;` wewnątrz scrollującego
`.panel`, tło jak nagłówek żeby nie prześwitywały sekcje pod spodem.

### `QuickNav.jsx` (nowy, ~20 linii)

Rząd 3 przycisków-kotwic ("Pozycja ciała", "Pozycja", "Odtwarzanie") —
"Tor lotu" nie potrzebuje kotwicy, bo `TrackBar` jest zawsze widoczny na
dole, nie trzeba do niego przewijać. Klik:
`document.getElementById(id).scrollIntoView({ block: 'start', behavior: 'smooth' })`
i, jeśli dana `<details>` ma `open={false}` w lokalnym stanie
użytkownika (przeglądarka pamięta to sama, patrz komentarz w
`ControlPanel.jsx:14`), ustawia `open = true` przez `ref`.

### `TrackBar.jsx` (nowy, ~90 linii) — zastępuje `FlightPathSection` + `AnimationSection` w layoucie

Pełnoszerokościowy pasek, **poza** `<aside className="panel">`, jako
kolejny element flex-column w `App.jsx` (albo wrapperze sceny) —
struktura:

```
<div className="stage">          {/* nowy wrapper, flex-column */}
  <div className="workarea">      {/* nowy wrapper, flex-row, flex:1 */}
    <ControlPanel .../>            {/* dzisiejszy <aside className="panel"> */}
    <Scene .../>                    {/* bez zmian */}
  </div>
  <TrackBar clip={...} selectedKey={...} onSelect={...} onMove={...}
            onAdd={...} onRemove={...} player={...} .../>
</div>
```

- **Chowa się całkiem** gdy `clipDuration(clip) <= 0` (1 klatka) — ten sam
  warunek co dziś `AnimationSection.jsx:19`, tylko na cały pasek:
  `height: 0` + `overflow: hidden`, nie unmount (prostsza animacja,
  zero migotania przy dodaniu drugiej klatki).
- **Minimalizacja** — lokalny `useState` (`minimized`, domyślnie
  `false`), przycisk/uchwyt w nagłówku paska. Zminimalizowany: sam
  nagłówek z podsumowaniem ("Tor lotu · klatka 2/4 · 1,4 s / 4,8 s").
  Rozwinięty: pełna treść. **Nie chowa się do zera** jak przy 1 klatce —
  minimalizacja to wybór użytkownika na start rozwinięty, nie wymóg
  kliknięcia żeby cokolwiek zobaczyć (różni się od odrzuconego
  `BottomSheet` tym, że nie zasłania niczego i nie wymaga otwarcia, żeby
  zacząć pracę).
- **Znaczniki klatek**: `clip.keys.length <= 20` → pojedyncze, numerowane
  przyciski nad suwakiem (`<button>` z numerem, `onClick` woła
  `onSelect(index)` + `player.seek(key.t)`); powyżej progu → pasek
  gęstości (CSS gradient) + rozwijalna numerowana lista (`<details>`,
  reużywa dzisiejszy wzorzec listy klatek) do wyboru po dokładnym
  indeksie.
- **Kroki ◀/▶**: `onSelect(selectedKey - 1)` / `onSelect(selectedKey + 1)`,
  disabled na granicach — nowe, ale trywialne (brak tego dziś w
  `FlightPathSection`, tylko klik w wiersz listy).
- Play/Pauza/Pętla/Tempo — dokładnie z dzisiejszego `AnimationSection`,
  bez zmian w logice.
- `+ Klatka` / `Usuń klatkę` — z dzisiejszego `FlightPathSection`
  (`onAdd`/`onRemove`), reszta tamtej sekcji (suwaki x/y/z/heading,
  wzorce, symetria trasy) **zostaje** tam gdzie jest dziś koncepcyjnie,
  ale renderuje się teraz wewnątrz `TrackBar`, nie osobnego Fold-a —
  wymaga przeniesienia JSX, nie przepisania logiki.

### `FlightPath.jsx` (scena, istniejący plik) — numerki na kropkach klatek

Kropki klatek (`onKeySelect`) dostają widoczną etykietę z numerem
(`<Text>`/`<Html>` z r3f, albo prosty overlay) i klasę/kolor `is-active`
sterowane tym samym `selectedKey`, którym steruje `TrackBar` — jedno
źródło prawdy, dwa miejsca renderu. Kliknięcie kropki w scenie i
kliknięcie znacznika w `TrackBar` to już dziś ten sam callback
(`onKeySelect`/`onSelect`), więc synchronizacja jest automatyczna, nie
wymaga nowego stanu.

### `ControlPanel.jsx` — nowy układ (bez Tor lotu, bez Widok-BottomSheet)

```
<aside className="panel">
  <header>…</header>          {/* bez zmian */}
  <StatusBar … />              {/* nowy, sticky */}
  <QuickNav … />                {/* nowy, 3 cele */}

  <Fold id="section-formacja" title="Formacja" open={formationCount === 1}>…</Fold>

  <Fold id="section-cialo" title="Pozycja ciała" open>…</Fold>   {/* PoseTuner, pełny, bez zmian */}
  <Fold id="section-pozycja" title="Pozycja" open>…</Fold>
  <Fold id="section-gra" title="Odtwarzanie" open>…</Fold>        {/* tylko SavedTracks, bez playera */}
  <Fold id="section-widok" title="Widok">…</Fold>                 {/* zwykły, domyślnie zwinięty */}

  <p className="panel__hint">…</p>
</aside>
```

Zero nowego stanu w `App.jsx` — `minimized` (TrackBar) to jedyny nowy
lokalny stan w całym redesignie, czysto UI, nie wpływa na historię/undo.

### CSS (`tokens.css`)

- `.stage{ display:flex; flex-direction:column; }` `.workarea{ flex:1; min-height:0; display:flex; }`
  — nowe wrappery, zastępują dzisiejsze bezpośrednie dzieci `.app`.
- `.status-bar` (sticky, flex, tło jak `.panel__head`).
- `.quicknav` (rząd małych przycisków, reużywa `.btn.btn--sm`).
- `.trackbar{ flex: none; }` pełna szerokość, `height` animowane
  (`transition: height`) między 0 (1 klatka) / zminimalizowaną / pełną —
  **nie** `position: fixed`/`absolute` jak odrzucony `BottomSheet`, tylko
  normalny blok w przepływie flex-column, dzięki czemu panel boczny nigdy
  się pod nim nie chowa, tylko dzieli z nim wysokość ekranu.
- Media query `@media (max-width: 720px)` przy `.panel` — **bez zmian**
  (decyzja #9); `.trackbar` na mobile bez specjalnej obsługi w tej sesji
  (patrz decyzja #9, otwarte do QA).

## Testowanie

Brak nowej logiki domenowej (przeniesienie istniejących komponentów +
4 proste komponenty prezentacyjne/layoutowe), więc bez nowych testów
jednostkowych — istniejący `54/54 vitest` musi zostać zielony bez zmian
w plikach testowych. Weryfikacja end-to-end: `npm run build`,
`npm run lint`, `scripts/verify-poses.mjs`, potem ręczne QA w
przeglądarce (`/browse`): `TrackBar` znika przy 1 klatce i wraca przy
2+, minimalizacja/rozwinięcie, klik numerowanego znacznika w scenie
zaznacza tę samą klatkę w `TrackBar` i odwrotnie, próg gęstości przy
>20 klatkach (np. wstawić wzorzec „Krąg"), `QuickNav` scrolluje i
otwiera właściwą sekcję, `StatusBar` aktualizuje się przy zmianie
flyera/klatki, panel boczny nigdy nie jest zasłonięty przez `TrackBar`
(sprawdzić przy różnych wysokościach okna), zachowanie na wąskim oknie
(mobile) — przynajmniej brak realnego zepsucia, głębsza poprawka poza
zakresem.
