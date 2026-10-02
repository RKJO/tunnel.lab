# Pula i generator rund — etap B

**Data:** 2026-10-02 · **Wersja:** v1 · **Status:** decyzje domyślne, do potwierdzenia przez
właściciela (sesja autonomiczna, bez makiety) · **Ścieżka:** architektoniczna (spec → plan →
implementacja)

Kontekst: spec `2026-09-23-sekwencja-figury-design.md` (sekcje „Pool — etap B”, „Player
Sekwencji”, ustalenia 6, 7, 11, 18), katalog `docs/katalog-figur.md` §3–§4, handoff 2026-09-29
(„Start następnej sesji: Etap B”). Plan: `docs/superpowers/plans/2026-10-02-etap-b-pula-generator.md`.
Źródła domenowe sprawdzone 2026-10-02: regulamin FAI Dynamic 2026 (2.10.1, Annex A) i kod
generatora `https://www.dynamicflying.com/js/generator-d2w-d4w.js`.

## Cel

Z Puli wybrać — ręcznie albo losując jak generator dynamicflying.com — trójkę Snake / Vertical /
Mixer i jednym klikiem ułożyć z niej **Speed Routine D2W albo D4W** jako zwykłą Sekwencję w
istniejącym edytorze. Generator ma być użyteczny **bez nagranych Figur** (Etap C dopiero przed
właścicielem): pokazuje wylosowane rundy (kody i nazwy, jak karta z dynamicflying), a
„Ułóż Sekwencję” składa wszystkie 17 kroków i mówi wprost, których Figur brakuje.

## Zakres

- Pule **D2W & D4W** i **D2W & D4W Intermediate** (katalog §4) — tabela w bazie, seed w migracji,
  API tylko do odczytu, edycja w adminie.
- Losowanie rund zawodów (worek per grupa) i wybór ręczny trójki.
- Budowa Speed Routine z trójki: wejście, runda ×3 z przejściami (runda 2 w lustrze w całości),
  przejście po trzecim Mixerze, wyjście; przejścia dobrane po orientacji Snake'a.
- Dobór Figury do kodu z biblioteki; brakujące kroki widoczne w Sekwencji, zapis zablokowany.
- **Stałe kody** przejść, wejścia i wyjścia — na nich oprze się lista Figur do nagrania (Etap C).
- Podpowiedź kodów w formularzu Figury (Etap C wpisze 60 kodów ręcznie).

## Poza zakresem

- **Solo Speed** i Solo Intermediate — budowa Mixer ×2 i rozróżnienie Mixer 1/2 to decyzja
  domenowa właściciela (spec 2026-09-23). Model ich nie blokuje (D1).
- Własne pule instruktorów w aplikacji (dziś: tylko admin), zapis wylosowanych rund (D14).
- Filtry biblioteki Figur po orientacji i Puli — po Etapie C, gdy będą Figury do filtrowania.
- Free Routine, Battle, D8W; FS/VFS (pule z grafik regulaminu, katalog §6).
- Zmiany playera i walidacji Sekwencji na serwerze — etap B ich nie potrzebuje.

## Decyzje domyślne (do potwierdzenia przez właściciela)

Sesja autonomiczna: każda decyzja poniżej jest domyślna, z uzasadnieniem. Zmiana którejkolwiek
nie wymaga zmiany modelu danych, chyba że zaznaczono inaczej. W tekście, planie i kodzie punkt N
tej listy to **DN** (np. D6 = wyjście).

1. **Tylko D2W & D4W (Open i Intermediate).** Solo poza etapem. Model go nie blokuje: schemat Puli
   przyjmuje `counts: [1]`, tabela kodów ma S-7 i S-8; generator pokazuje tylko pule z 2 albo 4
   flyerami. *Uzasadnienie:* Solo ma inną budowę (Mixer ×2), a podział Mixer 1/2 czeka na
   właściciela.
2. **Pula to tabela `Pool` jak `Discipline` i `PoseKind`** — seed w migracji, API tylko do odczytu,
   edycja w adminie (Redaktor biblioteki też). Nie stała w kodzie. *Uzasadnienie:* zasada planu
   „działy jako dane” (rekordy edytowalne w adminie, bez zmian w kodzie) i ustalenie 6 („Pula to
   osobny byt”); wzorzec sprawdzony dwa razy; nowa tabela nie rusza istniejących, więc rollback
   jest bezwarunkowy. Koszt ponad stałą: model, migracja z seedem, widok, admin, prawa
   Redaktora — ~100 linii serwera z testami, bez ryzyka dla istniejących danych.
3. **Pula trzyma tylko `counts` i `groups`** (kody po grupach). Bez `draw`, `disciplines` i `data`.
   Kolejność losowania (Snake → Vertical → Mixer, FAI 2.10.1) jest w kodzie, bo Postgres `jsonb`
   nie trzyma kolejności kluczy obiektu. *Uzasadnienie:* YAGNI — Speed Routine ma jedną budowę,
   a dyscyplina Puli jest oczywista (Dynamic).
4. **Kody przejść, wejścia i wyjścia** (stałe, tabela niżej): `ENT`, `T-HD-SV`, `T-HU-SV`,
   `T-M-HD`, `T-M-HU`, `EXIT-HD`, `EXIT-HU`. Nazwy, grupy i orientacje Snake'ów — w jednej tabeli
   kodów w kodzie frontu (`CODES`); kody Snake/Vertical/Mixer są też `enum` w
   `schema/pool.schema.json` (test pilnuje zgodności). *Uzasadnienie:* kody czyta się jak slugi
   robocze katalogu (`t-hd-snake-vertical` → `T-HD-SV`); regulamin zmienia je raz w roku i wtedy
   zmienia się też budowa rundy — to i tak kod.
5. **Orientacja Snake'a z tabeli kodów, nie z nagranej Figury.** *Uzasadnienie:* losowanie i
   „Ułóż” działają, zanim Figura istnieje; Figura z kodem S-3 nagrana „po HD” to błąd treści —
   pokaże go ostrzeżenie o orientacji w Sekwencji, a nie inne przejście.
6. **Wyjście w orientacji Snake'a rundy**, a po trzecim Mixerze to samo przejście co między rundami
   (`T-M-HD` / `T-M-HU`). *Uzasadnienie:* regulamin opisuje wyjście HD i HU („Compulsory
   Transition to any Snake or Compulsory Exit Sequence”), ale nie mówi, które po ostatnim
   Mixerze; to samo przejście, które drużyna leci już dwa razy, daje jedną Figurę mniej do
   nagrania. Jeśli drużyny w praktyce wychodzą zawsze HD — jedna linia w `speedRoutine`.
7. **Jedno wejście `ENT` dla Snake'ów HD i HU.** *Uzasadnienie:* FAI: „Performers may cross this
   vertical plane in any orientation”, katalog ma jeden slug `entrance`. Przed Snake'iem w drugiej
   orientacji player pokaże „orientacja” — ostrzeżenie, nie błąd. Dwa wejścia = nowy kod
   `ENT-HU` w tabeli i jedna linia w budowie.
8. **Losowanie jak dynamicflying.com:** każda grupa ma worek — tasowanie Fishera–Yatesa bez
   zwracania, po wyczerpaniu od nowa; grupy niezależne. Na styku worków ta sama Figura może wypaść
   dwa razy z rzędu (jak w oryginale). Domyślnie 5 rund, 1–50 (jak w oryginale). RNG wstrzykiwany.
9. **Dobór Figury do kodu:** para (`code`, `count`); najpierw **własna**, potem **opublikowana
   cudza**; cudza nieopublikowana się nie liczy; przy kilku pasujących — pierwsza na liście
   biblioteki (kolejność API, po slugu). Kod porównywany **bez wielkości liter, spacji i myślników**
   (`s1` = `S1` = `S-1`). *Uzasadnienie:* spec 2026-09-23 („najpierw własna kopia, potem
   opublikowany oryginał”); kod wpisuje człowiek, a literówka po cichu chowałaby Figurę.
10. **Brak Figury = krok z KODEM zamiast sluga.** Player pokazuje w jego miejscu ostrzeżenie
    `missing`, lista kroków „? T-HD-SV” z nazwą, zaznaczenie i odtwarzanie działają. **Zapis
    Sekwencji z brakami jest zablokowany** (przycisk wyłączony, lista brakujących pod nim, Enter w
    polu nazwy też nic nie wysyła). *Uzasadnienie:* serwer i tak odrzuca nieznaną Figurę (jedyny
    twardy błąd Sekwencji zostaje); slug liczony przez serwer nie ma wielkich liter, więc kod nie
    trafi w cudzy rekord; Sekwencja z dziurami w bazie nie zaktualizowałaby się sama po nagraniu
    Figur — po Etapie C „Ułóż” od nowa.
11. **Przypięcia jak przy dodawaniu kroku** (ustalenie 11, `addStep`): snake, vertical, mixer,
    exit — 📍; wejście i przejścia doklejane. Grupę bierzemy **z tabeli kodów**, nie z rekordu
    Figury — rola kroku w rundzie wynika z kodu.
12. **UI: sekcja „Generator rund” w zakładce Sekwencje** (między kartą „Sekwencja w edytorze” a
    biblioteką), zwinięta na start, stan lokalny. Pula, 2/4-way, trzy listy Snake / Vertical /
    Mixer, linia „W bibliotece n z 7 Figur”, „Ułóż Sekwencję”; pod spodem „Losowanie zawodów”:
    liczba rund, „🎲 Losuj”, lista rund (klik ustawia trójkę, „Losuj” ustawia rundę 1).
    *Uzasadnienie:* zasada „panel = biblioteka, dolny pasek = aktywna edycja” — generator jest
    źródłem Sekwencji, nie edycją; zero nowych zakładek i klas CSS. **Bez makiety — przegląd UI
    po fakcie.** Edycja projektowana pod desktop, telefon tylko ogląda.
13. **„Ułóż Sekwencję” = nowa, niezapisana Sekwencja** z `count` z generatora i podpowiedzianą
    nazwą „Speed D2W: S-1 / V-3 / M-5”; nie jest oznaczona „niezapisana” (da się ułożyć ponownie),
    a przy otwartej Sekwencji ze zmianami pyta jak „Nowa”. Ctrl+Z cofa ułożenie. Dyscyplina nie
    jest podpowiadana (zapis jak dziś).
14. **Wylosowane rundy nie są zapisywane** — odświeżenie strony je kasuje. Dołożyć zapis, gdy
    instruktor zacznie z tego korzystać na zawodach.
15. **Formularz Figury podpowiada kody** (`<datalist>` z tabeli kodów), a kod z listy ustawia
    grupę Figury. *Uzasadnienie:* Etap C wpisze ~60 kodów; literówka = Figura niewidoczna dla
    generatora.
16. **Pulę edytuje się w adminie jako JSON**, walidowany schematem (`enum` kodów per grupa, każda
    grupa niepusta, `counts` z 1/2/4). *Uzasadnienie:* najprostszy formularz; pule zmieniają się
    raz w roku.
17. **Nazwy Figur po angielsku jak w FAI** (bez tłumaczenia, jak nazwy pozycji tunelowych), nazwy
    przejść, wejścia i wyjścia po polsku.
18. **Domyślnie 2-way** (pierwsza pozycja; Etap C zaczyna od Intermediate D2W, katalog §3).

## Kody Figur — stałe (lista do nagrania w Etapie C)

Każdy kod nagrywa się jako dwie Figury: 2-way i 4-way (ten sam `code`, różny `count`). Pule
D2W & D4W potrzebują **30 kodów × 2 = 60 Figur**; jedna pełna runda Intermediate D2W to 18 Figur
(11 z puli + 7 przejść/wejście/wyjście).

| kod | grupa | nazwa | Snake | slug roboczy (katalog §3) |
|---|---|---|---|---|
| S-1 | snake | Head-down Inface Snake | HD | |
| S-2 | snake | Head-down Switching Snake | HD | |
| S-3 | snake | Head-up Inface Snake | HU | |
| S-4 | snake | Head-up Switching Snake | HU | |
| S-5 | snake | Head-down Mixed Snake | HD | |
| S-6 | snake | Head-up Mixed Snake | HU | |
| S-7 | snake | Head-down Inface 360 Snake | HD | tylko Solo — w tabeli, nie w seedzie |
| S-8 | snake | Head-up Inface 360 Snake | HU | tylko Solo — w tabeli, nie w seedzie |
| V-1 … V-8 | vertical | Back Layout, Butterfly, Classic, Head-down 360°, Head-up 360°, Crossing Classic, Bottom Loop, Crossing Layout | | |
| M-1 … M-9 | mixer | Head-down Inface Circles, Head-up Inface Circles, Mixed Circles, Reverse Mixed Circles, Head-down Shuffler, Head-up Shuffler, Mixed Shuffler, Head-down Inface Shuffler, Head-up Inface Shuffler | | |
| **ENT** | entry | Wejście | | `entrance` |
| **T-HD-SV** | transition | Przejście HD Snake → Vertical | | `t-hd-snake-vertical` |
| **T-HU-SV** | transition | Przejście HU Snake → Vertical | | `t-hu-snake-vertical` |
| **T-M-HD** | transition | Przejście Mixer → HD | | `t-mixer-hd` |
| **T-M-HU** | transition | Przejście Mixer → HU | | `t-mixer-hu` |
| **EXIT-HD** | exit | Wyjście HD | | `exit-hd` |
| **EXIT-HU** | exit | Wyjście HU | | `exit-hu` |

## Speed Routine z jednej trójki

FAI 2.10.1: trzy wylosowane Figury (po jednej z grupy, w kolejności Snake, Vertical, Mixer) i
przejścia, powtórzone trzy razy; na początku wejście, na końcu wyjście. Przykład dla S-1 / V-3 /
M-5 (Snake HD); dla Snake'a HU każde „HD” zmienia się na „HU”:

```
 1  ENT                       wejście, bez lustra
 2  S-1      📍               runda 1
 3  T-HD-SV                   wg orientacji Snake'a
 4  V-3      📍               Vertical → Mixer: styk bez przejścia (katalog §3)
 5  M-5      📍
 6  T-M-HD                    do Snake'a rundy 2
 7  S-1      📍 ⇋             runda 2 — w lustrze W CAŁOŚCI (ustalenie 7)
 8  T-HD-SV     ⇋
 9  V-3      📍 ⇋
10  M-5      📍 ⇋
11  T-M-HD      ⇋             do Snake'a rundy 3 — też w lustrze
12  S-1      📍               runda 3
13  T-HD-SV
14  V-3      📍
15  M-5      📍
16  T-M-HD                    do wyjścia (D6)
17  EXIT-HD  📍               wyjście, bez lustra
```

17 kroków, 7 różnych kodów. `rotate` i `lead` zerowe, bez `local`. „×3 z lustrem w środku” jest
na takiej Sekwencji wyłączone (ma już krok w lustrze — ustalenie 17).

## Model danych

### Pool — nowa tabela (zwykłe kolumny, bez autora)

| pole | typ | uwagi |
|---|---|---|
| `slug` | slug, unique | `d2w-d4w`, `d2w-d4w-intermediate` |
| `name` | text | „D2W & D4W”, „D2W & D4W Intermediate” |
| `order` | int | kolejność w UI |
| `counts` | JSON | `[2, 4]` — liczby flyerów, dla których Pula ma sens |
| `groups` | JSON | `{ "snake": ["S-1", …], "vertical": [...], "mixer": [...] }` — po KODZIE |

Seed w migracji `library/0011_pool` (dwie pule z katalogu §4). Walidacja `Pool.clean()` przez
`schema/pool.schema.json` (admin woła `clean()` przed zapisem; błąd wraca do formularza).
`GET /api/pools/` dla każdego (jak `/api/disciplines/`), zapis 405. Uprawnienia do Puli dostaje
grupa `library-editor` (migracja `accounts/0002`, bo `accounts/0001` nadała prawa tylko modelom,
które wtedy istniały).

Po kodzie, nie po slugu (spec 2026-09-23): ta sama Pula obsługuje D2W i D4W.

### Figura, Sekwencja — bez zmian

Krok Sekwencji ma ten sam kształt. Krok bez Figury niesie kod w `figure` tylko w pamięci edytora
(D10) — do bazy nie trafia. Front dopisuje Figurze z API pole `published` (do D9).

## Algorytm (czyste funkcje, `src/anim/pool.js`, `node --test`)

- `drawRounds(groups, n, random = Math.random)` → `[{ snake, vertical, mixer }]` — worek per grupa
  (D8).
- `speedRoutine({ snake, vertical, mixer })` → 17 × `{ code, mirror }` (tabela wyżej). Nieznany
  Snake → wyjątek (schemat Puli to wyklucza; wyjątek zamiast cichej złej trasy).
- `pickFigure(formations, code, count)` → Figura albo `null` (D9).
- `composeRoutine(entries, count, formations)` → `{ steps, missing }`: kroki przez `addStep`
  (przypięcie wg grupy kodu, D11), `mirror` z pozycji, brakujące jako kod (D10); `missing` —
  kody bez Figury, bez powtórzeń.
- `routineName(trio, count)` → „Speed D2W: S-1 / V-3 / M-5”.

## UI

**Zakładka Sekwencje → „Generator rund”** (D12), od góry:

- Pula (lista), liczba flyerów (`2 | 4`, tylko te z `counts` Puli), trzy listy „S-1 · Head-down
  Inface Snake” itd. — wybór ręczny.
- Linia stanu: „W bibliotece 2 z 7 Figur 2-way — brakuje: T-HD-SV, V-3, M-5, T-M-HD, EXIT-HD.
  Sekwencja ułoży się z tym, co jest; brakujące kroki pokażą „?”.”
- „Ułóż Sekwencję” (D13).
- „Losowanie zawodów”: liczba rund (1–50, domyślnie 5), „🎲 Losuj”, numerowana lista „S-3 · V-7 ·
  M-2”; zaznaczona runda = obecna trójka.

**Edytor Sekwencji:** krok bez Figury pokazuje „? KOD” i nazwę z tabeli kodów; pod przyciskiem
zapisu „Zapis po uzupełnieniu Figur: … — nagraj je albo usuń te kroki”, przycisk wyłączony;
pusta karta podpowiada generator. **Formularz Figury:** `<datalist>` kodów, kod z listy ustawia
grupę (D15).

Pule nie przyszły z API → sekcja mówi „Brak pul do losowania — sprawdź połączenie z serwerem.”;
reszta aplikacji działa (pule wczytywane osobno, jak Sekwencje i dyscypliny — E5 z A2).

## Testy

- **Serwer:** seed i kolejność `/api/pools/` (także anonim), 405 na zapis; `Pool.clean()` odrzuca
  nieznany kod, kod z innej grupy, pustą grupę, brak grupy i `counts` spoza 1/2/4, przepuszcza
  pulę Solo (`[1]`); admin zapisuje poprawną pulę i odrzuca złą (formularz z błędem, bez
  rekordu); `library-editor` ma prawa do Puli (licznik praw 24 → 28); nazwy PL w adminie;
  kolejność modeli w zakładce Biblioteka.
- **Front (`node --test`):** losowanie (kolejność grup, worek, niezależność grup, RNG
  wstrzyknięty, grupa z jedną Figurą, zero rund); Speed Routine HD i HU (kody, lustro, 17 kroków);
  dobór (własna > opublikowana, nieopublikowana pominięta, inny `count`, normalizacja kodu);
  ułożenie (slugi, kody braków, przypięcia, lustro, `missing`); Sekwencja z samych braków piecze
  się bez wyjątku; `CODES` = `enum` schematu; `missingFigures`; `listPools` i `published`.
- **e2e:** ręczna trójka → 17 kroków, Figury testu rozpoznane (także kod „s1”), brakujące „?”,
  runda 2 w lustrze, podpowiedziana nazwa, zapis wyłączony, Enter nic nie zapisuje, klik w
  brakujący krok bez błędu; losowanie N rund i klik w rundę ustawia trójkę.

## Wdrożenie

Jedno wdrożenie (backend + front), kolejność CI bez zmian (front po `migrate`). Nowa tabela i
nowe uprawnienia — stary kod po rollbacku ich nie zna i nie potrzebuje; żadnych ograniczeń okna
rollbacku. Po `migrate`: smoke `curl …/api/pools/ | grep -q '"d2w-d4w"'` obok dyscyplin.
Tłumaczenia admina: `.po` ręcznie + `manage.py compile_po` (GNU gettext nie ma ani lokalnie,
ani na MyDevil).

## Źródła

- FAI Dynamic 2026 (2.10.1 Speed Routine; Annex A: Compulsory Entrance, Transitions, Exit):
  https://www.dfv.aero/downloads/XwWxSR-2026_ISC_CR_Dynamic.pdf
- Generator rund: https://www.dynamicflying.com/generator/ (kod: `/js/generator-d2w-d4w.js` —
  worek per grupa, 5 rund domyślnie, maks. 50)
