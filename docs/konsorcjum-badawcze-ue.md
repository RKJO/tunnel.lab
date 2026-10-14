# Konsorcjum badawcze i finansowanie UE — czy to jest realne?

Wersja robocza z 2026-10-13. Osobna analiza pomysłu właściciela: współpraca z FlySpot jako ośrodkiem
badawczym, z Łukasiewicz – Instytutem Lotnictwa (ILOT), finansowanie z funduszy UE, badania nad tym,
jak ciało unosi się w strudze, z korzyścią dla bezpieczeństwa skydivingu. Uzupełnia
`docs/spolecznosc-i-gra.md` i `docs/funkcje-i-wartosc.md`.

**Granice tej analizy (powiedziane z góry).** Nazwy programów, terminy i stopy dofinansowania
pochodzą z wyników wyszukiwania, w tym z blogów doradczych; **nie czytałem regulaminów naborów**.
Wszystko, co dotyczy kwot, kwalifikowalności i terminów, trzeba potwierdzić z punktem kontaktowym NCBR /
PARP lub krajowym punktem kontaktowym programu. Nie oceniam szans w procentach, bo nie mam na to danych —
podaję tylko znany wskaźnik sukcesu jednego programu.

---

## 1. Werdykt

**Realne jako projekt do przygotowania w ciągu 12–24 miesięcy; nierealne jako coś do „wdrożenia
teraz”.** Trzy powody, dla których warto: jest wskazana luka badawcza, jest infrastruktura po obu
stronach i jest instrument finansowania pasujący do układu „przedsiębiorstwo + jednostka naukowa”.
Trzy powody, dla których trzeba ostrożnie: hasło „bezpieczeństwo skydivingu” jest za szerokie, żeby je
zmierzyć; lider takiego projektu musi być przedsiębiorstwem z wkładem własnym i płynnością; terminy
najbliższych naborów prawdopodobnie miną przed gotowością wniosku.

**Rekomendacja:** zawęzić temat do czegoś, co da się zmierzyć i opisać w trzech pytaniach badawczych
(sekcja 4), zrobić mały pilot własnym kosztem, dopiero wtedy iść z wnioskiem.

---

## 2. Dlaczego może się udać

| Przesłanka | Dowód | Co z tego wynika |
|---|---|---|
| **Jest luka badawcza** | Praca Technionu (2022): aerodynamika ludzkiego ciała w swobodnym spadaniu jest „stosunkowo mało zbadanym obszarem”; symulacja CFD dla jednej osoby i jej sprzętu trwa dni; model skoczka zwalidowano w tunelu pionowym i w spadaniu ([arXiv](https://arxiv.org/pdf/2202.10233)) | Temat ma sens naukowy, a tunel pionowy jest uznanym narzędziem walidacji |
| **Są wcześniejsze badania, więc jest od czego zacząć i czym się różnić** | Prace na manekinach w tunelu; abstrakt UC Berkeley łączący tunel, tunel pionowy indoor i skoki ([SICB](https://sicb.org/?p=24404)) | Nowość trzeba pokazać wobec nich, nie udawać pustego pola |
| **ILOT ma infrastrukturę i otwartość na MŚP** | Tunel T-3: strumień 5 m, ok. 100 m/s (≈ 360 km/h), inwestycja ponad 100 mln zł z KPO, zbudowany m.in. dla małych i średnich firm ([xyz.pl](https://xyz.pl/dzieje-sie/swiatowej-klasy-tunel-aerodynamiczny-otwarty-w-polskim-instytucie-badawczym-1123), [Defence24](https://defence24.pl/technologie/najwiekszy-tunel-aerodynamiczny-w-regionie-nowa-infrastruktura-lukasiewicz-ilot)) | Można zmierzyć siły i momenty na manekinie w pozach z biblioteki |
| **FlySpot ma tunel pionowy i społeczność flyerów** | Cztery tunele w Polsce, organizator Polish Open | Można mierzyć człowieka w locie i rekrutować uczestników |
| **Jest instrument pasujący do układu** | NCBR, Ścieżka SMART: konsorcja; lider tylko przedsiębiorstwo, jednostki naukowe jako konsorcjanci; obowiązkowe prace B+R; każdy członek odpowiada za co najmniej jedno zadanie B+R ([NCBR](https://www.gov.pl/web/ncbr/sciezka-smart--projekty-realizowane-w-konsorcjach-ogloszenie-naboru-feng0101-ip01-00226), [oferta 2026](https://10mff.marr.pl/wp-content/uploads/2025/10/3-NCBR-Ofera-NCBR_FENG-na-2026-r.pdf)) | Struktura „firma + ILOT + tunel” jest zgodna ze schematem |
| **Mamy czym opisać pozy** | Biblioteka Pozycji jako dane (kąty stawów), JSON Schema, retarget, weryfikator | Powtarzalny, opisany język pozycji do protokołu pomiarów — to nasz rzeczywisty wkład |

---

## 3. Co jest twardym ograniczeniem

| # | Ograniczenie | Dlaczego | Jak zmniejszyć |
|---|---|---|---|
| 1 | **„Bezpieczeństwo skydivingu” jest za szerokie** | Nie znalazłem badań o ryzyku urazów ani standardów bezpieczeństwa lotu w tunelu; wnioski o bezpieczeństwie wymagają dużych prób i danych o zdarzeniach | Zawęzić do mierzalnych wielkości: prędkość zawisu, stabilność pozy, powtarzalność. Bezpieczeństwo jako **zastosowanie**, nie hipoteza główna |
| 2 | **Pomiar sił na swobodnie latającym człowieku jest pośredni** | Nie ma wagi pod flyerem; mierzy się prędkość powietrza przy zawisie, pozę (kamery, czujniki inercyjne) | Łączyć dwa źródła: człowiek w tunelu pionowym (dynamika) i manekin w T-3 (siły i momenty) |
| 3 | **Udział ludzi w badaniu** | Zgody, ubezpieczenie, odpowiedzialność za uraz, ewentualnie opinia komisji etycznej — nie sprawdziłem, czy jest wymagana dla pomiarów nie-medycznych | Ustalić z ILOT lub uczelnią na początku; zacząć od uczestników-instruktorów FlySpot |
| 4 | **Lider musi być przedsiębiorstwem z wkładem własnym** | W SMART lider to wyłącznie przedsiębiorstwo; potrzebny wkład własny i płynność. Dla jednoosobowej firmy bez przychodu to wyzwanie (moje rozumowanie, nie z regulaminu) | Rozważyć układ, w którym liderem jest większa spółka (np. operator tunelu), a Made4 partnerem technologicznym — do potwierdzenia z doradcą |
| 5 | **Dopasowanie do Krajowej Inteligentnej Specjalizacji** | Projekt musi wpisywać się w co najmniej jedną KIS; nie sprawdziłem, która pasuje | Sprawdzić listę KIS z doradcą NCBR |
| 6 | **Terminy** | Eurostars Call 11 zamknięty 10.09.2026 ([Accelopment](https://accelopment.com/blog/funding/eurostars-call-11-in-september-2026-what-calls-9-and-10-reveal-for-sme-applicants/)); drugi nabór SMART planowano na II połowę 2026 — czasu na przygotowanie nie ma | Celować w nabory 2027; terminy potwierdzić na stronach NCBR i Eureka |
| 7 | **Konkurencja** | Eurostars, Call 9: 648 wniosków, 124 rekomendowane (≈ 19%) | Wniosek trzeba przygotować jak publikację, z partnerem, który to już robił |
| 8 | **Czas tunelu to przychód FlySpot** | Godziny pomiarów blokują sprzedaż lotów | Budżet projektu musi zawierać zakup godzin tunelu po cenie rynkowej |
| 9 | **Eurostars wymaga układu międzynarodowego** | Lider — innowacyjne MŚP; co najmniej dwa niezależne podmioty; wyłącznie zastosowania cywilne; do weryfikacji, czy z dwóch krajów | Naturalny partner zagraniczny: tunel w innym kraju (np. FlyTribe w Norwegii — zakładam, że to jest „Fly Trape”) |

---

## 4. Zawężony temat (propozycja)

**Roboczy tytuł:** *Parametryczna baza aerodynamiczna pozycji ciała w locie swobodnym.*

**Idea:** połączyć bibliotekę pozycji (kąty stawów) z mierzalnymi własnościami: prędkość zawisu, opór,
stabilność, powtarzalność. To jednocześnie (a) wiedza o locie, (b) dane do realistycznego trenera
i gry — **ta sama fizyka, której gra sterowana i tak potrzebuje** (zob. `spolecznosc-i-gra.md` §4),
(c) podstawa do wniosków o bezpieczeństwie treningu.

**Trzy pytania badawcze (do dopracowania z ILOT):**
1. Jak zmienia się prędkość zawisu między pozycjami bazowymi (belly, back, sit, head-down) u tej samej
   osoby i między osobami?
2. Jak parametry pozy (kąty stawów w bibliotece) przekładają się na siły i momenty na manekinie
   w T-3, a na tej podstawie — na stabilność pozycji?
3. Czy model lotu skalibrowany na tych danych odtwarza zachowanie flyera lepiej niż model bez
   kalibracji?

**Pakiety pracy (szkic):**

| Pakiet | Zakres | Kto |
|---|---|---|
| WP1 | Protokół pomiarowy, definicja pozycji (biblioteka, schemat) | Made4 |
| WP2 | Pomiary w tunelu pionowym: prędkość zawisu, poza z kamer / czujników | FlySpot + Made4, ILOT (metodyka) |
| WP3 | Pomiary manekina w T-3: siły i momenty dla pozycji z biblioteki | ILOT |
| WP4 | Model lotu i walidacja (w stylu pracy Technionu) | ILOT + Made4 |
| WP5 | Zastosowania: trener, gra, narzędzia trenerskie; wnioski dla treningu | Made4 + FlySpot |

Poziom gotowości technologicznej: orientacyjnie od TRL 3–4 do 6 (szacunek, typowy dla projektów B+R).

---

## 5. FlySpot jako „ośrodek badawczy”

FlySpot jest **operatorem komercyjnym**; nie musi mieć statusu ośrodka badawczego, żeby uczestniczyć:
w schemacie SMART organizacje badawcze to osobna kategoria, a przedsiębiorstwa realizują zadania B+R we
własnym zakresie. Czy tunel jako infrastruktura komercyjna kwalifikuje się jako koszt, i na jakich zasadach
— **do potwierdzenia w regulaminie naboru**. To nie jest rzecz do zgadywania.

**Co FlySpot może dać:** godziny tunelu, flyerów-instruktorów jako uczestników, wiarygodność i dostęp do
społeczności, kontekst zawodów.
**Czego może chcieć:** udział w innowacji (ulga B+R, wizerunek), kanał marketingowy, finansowane godziny
tunelu, wyniki praktyczne dla szkolenia.

---

## 6. ILOT — co wiem, a czego nie

Wiem: ma tunel T-3 i laboratorium aerodynamiczne, współpracuje z dużymi partnerami przemysłowymi
(GE, Airbus, Pratt & Whitney), infrastrukturę zbudowano także z myślą o MŚP.

**Nie znalazłem** w źródłach ani prac nad biomechaniką człowieka, ani nad spadochronami w ILOT. To jest
jednocześnie szansa (nowy temat dla nich) i pytanie, czy mają zespół i chęć. Trzeba po prostu zapytać,
z dwustronicową koncepcją w ręku. Warto też sprawdzić uczelnie z biomechaniką i instytucje medycyny
lotniczej jako uzupełnienie lub alternatywę — **nie weryfikowałem ich ofert**.

---

## 7. Dwie ścieżki

| | **A. Projekt B+R z dotacją** | **B. Mały pilot bez dotacji** |
|---|---|---|
| Zakres | Pełny, WP1–WP5 | 5–8 pozycji bazowych, kilku flyerów, jedna seria pomiarów; opcjonalnie usługa pomiarowa ILOT |
| Czas | 12–24 miesięcy do umowy, potem realizacja | 2–4 miesięcy |
| Koszt własny | Wkład własny + zaangażowanie przy wniosku i sprawozdawczości | Godziny tunelu + usługa; kwoty do ustalenia |
| Wynik | Dane, model, wdrożenie w produktach | Dane wstępne i protokół — **materiał do wniosku** |
| Ryzyko | Odrzucenie wniosku, zaangażowanie czasu | Wynik nieczytelny, ale tanio |

**Rekomendacja:** B przed A. Pilot daje to, czego wniosek najbardziej potrzebuje: dane wstępne,
sprawdzony protokół i partnerów, którzy już pracowali razem.

---

## 8. Ścieżka w czasie

| Okres | Co | Wynik |
|---|---|---|
| 0–3 mies. | Rozmowa z FlySpot (list intencyjny); dwustronicowa koncepcja do ILOT; przegląd literatury; trzy pytania badawcze; decyzja o strukturze prawnej | Zaangażowani partnerzy, zawężony temat |
| 3–9 mies. | Pilot (ścieżka B); wydanie 1 i analityka | Dane wstępne, protokół, pierwsze liczby użycia |
| 9–15 mies. | Konsultacje w NCBR / PARP / krajowym punkcie Eureka; konsorcjum; wniosek | Złożony wniosek |
| 15–24 mies. | Ocena i umowa | Dofinansowanie (jeśli się uda) |

Czas oceny i podpisania umowy — szacunek z ogólnych doświadczeń, nie z źródeł.

---

## 9. Co to daje wycenie i inwestorowi

- **Pieniądze nierozwadniające udziałów**, zamiast sprzedaży części firmy.
- **Fosa danych:** pomiary i model lotu, których konkurent z samym renderem nie ma.
- **Wiarygodność** wobec tuneli i sponsorów (instytut, nauka, bezpieczeństwo).
- **Ale:** przychód nie rośnie od razu; dotacja B+R wymaga realizacji planu i raportów, więc zjada czas
  właściciela, który w tej samej chwili jest potrzebny na treści i lejek. To realny koszt alternatywny.

W wycenie z `funkcje-i-wartosc.md` nie uwzględniłem nic z tej ścieżki. Jeśli pilot się uda, to
przesunie scenariusz C (400 tys. – 1 mln zł) w górę przede wszystkim przez pozycję „platforma
z danymi”, a nie przez przychód.

---

## 10. Co zrobić najpierw

1. **Rozmowa z FlySpot** o dwóch rzeczach naraz: pilot na stronie (cel marketingowy) i gotowość do
   wspólnego projektu badawczego (cel długoterminowy). List intencyjny wystarczy.
2. **Dwustronicowa koncepcja do ILOT** z pytaniem, czy mają zespół i zainteresowanie.
3. **Przegląd literatury** (Technion, Berkeley i cytowane prace), żeby sformułować nowość.
4. **Konsultacja w NCBR / PARP** i u krajowego punktu kontaktowego Eureka: terminy 2027, stopy, lider.
5. **Decyzja o strukturze prawnej** Made4 (kto będzie liderem lub partnerem).

---

## 11. Dokument dla inwestora — z czego go złożyć

Jeśli zdecydujesz, że ma powstać, składam go z trzech dokumentów:

| Sekcja dokumentu | Źródło |
|---|---|
| Problem i produkt, funkcje | `funkcje-i-wartosc.md` §1–3 |
| Rynek i konkurencja | `funkcje-i-wartosc.md` §6 |
| Korzyści dla społeczności, gra | `spolecznosc-i-gra.md` §3–4 |
| Wycena i progi | `funkcje-i-wartosc.md` §7 |
| Ścieżka sponsora i tuneli | `spolecznosc-i-gra.md` §5 |
| Ścieżka badawcza i finansowanie | ten dokument §4–8 |
| Ryzyka | `funkcje-i-wartosc.md` §8 + ten dokument §3 |

Dokument dla inwestora, dla tunelu i dla instytutu to trzy różne teksty o różnym nacisku; zdecyduj,
do kogo ma być pierwszy.

---

## 12. Czego nie sprawdziłem

Regulaminów naborów (stopy, minimalna wartość projektu, kwalifikowalność infrastruktury komercyjnej);
dokładnych terminów naborów 2027; kompetencji ILOT w biomechanice człowieka; wymogu opinii komisji
etycznej; wymogów KIS; aktualnej struktury i statusu prawnego Made4; ofert uczelni i instytucji medycyny
lotniczej; programów Horizon Europe (poza zakresem tej rundy wyszukiwań).
