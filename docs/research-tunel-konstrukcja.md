# Research: konstrukcja tunelu aerodynamicznego (makieta-przekrój)

Przygotowanie do modelu całego tunelu jako makiety-przekroju (Blender →
.glb/.fbx) zamiast płaskiej siatki w szklanej komorze (`src/scene/dimensions.js`).
Stan na 2026-10-26. **Nic tu nie jest decyzją** — to dane ze źródeł z
oznaczeniem, co jest daną, a co moim szacunkiem. Liczby z patentów to zakresy
„preferowane” z opisu wynalazku, nie pomiary zbudowanego obiektu. Rysunków i
zdjęć nie pobierałem; podaję tylko linki. Nie jest to porada prawna.

Oznaczenia statusu: **D-pat** dana z patentu, **D-prod** dana producenta lub
operatora, **D-praca** dana z pracy dyplomowej, **D-prasa** dana z prasy,
**S** szacunek (mój lub projektowy).

## 0. Najkrócej

1. **Kolejność obiegu jest ta sama we wszystkich źródłach pierwotnych**:
   komora → dyfuzor → narożnik 1 → górny kanał poziomy → narożnik 2 → pionowy
   kanał powrotny → narożnik 3 → dolny kanał poziomy → narożnik 4 → (honeycomb)
   → zwężka → siatka → komora. Cztery narożniki z kierownicami, dyfuzory
   przed i za wentylatorami (US11707689, US8668497, US9375646, METU).
2. **Wentylatory stoją w dwóch miejscach**: w górnym kanale poziomym
   (SkyVenture/iFLY) albo w pionowych odnogach powrotnych (Bottrop/ISG,
   Strojírny Litvinov/Hurricane Factory, Aerodium, praca METU). Typowo 4
   wentylatory osiowe ⌀ ok. 3,1–3,5 m po ok. 0,2–0,4 MW. Czterech *powrotów*
   nie znalazłem; jest jeden albo dwa.
3. **Proporcje dla 14 ft** (dane producentów): całość 30–35 m (Aerodium PRO
   30 m, Monachium 30 m, Bottrop 35 m), szklana komora 11–17 m, ok. 10 m pod
   siatką (Aerodium 9,8 m; METU 10,1 m), ok. 8,5 m nad komorą. Nasze 5 m
   komory w `dimensions.js` jest skrótem, nie realnym tunelem.
4. **Zwężka ok. 5:1** (patent Airborne „najbardziej preferowane”, METU 5,0),
   dyfuzor 2–4° (kąt stożka równoważnego) do ok. 7°, kierownice o cięciwie
   0,5–0,9 m, prędkość w komorze 55–80 m/s.
5. **Siatka**: linka ze stali nierdzewnej ok. 2,4 mm (3/32") 17-splotowa,
   naciągnięta przez sprężyny ściskane, końce schowane w obwodowym pierścieniu
   (widać tylko linki). **Oczko jest niepewne** — patent sam sobie przeczy
   („60 cm” kontra 122 linki), prawdopodobnie 5–7 cm.
6. **Pod siatką**: zwężka (kwadrat → koło), honeycomb ze stali (przykład:
   komórki ok. 130 mm, głęb. 500 mm, ścianka 0,3 mm), kierownice dolnego
   narożnika; podziemie wentylowane do plenum przez otwory w strefie wejścia.
7. **Wejście**: szczelny korytarz, śluza z dwojgiem drzwi, drzwi w ścianie
   komory, próg amortyzujący (Aerodium). Wymiarów drzwi nie znalazłem.
8. **Luki**: brak gotowego modelu 3D pionowego tunelu do pobrania; schemat
   Bottrop (Commons, CC BY 4.0) jest najlepszą referencją, ale go nie
   otwierałem; „14 ft = Flyspot” niepotwierdzone (strony Flyspot: 4,2 i
   4,5 m); FAI 4.2.1 nie zweryfikowałem (sekcja 6).

## 1. Obieg powietrza, element po elemencie

### 1.1 Schemat (przekrój pionowy, dwa powroty, poglądowo, bez skali)

Przekrój przez oś komory pokazuje obie odnogi powrotne (symetria jak na rys.
19 w pracy METU). Strzałki `^`/`v` to kierunek przepływu.

```
 [4] górny kanał poziomy: od narożnika 1 powietrze płynie w lewo i w prawo
+------------+      +-------------------+      +------------+
| [5] nar. 2 |<-----|   [3] narożnik 1  |----->| [5] nar. 2 |
|            |      +-------------------+      |            |
|       v    |      |         ^         |      |       v    |
|            |      |  [2] dyfuzor 2-7° |      |            |
|            |      +-------------------+      |            |
|odnoga LEWA |      |  [1] KOMORA LOTU  |      |odnoga PRAWA|
|[6] wentyl. |      |  szkło śr. 4,267m |      |[6] wentyl. |
|            |      |    wys. 11-17 m   |      |            |
|[7] wymiana |      |     ^   ^   ^     |      |[7] wymiana |
| powietrza  |      |                   |      | powietrza  |
|            |      +====[11] SIATKA====+      |            |
|       v    |      |  [10] zwężka 5:1  |      |       v    |
|            |      |   [9] honeycomb   |      |            |
| [8] nar. 3 |----->|  [9a] narożnik 4  |<-----| [8] nar. 3 |
+------------+      +-------------------+      +------------+
 [8] dolne kanały poziome: z obu odnóg do narożnika 4 pod komorą
 Wariant A: wentylatory w [4] (SkyVenture/iFLY). Wariant B: w [6] odnogach
 (Bottrop/ISG, Litvinov, Aerodium, METU). Podłoga sali = poziom [11].
```

### 1.2 Elementy w kolejności przepływu

| # | Element | Co robi | Dane (źródło) |
| --- | --- | --- | --- |
| 1 | Komora lotu (flight chamber) | Pionowy strumień nośny; ściana z szyb | Prędkość nośna ok. 55 m/s (195 km/h) dla człowieka belly-down <https://patents.google.com/patent/US10610793>; przekrój wielokąt/koło: dwunastokąt (Bottrop) <https://patents.google.com/patent/US8668497B2/en>, ośmiokąt (METU) |
| 2 | Dyfuzor nad komorą | Rozszerza przekrój i zwalnia powietrze przed narożnikiem (mniejsze straty, mniejszy wentylator); przejście koło → prostokąt, często z FRP | SkyVenture: 3,5–5° od osi, kąt stożka równoważnego 7–10° <https://patents.google.com/patent/US7156744>; Airborne: 2–4° (najbardziej pref.), długość 15–20 ft <https://patents.google.com/patent/US9375646B2/en>; METU: 2,4° (5 m) potem 7,54° (12,74 m) |
| 3 | Narożnik 1 | Zawraca strumień z pionu w poziom; przy dwóch powrotach rozdziela go na pół; kierownice | Narożniki „ekspandujące” 1,1–1,5 (zakres 1,01–3,0) <https://patents.google.com/patent/US9375646B2/en>; METU: cięciwa 0,897 m, 8–13 rzędów w narożniku |
| 4 | Górny kanał poziomy | Łączy narożniki 1 i 2; w wariancie A tu stoją wentylatory; w dachu bywa wylot powietrza | iFLY: „upper horizontal plenum” z dwoma kanałowymi wentylatorami <https://patents.google.com/patent/US11707689> |
| 5 | Narożnik 2 → pionowy kanał powrotny | Zawraca w dół | j.w. |
| 6 | Wentylatory | Osiowe, z centralnym stożkiem (nose/tail cone), dyfuzory przed i za | Zob. 1.3 |
| 7 | Wymiana powietrza i chłodzenie | Odprowadza ciepło tarcia (patrz 1.4) | Zob. 1.4 |
| 8 | Narożnik 3, dolny kanał poziomy | Zawraca w poziom pod komorą | METU: narożnik 3 (10 rzędów kierownic), dyfuzor 4 do 31,4 m² na odnogę |
| 9 | Narożnik 4 + komora uspokajająca / honeycomb | Zawraca w górę, wyrównuje profil prędkości | Airborne: „hexagonal comb” tuż przed zwężką <https://patents.google.com/patent/US9375646B2/en>; stal nierdzewna, komórki ok. 129 mm, głęb. ok. 500 mm, ścianka 0,3 mm (przykład) <https://patents.google.com/patent/US10610793>; METU: komora uspokajająca 0,5 m bez siatek w bilansie |
| 10 | Zwężka (contraction / inlet contractor / jet nozzle) | Przyspiesza strumień, kwadrat → koło; często dwustopniowa: część w dolnym kanale + część w narożniku | Stosunek pól 5:1 (3:1–6:1), długość/szerokość ok. 1,0 <https://patents.google.com/patent/US9375646B2/en>; METU 62,83 m² → 12,57 m² (5,0), długość 5 m; iFLY: dwustopniowa, ścięcie wysokości <https://patents.google.com/patent/US11707689> |
| 11 | Siatka lotu (cable floor) | Podłoga lotu; przepuszcza strumień; patrz sekcja 4 | Sekcja 4 |

Praca METU cytuje literaturę: typowy stosunek zwężki w tunelach to 6–10;
projekt METU i patent Airborne używają 5. Stosunek 5:1 to dobry punkt wyjścia
do makiety, ale nie znalazłem danych zbudowanych tuneli rekreacyjnych.

### 1.3 Gdzie stoją wentylatory — co mówią źródła

- **Szczyt (wariant A).** SkyVenture: „fans mounted horizontally in a top
  member”, komora po stronie *ssącej* wentylatorów, jeden lub dwa powroty
  <https://patents.google.com/patent/US7156744>. iFLY: dwa wentylatory
  kanałowe w górnym kanale poziomym; wentylatory mogą stać też gdzie indziej w
  pętli <https://patents.google.com/patent/US11707689>.
- **Pionowe odnogi (wariant B).** Bottrop (Indoor Skydiving Bottrop GmbH):
  cztery wentylatory w układzie 2×2 w drugiej sekcji pionowej, dyfuzor nad
  nimi i pod nimi, łopatki z karbonu <https://patents.google.com/patent/US8668497B2/en>.
  Strojírny Litvinov (budowniczy tuneli Hurricane Factory): wentylatory w
  pionowych odnogach równoległych do komory, rozdzielone już w górnym kanale;
  w tle krytyka wentylatorów u góry (wysoko położony środek ciężkości)
  <https://patents.google.com/patent/WO2011044860A1/en>. Aerodium: zespół
  wentylatorów w drugiej części pionowej
  <https://patents.google.com/patent/WO2018122575A1/en>. Praca METU: dwa
  powroty, w każdym dwa wentylatory obok siebie
  <https://open.metu.edu.tr/bitstream/handle/11511/20328/index.pdf>.
- **Liczba, średnica, moc.**

| Obiekt / projekt | Liczba × moc | Średnica wentylatora | Źródło | Status |
| --- | --- | --- | --- | --- |
| Bottrop (komora ⌀ 4,3 m) | 4 × 400 kW, 1000 m³/s, >280 km/h | brak | esut.de <https://esut.de/2019/05/meldungen/streitkraefte/12588/vom-buerostuhl-zur-freifallausbildung/>; t-online: łącznie 2170 PS <https://www.t-online.de/leben/reisen/deutschland/id_62542780/indoor-skydive-in-bottrop-fallschirmspringen-in-der-halle.html> | D-prasa |
| Flyspot Warszawa | 4 × 350 kW, do 310 km/h | brak | <https://spidersweb.pl/2015/10/tunel-aerodynamiczny-warszawa-flyspot.html> | D-prasa |
| SkyVenture, 14 ft | 4 × 300–400 HP; maks. 135–160 mph | brak | METU, tab. 3 (dane przypisane SkyVenture, nie do sprawdzenia u źródła) | D-praca |
| Hurricane Factory Berlin (⌀ 5,2 m) | 6 wentylatorów, >280 km/h | brak | <https://www.top10berlin.de/de/cat/freizeit-268/team-sport-2072/hurricane-factory-berlin-gmbh> | D-prasa |
| Aerodium PRO R3/R4/R5 (⌀ 4,3 m) | przyłącze 960 / 1260 / 1900 kW | brak | katalog 2025 <https://content.aerodium.technology/uploads/2025/02/2025-AERODIUM-CATALOGUE.pdf> | D-prod |
| Projekt METU (równoważnik ⌀ 4 m) | 4 × ok. 320 kW, 600 obr./min, 817 m³/s przy 65 m/s | 3,15 m (piasta 1,575 m) | praca METU | D-praca |
| Patent Romanenko | wentylatory ok. 3,5 m; „zwykłe” 2–3 m; >3,2 m w zastrzeżeniu | 3,5 m | <https://patents.google.com/patent/US10610793> | D-pat (przykład) |

Moc wskazuje na ok. 0,9–1,9 MW zainstalowane przy 14 ft (S: 4 × 300 HP to
ok. 0,9 MW, Aerodium R5 to 1,9 MW przyłącza).

### 1.4 Wymiana powietrza i chłodzenie

Tarcie nagrzewa obieg, więc źródła opisują cztery sposoby:

- **Żaluzje i wymiana z otoczeniem (pasywna).** SkyVenture: żaluzje po
  przeciwnych ścianach kanału powrotnego tworzą dyszę, która zasysa powietrze
  bez wentylatora <https://patents.google.com/patent/US7156744>. Bottrop: wylot
  w górnym narożniku (z dyfuzorem), wlot z żaluzjami w górnym kanale
  poziomym, klapy odchylane o ok. 45° <https://patents.google.com/patent/US8668497B2/en>.
  Aerodium: wylot i wlot za kierownicami, drzwi/klapa o regulowanym
  otwarciu <https://patents.google.com/patent/WO2018122575A1/en>. METU
  zakłada do 20% wymiany powietrza (S).
- **Wymiennik w kierownicach.** iFLY: kierownice jako wymiennik ciepła
  (profil aluminiowy z kanałami na czynnik), do 65 ft długości
  <https://patents.google.com/patent/US9194632B2/en>; Whiting-Turner o iFLY
  Westchester: kierownice jako chłodnice z wodą lodową, zwężka do 180 mph
  (wyciąg z wyników wyszukiwania; strona dawała mi 403)
  <https://www.whiting-turner.com/projects/entertainment/ifly-westchester/>.
- **Wymiennik + wentylatory pomocnicze, bez wymiany powietrza.** Litvinov
  <https://patents.google.com/patent/WO2011044860A1/en>.
- **Woda morska** w wymienniku (statek) <https://patents.google.com/patent/US7156744>.

Aerodium w katalogu zalicza „pasywne chłodzenie” do mitów i deklaruje
chłodzenie aktywne, a zgłoszenie PCT tego producenta (WO2018122575) opisuje
chłodzenie pasywne — sprzeczność, nie rozstrzygam.

## 2. Warianty układu

| Układ | Przykład | Wentylatory | Źródło |
| --- | --- | --- | --- |
| Jedna pętla, jeden powrót | Bottrop / ISG (Flyspot) | 4 w pionowej odnodze, 2×2 | US8668497; strona Flyspot: technologia ISG, geometria z TU Berlin <https://www.flyspot.com/en/how-we-do-it/technology/> |
| Dwa powroty, wentylatory w pionach | Hurricane Factory (Strojírny Litvinov); projekt METU | w pionach równoległych do komory | WO2011044860; METU |
| Dwa powroty, wentylatory u góry | iFLY / SkyVenture | w górnym kanale poziomym | US11707689; US7156744 |
| Jeden powrót, wentylator w pionie | Aerodium (recirkulacja, patent pasywnego chłodzenia) | w drugiej części pionowej | WO2018122575 |
| Narożniki ekspandujące | Airborne America (San Diego: szklane tuby 30 ft × 14 ft wg prasy) | w powrocie | US9375646; <https://www.bdcnetwork.com/airborne-america-takes-flight-san-diego> |
| Otwarty, jeden przelot | SkyVenture Orlando; Aerodium O1/O2/O2s (Mobile 8,3 m, Permanent 10 m, PRO 13 m wysokości) | 5 wentylatorów promieniowo u góry (patent SkyVenture) | US6083110 <https://patents.google.com/patent/US6083110A/en>; katalog Aerodium, s. 14 |
| Wolnostojąca „szklana wieża” (zamknięty) | Aerodium PRO R3–R5 („Enclosed Pro” w liście referencji): 30 m wysokości, obrys 25,3 × 12,8 m; Entry R1 9 m, Semi-PRO R2 20 m | w konstrukcji | katalog Aerodium, s. 14 i 18 |
| W budynku żelbetowym | Flyspot Warszawa: 33 × 22 m, 38 m wysokości (11 m nad ziemią wg architektów) | — | <https://www.archdaily.com/903172/flyspot-warsaw-biuro-projektow-lewicki-latak> |
| W budynku, część poziomą pod ziemią | Bottrop: dolna sekcja pod terenem; centrum handlowe: cokół ok. 7 ft | — | US8668497; US7156744 |

Uwagi:

- **Cztery powroty** — nie znalazłem. iFLY pisze, że „więcej niż dwa” są
  możliwe (nie pokazane na rysunku) <https://patents.google.com/patent/US11707689>.
  Cztery to liczba *wentylatorów* w większości obiektów.
- Katalog Aerodium oznacza R1–R5 jako „Enclosed” (zamknięty obieg), O1/O2/O2s
  jako „Open-air”, a Shanghai Disney (R4) jako „custom open recirculation” —
  nazewnictwo nie jest ostre; obrysy z s. 14 dla R1–R5 traktuję jako
  zamknięte.
- Oznaczenia modeli SkyVenture (14O4…, 14R6…) w tab. 3 pracy METU: litery
  O i R to (moja interpretacja) układ otwarty i recyrkulacyjny; liczba po
  literze nie jest liczbą wentylatorów.

## 3. Wymiary i proporcje dla komory ok. 14 ft

Konwersje: 14 ft = 4,267 m; pole 14,3 m². Moje obliczenia oznaczone S.

| Parametr | Wartość | Źródło | Status |
| --- | --- | --- | --- |
| Średnica komory | 4,26–4,3 m (Bottrop, Wiedeń, Monachium, Hurricane Factory Praga, Aerodium PRO); Flyspot: 4,2 m (Katowice), 4,5 m (strona ogólna) | <https://esut.de/2019/05/meldungen/streitkraefte/12588/vom-buerostuhl-zur-freifallausbildung/>, <https://www.jochen-schweizer-arena.de/en/indoor-skydiving-championship-2027/>, <https://www.flyspot.com/en/?p=4835>, <https://www.flyspot.com/en/our-attractions/flyspot-tunnel/> | D-prod |
| Kształt przekroju | koło (Aerodium), dwunastokąt (Bottrop, patent), ośmiokąt (METU) | US8668497; katalog Aerodium | D |
| Wysokość szklanej komory | 9,1 m (Airborne, prasa) • 11 m (Aerodium PRO) • 12 m (Flyspot, niejasne co mierzone) • 15 m (Monachium, Wiedeń; Berlin też 15 m, ale ⌀ 5,2 m) • 17 m (Bottrop) | katalog Aerodium s. 14; Jochen Schweizer Arena; <https://www.t-online.de/leben/reisen/deutschland/id_62542780/indoor-skydive-in-bottrop-fallschirmspringen-in-der-halle.html>; Wiedeń: <https://wien.orf.at/v2/news/stories/2729690/> (4 m, 15 m), <https://www.praterwien.com/en/attractions/details/windobona-sky-diving> | D-prod/D-prasa |
| Wysokość całkowita | 30 m (Aerodium PRO 30–30,7 m; Monachium 30 m) • 35 m (Bottrop) • 38 m budynku (Flyspot) • METU: ok. 34 m (suma Tab. 5–20, S) • patent SkyVenture: 50–120 ft (15–37 m), w zastrzeżeniu zależnym 50–60 ft | katalog Aerodium; esut/t-online; ArchDaily; METU; US7156744 | D / S |
| Ponad komorą (dyfuzor + górny narożnik) | 8,5 m (Aerodium, odczyt z rysunku); METU 20,9 m (5 + 12,74 + 3,2, długie dyfuzory) | katalog Aerodium s. 14; METU | D-prod / D-praca |
| Pod siatką (do dna dolnego kanału) | 9,8 m (Aerodium, odczyt z rysunku); 10,1 m (METU: zwężka 5 + komora 0,5 + narożnik 4,6, S); iFLY: dotąd ok. 25 ft (7,6 m) lub więcej, nowy układ ≤ 1,3 D = 5,5 m (dwa powroty) lub ≤ 1,9 D = 8,1 m (jeden) | j.w.; US11707689 | D-prod / D-pat |
| Obrys konstrukcji | 25,3 × 12,8 m (Aerodium R4); budynek Flyspot 33 × 22 m | katalog Aerodium s. 18; ArchDaily | D |
| Stosunek zwężki | 5:1 (3:1–6:1); METU 5,0; literatura 6–10 | US9375646; METU | D-pat / D-praca |
| Zwężka: wlot dla 14 ft | ok. 71,5 m² = kwadrat ok. 8,5 × 8,5 m (5 × 14,3 m²); długość 0,75–1,25 szerokości, METU 0,63 | obliczenie z danych wyżej | S |
| Kąt dyfuzora | 2–4° (równoważny, Airborne); 3,5–5° od osi (SkyVenture, równoważny 7–10°); ok. 7° (3–7° akceptowalne, US6083110); METU 2,4° / 7,54° | patenty, METU | D-pat |
| Ekspansja narożników | 1,1–1,5 (zakres 1,01–3,0) | US9375646 | D-pat |
| Kierownice | cięciwa 0,5 m, rozstaw 15 cm (przykład) vs 0,2–0,3 m „zwykłe”; METU 0,897 m | US10610793; METU | D-pat / D-praca |
| Przekrój odnogi powrotnej | METU: ok. 18 m² na odnogę (po dyfuzorze 2), 31,4 m² po dyfuzorze 4; dla 14 ft skala ok. ×1,14 (ok. 18–21 m², S) | METU, tab. 9, 17 | D-praca / S |
| Wentylatory | zob. 1.3: 4 × ⌀ 3,15–3,5 m | j.w. | D |
| Prędkość w komorze | nośna 55 m/s; SkyVenture 14 ft maks. 135–160 mph (60–72 m/s); Bottrop 286,5 km/h (80 m/s); Aerodium 285 km/h; METU 65 m/s; typowo loty do ok. 50% maks. (Aerodium) | patent US10610793, METU, katalog Aerodium, t-online | D |
| Strumień objętościowy | Bottrop 1000 m³/s; METU 817 m³/s; dla 14 ft 790–1140 m³/s przy 55–80 m/s (S) | esut; METU | D / S |
| Bilans strat (METU) | suma 1097 Pa; siatka 264 Pa (ok. ¼), 4 osoby 406 Pa; punkt pracy wentylatora 1250 Pa | METU, tab. 21–23 | D-praca |
| Grubość szkła | 4 cm (Flyspot); wariant z akrylu 3 in (SkyVenture, rys. 27) | <https://www.flyspot.com/en/how-we-do-it/technology/>; US7156744 | D-prod / D-pat |
| Hałas | 63–65 dB w strefie widzów | katalog Aerodium | D-prod |

Ustalenie istotne dla kodu: **repo modeluje komorę 5 m** (do linii
sędziowskich), a realne szkło ma 11–17 m. Do makiety proporcjonalnej bliższe
są 11 m (Aerodium PRO) lub 15 m (Monachium).

## 4. Strefa siatki — detal do realistycznego modelu

### 4.1 Siatka (cable floor): materiał, oczko, naciąg, mocowanie

- **Materiał.** SkyVenture: linka lotnicza ze stali nierdzewnej 3/32" (ok.
  2,4 mm), 17 splotów, „122 linki tworzą podłogę”; oba końce przez sprężynę
  ściskaną, której napięcie reguluje „odbicie” podłogi
  <https://patents.google.com/patent/US7156744>. Starszy patent: linka
  ocynkowana 1/8"–3/32" (3,2–2,4 mm) z końcówkami kulkowymi i tulejami
  prowadzącymi <https://patents.google.com/patent/US6083110A/en>. Wersje
  „o zmniejszonym oporze”: zewnętrzne druty ok. 0,48 mm, profil śrubowy
  <https://patents.google.com/patent/CA2865999C/en>.
- **Oczko — niepewne.** Ten sam opis SkyVenture mówi „siatka 2′ × 2′ (60 cm ×
  60 cm)”, ale 122 linki na komorze ok. 4,3 m dają rozstaw ok. 7 cm (S);
  praca METU przyjmuje oczko 60 mm i drut 3 mm. Do modelu przyjąłbym ok. 6–7
  cm i sprawdził na zdjęciu (sekcja 4.8).
- **Mocowanie (iFLY).** Wszystkie linki tej samej długości, układ kwadratowy;
  każda na śrubie oczkowej ze sprężyną ściskaną; końce w kasetach (weldments)
  po obwodzie komory, każda kaseta ma płytę montażową, owiewkę (fairing)
  łączącą ścianę plenum ze ścianą komory oraz płytę pokrywową, która jest
  podłogą sali po stronie widzów; dostęp do linek od góry
  <https://patents.google.com/patent/US11707689>.
- **Mocowanie (pierścień, patent łotewskich wynalazców).** Pierścieniowa rama wokół
  strefy lotu, otwarta tylko od wewnątrz; sprężyny i końce linek schowane,
  na zewnątrz tylko linki; ślizg z otworami prowadzącymi i szczotką
  (cichszy przepływ), linki mogą ruszać się w górę i w dół bez dotykania
  ramy; platforma wejściowa zawiasowa w poziomie górnej powierzchni ramy,
  ze spódnicą zakrywającą szczelinę. Inwentorzy łotewscy; powiązanie z
  Aerodium nie wynika ze strony patentu
  <https://patents.google.com/patent/WO2020035717A1/en>.
- **Szczelina oddechowa (breather slot).** Tuż przed siatką; siatka na
  krążkach do regulacji napięcia i wymiany <https://patents.google.com/patent/US9375646B2/en>.

### 4.2 Co widać pod siatką

- **Zwężka** (kwadrat → koło, gładka) i honeycomb pod komorą: stal
  nierdzewna, ścianki 0,3 mm (0,05 mm możliwe), komórki ok. 129 mm, głębokość
  ok. 500 mm <https://patents.google.com/patent/US10610793>. Przejście nad
  komorą lotu (dyfuzor) jest tam z FRP, z płynnym przejściem koło → prostokąt.
- **Kierownice w dolnym narożniku** i „ridge” (grzbiet na osi) w podłodze
  plenum: działa jak kierownica, poprawia równomierność w środku komory;
  łuki ok. 45° <https://patents.google.com/patent/US11707689>.
- **Podziemie** wokół narożnika 4 jest wentylowane do plenum przez otwory w
  strefie wejścia, więc siatka nie zmienia tam warunków (iFLY, tamże).
- Przy siatce może być przepustowa wstawka ściany komory (perforowane panele)
  oraz mały deflektor poniżej każdego otworu wejściowego
  <https://patents.google.com/patent/US7156744>.

### 4.3 Poziom podłogi wokół komory

Płyta pokrywowa kasety jest podłogą sali na „poziomie obserwacyjnym” tuż przy
komorze (iFLY), platforma wejściowa jest równo z górną płaszczyzną pierścienia
(WO2020035717); przedsionek może być na poziomie terenu albo podniesiony
(Bottrop, US8668497). U Aerodium PRO pokład na poziomie lotu jest ok. 9,8 m
nad terenem (odczyt z rysunku w katalogu s. 14, S) — cały tunel stoi w wieży,
nie w piwnicy. Dla makiety:
**podłoga sali = poziom siatki (płasko), pod nią widoczna zwężka.**

### 4.4 Drzwi i strefa wejścia (staging)

- **Śluza dwustopniowa.** iFLY: szczelny korytarz łączący sąsiedztwo z
  komorą, „flyer exchange device” z dwojgiem przeciwległych drzwi
  <https://patents.google.com/patent/US11707689>; SkyVenture: dwie śluzy,
  drzwi do otoczenia, drzwi pośrednie, wejścia do komory bez drzwi, z
  zawiasami lub przesuwne; okna do podglądu
  <https://patents.google.com/patent/US7156744>.
- **Ciśnienie.** W najwęższym przekroju (komora) ciśnienie jest niższe niż
  na zewnątrz, więc połączona z nią strefa oczekiwania ma podciśnienie;
  wejście z zakrzywionym deflektorem wystającym do strefy oczekiwania
  (wypukła strona do komory) zmniejsza turbulencje; przy poczekalni jest
  „komora dekompresyjna” <https://patents.google.com/patent/US10610793>.
- **Próg.** Aerodium: „impact-absorbing doorstep” i elastyczna siatka
  (katalog 2025). **Wymiarów drzwi nie znalazłem** (nasze 0,9 × 2,0 m w
  `dimensions.js` to założenie, nie dana ze źródła).

### 4.5 Wyściółka i odbojnice

Aerodium: próg amortyzujący i siatka (zob. wyżej). Patent o „improved safety
features” opisuje poliuretanową tapicerkę wokół platformy lotu i pierścień
siatki nad materacem — dla tuneli otwartych; właściciela patentu nie
ustaliłem (wynik wyszukiwania, strony nie otwierałem)
<https://patents.google.com/patent/US11135522>. Wyściółki ścian komory nie
znalazłem w żadnym źródle.

### 4.6 Oświetlenie

LED w ścianie otaczającej komorę: odcinek ściany z LED jest cieńszy (H3 < H4),
żeby światło przechodziło do komory <https://patents.google.com/patent/US10610793>.
Zdjęcie GoAirborne Macau w katalogu Aerodium (s. 18) pokazuje świetlne
pierścienie wokół komory u dołu i nad nią.

### 4.7 Łączenie szyb

iFLY: panele (płaskie, krzywe lub mieszane) na klockach ustawczych, kątowniki
dociskowe po obu stronach na płycie pokrywowej, klej konstrukcyjny w
kanale między kątownikiem a owiewką
<https://patents.google.com/patent/US11707689>. Aerodium: w pełni okrągła
komora ze szkła hartowanego, „bez podpór konstrukcyjnych”; Flyspot: szkło
4 cm. Nasz model ma 12 słupków (`mullionCount: 12`) — zgodne z
dwunastokątem Bottrop, ale u Aerodium widać pionowe styki szkła bez słupków
(decyzja wyglądu, nie fizyki).

### 4.8 Zdjęcia i schematy referencyjne (tylko linki)

- Commons, schemat Bottrop (CC BY 4.0, 4008 × 5344 px, najlepszy kandydat;
  niewidziany): <https://commons.wikimedia.org/wiki/File:Indoor_skydiving_Bottrop_wind_tunnel_scheme.jpg>
- Commons, recyrkulacyjny SkyVenture New Hampshire:
  <https://commons.wikimedia.org/wiki/File:Vwt_recirculating.jpg>;
  otwarty SkyVenture Orlando:
  <https://commons.wikimedia.org/wiki/File:Vwt_nonrecirculating.jpg>
- Commons, kategorie: <https://commons.wikimedia.org/wiki/Category:Vertical_wind_tunnels>,
  <https://commons.wikimedia.org/wiki/Category:Skyventure_wind_tunnel_in_Goi%C3%A2nia>
  (29 plików, nie sprawdziłem treści; API Commons zablokowało mnie limitem),
  <https://commons.wikimedia.org/wiki/Category:Airspace_Indoor_Skydiving_(Charleroi)>
- Katalog Aerodium 2025 (zdjęcia komory, drzwi i pierścieni, s. 14 i 18):
  <https://content.aerodium.technology/uploads/2025/02/2025-AERODIUM-CATALOGUE.pdf>
- ArchDaily Flyspot Warszawa (plany i zdjęcia):
  <https://www.archdaily.com/903172/flyspot-warsaw-biuro-projektow-lewicki-latak>
- Rysunki patentowe: US11707689 (rys. 2–8 obieg, 9–15 narożnik zwężający,
  16–25 podłoga linkowa), US7156744 (rys. 1–2, 21–25), US8668497 (rys. 1–3),
  US9375646 (rys. 1–2, 8 siatka na krążkach).

## 5. Gotowe modele 3D i rysunki referencyjne

Wyszukiwanie 2026-10-26.

| Serwis | Wynik | Licencja / cena | Uwagi |
| --- | --- | --- | --- |
| Sketchfab (API) | Brak pionowego tunelu do pobrania. Niepobieralne: „Flying Tube Baked Scene”, „iFLY Max”, „Diorama iFLY Brazil”, „Tony rêve de iFLY” | licencja nie podana, bez pobierania | tytuły sugerują tunel, zawartości nie sprawdzałem |
| Sketchfab | Poziome tunele aerodynamiczne, np. „Wind Tunnel (Fully Animated)” <https://sketchfab.com/3d-models/83b2d05ddaec472abd7390eebda54866> | CC BY | nie dotyczą naszej konstrukcji |
| BlenderKit (API) | Zapytanie „wind tunnel” daje 1 wynik („Aerodynamics Visualization”); „indoor skydiving” bez trafień w temacie | royalty-free | nieprzydatne |
| TurboSquid | Wpis „Vertical Wind Tunnel”, status Exclusive, 44 lub 49 USD, 3ds Max + inne formaty (z listy wyników, strony nie otworzyłem: 403) <https://www.turbosquid.com/Search/3D-Models/free/wind> | płatna, licencja standardowa nieznana | nie wiadomo, czy to tunel pionowy rekreacyjny |
| CGTrader | Wpis „Simulator vertical wind tunnel” na liście „windtunnel” (strona 404 dla przeglądarki headless) <https://www.cgtrader.com/3d-models/windtunnel> | nieznana | do otwarcia ręcznie |
| Coroflot | „AERIDES wind tower” — portfolio z renderem, 4 × 250 HP, komora 12 ft <https://coroflot.com/trdillar/3-D-DIGITAL-MODEL> | brak do pobrania | nie jest modelem do użycia |

Wniosek: **własny model w Blenderze** — brak gotowca, a każdy model i tak
musiałby zostać przestrojony na 14 ft i ujawnione elementy z sekcji 4.

Rysunki nadające się na referencję (do przerysowania, nie do kopiowania):
patenty z sekcji 4.8 oraz rys. 19 w pracy METU (dwa powroty, wentylatory w
pionach). Rysunki patentowe są publiczne, ale to nie licencja na ich
przenoszenie do produktu.

## 6. Niepewności i luki

- **Brak źródła pierwotnego ISG** (Indoor Skydiving Germany): ani strony
  producenta, ani patentu pod tą nazwą. Linia „ISG/Bottrop” to mój wniosek z
  dwóch niezależnych opisów „TU Berlin” (Flyspot, esut) i patentu Indoor
  Skydiving Bottrop GmbH.
- **Tunnel Tech i Vertical Wind Tunnel Corp** — nie znalazłem takich
  firm w wyszukiwaniu; nie ma ich w tym dokumencie.
- **Schemat Bottrop** (Commons) może zawierać pełne wymiary; nie otwierałem go
  (zakaz pobierania plików) — warto obejrzeć.
- **Flyspot a 14 ft:** komentarz w `dimensions.js` mówi, że Flyspot Warszawa
  ma 14 ft; strony Flyspot podają 4,2 m (Katowice), 4,5 m (strona ogólna),
  tunel „12 m wysokości”. 14 ft to standard (Bottrop, Wiedeń, Monachium,
  Aerodium), ale Flyspot jako dowód nie nadaje się.
- **FAI 4.2.1 (min. 4,25 m)** — nie znalazłem tekstu przepisu; dokument FAI
  z 2015 podaje komorę 4,3 m w Pradze <https://ciam.fai.org/sites/default/files/article/document/10487-b2.pdf>
  (z wyniku wyszukiwania).
- **Wysokość Flyspot 38 m (11 m nad ziemią)** z opisu architektów jest
  niejasna przy szklanej komorze 12 m; nie wyciągam wniosków.
- **Hurricane Factory Berlin**: 6 wentylatorów tylko z prasy, moc nie
  potwierdzona (strona z „400 PS” dawała mi 403). Komora w Berlinie ma
  ⌀ 5,2 m, więc to nie jest analog 14 ft.
- **Wyciągi z wyników wyszukiwania, stron nie czytałem lub dawały 403:**
  Wiedeń (4,3 m × 15 m; ORF podaje „4 m”, vienna.at 18 m), Hurricane Factory
  Praga 4,3 m, FAI WISC 2015, iFLY Westchester, TurboSquid, US11135522.
- **Odczyty z rysunków katalogu Aerodium** (9,8 / 11 / 8,5 m) to wymiary
  wprost z grafiki s. 14; katalog nie mówi, co leży w tych odcinkach.
- **Oczko siatki** (sekcja 4.1) — sprzeczne dane, potrzebny pomiar na zdjęciu.
- **Wymiary drzwi, wyściółka ścian, grubość kierownic na rysunkach,
  współczynnik zwężki zbudowanych tuneli** — brak danych.
- **Flyspot „3 baseny olimpijskie w 1 s”** (<https://www.flyspot.com/en/how-we-do-it/technology/>)
  daje ok. 7500 m³/s; fizyka 14 ft przy 80 m/s daje ok. 1140 m³/s —
  marketing, nie używać.
- **iFLY Westchester** — cytat z wyniku wyszukiwania, strony nie czytałem.
- Liczby patentowe to zakresy „preferowane”; patenty podają przykłady, nie
  zbudowane obiekty. Praca METU to projekt (4 m równoważnik, 65 m/s), nie
  pomiar.

## 7. Źródła

Patenty
- SkyVenture, US7156744: <https://patents.google.com/patent/US7156744>
- SkyVenture, US6083110 (otwarty): <https://patents.google.com/patent/US6083110A/en>
- iFLY, US11707689 (EP3880329B1): <https://patents.google.com/patent/US11707689>, <https://patents.google.com/patent/EP3880329B1/en>
- iFLY, US9194632 (kierownice-wymiennik): <https://patents.google.com/patent/US9194632B2/en>
- Indoor Skydiving Bottrop, US8668497: <https://patents.google.com/patent/US8668497B2/en>
- Strojírna Litvinov, WO2011044860: <https://patents.google.com/patent/WO2011044860A1/en>
- Airborne America, US9375646 / US9327202: <https://patents.google.com/patent/US9375646B2/en>
- Aerodium, WO2018122575: <https://patents.google.com/patent/WO2018122575A1/en>
- Safety net (WO2020035717): <https://patents.google.com/patent/WO2020035717A1/en>
- Romanenko, US10610793: <https://patents.google.com/patent/US10610793>
- Reduced drag cable, CA2865999C: <https://patents.google.com/patent/CA2865999C/en>
- US11135522 (wyciąg z wyszukiwania): <https://patents.google.com/patent/US11135522>

Praca dyplomowa
- F. Çevik, „Design of an axial flow fan for a vertical wind tunnel for
  paratroopers”, METU 2010: <https://open.metu.edu.tr/bitstream/handle/11511/20328/index.pdf>

Producenci i operatorzy
- Aerodium, katalog 2025: <https://content.aerodium.technology/uploads/2025/02/2025-AERODIUM-CATALOGUE.pdf>
- Flyspot: <https://www.flyspot.com/en/how-we-do-it/technology/>, <https://www.flyspot.com/en/?p=4835>, <https://www.flyspot.com/en/warszawa/>, <https://www.flyspot.com/en/our-attractions/flyspot-tunnel/>
- ArchDaily Flyspot: <https://www.archdaily.com/903172/flyspot-warsaw-biuro-projektow-lewicki-latak>
- Hurricane Factory Praga: <https://hurricanefactory.com/prague/en/about-us>
- Windobona Wiedeń: <https://wien.orf.at/v2/news/stories/2729690/>, <https://www.praterwien.com/en/attractions/details/windobona-sky-diving>
- Jochen Schweizer Arena Monachium: <https://www.jochen-schweizer-arena.de/en/indoor-skydiving-championship-2027/>
- iFLY blog: <https://www.iflyworld.co.uk/blog/the-engineering-of-ifly-how-indoor-skydiving-is-made-possible/>

Prasa (wtórne)
- esut.de o Bottrop: <https://esut.de/2019/05/meldungen/streitkraefte/12588/vom-buerostuhl-zur-freifallausbildung/>
- t-online o Bottrop: <https://www.t-online.de/leben/reisen/deutschland/id_62542780/indoor-skydive-in-bottrop-fallschirmspringen-in-der-halle.html>
- Top10Berlin, the-berliner (Hurricane Factory Berlin): <https://www.top10berlin.de/de/cat/freizeit-268/team-sport-2072/hurricane-factory-berlin-gmbh>, <https://www.the-berliner.com/berlin/three-minute-thrill-ride/>
- Spider's Web o Flyspot: <https://spidersweb.pl/2015/10/tunel-aerodynamiczny-warszawa-flyspot.html>
- BD+C o Airborne San Diego: <https://www.bdcnetwork.com/airborne-america-takes-flight-san-diego>
- Whiting-Turner o iFLY Westchester: <https://www.whiting-turner.com/projects/entertainment/ifly-westchester/>
- FAI, dokument WISC 2015: <https://ciam.fai.org/sites/default/files/article/document/10487-b2.pdf>

Zdjęcia i modele
- Commons: <https://commons.wikimedia.org/wiki/Category:Vertical_wind_tunnels>
- Sketchfab (API wyszukiwania): <https://api.sketchfab.com/v3/search?type=models&q=vertical+wind+tunnel>
- TurboSquid: <https://www.turbosquid.com/Search/3D-Models/free/wind>; CGTrader: <https://www.cgtrader.com/3d-models/windtunnel>
- Coroflot: <https://coroflot.com/trdillar/3-D-DIGITAL-MODEL>
