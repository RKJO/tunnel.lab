# Pasek boczny v2: Pozycje i Tory razem, jawny zapis, kategorie z admina, zwarte biblioteki

**Data:** 2026-09-25 · **Status:** do przeglądu właściciela · **Ścieżka:** architektoniczna
(spec → plan → implementacja) · **Gałąź:** `claude/sekwencja`, wchodzi do PR #10

Uzupełnia spec v1 `2026-09-24-pasek-boczny-design.md`, wdrożony w całości na tej gałęzi.
Zostaje wszystko, co v1 ustalił, a czego właściciel po QA nie podważył: karta „W edytorze” z
zapisem na górze, filtr powiązań, Ctrl+S, kropki zmian, zwijanie, pełna wysokość okna i Szyk w
dolnym pasku. Wymagania v1 obowiązują dalej, poza tymi, które zmienia tabela „Zmiany względem v1”.

- Makieta v5 (klikalna, dane przykładowe, 29 Pozycji):
  `/tmp/claude-1001/-home-rjozwiak-workspace-priv-tunnel-lab/c75c7cd7-0419-495d-b8ba-efed43c327f1/scratchpad/panel-v2/pasek-v5.html`.
  Do opublikowania jako artefakt obok v4 (https://claude.ai/artifact/E4TNjKodPC7KSTTmgMoVLr).
- Plan: `docs/superpowers/plans/2026-09-25-pasek-boczny-v2.md`.

## Uwagi właściciela (QA 2026-09-25) i jak je czytamy

| # | Uwaga (skrót) | Odczytanie | Decyzja |
|---|---|---|---|
| 1 | „Tor zawsze dotyczy Pozycji, może jedna zakładka” | Budując Tor, co chwilę przełączasz Pozycje ↔ Tory | D1: jedna zakładka „Pozycje i Tory” |
| 2 | „Aktualizacja, ale z jednej Pozycji mogę zrobić nową” | Dziś nową robi się tylko wpisaniem innej nazwy | D2: „Aktualizuj” i „Zapisz nową” osobno, też dla Toru |
| 3 | „Kategoria w liście rozwijanej, dodawanie w adminie” | Słownik w bazie jak `Discipline` | D3: `PoseKind` z orientacją, teraz w PR #10 |
| 4 | „Biblioteka kompaktowa: nazwa, w ilu użyta, × w jednej linii” | Wiersz w jednej linii we wszystkich czterech | D4: liczby w kolumnach z nagłówkiem |
| 4b | „Narysuj wszystkie Pozycje statyczne, poprawię je” | Osobny tor pracy (inny agent, `src/poses/`) | D7: projekt dźwiga ~30 Pozycji, seed później |
| 5 | „Ograniczyć po kategoriach: belly, back, HD, HU” | Chipy nad biblioteką | D5: chipy kategorii, wspólne dla Pozycji i Torów |
| 6 | „Tory kompaktowo; „→ Figura” może być samą strzałką; Tory tej Pozycji albo wszystkie” | Wiersz Toru w jednej linii; przełącznik zakresu | D6: „→” jako ikona; zakres to istniejący filtr powiązań |
| 7 | „Figury też kompaktowo, łatwiej przeglądać” | Mniej rzędów filtrów, grupowanie | D6: szukajka, lista rozwijana grupy, segment n-way |

Rewizje odczytania kontrolera:

- **Pkt 1.** Zakładka jest jedna, ale poziomów danych dalej jest cztery. Pozycje i Tory nie
  lądują w jednej przewijanej liście. Karta pokazuje oba stany edytora naraz, a biblioteka
  przełącza się między Pozycjami a Torami.
- **Pkt 3.** Kategoria z admina nie zastępuje orientacji. Każda kategoria wskazuje jedną z
  orientacji, które zna fizyka. Kategoria siedzi w nowym polu `kind`, bo stare pole `category`
  musi dalej czytać stary front po rollbacku.
- **Pkt 6.** „Tory tej Pozycji albo wszystkie” już istnieje jako filtr powiązań („Tory tej
  Pozycji (n) ›” w karcie, liczba w wierszu Pozycji, „pokaż wszystkie”). Nie dokładamy drugiego
  przełącznika zakresu.

## Decyzje

### D1. Jedna zakładka „Pozycje i Tory”

**Rekomendacja.** Są trzy zakładki: „Pozycje i Tory”, „Figury”, „Sekwencje”. We wspólnej
karta „W edytorze” ma dwie części, Pozycję zaznaczonego waypointu i Tor aktywnego flyera. Pod
kartą stoi przełącznik biblioteki „Pozycje | Tory”.

**Dlaczego.**
- Tor to waypointy z Pozycjami. Budując go, wybierasz Pozycję na każdy waypoint i zapisujesz
  Tor. W v1 każda zmiana Pozycji wymagała dwóch przełączeń zakładki, a teraz żadnego.
- Karta mówi naraz, co jest w edytorze: „Tor Belly kwadrat · zmiany” i „Pozycja Belly Flying ·
  3 zmiany”.
- Biblioteki się przełączają, a nie stoją jedna pod drugą. 30 Pozycji nad 15 Torami zepchnęłoby
  Tory poza ekran, a osobno przewijana lista w przewijanym panelu to znany antywzorzec.
- Poziomy danych zostają cztery. `relations.js`, filtr powiązań i klucz `tunnel.panel` się nie
  zmieniają, a zapisane id zakładek z v1 (`poses`, `tracks`) dalej są poprawne.
- Wiele-do-wielu nie przeszkadza. Karta pokazuje Pozycję jednego waypointu, a „Tory tej
  Pozycji” to filtr, który uwzględnia Tory z kilkoma Pozycjami.

**Ctrl+S.** Gdy piszesz w części karty (np. nazwę nowej Pozycji), Ctrl+S zapisuje tę część.
Bez fokusu w karcie cel wskazuje dolny pasek: na „Pozycja ciała” Pozycja, na każdej innej
zakładce Tor. Pasek już dziś przełącza się sam na „Pozycja ciała” przy chwycie kończyny i na
„Waypoint” przy chwycie waypointu, więc cel idzie za tym, co robisz: ciało albo tor. Tylko
przycisk celu jest wypełniony i ma obok znaczek `Ctrl+S`, więc skrót nie działa po cichu.

**Koszt, jeśli źle.** Powrót do dwóch zakładek zmienia sam układ `ControlPanel`, bo stan już ma
cztery poziomy. To mniej więcej jeden task. Jeśli reguła Ctrl+S okaże się zła, zmieniamy jedną
linię `saveTarget` na „zawsze Tor”.

### D2. Zapis: „Aktualizuj „X”” albo „Zapisz nową” na bazie tej

**Rekomendacja.** Każda część karty ma dwie jawne drogi. „Aktualizuj „X”” zapisuje zawsze
wczytany, własny rekord. Pole nazwy z „Zapisz nową” (dla Toru „Zapisz nowy tor”) tworzy nowy
rekord z tego, co jest w edytorze, a oryginał zostaje bez zmian. Pozycja z katalogu i cudza
Pozycja mają tylko drugą drogę. Pozycja i Tor dzielą jeden komponent `SaveActions`.

**Dlaczego.**
- Serwer robi upsert po nazwie, więc v1 zgadywał akcję z wpisanej nazwy. Właściciel tego nie
  odkrył, a z tego samego mechanizmu wziął się błąd I1 z końcowego review, gdzie Ctrl+S nadpisał
  Tor po cudzej nazwie w polu.
- Gdy „Aktualizuj” jest przypięte do wczytanego rekordu, ta klasa błędów znika.
- Obie części stoją w jednej karcie, więc muszą działać tak samo.

**Koszt, jeśli źle.** Każda część ma o jeden rząd więcej (~38 px). Cofnięcie to przywrócenie
logiki v1 w jednym komponencie.

### D3. Kategoria Pozycji: słownik `PoseKind`, teraz w PR #10

**Rekomendacja.**
- Tabela `PoseKind` (`slug`, `name`, `orientation`, `order`) w adminie, jak `Discipline`.
  Seed ma pięć wpisów: belly, back, head-up, head-down, door.
- `Pose.kind` to FK z `null=True` i `PROTECT`, poza `data`. API oddaje i przyjmuje go jako slug.
- `Pose.clean()` wpisuje w starą `category` (kolumnę i `data.category`) orientację kategorii
  przełożoną na starą listę (`head-up → sit`).
- Front grupuje, filtruje i pokazuje select po `kind`, a gdy go brak, po `orientationOf(pose)`.
  Fizyka czyta `orientationOf(pose)` jak dziś.

**Dlaczego teraz.** Właściciel o to prosi, a ryzyko jest małe:
- migracja `0007` tylko dodaje: nowa tabela, seed i kolumna FK z `null`;
- żaden istniejący wiersz nie jest przepisywany;
- JSON Schema, `validate_pose` i walidator `definePose` się nie zmieniają, bo `data.category`
  zostaje na starej liście;
- stary serwer po rollbacku nie widzi nowej kolumny (INSERT bez niej daje NULL), a stary front
  (także `main` sprzed A1, który zna tylko `belly, back, sit, head-down, dynamic, door`) czyta
  każdą Pozycję.

**Jak kategoria z admina trafia do fizyki.** Admin wybiera orientację kategorii z listy belly,
back, head-up, head-down, door. Serwer przepisuje ją do `category`, a front czyta ją przez
`orientationOf` (`sit → head-up`). Przykład: „Knee fly” z orientacją head-up leci jak sit, a
„Door” stoi na ziemi.

**Czego nie ma.** Nie ma orientacji `side`, bo stara `category` jej nie uniesie. Nie ma też zapisu
`data.orientation`. Obie rzeczy wracają z Taskiem 12, który po tej zmianie jest mniejszy (sekcja
„Wdrożenie”).

**Koszt, jeśli źle.**
- W kodzie są dwa pojęcia: `kind` (kategoria w UI) i `category` (lustro orientacji dla starego
  kodu). Opisujemy to w modelu i w handoffie. Task 12 zamieni `category` na `orientation`.
- Jeśli właścicielowi chodziło tylko o orientacje, tabela nie szkodzi: pięć wpisów z seedu to
  właśnie orientacje.

### D4. Zwarte wiersze: liczby w kolumnach z nagłówkiem

**Rekomendacja.** Wiersz ma jedną linię i 28 px wysokości: nazwę, liczby powiązań w kolumnach i
akcje. Nad listą stoi nagłówek kolumn: „Tory›” dla Pozycji, „‹Poz Fig›” dla Torów, „‹Tory Sekw›”
dla Figur i „‹Fig” dla Sekwencji. Klik w liczbę ustawia filtr powiązań jak link v1. Słowa v1
(„w 4 Torach”) zostają w nazwie dostępnej.

**Dlaczego.** Tory i Figury mają po dwa powiązania. Słownie („‹ 3 Pozycje”, „w 2 Figurach ›”)
nie mieszczą się w ~250 px obok nazwy. Z liczbami nazwa Toru ma ~146 px, ze słowami ~70 px.
Nagłówek tłumaczy kolumny raz na listę, a nie w każdym wierszu. W makiecie liczby stoją pod sobą
i dają się czytać jak tabela.

**Koszt, jeśli źle.** Jeśli liczby okażą się dla właściciela za mało czytelne, liczba w wierszu
Pozycji wraca do słów („w 4 Torach ›”), bo tam jest jedno powiązanie i słowa się mieszczą. To
zmiana markupu i CSS.

### D5. Chipy kategorii we wspólnej zakładce

**Rekomendacja.**
- Chipy kategorii stoją raz pod przełącznikiem biblioteki i działają w obu widokach.
- Pozycje filtrują po kategorii. Tory zostają te, które mają Pozycję tej kategorii na którymś
  waypoincie.
- Chip to przełącznik: jeden wybrany naraz, drugi klik go zdejmuje, a bez wybranego widać
  wszystko.
- Filtr powiązań, chip i szukajka łączą się przez AND.
- Figury zostają przy swoich filtrach (grupa, n-way, D6), a Sekwencje nie mają żadnego.

**Dlaczego.** Właściciel wymienił belly, back, HD i HU, czyli pięć kategorii z seedu. Wspólne
chipy dają „Tory belly” bez szukania ich po jednym, co odpowiada też na pkt 6.

**Koszt, jeśli źle.** Gdy admin doda dużo kategorii, chipy zawiną się do drugiego rzędu, co jest
dopuszczalne. Gdyby trzeba było kilku chipów naraz, to mała zmiana stanu (Set zamiast slugu).

### D6. Tory i Figury zwarte

**Tory.**
- Wiersz ma nazwę, „‹Poz”, „Fig›”, ikonę „→” (nowa Figura 1-way z Toru, `aria-label` „Figura z
  Toru „X””) i ×.
- „+ Nowy Tor z „X”” stoi zawsze nad listą. X to Pozycja z filtra, a bez filtra Pozycja
  zaznaczonego waypointu.
- W karcie Toru zostaje tekst „→ Figura”.

**Figury.**
- Szukajka po nazwie i kodzie.
- W jednym rzędzie lista rozwijana grupy (dziś 11 chipów w trzech rzędach) i segment n-way
  „way 1 2 4”.
- Lista pogrupowana po grupie.
- Wiersz: „kod · nazwa · 2-way · ‹Tory · Sekw›”, a na końcu × albo ikona kopii.

**Sekwencje.** Grupy po n-way, a wiersz: „nazwa · 6 kroków · ‹Fig”.

**Dlaczego.** Wybór wzorca idzie za liczbą opcji. Dla 2–5 opcji lepszy jest segment, bo widać
wszystkie od razu, a dla 10 grup lista rozwijana, bo nie zjada trzech rzędów. Grupowanie daje
strukturę bez kolumny metadanych.

**Koszt, jeśli źle.** Lista rozwijana wymaga dwóch kliknięć zamiast jednego przy zmianie grupy.
Chipy łatwo przywrócić.

### D7. Pozycje statyczne: ~30 w katalogu teraz, seed do bazy później

**Rekomendacja.** Inny agent pisze teraz ~25 szkiców w `src/poses/<orientacja>/` z `category`
równą slugowi orientacji. W panelu szkice stoją w grupach kategorii (przez `orientationOf`), bez
× i z samym „Zapisz nową”. Grupy, chipy i szukajka wystarczają na 30 wierszy. Seed bazy to
osobny krok po poprawkach właściciela (sekcja „Później”).

**Koszt, jeśli źle.** Przy ~100 Pozycjach grupy zrobią się długie i trzeba będzie je zwijać albo
wirtualizować listę. Dziś to YAGNI.

## Wymagania

### Jedna zakładka Pozycji i Torów (J)

- **J1.** Zakładki są trzy: „Pozycje i Tory”, „Figury” i „Sekwencje”, we wzorcu z v1 (Z1). Id:
  - `panel-tab-tracks` i `panel-tracks` dla wspólnej;
  - `panel-tab-figures` i `panel-tab-sequences` jak dotąd.
- **J2.** Stan panelu:
  - `tab` trzyma poziom (`poses`, `tracks`, `figures`, `sequences`), jak w v1;
  - zakładkę daje `tabOf(level)`: `poses` i `tracks` to wspólna;
  - nowe pole `lib` (`poses` albo `tracks`) pamięta ostatni widok biblioteki wspólnej zakładki;
  - `tunnel.panel` w `localStorage` ma kształt v1 plus `lib`, więc zapis z v1 wczytuje się bez
    zmian, a śmieci dają domyślne: `poses`, rozwinięty panel.
- **J3.** Karta „W edytorze” wspólnej zakładki to jedna `.card` z dwiema częściami (bez karty w
  karcie). Nagłówek: „W edytorze · P#n · waypoint k/N” (P#n przy >1 flyerze). Części idą po kolei:
  Pozycja u góry, Tor pod nią, bo Tor zawsze dotyczy tej Pozycji (decyzja właściciela
  2026-09-25):
  - `section#card-pose` z `aria-label="Pozycja w edytorze"`: poziom „Pozycja”, nazwa, licznik
    zmian, „Kategoria” (KT7), zapis wg A, „Tory tej Pozycji (n) ›”, „Eksportuj plik” i Cue’y w
    `<details>`;
  - `section#card-track` z `aria-label="Tor w edytorze"`: poziom „Tor”, nazwa albo „Nowy tor”,
    status („niezapisany”, „zmiany” z `title` „Zmiany niezapisane”, „bez zmian”), zapis wg A i
    „→ Figura”, gdy Tor jest zapisany i bez zmian (v1 K2).
- **J4.** Pod kartą stoi przełącznik biblioteki „Pozycje n | Tory n”:
  - to segment, a nie zakładki z kreską, bo to drugi poziom nawigacji;
  - `role="tablist"` z `aria-label="Biblioteka"`, przyciski `lib-tab-poses` i `lib-tab-tracks`,
    panele `lib-poses` i `lib-tracks`;
  - obie biblioteki są zamontowane, nieaktywna ma `hidden` (Z2), a CSS ma regułę `[hidden]`;
  - każdy przycisk ma licznik (liczy filtr powiązań) i własną kropkę (`changed > 0` albo zmiany
    Toru).
- **J5.** Kliki działają jak w v1. Klik w Pozycję ustawia ją na zaznaczonym waypoincie, a klik w
  Tor wczytuje go do aktywnego flyera.
- **J6.** Ctrl+S (⌘S) we wspólnej zakładce klika `[data-save]` w jednej części karty:
  - fokus w części karty (pole nazwy, lista kategorii, przyciski) wybiera tę część;
  - bez fokusu w karcie i z dolnym paskiem na „Pozycja ciała” (`cialo`): `#card-pose`;
  - bez fokusu w karcie i z dolnym paskiem na każdej innej zakładce: `#card-track`.

  Fokus śledzi `onFocus`/`onBlur` na częściach karty, a cel liczy czysta funkcja
  `saveTarget(level, barTab, focused)`. Figury i Sekwencje działają jak w Z4. Strażnicy z v1
  zostają: wyłączony przycisk, potwierdzenie nadpisania, `preventDefault` zawsze i `e.repeat`.
  Działa też przy zwiniętym panelu.
- **J7.** Cel Ctrl+S widać:
  - tylko jego przycisk ma `btn--primary`, a drugi zapis w karcie to zwykły `btn`;
  - obok celu stoi `<kbd>` z tekstem „Ctrl+S” albo „⌘S” na Macu, z `aria-hidden`;
  - przycisk celu ma `aria-keyshortcuts="Control+S Meta+S"`.
- **J8.** Kropka i liczby:
  - kropka wspólnej zakładki świeci, gdy zmiany ma Pozycja (`changed > 0`) albo Tor (Z6 v1);
  - pod nazwą zakładki stoi „n · m” (Pozycje · Tory), a przy filtrze liczby powiązanych
    (`aria-label` „n Pozycji, m Torów”);
  - zwinięty pasek ma trzy zakładki, a klik we wspólną otwiera ostatni widok biblioteki.
- **J9.** „+ Nowy Tor z „X”” stoi zawsze nad biblioteką Torów. X to Pozycja z filtra powiązań,
  gdy filtr jest na Pozycji, a w innym wypadku Pozycja zaznaczonego waypointu. Działa jak v1 K1:
  jedna zmiana w historii i pasek przechodzi na „Waypoint”.
- **J10.** Kod wołający się nie zmienia. `setTab('tracks')` („Zapisz w Torach ›”) otwiera
  wspólną zakładkę na Torach, a `setTab('figures')` i `setTab('sequences')` działają jak dotąd.
  Link powiązań z poziomem docelowym `poses` albo `tracks` przełącza widok biblioteki.

### Zapis: Aktualizuj albo nowa na bazie tej (A)

- **A1.** Każda część karty ma dwie drogi:
  - „Aktualizuj „X”” zapisuje zawsze wczytany, własny rekord pod jego nazwą i nie zależy od pola;
  - pole nazwy z przyciskiem „Zapisz nową” (Pozycja) albo „Zapisz nowy tor” (Tor) tworzy nowy
    rekord z tego, co jest w edytorze; oryginał zostaje, a pole startuje puste.
- **A2.** Gdy wpisana nazwa trafia w inny własny rekord, przycisk mówi „Nadpisz „Y””, jest żółty
  (`btn--warn`) i pyta, jak w v1.
- **A3.** Bez wczytanego własnego rekordu jest tylko pole i przycisk nowego:
  - Pozycja z katalogu (`custom` false) dostaje notkę „Pozycja z katalogu: zapiszesz ją tylko jako
    nową.”;
  - cudza Pozycja (`mine === false`) dostaje notkę „Cudza Pozycja: zapiszesz ją jako swoją nową.”;
  - Tor niezapisany albo po „+ Nowy Tor” nie ma notki.
- **A4.** Trafienia nazwy liczymy tylko wśród rekordów z bazy. Szkic z katalogu o tej samej
  nazwie nie daje „Nadpisz”, bo plik zostaje w repo.
- **A5.** W kroku Sekwencji Tor zapisuje się tylko jako nowy: „Zapisz jako nowy Tor”, bez
  „Aktualizuj”, a zajęta nazwa blokuje przycisk (v1 `newOnly`).
- **A6.** Główny zapis części (`data-save`, cel Ctrl+S) to:
  - przycisk nowego, gdy pole nazwy nie jest puste, bo wpisana nazwa oznacza zamiar nowego;
  - „Aktualizuj”, gdy pole jest puste, a rekord wczytany;
  - przycisk nowego, gdy wczytanego rekordu brak.

  Enter w polu nazwy zapisuje nowy rekord.
- **A7.** Zapis w toku blokuje oba przyciski i pokazuje „Zapisywanie…”. Błąd zostawia wpisaną
  nazwę, a baner i kopia awaryjna działają jak dziś.
- **A8.** Po udanym „Zapisz nową” nowy rekord jest wczytany (jak w v1). Karta pokazuje wtedy
  „Aktualizuj „nowa””, a pole jest puste.

### Kategorie Pozycji (KT)

- **KT1.** Model `PoseKind`, słownik jak `Discipline`:
  - `slug` (unikalny, ≤ 40), `name` (≤ 40), `orientation` z wyborem belly, back, head-up,
    head-down, door, `order`;
  - w adminie `slug` wypełnia się z nazwy (`prepopulated_fields`);
  - `verbose_name` to „kategoria pozycji”, a liczba mnoga „kategorie pozycji”.
- **KT2.** Migracja `0007` seeduje: belly „Belly”, back „Back”, head-up „Head up”, head-down „Head
  down”, door „Door”. Orientacja każdego wpisu to jego slug, `order` od 1 do 5. `side` pomijamy
  (D3).
- **KT3.** `GET /api/pose-kinds/` jest tylko do odczytu i dostępny dla każdego, jak dyscypliny.
  Zwraca `[{ slug, name, orientation, order }]` posortowane po `order` i `slug`.
- **KT4.** `Pose.kind` to FK do `PoseKind` z `null=True`, `blank=True`, `on_delete=PROTECT` i
  `related_name="poses"`, poza `data`. W API:
  - `kind` jest slugiem albo `null`, a nieznany slug daje 400;
  - zapis bez `kind` (stary front) nie zmienia `kind` rekordu;
  - kategorii w użyciu nie da się usunąć.
- **KT5.** `Pose.clean()` przy ustawionym `kind` wpisuje w `category`, a przez nią w
  `data.category`, orientację kategorii przełożoną na starą listę (`head-up → sit`, reszta bez
  zmian). Kolumna `orientation` liczy się z tego jak dziś. `kind` wygrywa z `category` przysłaną
  przez klienta. Kategoria zmieniona w adminie poprawia więc też fizykę.
- **KT6.** Na froncie kategorię Pozycji daje `kindOf(pose, kinds)`:
  - najpierw `pose.kind`, gdy jest w słowniku;
  - potem `orientationOf(pose)`, gdy taki slug jest w słowniku (stare `sit → head-up`,
    `dynamic → belly`, szkice z `category: 'head-up'`, kategoria z admina przy liście zapasowej);
  - w innym wypadku grupa „Inne” (`OTHER`).

  Fizyka, `schema.js`, JSON Schema i `validate_pose` bez zmian.
- **KT7.** Karta Pozycji ma `<select>` z widoczną etykietą „Kategoria” i
  `aria-label="Kategoria pozycji"`, z opcjami w kolejności `order`. `kindLabel` porównuje slug
  kategorii z jej orientacją (nie nazwę): gdy się różnią, etykieta dostaje dopisek, np. „Eagle
  (head up)”. Wstępnie wybrana jest `defaultKind(pose, kinds)`: kategoria Pozycji, a gdy jej
  brak w słowniku, pierwsza z tą samą orientacją.
- **KT8.** Zapis wysyła `kind` (slug) i `category = legacyCategory(kind.orientation)`. Kopia
  awaryjna niesie `kind`.
- **KT9.** Gdy lista z API się nie wczyta, front bierze `FALLBACK_KINDS` (pięć wpisów seedu) i
  robi `console.error`, bez banera, jak przy dyscyplinach. Zapis działa, bo slugi są te same co w
  seedzie.
- **KT10.** „Kopiuj do siebie” przenosi `kind`.
- **KT11.** Admin Pozycji pokazuje i filtruje `kind`. `kind = NULL` oznacza Pozycję sprzed v2,
  jeszcze nieprzejrzaną. To filtr do przeglądu z Taska 12.

### Wiersze bibliotek (W)

- **W1.** Wiersz ma jedną linię: nazwę, liczby i akcje.
  - Wysokość to 28 px, nazwa ma 13 px.
  - Wiersze stoją bez odstępu, a oddziela je tło przy hover.
  - `.row` to flex z `align-items: center`, `.row__main` ma `flex: 1; min-width: 0`.
- **W2.** Liczby to osobne przyciski `.row__n`: w dół „‹” (z czego się składa) i w górę „›” (gdzie
  jest użyte).
  - Szerokość 34 px, `IBM Plex Mono` 11 px, `tabular-nums`, wyrównanie do prawej.
  - Nad listą stoi nagłówek kolumn `.colhead` z `aria-hidden`:
    - Pozycje: „Tory›”;
    - Tory: „‹Poz”, „Fig›”;
    - Figury: „‹Tory”, „Sekw›”;
    - Sekwencje: „‹Fig”.
  - Klik ustawia filtr powiązań i przełącza zakładkę albo widok biblioteki (R2, J10).
- **W3.** Nazwy dostępne liczb to słowa v1:
  - w górę: „w n Torach”, „w n Figurach”, „w n Sekwencjach”;
  - w dół: „n Pozycje w tym Torze”, „n Tory w tej Figurze”, „n Figur w tej Sekwencji”;
  - zero w górę to nie przycisk, tylko „0” na żółto z `role="img"`, a `aria-label` i `title`
    mówią „nieużyta” albo „nieużyty”;
  - `title` przycisku jak w v1: „Pokaż, z czego to jest” albo „Pokaż, co tego używa”.
- **W4.** Akcje `.row__act` mają 26×24 px.
  - Glify zostają jak dziś (×, →, +), a kopia to ikona SVG 12 px.
  - W spoczynku mają 55% krycia, a na hover wiersza, `:focus-within` i `:focus-visible` pełne.
    Nie znikają nigdy i nie pokazują się tylko na hover.
  - Gniazda są stałe: brak akcji to pusty `span.row__slot` tej samej szerokości, więc liczby
    stoją pod sobą.
  - Dodanie do Sekwencji („+”) ma czerwoną obwódkę i pełne krycie.
- **W5.** Nazwa ucina się wielokropkiem, a pełna jest w `title`. Wczytany rekord ma też pełną
  nazwę w karcie.
- **W6.** Stany wiersza:
  - hover: tło `suit` 7%;
  - w edytorze: tło `suit` 11% i nazwa 600; na Pozycji zostaje klasa `btn--on` na `.row__main`
    (e2e), przestylowana w kontekście listy;
  - źródło filtra: tło `air` 13%, bez kolorowej belki z lewej;
  - fokus: 2 px `air` do środka (`outline-offset: -2px`), bo lista siedzi w przewijanym panelu.
- **W7.** Nazwa dostępna `.row__main` to nazwa rekordu.
  - Tory, Figury i Sekwencje mają w niej dalej „ · w edytorze” jako tekst `.sr-only` (e2e);
    wizualnie ten stan pokazuje tło.
  - Pozycje nie mają tego dopisku, jak w v1.
  - Metadane w przycisku (Figura „2-way”, Sekwencja „6 kroków”) stoją po prawej w tej samej
    linii.
  - Kod Figury w mono jest przygaszony, ale nazwa dostępna brzmi dalej „S-1 · Nazwa”.
- **W8.** „→” w wierszu Toru:
  - ma `aria-label="Figura z Toru „X””` i `title` „→ Figura: nowa Figura 1-way z tego Toru”;
  - działa jak v1 K2.
- **W9.** Grupy:
  - Pozycje po kategorii, w kolejności słownika, z „Inne” na końcu;
  - Figury po grupie (`FIGURE_GROUPS`);
  - Sekwencje po n-way;
  - Tory bez grup.

  Nagłówek grupy (`.libgroup`, mono 9,5 px) ma postać „Belly · 6”. Grupa to
  `div[role="group"]` z `aria-label`. Kontener `.panel__stack` zostaje, bo szuka go e2e.
- **W10.** Na telefonie (≤ 720 px) `.row__main`, `.row__n` i `.row__act` mają co najmniej 44 px
  wysokości. Nic więcej.
- **W11.** Panel zostaje 300 px. Poziomy padding `.panel__body` to 12 i 14 px zamiast 16 i 20, co
  daje nazwom ~10 px.

### Filtry (F)

- **F1.** Chipy kategorii (`role="group"`, `aria-label="Kategoria"`, `.chip` z `aria-pressed`)
  stoją raz we wspólnej zakładce, między przełącznikiem biblioteki a biblioteką.
  - Są tylko kategorie z co najmniej jedną Pozycją w katalogu, plus „Inne”, gdy ta grupa nie jest
    pusta.
  - Wybrany chip jest jeden naraz, a drugi klik go zdejmuje.
- **F2.** W widoku Pozycji chip zostawia Pozycje tej kategorii. W widoku Torów zostawia Tory z
  Pozycją tej kategorii na którymś waypoincie, liczone po jawnym `poseId`, jak R1.
- **F3.** Szukajki:
  - Pozycje po nazwie (jest dziś);
  - Tory po nazwie (jest dziś);
  - Figury po nazwie i kodzie (nowa, `aria-label="Szukaj Figury"`);
  - Sekwencje bez szukajki.
- **F4.** Filtr powiązań, chip, szukajka i filtry Figur łączą się przez AND. Liczby na
  zakładkach i przełączniku liczą tylko filtr powiązań, jak w v1.
- **F5.** Gdy po filtrach nic nie zostaje, widać „Nic nie pasuje.” z linkiem „Wyczyść szukajkę i
  kategorię” (w Figurach jako „Wyczyść filtry” — przyjęte). Link nie zdejmuje filtra powiązań.
- **F6.** Chip i szukajki żyją w stanie panelu, poza `localStorage` i poza historią, tak jak filtr
  powiązań (R5).

### Figury i Sekwencje (G)

- **G1.** Figury mają szukajkę, a pod nią jeden rząd:
  - `<select aria-label="Filtr grupy">` z opcją „Wszystkie grupy” i grupami;
  - segment n-way „way 1 2 4”: `role="group"` z `aria-label="Filtr liczby flyerów"`, przyciski z
    `aria-pressed` i `aria-label` „1-way”, „2-way”, „4-way”; drugi klik zdejmuje filtr.
- **G2.** Wiersz Figury: „kod · nazwa”, „2-way” po prawej w przycisku, „‹Tory”, „Sekw›”, „+” przy
  otwartej Sekwencji (jak v1) i × albo kopia. „katalog” znika z metadanych, bo mówi o nim ikona
  kopii z `aria-label` „Kopiuj Figurę X” i `title` „Kopiuj do siebie”.
- **G3.** Sekwencje są w grupach n-way. Wiersz to „nazwa · 6 kroków”, „‹Fig” i × albo kopia
  (`aria-label` „Kopiuj Sekwencję X”).
- **G4.** Główny zapis Figury i Sekwencji dostaje `btn--primary`, ten sam wygląd co cel Ctrl+S we
  wspólnej karcie. Znaczek `Ctrl+S` stoi tylko we wspólnej karcie, bo tylko tam cel się zmienia.

## Zmiany względem v1

| v1 | v2 |
|---|---|
| Z1: cztery zakładki | J1: trzy, Pozycje i Tory razem; poziomy danych dalej cztery (J2) |
| Z3: osobne karty Pozycji i Toru | J3: jedna karta z dwiema częściami; zapis wg A1–A8 |
| Z4: Ctrl+S = zapis otwartej zakładki | J6–J7: we wspólnej zakładce cel wskazuje dolny pasek |
| Z6: kropka per zakładka | J8: wspólna kropka to suma; przełącznik biblioteki ma własne |
| R2: linki pod wierszem | W2–W3: liczby w kolumnach w tej samej linii |
| R3: liczby na zakładkach | J8: wspólna pokazuje „Pozycje · Tory” |
| K1: „+ Nowy Tor” tylko przy filtrze Pozycji | J9: zawsze, z Pozycją waypointu bez filtra |
| L2: cztery zakładki w zwiniętym pasku | J8: trzy |
| Figury: dwa rzędy chipów filtrów | G1: szukajka, lista rozwijana grupy, segment n-way |
| Kategoria: rząd przycisków `CATEGORIES` | KT7: lista rozwijana ze słownika z admina |

## Poza zakresem

- Zapis `data.orientation`, orientacja `side`, uzupełnienie `data.orientation` i przegląd
  Pozycji z niepasującą kategorią. To reszta Taska 12, z migracją `0008`.
- Seed szkiców Pozycji statycznych do bazy (sekcja „Później”).
- Szerokość panelu. 300 px zostaje, ale to pokrętło na później.
- Kilka chipów naraz. Filtr kategorii w Figurach i Sekwencjach. Wirtualizacja list (dziś ≤ 100
  wierszy).
- Ikony SVG zamiast glifów, poza kopią.
- Zwijanie karty „W edytorze”.

## Testy

- **Serwer** (`server/library/tests/test_api_pose_kinds.py`):
  - seed pięciu kategorii w kolejności, a `POST` daje 405;
  - zapis z `kind: "head-up"` daje `kind` head-up, a `category` i `data.category` „sit”;
  - `kind` wygrywa z `category` od klienta;
  - zapis bez `kind` zostawia `kind` rekordu;
  - nieznany `kind` daje 400;
  - kategoria dodana w adminie (`knee-fly`, head-up) daje `category` „sit” i `orientation`
    „head-up”;
  - usunięcie kategorii w użyciu rzuca `ProtectedError`;
  - kopia niesie `kind`.
- **Jednostkowe:**
  - `src/data/poseKinds.test.mjs`: `kindOf`, `defaultKind`, `legacyCategory`, `groupByKind`
    (kolejność, „Inne”), `tracksOfKind`, `FALLBACK_KINDS` = seed;
  - `src/ui/usePanelState.test.mjs`: `normalizePanel` (zapis v1, śmieci, `lib`), `tabOf`,
    `saveTarget`;
  - `src/data/repo.test.mjs`: `listPoses` niesie `kind`, `savePose` wysyła `kind`,
    `listPoseKinds`.
- **e2e (desktop), nowe scenariusze:**
  - Ctrl+S we wspólnej zakładce zapisuje Pozycję przy pasku na „Pozycja ciała”, a Tor przy „Tor”;
  - karta pokazuje „Aktualizuj „X”” i pole nowej naraz, a „Zapisz nową” na bazie Pozycji z bazy
    zostawia oryginał bez zmian (sprawdzone przez API);
  - nowa Pozycja z kategorią „Head up” ma w API `kind` head-up i `category` sit;
  - chip „Back” zostawia Neutral Back bez Neutral Belly, a w Torach tylko Tor z back-neutral;
  - Figury: filtr grupy i szukajka po kodzie zostawiają jedną Figurę.
- **e2e, zmienione linie:** lista w planie (Taski 3–6). Pomocnik `panelTab(page, 'Tory' |
  'Pozycje')` klika wspólną zakładkę i widok biblioteki.
- **Telefon:** istniejące e2e przechodzą bez zmian scenariuszy.
- **QA ręczne właściciela:** punkty w handoffie (Task 7).

## Wdrożenie

1. **Migracja `0007_posekind`** tylko dodaje: `CreateModel PoseKind`, seed w `RunPython` (reverse
   noop) i `AddField Pose.kind` z `null=True`. Kolejność w CI bez zmian: `migrate` → restart
   serwera → front.
2. **Okno wdrożenia.** Nowy serwer może dostać zapis od starego frontu z otwartej karty. Stary
   front nie wysyła `kind`, więc serwer go nie rusza, a `category` przyjmuje jak dziś. Jeśli
   rekord ma już `kind`, `clean()` wpisze lustro z `kind`.
3. **Rollback** to poprzedni zielony pipeline, czyli stary kod na nowym schemacie:
   - stary serwer nie zna kolumny `kind_id` (NULL przy INSERT) ani tabeli `PoseKind`;
   - stary front czyta `data.category`, która zawsze jest na starej liście, więc wczytuje każdą
     Pozycję.
4. **Ograniczenie okna rollbacku.** Pozycja zapisana po rollbacku starym frontem z kategorią inną
   niż jej `kind` wróci po ponownym wdrożeniu v2 do kategorii z `kind` przy następnym zapisie.
   Poprawka: zmienić kategorię w adminie. Do handoffu.
5. **Fallback listy kategorii** opisuje KT9.
6. **Task 12 po tej zmianie jest mniejszy:**
   - migracja danych dostaje numer `0008`;
   - `SavePose` nie dostaje przełącznika `ORIENTATIONS`, bo orientację daje kategoria;
   - zostaje zapis `data.orientation` z `kind.orientation`, powrót `side` do wyboru orientacji
     kategorii, uzupełnienie `data.orientation` i przegląd Pozycji z `kind = NULL` w adminie.

## Później: szkice Pozycji statycznych jako seed bazy

- **Teraz.** Inny agent pisze ~25 szkiców w `src/poses/<orientacja>/` (IBA L1 Neutral z wariantami
  up, down, forward i backward, Knee Fly, Stand, Front i Back Layout, Eagle). Ich `category` to
  slug orientacji. W panelu są w katalogu: bez ×, z samym „Zapisz nową”, w grupach kategorii.
- **Poprawki właściciela.** Właściciel poprawia szkic w edytorze i zapisuje go „Zapisz nową” pod
  tą samą nazwą. Jeśli `id` szkicu równa się slugowi nazwy (np. „Belly Up” → `belly-up`),
  zapisany rekord ma ten sam `id` i zastępuje szkic na liście, bo katalog łączy się po `id`
  (`App.jsx`, `catalogue`). Inaczej na liście stoją dwa wiersze o tej samej nazwie.
- **Seed produkcyjny** to osobny krok po poprawkach. Zrzut (`npm run dump` → `import_poses`) musi
  zapisać `category` na starej liście (`head-up → sit`) i ustawić `kind`. Bez tego front sprzed A1
  po rollbacku odrzuci Pozycje head-up. Ten krok nie wchodzi do tego planu.
