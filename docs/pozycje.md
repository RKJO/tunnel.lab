# Pozycje w tunelu — opis, kąty, błędy, referencje

Dokumentacja pozycji bodyflight dla katalogu `src/poses/`: jak każda pozycja wygląda według źródeł,
jak ją ustawiać w rigu, jakie są typowe błędy i gdzie szukać zdjęć i wideo. Stan na 2026-10-18.

Źródło: research z 2026-10-18 (raport „Pozycje w tunelu aerodynamicznym”, poza repo). Główne źródła:
biblioteka umiejętności IBA (tunnelflight.com), USPA „Foundations of Flight”, Skydive Mag, przepisy FAI
indoor (Dynamic 2025, FS/VFS 2024). Filmów IBA i PDF-ów z planami lekcji nie oglądano — ich treść jest
znana tylko z tytułów stron.

Powiązane: `docs/katalog-figur.md` (figury i pule), `docs/awatary.md` (postacie), `src/poses/schema.js`
(konwencje kątów).

## 0. Zasada ogólna

- **Twardo zdefiniowane w źródłach są tylko kąty 90°** (biodra i kolana w back i sit, łokcie w belly
  i back, kolana w daffy), położenie miednicy w belly („biodra najniżej”) i „pięty pod kolanami” w sit.
  Reszta to opisy jakościowe. W tabeli w sekcji 4 każda wartość ma znacznik źródła.
- **Każdy ruch, w każdej orientacji, powstaje tak samo:** przesunięcie siły nośnej/oporu między górną
  i dolną połową ciała (przód–tył), przechył barków albo kolan (obrót, slajd) albo zmiana powierzchni
  wystawionej na wiatr (prędkość opadania). Zatrzymanie = krótki ruch przeciwny i powrót do neutralu.
- Wniosek dla aplikacji: poza neutralna jako baza + **addytywne delty ruchu** (dokładnie tak, jak
  ułożone są rekordy `*/forward.js`, `*/up.js` …). Kierunek ruchu da się liczyć z odsłoniętej
  powierzchni, a błędy pokazywać jako parę póz: poprawna / błędna.

## 1. Pozycje — opis kanoniczny

### Belly (IBA Flyer Level 1) — `belly-neutral`

- Łuk prowadzony **z bioder, nie z pleców**; **biodra najniżej** (niżej niż barki i kolana), pozycja
  symetryczna. USPA: ćwiczenie przy ścianie — dotykają jej tylko biodra.
- Ręce zgięte **90°, łokcie mniej więcej na wysokości oczu**.
- Kolana na szerokość barków, lekko zgięte (USPA: podudzia „tuż ponad 90°”), stopy nieco węższe niż
  kolana, pięty lekko do siebie, palce wyprostowane.
- Głowa uniesiona, wzrok w przód.
- Wariant **mantis** (wyżej nad siatką): łokcie nieco poniżej linii barków i bardziej zgięte, dłonie
  bliżej siebie, klatka i głowa wyżej. To nie inna pozycja, tylko wariant neutralu.
- Ruchy: **przód** — lekko wyprostuj nogi; **tył** — zegnij nogi, ręce w przód; **obrót** — przechył
  barków bez skłonu bocznego, przeciwne kolano jako ster; **góra** — spłaszcz tułów (barki, biodra,
  kolana w jednej płaszczyźnie); **dół** — mocniejszy łuk, nadgarstki do barków, broda w górę;
  **slajd** — kolano i łokieć po tej samej stronie opadają **razem** (jeden ruch sam daje obrót).

### Back (IBA Back Flying Level 2) — `back-neutral`

- To nie odwrócony łuk, tylko **„pudełko”**: kręgosłup prosty, tułów płaski od bioder do barków.
- **Uda 90° do tułowia, golenie 90° do ud i równolegle do siatki**, kolana na szerokość barków,
  palce stóp w górę; USPA: stopy nieco poniżej kolan i się nie stykają.
- Ręce w bok, **łokcie 90°**, lekko cofnięte, **dłonie w górę**.
- Głowa odchylona w tył, wzrok w górę tunelu.
- IBA nie używa słowa „dish” — pisze „płaski tułów”. Tak opisujemy to w aplikacji.
- Ruchy: **przód (w stronę głowy)** — nogi wyprostowane, golenie prostopadle do strugi, stopy nisko,
  łokcie przy bokach; **tył (w stronę stóp)** — pięty do pośladków, ręce lekko nad głowę; **obrót** —
  kostki wskazują kierunek, jedna ręka prosta z dłonią pod wiatr, druga zgięta nad głową; **slajd** —
  dłoń prowadząca do dolnych żeber, łokieć wbity w wiatr, druga ręka prosta w bok. Uwaga: z kontenerem
  spadochronowym (skok) efekt slajdu jest odwrotny — opisujemy tunel.

### Sit / head-up (IBA Static Level 3) — `sit-neutral`

- **„Trzy 90°”:** biodra 90°, kolana 90°, ręce w bok pod kątem 90° do tułowia, na wysokości barków,
  łokcie lekko zgięte.
- **Pięty pod kolanami**, uda nieco szerzej niż barki i na równej wysokości (nierówne → obroty),
  stopy płasko, pięty dociśnięte; kolana niżej niż biodra (USPA).
- Kręgosłup prosty z łukiem w górnej części pleców, barki do tyłu, broda cofnięta, wzrok w przód.
  Nośność mają dawać nogi, nie ręce. IBA: pozycja „naturalnie niestabilna”.
- Mit: szerszy rozkrok **nie** hamuje opadania — blokuje zginacze bioder i daje ruch do tyłu (USPA).
- Ruchy: **przód** — plecy pod wiatr; **tył** — klatka pod wiatr; pięty doprecyzowują; **góra** —
  wnętrza nóg pod wiatr, nadgarstki poniżej barków; **dół** — ręce nad barki, nogi węższe (ręce za
  wysoko = niestabilność); **obrót** — najpierw stopa prowadząca w bok, potem łokcie (prowadzący w dół);
  **slajd** — łokieć prowadzący „ciągnie” w dół, wnętrze uda nogi prowadzącej pod wiatr.

### Stand — `head-up-stand`

- **Żadne źródło nie opisuje stania jako osobnej pozycji.** IBA ostrzega: „nie otwieraj bioder i nie
  wstawaj” → silny ruch do przodu. Kształt zbliżony do stania to faza **szybkiego opadania** w sit:
  nogi wyprostowane i złączone, pięty w dół, ręce nad głową albo wzdłuż tułowia.
- W aplikacji: „sit z otwartymi biodrami — szybkie opadanie”, nie osobny poziom.

### Kneefly (IBA Back Flying Level 2) — `head-up-knee-fly`

- Z belly nisko nad siatką: złam się w pasie, kolana do klatki, **kolana szeroko, palce stóp na boki**,
  klatka lekko zaokrąglona (de-arch), ręce „obejmują dużą piłkę”. Lot na wysokości klatki nad siatką.
- Pomost między orientacjami (belly→back idzie przez kneefly).

### Head-down (IBA Static Level 4) — `head-down-neutral`

- Wejście z siatki, z instruktorem trzymającym chwyt. Tułów prosty, ręce mniej więcej w linii barków
  z lekko zgiętymi łokciami.
- Nogi kolejno: **straddle** (proste, możliwie szeroko na boki) → **daffy** (jedna przód, druga tył,
  obie kolana ~90°) → hybryda → **shelf/stall** (VFS; IBA tylko z nazwy — luka).
- **Głowa steruje pochyleniem:** broda do klatki → ruch do przodu; głowa za mocno w tył → do tyłu.
- Nogi robią większość pracy: **wyprostowanie tylnej nogi → przód, przedniej → tył**; szersze daffy
  i ręce w bok (nie wyżej niż barki) → wznoszenie; podudzie przedniej nogi pod wiatr → obrót.
- Bail z head-down: broda do klatki i salto w przód (do sit albo na plecy).

## 2. Przejścia, layouty, carving, figury

- **Barrel roll belly↔back** (L2): 30–60 cm nad siatką; przy obrocie w prawo prawe kolano opada
  i krzyżuje się przed lewą nogą; **kolejność zawsze: nogi → biodra → tułów**; nogi zgięte.
- **Back→belly przez salto w przód:** głowa do tyłu, łuk klatki, nogi „podhaczone”; błąd —
  podnoszenie głowy. **Belly→back** idzie przez kneefly.
- **Back→sit:** pięty do siatki, kąt udo–tułów **90° przez cały czas**, głowa i ręce do tyłu.
- **Salto sit→sit:** głowa między kolana, kula, **ręce rozłożone przez cały czas**; błąd —
  podciąganie kolan do głowy.
- **Sit→head-down w przód:** obrót wokół pasa, tułów pionowo „zakotwiczony” wzrokiem na ścianie,
  zatrzymanie wyprostem tylnej nogi. **W tył:** ręce i barki lekko w przód, wiatr podnosi nogi do daffy.
- **Layouty (IBA Dynamic L3) to salta przez głowę z wyprostowanym ciałem, nie pozycje head-down.**
  Front layout: biodra w łuku, barki w przód, nogi proste napędzają obrót, broda w górze. Back layout:
  start z głową przy ścianie, biodra w górę, głowa w tył; łuk klatki i otwarcie rąk dopiero po pionie.
  → Rekord `head-down-front-layout` w katalogu to w praktyce **faza head-down front layoutu**
  (ciało proste, ręce szeroko), nie cała figura. Nazwy nie zmieniamy (dane w bazie), ale opis w UI
  powinien to mówić.
- **Carving** (L3 wolno, L4 szybko): lot po okręgu przy ścianie, in-face (twarzą do środka) /
  out-face (do ściany). Opisany jest tylko **HD out-face: nogi proste i złączone, ciało maksymalnie
  wydłużone, lekki łuk klatki, równy okrąg, bez zatrzymań**. In-face — luka.
- **Figury FAI Dynamic** (D2W/D4W 2025): wejście, potem Snake → Vertical → Mixer ×3, wyjście;
  błąd +5 s, pominięty wzór +20 s. **Snake** S-1…S-6 (Solo Speed do S-8) — „follow the leader”,
  każdy przecina Sideline 6× i Centreline 3×. **Vertical** V-1…V-8 — dwa pełne okrążenia Ringu,
  start i koniec w head-down. **Mixer** M-1…M-9 — koła i shufflery. Komora: dwie Sideline co 180°,
  Centreline 90° od nich, Ring 2 m nad siatką, średnica ≥ 4,25 m. Dokładne ścieżki są tylko na
  diagramach Annex A przepisów — do przeniesienia przy nagrywaniu Torów (`docs/katalog-figur.md`).
- **VFS:** „linia” zawodnika = kręgosłup od bioder do głowy, musi mieścić się w „klepsydrze” wokół
  pionu — gotowa metryka jakości pozy pionowej (pomysł na kontrolę w `verify-poses`).

## 3. Typowe błędy i cue'y

Polskie cue'y to tłumaczenia robocze — do akceptacji instruktora.

| Pozycja | Błąd → skutek | Cue (EN → PL) |
|---|---|---|
| Belly | łuk z pleców zamiast bioder; spięte barki | „arch from the hips” → „biodra w dół”, „luźne barki” |
| Belly obroty | skłon boczny; dryf od nóg; za późne zatrzymanie | → „kręgosłup prosto”, „zatrzymuj wcześniej” |
| Belly góra/dół | za mocno proste nogi → ruch w ścianę; dociskanie powietrza rękami | „chin up” → „broda w górę” |
| Belly slajd | pojedynczy ruch → obrót zamiast slajdu | → „kolano i łokieć razem” |
| Back | stopy za wysoko; za łagodne zatrzymanie | „elbows down, legs straight, feet low” → „łokcie w dół, stopy nisko” |
| Barrel roll | proste nogi → ruch do przodu; tułów prowadzi | → „nogi zgięte, nogi pierwsze” |
| Back→belly, layout | podnoszenie głowy; łuk klatki przed pionem | „let the wind do the work” → „głowa do tyłu” |
| Sit | otwarte biodra → silnie do przodu; brak łuku klatki → na plecy; nierówne uda → obroty | „sit in a chair”, „3 × 90” → „siedź na krześle” |
| Sit góra/dół | ręce za wysoko → niestabilność; szeroki rozkrok jako „hamulec” → do tyłu | → „nadgarstki pod barkami” |
| Head-down | broda do klatki → do przodu; głowa za mocno w tył → do tyłu | „present a surface, don't push the air” → „pokaż powierzchnię”, „bail wcześnie” |
| Freefly ogólnie | zwijanie się; patrzenie całym ciałem; wstrzymany oddech | → „oddychaj, ruszaj tylko głową” |

## 4. Kąty do pozowania awatarów

Konwencje tabeli (anatomiczne, nie nazwy suwaków): biodro 0° = udo w linii tułowia, dodatnie =
zgięcie; kolano 0° = prosta noga; bark: odwiedzenie 90° = ramię poziomo w bok; łokieć 0° = prosty.
**[Ź]** ze źródła · **[Ź/S]** opis ze źródła przełożony na liczbę · **[S]** szacunek do weryfikacji.

W rigu (`src/poses/joints.js`): `hip.extend` ujemne = zgięcie biodra (−85 ≈ udo 90° do tułowia),
`knee.bend` = zgięcie kolana, `shoulder.abduct` = odwiedzenie, `elbow.bend` = zgięcie łokcia.

| Pozycja | Tułów / miednica | Biodra | Kolana | Barki | Łokcie | Stopy | Głowa |
|---|---|---|---|---|---|---|---|
| Belly neutral | łuk z bioder, miednica najniżej [Ź]; lędźwie 15–25° [S] | wyprost 10–20° [S]; kolana na szer. barków [Ź] | 70–90° [Ź/S] | odwiedzenie 80–90° [S] | 90°, łokcie na wys. oczu [Ź] | point, pięty do siebie [Ź] | uniesiona, wzrok w przód [Ź]; szyja 30–45° [S] |
| Belly mantis | jak neutral, klatka wyżej [Ź] | jak neutral [Ź] | jak neutral [Ź] | łokcie poniżej barków [Ź]; 60–75° [S] | 110–130° [S]; dłonie blisko [Ź] | point [Ź] | w górze [Ź] |
| Belly up | płasko: barki, biodra, kolana w płaszczyźnie [Ź] | ~0° [Ź/S] | 40–60° [S] | 90–110° [S] | 30–60° [S] | point [S] | neutralna [S] |
| Belly down | łuk mocniejszy [Ź]; 25–35° [S] | wyprost 20–30° [S] | jak neutral lub więcej [Ź] | łokcie w dół [Ź] | 120–140° [Ź/S] | point [S] | broda w górę [Ź] |
| Back neutral | płaski, bez łuku [Ź] | **zgięcie 90°** [Ź] | **90°, golenie równolegle do siatki** [Ź] | ~90° [S], cofnięte 10–20° [Ź/S] | **90°**, dłonie w górę [Ź] | palce w górę, nie stykają się [Ź] | w tył 20–30° [S], wzrok w górę [Ź] |
| Kneefly | złamany w biodrach, de-arch [Ź]; 30–45° od pionu [S] | 90–120° [S]; kolana szeroko [Ź] | 110–140° [S] | „piłka” [Ź]; 60–80° [S] | 60–90° [S] | palce na boki [Ź] | wzrok w przód [S] |
| Sit neutral | pion, łuk górnych pleców [Ź] | **90°** [Ź]; uda równo [Ź] | **90°, pięty pod kolanami** [Ź] | **90°, dłonie w linii barków** [Ź] | lekko, 10–30° [Ź/S] | płasko, pięty w dół [Ź] | broda cofnięta [Ź] |
| Stand (szybkie opadanie) | pion [S] | 0–20° [Ź/S] | 0–15°, nogi złączone [Ź/S] | nad głową lub wzdłuż [Ź] | proste [S] | pięty w dół [Ź] | wzrok w przód [S] |
| Salto sit (kula) | kula, głowa między kolanami [Ź] | 120–140° [S] | 100–120° [S] | rozłożone [Ź]; 80–90° [S] | lekko [S] | – | broda do klatki [Ź] |
| Head-down straddle | prosty [Ź] | odwiedzenie maks. [Ź]; 45–60°/noga [S] | proste [Ź] | linia barków [Ź]; 70–90° [Ź/S] | lekko, 15–30° [Ź/S] | point [S] | neutralna [Ź] |
| Head-down daffy | prosty [Ź] | przód 45–60°, tył wyprost 30–45° [S] | **obie ~90°** [Ź] | jak straddle [Ź] | jak straddle [Ź] | point [S] | neutralna [Ź] |
| HD out-face carving | wydłużony, lekki łuk klatki [Ź] | ~0°, złączone [Ź] | proste [Ź] | 60–90° [S] | lekko [S] | point [S] | w kierunku lotu [S] |
| Front layout | biodra w łuku, barki w przód [Ź] | wyprost 10–20° [S] | proste [Ź] | szeroko [Ź]; 100–120° [S] | proste/lekko [Ź] | point [S] | broda w górę [Ź] |
| Back layout | biodra w górę; łuk klatki po pionie [Ź] | wyprost 10–20° [S] | proste [Ź] | otwarcie po pionie [Ź] | – | point [S] | w tył [Ź] |

**Kalibracja [S]:** otwarty zbiór motion capture Technionu „Full body motion data of subjects
performing skydiving maneuvers” (CC0, Xsens 240 Hz, 23 segmenty, tunel i swobodny spadek,
[4TU.ResearchData](https://data.4tu.nl/datasets/b2c1c039-e962-4196-a534-81add01bd715)) — format
MATLAB, do konwersji na BVH. Najtańsza własna droga: nagrania we Flyspot z pozycji kamer FAI
(Sideline i Centreline na wysokości Ringu) opisane według konwencji tej tabeli.

**Ruch wtórny (fizyka v2):** model, w którym siła na segment ∝ v² × odsłonięta powierzchnia, zwalidowany
w tunelu (Clarke & Gutman, [arXiv 2202.10233](https://arxiv.org/abs/2202.10233)).

## 5. Stan katalogu względem źródeł

| Rekord | Zgodność | Uwagi |
|---|---|---|
| `belly-neutral` | ✅ | łokcie 95°, biodra najniżej (verify), kolana 32° w zakresie „lekko zgięte” |
| `back-neutral` | ✅ od 2026-10-18 | było: biodro −8°, kolano 45° (nogi prawie w linii tułowia); jest: −85° / 90° — „pudełko” IBA |
| `sit-neutral` | ✅ od 2026-10-18 | biodra/kolana 90° były; ręce podniesione do linii barków (`abduct` 60 → 85) |
| `head-down-neutral` | ✅ od 2026-10-18 | straddle: `hip.spread` 14 → 45, ręce w linii barków (`abduct` 55 → 80); daffy jeszcze nie ma rekordu |
| `head-down-front-layout` | ✅ od 2026-10-18 | biodra w łuku i wyproście 15°, ręce 110°, broda w górę; nazwa nadal myląca — to faza figury (sekcja 2) |
| `head-up-stand` | ✅ od 2026-10-18 | opisany jako faza szybkiego opadania: nogi złączone, ręce wzdłuż tułowia, nazwa „Stand (szybkie opadanie)” |
| `head-up-knee-fly` | ✅ od 2026-10-18 | wg IBA: złamany w pasie (`body.pitch` 35), kolana do klatki i szeroko, ręce „piłka”; było: klęk z pionowymi udami |
| ruchy `back/*`, `head-up/*`, `head-down/*` | ✅ od 2026-10-18 | przebudowane na nowych neutralach z deltami z sekcji 1; `back-layout` bez zmian (layout, nie pudełko) |
| ruchy `belly/*` | ✅ | neutral bez zmian, delty zgodne z sekcją 1 |

Sprawdzone widokami z przodu i z boku (render GLB `flyer-tunnel-red`), `verify` i `test:front` zielone.

Do zrobienia (decyzja właściciela): rekord **head-down daffy**, **belly mantis**, **shelf/stall**;
kontrola „klepsydry” VFS w `verify-poses`; opisy błędów jako pary póz w UI.

## 6. Materiały referencyjne

Każda umiejętność IBA ma tutorial na YouTube i PDF z planem lekcji
(`https://tunnelflightiba.s3.amazonaws.com/uploads/Flight+Tutorials/en/Flight+Tutorial_NN.pdf`).
Nieobejrzane — treść znana tylko z tytułu strony.

| Umiejętność | Wideo | PDF |
|---|---|---|
| Neutral belly | [YouTube](https://www.youtube.com/watch?v=YG6JhRacjfU) | 01 |
| Belly przód/tył | [YouTube](https://www.youtube.com/watch?v=HVMWTRWnDC0) | 02 |
| Belly obroty | [YouTube](https://www.youtube.com/watch?v=LN_kPKMtHgw) | 03 |
| Belly góra/dół | [YouTube](https://www.youtube.com/watch?v=CaRpPHKutII) | 04 |
| Belly side slide | [YouTube](https://www.youtube.com/watch?v=m0vXVlzREOU) | 05 |
| Neutral back | [YouTube](https://www.youtube.com/watch?v=7R0FsROU2bU) | 14 |
| Back przód/tył | [YouTube](https://www.youtube.com/watch?v=ptYqyClDjUE) | 15 |
| Back obroty | [YouTube](https://www.youtube.com/watch?v=vppANoWdAgY) | 16 |
| Back góra/dół | [YouTube](https://www.youtube.com/watch?v=VcUDWwqzx-Q) | 17 |
| Barrel roll belly→back | [YouTube](https://www.youtube.com/watch?v=qXftXn6KMq8) | 21 |
| Barrel roll back→belly | [YouTube](https://www.youtube.com/watch?v=g5sxJjlkbn4) | 22 |
| Knee flying | [YouTube](https://www.youtube.com/watch?v=CUMukbb4jp8) | – |
| Neutral head-up (sit) | [YouTube](https://www.youtube.com/watch?v=ma1_qTxn2QA) | 29 |
| Head-up przód/tył | [YouTube](https://www.youtube.com/watch?v=PHxwDgXrCSg) | 30 |
| Head-up obroty | [YouTube](https://www.youtube.com/watch?v=e4M9mC0Tp60) | 31 |
| Head-up góra/dół | [YouTube](https://www.youtube.com/watch?v=6Ps6UULKqoc) | 32 |
| Back → head-up | [YouTube](https://www.youtube.com/watch?v=U0AOMPKObKQ) | 34 |
| Salto sit→sit | [YouTube](https://www.youtube.com/watch?v=sx4vvYp7-jg) | 37 |
| Neutral head-down | [YouTube](https://www.youtube.com/watch?v=FgK1un9MbLU) | 42, 43 |
| HD → HU salto w przód | [YouTube](https://www.youtube.com/watch?v=2Fa8AovLdjg) | 44 |
| Head-down góra/dół | [YouTube](https://www.youtube.com/watch?v=w1P0FWMxTgE) | 45 |
| Head-down przód/tył | [YouTube](https://www.youtube.com/watch?v=NwBzRqWvvM4) | 46 |
| Head-down obroty | [YouTube](https://www.youtube.com/watch?v=fw1QOchA6qI) | 47 |
| HU → HD salto w przód | [YouTube](https://www.youtube.com/watch?v=bzowvwj0pBQ) | 49 |
| HU → HD salto w tył | [YouTube](https://www.youtube.com/watch?v=LEuNcQ86BQM) | 51 |
| HD → HU salto w tył | [YouTube](https://www.youtube.com/watch?v=rPkL4E-jpj8) | 53 |
| Half Eagle (2-way) | [YouTube](https://www.youtube.com/watch?v=1dfjgnLTr_I) | 57 |
| Front layout | [YouTube](https://www.youtube.com/watch?v=fqqRkjROlGw) | 69, 67 |
| Back layout | [YouTube](https://www.youtube.com/watch?v=S98wSLVQ9dM) | 70, 68 |

Zawody (ujęcia oficjalnych kamer): transmisje WCIS 2026 z iFLY Marseille (Vimeo), WindGames
(Windoor Empuriabrava), XI Flyspot Polish Open 2025 (Katowice; wyniki intimescoring.com).
Kamery FAI: Dynamic speed — na wysokości Ringu przy Sideline i Centreline; Free/Freestyle — statyczna
ze środka galerii; FS — z góry; VFS — z boku.

## 7. Poziomy IBA (zakres)

| Poziom | Zakres |
|---|---|
| Flyer L1 | neutral belly, przód/tył, obroty, góra/dół, side slide, wejście/wyjście |
| Back Flying L2 | neutral back i ruchy, barrel rolle, przejścia belly↔back, walking, knee flying |
| FS L2 (alternatywa) | 2-way, formacje, verticals |
| Static L3 | neutral head-up i ruchy, back→sit, salto sit→sit, high speed control |
| Static L4 | head-down i ruchy, salta HU↔HD, 2-way VFS |
| Dynamic L3 | front/back layout, carving HU/HD in/out-face (wolno), barrel roll |
| Dynamic L4 | carving szybki, bottom loop, flares, HU carve switch, 2-way HU dynamic |
| Pro | Half/Full (Reverse) Eagle, breakers, HD carve switch |

Prędkości orientacyjne dla 70 kg (Hurricane Factory, nieoficjalne): belly ~190 km/h, sit ~215 km/h,
pozycje wysokie ~245 km/h; Dynamic lata się na niższym wietrze niż statyczny freefly.

## 8. Źródła główne

- IBA Flight Skills — https://tunnelflight.com/skills
- USPA Foundations of Flight — https://www.uspa.org/foundations-of-flight-neutral-body-position
- Skydive Mag, Sit Flying — https://www.skydivemag.com/new/2014-06-05-20130821-sit-flying/
- FAI CR Dynamic 2025 — https://www.dfv.aero/downloads/2025_isc_cr_dynamic_final.pdf
- FAI CR Indoor FS/VFS 2024 — https://www.dfv.aero/downloads/2024_isc_cr_indoor_fsvfs.pdf
- Technion mocap (CC0) — https://data.4tu.nl/datasets/b2c1c039-e962-4196-a534-81add01bd715
- Clarke & Gutman, model aerodynamiki ciała — https://arxiv.org/abs/2202.10233
