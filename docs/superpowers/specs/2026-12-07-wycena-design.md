# Wycena lotów z coachingiem: projekt (iteracja 1)

7.12.2026. Ustalenia z Rafałem w rozmowie.

## Po co

Rafał przygotowuje klientom (osobom i grupom) wyceny lotów w tunelu z coachingiem. Pierwsza wycena dla klienta jest potrzebna teraz. Dziś liczy je ręcznie. Chce:
- na stronie swobodnie przeliczać warianty: czas, liczbę osób, podział na loty, swój koszt i zysk;
- klientowi wysłać PDF tylko z wybranymi wariantami.

## Cele

- Strona „Wycena” w Laboratorium (app.made4.pl), widoczna tylko dla roli `admin`.
- Wpisuje się: liczbę osób, nazwę klienta i kilka wariantów czasu (minuty na osobę). Dla każdego wariantu wybiera się długość jednego lotu (2, 3, 5 min albo inna wpisana).
- Dla każdego wariantu strona liczy dwa sposoby sprzedaży:
  - **osobno:** czas 450 zł / 10 min plus coaching 800 zł / h;
  - **czas z coachingiem:** 550 zł / 10 min.

  Tańszy dla klienta strona oznacza.
- Strona pokazuje Rafałowi: przychód brutto i netto, VAT, koszt czasu, zysk przed podatkiem, podatek dochodowy i zysk na rękę.
- Przycisk „PDF” otwiera druk przeglądarki („Zapisz jako PDF”). Na wydruku są tylko warianty i sposoby zaznaczone checkboxem. Zawierają ceny dla klienta (brutto, z rozbiciem na czas i coaching tam, gdzie sprzedaż jest osobno), liczbę lotów na osobę i długość lotu. Nie ma na nich kosztów ani zysku.
- Wygląd PDF-a jak voucher, **wariant B** (czarne tło, sylwetka; decyzja Claude'a na podstawie „czarne kolory i ludzik”), z czerwonym akcentem z F (`docs/voucher-druk/podglad_B_F.jpg`):
  - czarne tło, jasny tekst, czerwień Made4 jako akcent;
  - logo Made4 i sylwetka „ludzika” z vouchera;
  - fonty Syne i DM Sans z `server/www/static/www/fonts`;
  - sylwetka i logo skopiowane do repo z `docs/voucher-druk/zrodla/assets` (w głównym katalogu są nieśledzone).
- Stopka PDF-a: made4.pl, lecimy@made4.pl, WhatsApp +48 531 356 412.

## Cennik w adminie

Jeden wiersz ustawień, zrobiony tak samo jak `PlayerSettings` (`server/library/admin.py`: bez dodawania i usuwania, lista otwiera formularz). Pola i wartości startowe:

| Pole | Start |
|---|---|
| coaching za godzinę (brutto) | 800 zł |
| czas za 10 min (brutto, dla klienta) | 450 zł |
| czas z coachingiem za 10 min (brutto) | 550 zł |
| koszt czasu za minutę (brutto, płaci Rafał) | 39 zł |
| VAT | 23% |
| forma podatku dochodowego | ryczałt / liniowy, start: ryczałt |
| stawka podatku dochodowego | 8,5% (do potwierdzenia u księgowej) |
| tekst stopki PDF | kontakt jak wyżej |

Każdą stawkę można nadpisać na stronie, tylko dla bieżącej wyceny. Przykład: koszt niższy, bo kupiony pakiet (4300 zł / 2 h to ok. 35,8 zł/min).

## Wzory (jeden wariant)

- `T` = liczba osób × minuty na osobę (łączny czas w tunelu).
- `loty na osobę` = minuty na osobę / długość lotu. Jeśli nie dzieli się równo, ostatni lot jest krótszy i strona to pokazuje.
- **Osobno:**
  - czas = T / 10 × 450;
  - coaching = godziny coachingu × 800, gdzie godziny coachingu domyślnie wynoszą T / 60 (coach jest przy każdym locie). Pole jest edytowalne w wariancie, np. żeby doliczyć odprawę.
- **Z coachingiem:** T / 10 × 550.
- Ceny dla klienta są brutto. Netto = brutto / (1 + VAT).
- Koszt = T × koszt za minutę (brutto). Koszt netto = brutto / (1 + VAT). Rafał jest czynnym podatnikiem VAT (`docs/voucher.md`), więc VAT od kosztu odlicza.
- Zysk przed podatkiem = przychód netto − koszt netto.
- Podatek:
  - ryczałt: stawka × przychód netto;
  - liniowy: stawka × zysk przed podatkiem.
- Na rękę = zysk przed podatkiem − podatek.
- ZUS i składka zdrowotna są pominięte, a strona to podpisuje.
- Kwoty zaokrąglamy do pełnych złotych dopiero przy wyświetlaniu.

## Poza zakresem (później)

- Zapisywanie wycen w bazie. W iteracji 1 wycena żyje na stronie, a zapisem jest PDF.
- Regulamin i link do niego w stopce (pole w adminie dojdzie później).
- Voucher elektroniczny (PDF z kodem). To osobny temat, brainstorm po tej iteracji.
- Plik PDF generowany bez okna druku.

## Anty-cele

- Koszt, zysk albo podatek w PDF-ie dla klienta.
- Kalkulator widoczny dla innych zalogowanych niż admin.
- Nowa ciężka zależność na serwerze (WeasyPrint itp.).

## Sposoby, które rozważyliśmy

1. **Widok w Laboratorium, PDF przez druk przeglądarki.** Wybrany. Nie dochodzą zależności, polskie znaki działają, a układ robi CSS `@media print` (A4, tło drukowane przez `print-color-adjust: exact`).
2. Widok w Laboratorium, PDF z jsPDF. Odrzucony: nowa paczka, ręcznie doładowana czcionka i ręcznie rysowany układ.
3. PDF na serwerze (WeasyPrint). Odrzucony: ciężka zależność na MyDevil, ryzyko przy wdrożeniu.

## Decyzje dla wykonawcy

- **Strona idzie na produkcję** (app.made4.pl), bo Rafał używa jej z klientami. To nie jest wzorzec „Wideo”, które działa tylko lokalnie. Potrzebne są:
  - drugie wejście w `rollupOptions.input` (`wycena.html`, kod w `src/wycena/`);
  - sprawdzenie, że Django serwuje `/wycena.html` i nie przechwytuje go strona studia;
  - migracja;
  - sprawdzenie po wdrożeniu.
- Strona stoi za `LoginGate` z warunkiem `me.role === 'admin'`. Endpoint z cennikiem jest tylko dla admina.
- Wzory są w jednym czystym module z jednym plikiem testu (`*.test.mjs`, jak `filmPoint.test.mjs`).
- Zanim powstanie strona, pokazać Rafałowi makietę PDF-a z przykładowymi liczbami (np. 4 osoby, warianty 10 i 15 min) i poczekać na jego akceptację wyglądu.
- Nazwa klienta i data są na PDF-ie. „Ważna do” domyślnie +14 dni, z możliwością edycji.

## Zmiana po próbie (7.12, wieczór)

Rafał po pierwszej wersji strony zmienił model rozliczeń. Ta sekcja zastępuje „Cennik w adminie” i „Wzory” wyżej.

- **Rozliczenie jest gotówkowe:** bez VAT i bez podatku dochodowego, na stronie i w PDF-ie.
- **Czas i coaching osobno:** klient płaci za czas według cennika tunelu i za coaching 800 zł za każdą godzinę czasu.
  - Od 2 h obowiązuje cena pakietu: 4300 zł za 2 h, więc każda dodatkowa godzina kosztuje 2150 zł.
  - Krócej niż 2 h obowiązuje stawka standardowa 2730 zł/h: 1,5 h = 4095 zł, 1 h = 2730 zł.
- **Czas z coachingiem:** zawsze 550 zł za 10 min.
- **Mój zysk** to przychód minus koszt tunelu (według tego samego cennika). Przy sprzedaży osobno zysk równa się więc kwocie za coaching.
- **Wejście:** liczba osób i czas łączny dla grupy (albo minuty na osobę). Strona dzieli czas po równo i liczy oba sposoby sprzedaży obok siebie.
- **Admin:** coaching / h, czas z coachingiem / 10 min, czas w tunelu / h, pakiet od h i cena pakietu, dane wystawcy, stopka.
