# Układ studia: trzy strefy (etap 2 planu, punkt 8)

Data: 2026-10-12. Makiety, na których zapadł wybór: https://claude.ai/artifact/9ffSPZAKB96DRydwEiuJyB
(wariant A z biblioteką z wariantu B).

## 1. Po co

Słowa właściciela (12.10): w dzisiejszym układzie „trudno zacząć”, „edycja jest zmieszana z biblioteką”,
zapisywanie Toru, Pozycji i Figury „mogłoby być inne”. Układ ma objąć pasek boczny i dolny i od razu dać się
zamienić w player dla widzów strony: biblioteka z jednej strony; widz zmienia scenerię, kamerę i awatary, odtwarza,
zatrzymuje, zmienia tempo; nie edytuje ciała i nie zmienia liczby flyerów.

Pomiar stanu wyjściowego (1440 × 900, pasek rozwinięty): scena 1140 × 540 px, w bibliotece ok. 8 wierszy z uciętymi
nazwami, na suwaki pas ok. 75 px między zakładkami a osią czasu.

## 2. Decyzje właściciela

1. **Szkielet A:** biblioteka z lewej, scena z odtwarzaczem pod spodem, edycja w prawej kolumnie.
2. **Biblioteka jak w B:** szersza, pełne nazwy, wiersz opisu pod nazwą.
3. **Partie ciała w kolejności:** Ciało → Tors i głowa → Ramiona → Miednica i nogi. Miednica razem z nogami.
   Nowy ruch: rotacja miednicy („ogon pod siebie”), która pociąga uda.
4. **Uchwyty w scenie tylko dla rozwiniętej partii:** otwarte „Miednica i nogi” = widać tylko punkty nóg.
5. **Tor myszką zależnie od widoku:** w widoku z góry waypoint przesuwa się w poziomie; w widoku z przodu i z boku
   zmienia się wysokość.
6. **Urządzenia:** Laboratorium (edycja) na komputerze i tablecie; na telefonie tylko player — biblioteka
   i odtwarzanie.
7. **Niebo:** wskaźnik wczytywania, bo ładuje się chwilę.
8. Zapis w jednym miejscu i przycisk Nowy z makiet — bez zastrzeżeń („po tych uwagach jedziemy z robotą”).

## 3. Układ

### Komputer, od 1280 px

```
┌ biblioteka ────┬ listwa widoku ────────────────┬ edycja ────────┐
│ zakładki typu  │ Kamera · Sceneria · Warstwy   │ flyer P#1 P#2  │
│ szukaj, filtry ├───────────────────────────────┤ kroki-zakładki │
│ wiersze        │            scena              │ treść kroku    │
│                ├───────────────────────────────┤                │
│                │ odtwarzacz: oś, ▶, pętla, tempo│               │
└────────────────┴───────────────────────────────┴────────────────┘
```

- **Biblioteka** (`clamp(320px, 28vw, 420px)`, zwijana do szyny jak dziś): zakładki Pozycje i Tory / Figury /
  Sekwencje, szukajka, filtry, listy. Nazwy w całości, zawijane do dwóch linii. Bez kart „W edytorze”.
- **Edycja** (`clamp(300px, 24vw, 340px)`, zwijana do szyny, domyślnie rozwinięta, wybór pamiętany w przeglądarce):
  przełącznik flyera, Cofnij / Ponów, zakładki-kroki Pozycja ciała · Tor · Waypoint · Szyk. Na górze każdego kroku
  stoi to, co dziś jest kartą „W edytorze” dla tego poziomu:
  - Pozycja ciała: nazwa, kategoria, cue'y, zapis Pozycji; niżej partie ciała i nawiew.
  - Tor: nazwa i zapis Toru, „→ Figura”; niżej wzorce, wielkość, czas.
  - Waypoint: pozycja, kurs, przypisanie Pozycji.
  - Szyk: karta Figury (lista P#, nazwa, kod, grupa, zapis); niżej liczba flyerów, awatar, miejsce, opóźnienia.
  - Otwarta Sekwencja: w miejscu kroków edytor Sekwencji (kroki, ostrzeżenia, zapis) i pola kroku.
- **Środek:** listwa widoku jako zwykły wiersz nad sceną, scena, odtwarzacz zawsze widoczny pod sceną.

### Tablet i mały laptop, 721–1279 px

Kolumna edycji zostaje zadokowana. Rozwinięta biblioteka jest nakładką nad sceną (szyna zostaje w układzie), więc
nie ściska sceny.

### Telefon, do 720 px

Player: biblioteka w szufladzie pod hamburgerem (jak dziś), scena, listwa widoku, odtwarzacz. Kolumny edycji nie ma,
zapisu nie ma, uchwytów w scenie nie ma.

## 4. Zapis w jednym miejscu i start

- Nad sceną pasek dokumentu: co jest w edytorze (poziom, nazwa, dział i liczba flyerów), stan („niezapisane
  zmiany”) i jeden przycisk **Zapisz**. Rozwija listę tego, co się zmieniło, od Pozycji do Sekwencji; każdy wiersz
  ma nazwę i akcję (Aktualizuj / Zapisz jako nowy). „Zapisz wszystko” zapisuje w kolejności zależności: Pozycja,
  Tory, Figura, Sekwencja. Ctrl+S otwiera tę listę.
- Przyciski zapisu w krokach kolumny edycji zostają, dopóki lista nie pokryje wszystkich przypadków; potem znikają,
  żeby zapis był w jednym miejscu.
- **Nowy** w nagłówku biblioteki: Pozycja, Tor, Figura, Sekwencja, każdy z jednym zdaniem opisu. Zakładki-kroki
  dostają numery, bo taka jest kolejność pracy.

## 5. Biblioteka po działach

Filtr działu (Static, Dynamic, FS, VFS — rekordy `Discipline`) w zakładkach Figury i Sekwencje, obok filtra liczby
flyerów. Żeby miał po czym filtrować, wybór działu wraca do karty Figury (panel v3 go stamtąd zdjął; pole na
serwerze zostało). Pozycje i Tory działu nie dostają — zgodnie ze specem z 2026-09-23, decyzja 2.

## 6. Partie ciała i miednica

- `SECTIONS` w `src/poses/tunable.js`: Ciało, Tors i głowa, Ramiona, **Miednica i nogi** (podwinięcie miednicy
  jako pierwszy suwak partii).
- Partie są harmonijką: otwarta najwyżej jedna. Stan otwartej partii idzie do sceny.
- Uchwyty (`src/scene/handles.js`) są widoczne tylko w kroku Pozycja ciała i tylko dla otwartej partii: Tors i głowa
  — kręgosłup i głowa; Ramiona — bark, łokieć, nadgarstek; Miednica i nogi — biodro, kolano, kostka. Zamknięte
  wszystko albo otwarte „Ciało” = brak uchwytów kończyn.
- **Rotacja miednicy** to nowy kąt pozy `pelvis.tuck` („Miednica: podwinięcie”, −40…40°, dodatnie = ogon pod
  siebie). Miednica jest korzeniem rigu, a jej dotychczasowe kąty (`tilt`, `roll`, `turn`) obracają całą sylwetkę
  i zostają ukryte. Istniejący suwak „Dół pleców: łuk (miednica)” obraca tułów względem nieruchomej miednicy i nóg.
  Nowy robi odwrotnie: obraca miednicę razem z nogami, a tułów zostaje w miejscu — kręgosłup liczy swój obrót
  w układzie miednicy bez podwinięcia (`frame: 'pelvisBase'` w `poses/joints.js`, `frameOf` w `scene/rig.js`),
  a przeniesienie na model samo kompensuje kość kręgosłupa. Kąt jest opcjonalny z domyślnym zerem, więc stare
  Pozycje nie wymagają migracji; schematy JSON (`npm run schema`) są odświeżone, bo serwer nimi waliduje zapis.
  Znane uproszczenie: na modelu nasada kręgosłupa leży ok. 10 cm nad osią miednicy, więc przy pełnym podwinięciu
  przesuwa się o kilka centymetrów, czego rig (obwiednia przy szybie) nie liczy.

## 7. Tor myszką zależnie od widoku

`FlightPath.jsx` ma dziś dwa tryby przeciągania naraz: żółty punkt przesuwa waypoint w poziomie, kulka nad nim
zmienia wysokość. Po zmianie:

| Widok | Przeciąganie punktu | Kulka wysokości |
|-------|--------------------|-----------------|
| Góra | w poziomie | ukryta |
| Przód, Bok | tylko wysokość | ukryta (punkt robi to samo) |
| Swobodna, sędziowskie | punkt tylko zaznacza waypoint | ukryta |

Suwaki „W bok / Przód-tył / Wysokość” w kroku Waypoint działają w każdym widoku.

## 8. Wczytywanie Nieba

Dopóki tekstury i teren Nieba się ładują, na scenie stoi krótki komunikat „Wczytuję niebo…” (`role="status"`),
tak jak „Wczytuję model…” przy awatarach. Znika, gdy scena jest gotowa albo gdy `SkyBoundary` złapie błąd.

## 9. Decyzje podjęte bez właściciela (do odwrócenia)

1. Listwa widoku jest wierszem nad sceną, nie nakładką jak na makiecie — nakładka zasłaniała okruszki i podpis
   źródeł Nieba.
2. Szerokości kolumn i progi 721 / 1280 px. Przy 1280 px scena ma ok. 615 px szerokości.
3. Kolumna edycji startuje rozwinięta (dolny pasek startował zwinięty, bo zabierał wysokość; kolumna jej nie zabiera).
4. Widok Swobodna nie przesuwa waypointów myszką. Właściciel nazwał tylko Górę, Przód i Bok; w Swobodnej łatwo
   złapać punkt przy obracaniu sceny.
5. Rotacja miednicy zaczyna od jednej osi (przodo- i tyłopochylenie). Skłon i skręt miednicy dojdą, jeśli będą
   potrzebne.
6. Dział tylko przy Figurach i Sekwencjach.
7. Marka zostaje w nagłówku biblioteki; osobny górny pasek powstaje dopiero razem z paskiem dokumentu (pkt 4).
8. W widoku Sekwencji kolumna edycji nie zwija biblioteki: składanie Sekwencji to na zmianę „+” przy Figurze
   w bibliotece i edytor kroków, więc obie strefy stoją obok siebie (wyjątek od reguły auto-zwijania z sekcji 12).
9. Karta w kroku kolumny edycji nie ma własnego zwijania ani nagłówka „W edytorze”: nagłówek kolumny już mówi,
   który waypoint jest edytowany.
10. Telefon („tylko podgląd”): odtwarzacz bez „+ / −” waypointu i bez napisu „Układasz…”.
11. **Zapis, wersja pierwsza — bez paska dokumentu nad sceną.** Przycisk „Zapisz …” stoi w nagłówku kolumny
    edycji obok Cofnij / Ponów, robi to samo co Ctrl+S i mówi w napisie, co zapisze (Pozycję / Tor / Figurę /
    Sekwencję). Pasek nad sceną zabrałby ok. 40 px wysokości sceny, a na telefonie i tak nie ma zapisu.
12. **Zapis Figury zapisuje też jej Tory:** zmieniony własny Tor jest aktualizowany, nowy dostaje nazwę
    „<nazwa Figury> · P#n” (wolną, bez nadpisywania istniejącego). Pytanie pada tylko wtedy, gdy aktualizowany
    Tor jest użyty w innych Figurach albo rekord jest opublikowany. Po zapisie komunikat, co zapisano.
13. **Zapis Pozycji zostaje osobną, jawną akcją w jej karcie.** Strojenie ciała na waypoincie żyje w Torze
    i zapisuje się razem z nim; automatyczna aktualizacja Pozycji w bibliotece zmieniałaby wszystkie Tory, które
    jej używają.
14. „Nowy” niczego nie resetuje ponad to, co robią istniejące akcje (cofanie przez Ctrl+Z), i nie pyta
    o porzucenie zmian. Pusty stan to blok „Od czego zacząć” na górze kolumny edycji, dopóki edytor jest nietknięty.

## 10. Kolejność i sprawdzanie

Jedna gałąź `claude/uklad-studia`, kroki w tej kolejności, po każdym zrzuty z aplikacji dla właściciela:

1. Szkielet trzech stref: podział dolnego paska na kolumnę edycji i odtwarzacz, listwa widoku nad sceną; środek
   (listwa, scena, odtwarzacz) jako jedna całość z trybem „tylko podgląd”, którym jest telefon; biblioteka jako
   nakładka na tablecie. Krok zamyka zrzut 390 × 844 pokazany właścicielowi.
2. Karty „W edytorze” z biblioteki do kroków kolumny edycji; biblioteka zostaje sama.
3. Przycisk Nowy z pustym stanem i jeden Zapisz, numery kroków.
4. Partie ciała: kolejność, harmonijka, uchwyty tylko dla otwartej partii.
5. Wskaźnik wczytywania Nieba.
6. Dział w karcie Figury i filtr działu w bibliotece.
7. Tor myszką zależnie od widoku.
8. Rotacja miednicy (silnik pozy, migracja danych).

Kolejność po radzie z 12.10 (sekcja 12): Nowy i Zapisz przeszły przed suwaki, bo to one odpowiadają na „trudno
zacząć” i „zapisywanie mogłoby być inne”; Tor myszką i miednica to osobne funkcje, nie układ, więc idą na koniec.

Przed PR: lint, `test:front`, build, pełne e2e lokalnie (`API_URL=http://localhost:8001`). PR z base `main`, w opisie
to, co zobaczy użytkownik. Scalenie tylko za zgodą właściciela.

**Granice sprawdzenia, nazwane z góry:** edycja dotykiem na prawdziwym tablecie nie będzie sprawdzona w tej pracy —
jest tylko okno przeglądarki o szerokości tabletu. Uchwyty w scenie i suwaki trzeba obejrzeć na urządzeniu.

## 11. Poza zakresem

Publiczny player bez logowania i publikacja w panelu admina (etap 2, punkt 9, i etap 6); postać zapisana w Figurze;
chwyty FS/VFS; miniatury w bibliotece.

## 12. Rada z 12.10 (pięciu doradców, recenzje krzyżowe, werdykt)

Właściciel poprosił o ocenę układu Laboratorium i Playera. Co z niej wynika:

- **Układ „trzy strefy” zostaje** — nikt nie wrócił do wariantów B ani C.
- **„Player = ten ekran minus kolumna edycji” nie wystarczy na telefonie.** Wspólne są części (scena, odtwarzacz,
  listwa widoku), nie ekran: widz wchodzi linkiem do jednej figury, która ma ruszyć od razu, a ustawienia widoku
  mogą być schowane. Pełny projekt ekranu widza i stan w adresie strony należą do etapu strony (etap 6). Tutaj
  robimy tylko tryb „tylko podgląd” i sprawdzamy go zrzutem telefonu po kroku 1.
- **W Playerze brakuje wezwania do działania** („Zapisz się na zajęcia”) — do zaprojektowania razem z ekranem widza.
- **Zapis, wersja pierwsza:** jeden przycisk zapisuje wszystko, co się zmieniło, w kolejności zależności i mówi, co
  zapisał. Ostrzega tylko wtedy, gdy nadpisuje rekord opublikowany albo użyty gdzie indziej. Okno z listą zmian
  z makiety dochodzi, jeśli właściciel go zechce.
- **Tablet zostaje** (decyzja właściciela), jako progi tego samego układu, bez osobnego kodu pod dotyk; sprawdzany
  oknem przeglądarki i opisany wprost jako niesprawdzony na urządzeniu.

**Odpowiedzi właściciela (12.10):**

- **Biblioteka zwija się sama przy edycji — tak.** Reguła: interakcja w kolumnie edycji zwija bibliotekę do szyny;
  gest w scenie zwija ją po zakończeniu gestu; wczytanie z biblioteki, odtwarzanie, kamera i sceneria nie zwijają.
  Ręcznie rozwinięta biblioteka trzyma się do następnej interakcji edycyjnej.
- **Nazwy zostają:** „Szyk”, „Figura”, „Waypoint”.
- **Wezwanie do działania** w Playerze poprowadzi później do formularza kontaktu.
- **Tablet:** właściciel ma urządzenie, obejrzy po wdrożeniu na produkcję i zgłosi uwagi. Do tego czasu edycja
  dotykiem jest niesprawdzona.

Otwarte: kliknięcie części ciała w scenie otwierające jej partię; czy coś uciąć z wydania 1, żeby wyszło szybciej
(układ 5–7 sesji i strona z playerem 5–8 sesji zajmują cały szacunek 10–15) — domyślnie nic nie ucinamy, strona
z playerem zostaje w wydaniu 1.

Odrzucone jako ponad budżet: tagi i poziomy w bibliotece, kody QR, eksport 9:16 z zapisanym ujęciem, katalog dla
całej dyscypliny. Pole „opublikowane”, kopia rekordu i lustro kroków już istnieją.
