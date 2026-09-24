# Pasek boczny: Pozycje → Tory → Figury → Sekwencje

**Data:** 2026-09-24 · **Status:** do przeglądu właściciela · **Ścieżka:** architektoniczna
(spec → plan → implementacja) · **Gałąź:** `claude/sekwencja`, wchodzi do PR #10 razem z A2

Makieta zaakceptowana przez właściciela (wersja 4):
https://claude.ai/artifact/E4TNjKodPC7KSTTmgMoVLr. Poprzednie projekty panelu:
`2026-09-14-control-panel-redesign-design.md`, `2026-09-16-panel-waypoint-design.md`.
Model danych: `2026-09-23-sekwencja-figury-design.md` (słownik Pozycja/Tor/Figura/Sekwencja).

## Cel

Pasek boczny służy do **dodawania i zapisywania** wszystkich czterech poziomów
(Pozycja, Tor, Figura, Sekwencja) i do **przechodzenia po powiązaniach** między nimi.
Właściciel pracuje od Pozycji: Belly Flying ma swoje Tory (przód–tył, boki, kwadrat,
obrót). Tor 1-way bywa od razu Figurą. Layout to Tor, w którym ciało zmienia się na
kolejnych waypointach. Figury łączą się w Sekwencję. Zmiennych jest dużo, a panel ma
pomagać nimi sterować, zamiast je ukrywać.

## Stan dziś (zmierzone 2026-09-24, 1440×900)

- Panel stoi w `.workarea` nad `.trackbar` (podłoga 576 px), więc ma **324 px
  wysokości** przy ~2400 px treści.
- Kolejność sekcji jest przypadkowa: Sekwencja, Figura, Sekwencje, Pozycja,
  „Odtwarzanie”. To ostatnie to w rzeczywistości Tory. `QuickNav` prowadzi do 3 z 5
  sekcji.
- Formularze zapisu siedzą pod długimi listami. Edycja szyku (liczba flyerów, miejsce,
  opóźnienie, „Za liderem”) jest w panelu, a reszta edycji w dolnym pasku.

## Ustalenia z właścicielem (2026-09-24)

1. **Zakładki**, nie harmonijka, w kolejności budowania: Pozycje → Tory → Figury →
   Sekwencje.
2. **Zapis na górze zakładki** (karta „W edytorze”), nie przy edycji w dolnym pasku.
3. **Szyk do dolnego paska** (nowa zakładka „Szyk”). Przełącznik flyera trafia do
   nagłówka paska.
4. **Powiązania to zakładki z filtrem kontekstu**, nie drzewo ani kolumny. Powiązania są
   wiele-do-wielu: Tor używa kilku Pozycji, a Pozycja jest w wielu Torach. Drzewo
   pokazywałoby więc te same rekordy pod kilkoma rodzicami.
5. **Kontekst ma sterować**, nie tylko filtrować: „+ Nowy Tor z Pozycją”, „→ Figura”.
6. **Tylko desktop.** Telefon służy do oglądania i odtwarzania, a panel działa tam jak
   dziś.
7. **Wchodzi do PR #10**, wdrożenie razem z A2.

## Wymagania

### Układ (L)

- **L1.** Na desktopie panel ma pełną wysokość okna. `ControlPanel` wychodzi z
  `.workarea`: `.app` to wiersz `[panel | kolumna (scena + TrackBar)]`, a dolny pasek
  ma szerokość sceny. Wysokości dolnego paska nie ruszamy.
- **L2.** Zwijanie: « w nagłówku zwija panel do wąskiego paska (~46 px) z czterema
  pionowymi zakładkami i kropkami zmian. » albo klik w zakładkę rozwija go na tej
  zakładce. Zwinięcie to klasa CSS, więc zawartość zostaje zamontowana, a wpisane
  nazwy i Ctrl+S (Z4) działają dalej. Stan (zwinięty, aktywna zakładka) trzymamy w
  `localStorage` w `try/catch`. Pusty albo zablokowany storage daje domyślne wartości:
  rozwinięty panel na zakładce Pozycje.
- **L3.** Nagłówek mieści się w jednej linii: „tunnel.lab”, pod spodem „Chamber
  ⌀ 4,27 m”, obok przycisk «.
- **L4.** Telefon nie dostaje projektu. Panel jest szufladą spod ☰ nad paskiem toru, jak
  dziś, z tymi samymi zakładkami w środku. Zwijania do paska na telefonie nie ma.
  Istniejące e2e telefonu mają przechodzić.

### Zakładki i karty (Z)

- **Z1.** Cztery zakładki w tym samym wzorcu co `TrackBar`: `role="tablist"`,
  `role="tab"`, `aria-selected`, `aria-controls` i `role="tabpanel"`. Pod nazwą jest
  liczba rekordów, a przy filtrze liczba powiązanych (R3). Kropka oznacza niezapisane
  zmiany (Z6).
- **Z2.** Wszystkie cztery panele są zamontowane naraz, nieaktywne z atrybutem `hidden`,
  więc stan formularzy przeżywa przełączenie zakładki.
- **Z3.** Każda zakładka ma ten sam układ. Na górze karta **„W edytorze”**: co jest teraz
  w edytorze, status zmian, pola zapisu i główny przycisk. Pod nią **biblioteka**.
  - **Pozycje.** Karta:
    - pozycja aktywnego waypointu (z „P#n” przy >1 flyerze) i licznik `changed`
      („3 zmiany”);
    - nazwa i kategoria (dzisiejsze `CATEGORIES`; orientację zamiast kategorii wprowadza
      Task 12);
    - „Aktualizuj / Zapisz nową / Nadpisz” i „Eksportuj plik” jak w `SavePose`;
    - Cue’y zwinięte w `<details>`;
    - link „Tory tej Pozycji (n) ›”.

    Biblioteka: szukajka, lista i × przy własnych. Klik w nazwę ustawia pozycję na
    zaznaczonym waypoincie, jak dziś.
  - **Tory.** Karta:
    - Tor aktywnego flyera („Tor flyera P#n” przy >1);
    - status: „niezapisany”, „bez zmian” albo „zmiany niezapisane” (porównanie z
      `savedClipByFlyer`);
    - nazwa i „Aktualizuj / Zapisz nowy tor / Nadpisz”; w kroku Sekwencji tylko nowa
      nazwa, jak dziś `newOnly`;
    - „→ Figura” (K2), gdy Tor jest zapisany i bez zmian.

    Biblioteka: szukajka, lista z oznaczeniem „P#n” przy Torach, które są w edytorze,
    i ×. Klik w nazwę wczytuje Tor do aktywnego flyera.
  - **Figury.** Karta:
    - „n-way”, a pod spodem Tory flyerów ze statusem; przy brakującym link
      „Zapisz w Torach ›”, który przełącza zakładkę na Tory i aktywnego flyera na ten
      slot;
    - nazwa, kod, grupa, dyscypliny i zapis; warunek zapisu jak dziś
      (`canSaveFormation`), a w kroku Sekwencji blokada jak dziś;
    - notka z linkiem do zakładki „Szyk”.

    Biblioteka: filtry grupy i n-way, „Kopiuj” albo ×. Gdy Sekwencja jest otwarta,
    wiersze mają „+”, a nad listą pasek „„+” wstawia po kroku k w „…” · Sekwencja ›”.
  - **Sekwencje.** Karta to dzisiejszy `SequenceEditor`: kroki, ostrzeżenia, zapis,
    Nowa, Zamknij. Biblioteka to `SavedSequences`.
- **Z4.** Ctrl+S (⌘S) klika główny przycisk zapisu karty otwartej zakładki, z tymi
  samymi strażnikami (wyłączony przycisk, potwierdzenie nadpisania). Działa też przy
  zwiniętym panelu i w polu tekstowym. `preventDefault` zawsze, żeby przeglądarka nie
  zapisywała strony. Enter w polu nazwy działa jak dziś.
- **Z5.** Zakładka przełącza się sama:
  - otwarcie Sekwencji albo „Nowa sekwencja” przełącza na Sekwencje;
  - „+ Dodaj Figurę” przełącza na Figury;
  - „Zapisz w Torach ›” przełącza na Tory i ustawia flyera.

  Chwyt kończyny albo waypointu w scenie zakładki nie przełącza.
- **Z6.** Kropka zmian:
  - Pozycje: `changed > 0`;
  - Tory: któryś flyer ma Tor różny od odniesienia, liczonego tak jak dzisiejszy
    strażnik `beforeunload` (`savedClipByFlyer ?? startClipByFlyer`); w otwartym kroku
    Sekwencji kropka Torów milczy, zmiany kroku pokazuje kropka Sekwencji;
  - Sekwencje: `dirtySequence`;
  - Figury: bez kropki. `ponytail:` zmian szyku dziś nikt nie śledzi; dodać, gdy
    zabraknie.

### Powiązania (R)

- **R1.** Graf liczymy na froncie z danych bibliotek (API już zwraca `data`, bez zmian
  po stronie serwera):
  - Tor → Pozycje przez `waypoints[].poseId`;
  - Figura → Tory przez `flyers[].clipId`;
  - Sekwencja → Figury przez `steps[].figure`.

  Duplikaty liczą się raz (Tor użyty przez dwóch flyerów tej samej Figury). Lokalne
  wersje kroków (`steps[].local`) nie tworzą powiązań. `ponytail:` to warianty kroku,
  nie rekordy biblioteki; dodać, gdy zabraknie. Kod leży w module czystych funkcji
  `src/data/relations.js`.
- **R2.** Pod każdym wierszem biblioteki są linki:
  - w dół „‹ n Pozycji / Torów / Figur” (wszędzie poza Pozycjami);
  - w górę „w n Torach / Figurach / Sekwencjach ›” (wszędzie poza Sekwencjami);
  - przy zerze w górę „nieużyty” albo „nieużyta”, bez linku.

  Link ustawia filtr (R3) na ten rekord i przełącza na sąsiednią zakładkę w kierunku
  linku.
- **R3.** Filtr jest jeden naraz i stoi nad zakładkami: poziom, nazwa i ×.
  - Pozostałe zakładki pokazują tylko rekordy powiązane, przechodnio przez kolejne
    poziomy, w górę i w dół. Przykład: Pozycja → Tory z nią → Figury z tymi Torami →
    Sekwencje z tymi Figurami.
  - Zakładka źródła pokazuje wszystko, a rekord źródła jest wyróżniony.
  - Liczby na zakładkach liczą powiązane.
  - Nagłówek biblioteki mówi „Z tą Pozycją · n” i ma link „pokaż wszystkie”.
- **R4.** Filtr nie zmienia edytora. Klik w nazwę wiersza robi to, co dziś.
- **R5.** Filtr żyje w stanie panelu: nie w historii Ctrl+Z i nie w `localStorage`. Gdy
  rekord źródła znika z biblioteki (usunięty), filtr znika razem z nim.
- **R6.** Filtry Figur (grupa, n-way) i filtr powiązań łączą się przez AND.

### Kontekst steruje (K)

- **K1.** Przy filtrze Pozycji zakładka Tory ma „+ Nowy Tor z „X””. Aktywny flyer dostaje
  nowy Tor z jednym waypointem w tej Pozycji, zbudowany jak `DEFAULT_FLYER`
  (`emptyClip()`, stopy na ziemi dla „door”, kurs wejścia), i zmienia się tylko jego
  slot. To jedna zmiana w historii, więc Ctrl+Z wraca, tak jak dziś przy wczytaniu Toru.
  Dolny pasek przechodzi na zakładkę „Waypoint”.
- **K2.** „→ Figura” przy Torze (w bibliotece i w karcie) ustawia liczbę flyerów na 1 i
  Tor w P#1, przełącza na zakładkę Figury i podpowiada nazwę Figury z nazwy Toru. To
  jedna zmiana w historii. Bez pytania, bo Ctrl+Z wraca, jak przy dzisiejszym wczytaniu
  Toru i zmianie liczby flyerów.
- **K3.** „+” do Sekwencji działa jak dziś.

### Dolny pasek (B)

- **B1.** `TrackBar` dostaje zakładkę „Szyk” po „Waypoint”. Przenosimy do niej 1:1 z
  `ControlPanel`:
  - liczbę flyerów (1/2/4);
  - miejsce w szyku aktywnego flyera (Bok x, Głąb z) i opóźnienie;
  - „Za liderem” z Δ;
  - ostrzeżenia `offLeader`;
  - notkę blokady w kroku.

  Etykiety i role grup zostają, więc lokatory e2e dalej je znajdą.
- **B2.** Przełącznik flyera trafia do nagłówka paska: P#1…P#n z kolorami i „Wszyscy
  naraz”. Jest widoczny przy >1 flyerze, niezależnie od zakładki i od zwinięcia panelu.
  Przełącznik w okruszkach otwartego kroku (A2, M3) zostaje bez zmian.
- **B3.** Widok Sekwencji (`SequenceBar`) zostaje bez zmian.

### Znika (X)

- **X1.** `StatusBar`: waypoint jest w nagłówku paska, a zmiany w kartach.
- **X2.** `QuickNav` i `Fold`-y panelu: zastępują je zakładki.
- **X3.** Sekcja „Odtwarzanie” (Tory) i trzywierszowy nagłówek.
- Podpowiedź o uchwytach zostaje, małym tekstem na dole panelu.

## Poza zakresem

- Wysokość dolnego paska. Przy rozwiniętym pasku scena nadal ma ~324 px na ekranie
  900 px. To osobny temat, jeśli będzie przeszkadzać.
- Tryb „tylko do oglądania” na telefonie.
- shadcn/ui i Tailwind: projekt zostaje przy `tokens.css`.
- Orientacja zamiast kategorii w zapisie Pozycji (Task 12, etap B).
- Strzałki klawiatury między zakładkami (dolny pasek też ich nie ma; Tab działa).
- Śledzenie zmian Figury (Z6).

## Testy

- **Jednostkowe** `src/data/relations.test.mjs`:
  - przechodniość w górę i w dół przez trzy poziomy;
  - wiele-do-wielu: Tor z trzema Pozycjami wychodzi pod każdą z nich;
  - zero powiązań daje „nieużyty”;
  - Tor użyty dwa razy w jednej Figurze liczy się raz;
  - osierocony slug (rekord usunięty albo cudzy) nie wywraca grafu.
- **e2e (desktop):**
  - przestawić selektory: `#section-formacja` na zakładkę Figury i dolny pasek
    „Szyk”, `.status-bar__changed` na status karty, `openStudio`
    (`#panel .panel__stack .row__main`) na bibliotekę Pozycji;
  - nowe scenariusze:
    - panel ma wysokość okna;
    - Ctrl+S zapisuje Tor z karty;
    - zwinięcie i rozwinięcie zachowuje wpisaną nazwę;
    - filtr Pozycji zostawia w Torach tylko powiązane, a × go zdejmuje;
    - „→ Figura” tworzy Figurę 1-way z Toru i da się ją zapisać.
- **Telefon:** istniejące e2e mają przechodzić bez zmian scenariuszy.
- **QA ręczne właściciela** razem z pięcioma punktami A2 z handoffu.

## Wdrożenie

Bez migracji i bez zmian API. Wchodzi do PR #10, CI wdraża A2 i panel razem po
scaleniu do `main`.
