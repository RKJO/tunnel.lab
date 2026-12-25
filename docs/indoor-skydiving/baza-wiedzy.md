# Indoor skydiving: baza wiedzy

Pozycje, ruchy, tranzycje i pełne pule Dynamic, FS i VFS w jednym miejscu. Materiał do budowania biblioteki Tunnel Lab. Stan na 24 grudnia 2026.

1.  [Słownik](#slownik)
2.  [Jak powstaje ruch](#ruch)
3.  [Pozycje](#pozycje)
4.  [Ruchy w każdej pozycji](#tory)
5.  [Tranzycje, salta, layouty i orbity](#tranzycje)
6.  [Dynamic Speed](#dynamic)
7.  [Formation Skydiving](#fs)
8.  [Vertical Formation Skydiving](#vfs)
9.  [Poziomy IBA](#iba)
10. [Źródła i luki](#zrodla)

## Słownik

### Cztery poziomy w Labie

| Pojęcie   | Co znaczy                                                                                                      |
|-----------|----------------------------------------------------------------------------------------------------------------|
| Pozycja   | Lecisz w miejscu: belly, back, head up, head down.                                                             |
| Tor       | Ruch jednej osoby w tej samej pozycji albo jej część w Figurze.                                                |
| Figura    | Jeden lub kilka Torów granych razem: tranzycja, layout, formacja, element rundy. Figura bez Toru nie istnieje. |
| Sekwencja | Figury jedna po drugiej, połączone konektorami.                                                                |
| Pula      | Zestaw Figur, z którego losuje się rundę.                                                                      |

### Ułożenie ciała według FAI (Dynamic 2026, Annex B)

| Kod | Nazwa          | Opis                                                                                            |
|-----|----------------|-------------------------------------------------------------------------------------------------|
| A-1 | Belly-down     | tułów poziomo, przodem do wiatru                                                                |
| A-2 | Back-down      | tułów poziomo, plecami do wiatru                                                                |
| A-3 | Sideways       | tułów poziomo, na boku; w Labie występuje tylko w przejściach                                   |
| A-4 | Head up (HU)   | tułów pionowo, głowa w górze; stopy poniżej kolan, kolana poniżej bioder, biodra poniżej barków |
| A-5 | Head down (HD) | tułów pionowo, głowa w dole; barki poniżej bioder, biodra poniżej kolan, kolana poniżej stóp    |

### Obroty

| Kod | Nazwa       | Opis                                                                               |
|-----|-------------|------------------------------------------------------------------------------------|
| C-1 | Flat turn   | obrót w poziomie na brzuchu albo na plecach                                        |
| C-2 | Pirouette   | obrót wokół osi głowa–stopy w pionie, w head up albo head down                     |
| C-3 | Barrel roll | obrót wokół osi głowa–stopy, gdy ciało leży poziomo                                |
| C-4 | Cartwheel   | gwiazda: obrót bokiem przez głowę                                                  |
| C-5 | Loop        | salto w przód lub w tył. Bottom loop: głową naprzód przez brzuch i pół salta w tył |
| C-6 | Side loop   | salto w pozycji na boku                                                            |
| C-7 | Twist       | śruba: salto, gwiazda albo obrót płaski połączony z obrotem wokół osi głowa–stopy  |

### Lot po okręgu

| Pojęcie              | Opis                                                               |
|----------------------|--------------------------------------------------------------------|
| Inface               | przód tułowia skierowany do środka okręgu, zwykle do środka tunelu |
| Outface              | przód tułowia skierowany na zewnątrz, zwykle do ściany             |
| Carving (D-1)        | okrąg w poziomie                                                   |
| Vertical orbit (D-2) | okrąg w pionie                                                     |
| Eagle                | orbita pionowa cały czas głową naprzód; half to 180°, full to 360° |
| Reverse eagle        | to samo, ale stopami naprzód                                       |

## Jak powstaje ruch

W każdej pozycji działa ta sama zasada. Ruch bierze się z jednej z trzech rzeczy:

- przesunięcia oporu między górną i dolną połową ciała: przód i tył,
- przechyłu barków albo kolan: obrót i lot na boki,
- zmiany powierzchni wystawionej na wiatr: góra i dół.

Zatrzymanie to krótki ruch przeciwny i powrót do pozycji neutralnej.

Orientacyjne prędkości wiatru dla osoby 70 kg: belly około 190 km/h, sit około 215 km/h, pozycje szybkie około 245 km/h. Źródło jest nieoficjalne (Hurricane Factory).

## Pozycje

| Pozycja                | Jak wygląda                                                                                                                        | Najczęstszy błąd                                                      | Poziom IBA    | Film                                               |
|------------------------|------------------------------------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------------|---------------|----------------------------------------------------|
| **Belly**              | Łuk z bioder, biodra najniżej. Ręce zgięte 90°, łokcie na wysokości oczu. Kolana na szerokość barków, lekko zgięte. Głowa w górze. | Łuk z pleców zamiast z bioder, spięte barki.                          | Flyer 1       | [IBA](https://www.youtube.com/watch?v=YG6JhRacjfU) |
| **Back**               | Pudełko: tułów płaski, uda 90° do tułowia, golenie równolegle do siatki. Ręce w bok, łokcie 90°, dłonie w górę. Głowa lekko w tył. | Stopy za wysoko.                                                      | Back Flying 2 | [IBA](https://www.youtube.com/watch?v=7R0FsROU2bU) |
| **Head up (sit)**      | Trzy razy 90°: biodra, kolana i ręce w bok na wysokości barków. Pięty pod kolanami, stopy płasko. Plecy proste, broda cofnięta.    | Otwarte biodra: uciekasz do przodu.                                   | Static 3      | [IBA](https://www.youtube.com/watch?v=ma1_qTxn2QA) |
| **Head down**          | Tułów prosty i pionowo, ręce w linii barków, łokcie lekko zgięte. Nogi proste, szeroko na boki.                                    | Broda do klatki: lecisz do przodu. Głowa mocno w tył: lecisz do tyłu. | Static 4      | [IBA](https://www.youtube.com/watch?v=FgK1un9MbLU) |
| **Head down out-face** | Nogi proste i złączone, ciało wydłużone, lekki łuk klatki.                                                                         | –                                                                     | Dynamic 3     | –                                                  |
| **Drzwi**              | Stoisz w drzwiach, poza strugą. Stopy szeroko, kolana miękkie, wzrok w tunel.                                                      | –                                                                     | –             | –                                                  |
| **Knee fly**           | Zgięty w pasie, nisko nad siatką. Kolana szeroko i blisko klatki, palce stóp na boki, ręce jakby obejmowały dużą piłkę.            | –                                                                     | Back Flying 2 | [IBA](https://www.youtube.com/watch?v=CUMukbb4jp8) |
| **Head down daffy**    | Jedna noga z przodu, druga z tyłu, oba kolana około 90°. Tułów i ręce jak w head down.                                             | –                                                                     | Static 4      | –                                                  |
| **Belly mantis**       | Jak belly, ale łokcie trochę poniżej barków i mocniej zgięte, dłonie bliżej siebie, klatka i głowa wyżej.                          | –                                                                     | –             | –                                                  |

Pozycja shelf (stall) z VFS pojawia się w źródłach tylko z nazwy.

Stania nie opisuje żadne źródło jako osobnej pozycji. To faza szybkiego opadania w head up: nogi proste i złączone, ręce nad głową albo przy ciele.

### Kąty do ustawiania postaci

Biodro 0° to udo w linii tułowia, kolano 0° to prosta noga, bark 90° to ręka poziomo w bok, łokieć 0° to prosta ręka. Gwiazdka oznacza szacunek, a nie wartość ze źródła.

| Pozycja                  | Tułów / miednica                                  | Biodra                                   | Kolana                            | Barki                           | Łokcie                    | Stopy                         | Głowa                                    |
|--------------------------|---------------------------------------------------|------------------------------------------|-----------------------------------|---------------------------------|---------------------------|-------------------------------|------------------------------------------|
| Belly neutral            | łuk z bioder, miednica najniżej; lędźwie 15–25°\* | wyprost 10–20°\*; kolana na szer. barków | 70–90°                            | odwiedzenie 80–90°\*            | 90°, łokcie na wys. oczu  | point, pięty do siebie        | uniesiona, wzrok w przód; szyja 30–45°\* |
| Belly mantis             | jak neutral, klatka wyżej                         | jak neutral                              | jak neutral                       | łokcie poniżej barków; 60–75°\* | 110–130°\*; dłonie blisko | point                         | w górze                                  |
| Belly up                 | płasko: barki, biodra, kolana w płaszczyźnie      | ~0°                                      | 40–60°\*                          | 90–110°\*                       | 30–60°\*                  | point\*                       | neutralna\*                              |
| Belly down               | łuk mocniejszy; 25–35°\*                          | wyprost 20–30°\*                         | jak neutral lub więcej            | łokcie w dół                    | 120–140°                  | point\*                       | broda w górę                             |
| Back neutral             | płaski, bez łuku                                  | zgięcie 90°                              | 90°, golenie równolegle do siatki | ~90°\*, cofnięte 10–20°         | 90°, dłonie w górę        | palce w górę, nie stykają się | w tył 20–30°\*, wzrok w górę             |
| Kneefly                  | złamany w biodrach, de-arch; 30–45° od pionu\*    | 90–120°\*; kolana szeroko                | 110–140°\*                        | „piłka”; 60–80°\*               | 60–90°\*                  | palce na boki                 | wzrok w przód\*                          |
| Sit neutral              | pion, łuk górnych pleców                          | 90°; uda równo                           | 90°, pięty pod kolanami           | 90°, dłonie w linii barków      | lekko, 10–30°             | płasko, pięty w dół           | broda cofnięta                           |
| Stand (szybkie opadanie) | pion\*                                            | 0–20°                                    | 0–15°, nogi złączone              | nad głową lub wzdłuż            | proste\*                  | pięty w dół                   | wzrok w przód\*                          |
| Salto sit (kula)         | kula, głowa między kolanami                       | 120–140°\*                               | 100–120°\*                        | rozłożone; 80–90°\*             | lekko\*                   | –                             | broda do klatki                          |
| Head-down straddle       | prosty                                            | odwiedzenie maks.; 45–60°/noga\*         | proste                            | linia barków; 70–90°            | lekko, 15–30°             | point\*                       | neutralna                                |
| Head-down daffy          | prosty                                            | przód 45–60°, tył wyprost 30–45°\*       | obie ~90°                         | jak straddle                    | jak straddle              | point\*                       | neutralna                                |
| HD out-face carving      | wydłużony, lekki łuk klatki                       | ~0°, złączone                            | proste                            | 60–90°\*                        | lekko\*                   | point\*                       | w kierunku lotu\*                        |
| Front layout             | biodra w łuku, barki w przód                      | wyprost 10–20°\*                         | proste                            | szeroko; 100–120°\*             | proste/lekko              | point\*                       | broda w górę                             |
| Back layout              | biodra w górę; łuk klatki po pionie               | wyprost 10–20°\*                         | proste                            | otwarcie po pionie              | –                         | point\*                       | w tył                                    |

## Ruchy w każdej pozycji

### Belly

| Ruch               | Co robi ciało                                                                       | Poziom IBA | Film                                               |
|--------------------|-------------------------------------------------------------------------------------|------------|----------------------------------------------------|
| przód i tył        | Przód: lekko prostujesz nogi. Tył: zginasz nogi, ręce idą do przodu.                | Flyer 1    | [IBA](https://www.youtube.com/watch?v=HVMWTRWnDC0) |
| na boki            | Kolano i łokieć po tej samej stronie opadają razem. Jeden z nich osobno daje obrót. | Flyer 1    | [IBA](https://www.youtube.com/watch?v=m0vXVlzREOU) |
| obroty             | Przechylasz barki bez skłonu w bok, przeciwne kolano działa jak ster.               | Flyer 1    | [IBA](https://www.youtube.com/watch?v=LN_kPKMtHgw) |
| góra i dół         | Góra: spłaszczasz tułów. Dół: mocniejszy łuk, nadgarstki do barków, broda w górę.   | Flyer 1    | [IBA](https://www.youtube.com/watch?v=CaRpPHKutII) |
| symulacja otwarcia | Prawa ręka sięga do uchwytu, lewa idzie nad głowę, łuk zostaje.                     | –          | –                                                  |
| delta              | Ręce po skosie do tyłu, nogi wyprostowane: szybko do przodu.                        | –          | –                                                  |
| carving            | Lot po okręgu, cały czas na brzuchu.                                                | –          | –                                                  |
| flare              | do opisania                                                                         | Dynamic 4  | –                                                  |

### Back

| Ruch        | Co robi ciało                                                                                                                          | Poziom IBA    | Film                                               |
|-------------|----------------------------------------------------------------------------------------------------------------------------------------|---------------|----------------------------------------------------|
| przód i tył | Przód, w stronę głowy: prostujesz nogi, stopy nisko, łokcie przy bokach. Tył, w stronę stóp: pięty do pośladków, ręce lekko nad głowę. | Back Flying 2 | [IBA](https://www.youtube.com/watch?v=ptYqyClDjUE) |
| na boki     | Dłoń od strony ruchu do dolnych żeber, łokieć w wiatr, druga ręka prosto w bok.                                                        | Back Flying 2 | –                                                  |
| obroty      | Kostki pokazują kierunek. Jedna ręka prosta, dłonią pod wiatr, druga zgięta nad głową.                                                 | Back Flying 2 | [IBA](https://www.youtube.com/watch?v=vppANoWdAgY) |
| góra i dół  | Góra: plecy płasko, ręce i nogi szerzej. Dół: ręce i kolana bliżej ciała.                                                              | Back Flying 2 | [IBA](https://www.youtube.com/watch?v=VcUDWwqzx-Q) |
| carving     | Lot po okręgu, cały czas na plecach.                                                                                                   | –             | –                                                  |
| flare       | do opisania                                                                                                                            | Dynamic 4     | –                                                  |

### Head up

| Ruch             | Co robi ciało                                                                             | Poziom IBA                | Film                                               |
|------------------|-------------------------------------------------------------------------------------------|---------------------------|----------------------------------------------------|
| przód i tył      | Przód: plecy pod wiatr. Tył: klatka pod wiatr. Pięty doprecyzowują ruch.                  | Static 3                  | [IBA](https://www.youtube.com/watch?v=PHxwDgXrCSg) |
| na boki          | Łokieć od strony ruchu ciągnie w dół, wnętrze uda tej samej nogi idzie pod wiatr.         | Static 3                  | –                                                  |
| obroty           | Najpierw stopa w bok, potem łokcie: ten od strony obrotu w dół.                           | Static 3                  | [IBA](https://www.youtube.com/watch?v=e4M9mC0Tp60) |
| góra i dół       | Góra: wnętrza nóg pod wiatr, nadgarstki poniżej barków. Dół: ręce nad barki, nogi węziej. | Static 3                  | [IBA](https://www.youtube.com/watch?v=6Ps6UULKqoc) |
| carving in-face  | Lot po okręgu, twarzą do środka tunelu.                                                   | Dynamic 3 wolno, 4 szybko | –                                                  |
| carving out-face | Lot po okręgu, twarzą do ściany.                                                          | Dynamic 3 wolno, 4 szybko | –                                                  |
| carve switch     | do opisania                                                                               | Dynamic 4                 | –                                                  |

### Head down

| Ruch             | Co robi ciało                                                                               | Poziom IBA                | Film                                               |
|------------------|---------------------------------------------------------------------------------------------|---------------------------|----------------------------------------------------|
| przód i tył      | Przód: prostujesz tylną nogę. Tył: prostujesz przednią. Głową sterujesz pochyleniem.        | Static 4                  | [IBA](https://www.youtube.com/watch?v=NwBzRqWvvM4) |
| na boki          | do opisania                                                                                 | –                         | –                                                  |
| obroty           | Podudzie przedniej nogi idzie pod wiatr.                                                    | Static 4                  | [IBA](https://www.youtube.com/watch?v=fw1QOchA6qI) |
| góra i dół       | Góra: nogi szerzej, ręce w bok, nie wyżej niż barki. Dół: nogi razem, ręce bliżej ciała.    | Static 4                  | [IBA](https://www.youtube.com/watch?v=w1P0FWMxTgE) |
| carving in-face  | Lot po okręgu, twarzą do środka tunelu.                                                     | Dynamic 3 wolno, 4 szybko | –                                                  |
| carving out-face | Lot po okręgu, twarzą do ściany. Nogi złączone, ciało wydłużone, równy okrąg bez zatrzymań. | Dynamic 3 wolno, 4 szybko | –                                                  |
| carve switch     | do opisania                                                                                 | Dynamic Pro               | –                                                  |

## Tranzycje, salta, layouty i orbity

| Figura                           | Od → do                     | Co robi ciało                                                                                    | Poziom IBA    | Film                                               |
|----------------------------------|-----------------------------|--------------------------------------------------------------------------------------------------|---------------|----------------------------------------------------|
| **Wejście na brzuchu**           | drzwi → belly               | do opisania                                                                                      | Flyer 1       | –                                                  |
| **Wyjście z brzucha**            | belly → drzwi               | do opisania                                                                                      | Flyer 1       | –                                                  |
| **Wejście na plecach**           | drzwi → back                | do opisania                                                                                      | Back Flying 2 | –                                                  |
| **Wyjście z pleców**             | back → drzwi                | do opisania                                                                                      | Back Flying 2 | –                                                  |
| **Belly → back, barrel roll**    | belly → back                | 30–60 cm nad siatką. Kolejność: nogi, biodra, tułów. Nogi cały czas zgięte.                      | Back Flying 2 | [IBA](https://www.youtube.com/watch?v=qXftXn6KMq8) |
| **Back → belly, barrel roll**    | back → belly                | Ta sama kolejność: nogi, biodra, tułów.                                                          | Back Flying 2 | [IBA](https://www.youtube.com/watch?v=g5sxJjlkbn4) |
| **Belly → back, salto w tył**    | belly → back                | Idzie przez knee fly.                                                                            | Back Flying 2 | –                                                  |
| **Back → belly, salto w przód**  | back → belly                | Głowa w tył, łuk klatki, nogi zgięte. Nie podnoś głowy.                                          | Back Flying 2 | –                                                  |
| **Tranzycja przez stopy**        | belly ↔ back                | do opisania                                                                                      | Back Flying 2 | –                                                  |
| **Back → head up**               | back → head up              | Pięty do siatki, między udem a tułowiem cały czas 90°, głowa i ręce w tył.                       | Static 3      | [IBA](https://www.youtube.com/watch?v=U0AOMPKObKQ) |
| **Head up, salto w przód**       | head up → head up           | Głowa między kolana, zwijasz się w kulę, ręce cały czas rozłożone.                               | Static 3      | [IBA](https://www.youtube.com/watch?v=sx4vvYp7-jg) |
| **Head up → head down, przodem** | head up → head down         | Obrót wokół pasa, wzrok na ścianie, zatrzymujesz wyprostem tylnej nogi.                          | Static 4      | [IBA](https://www.youtube.com/watch?v=bzowvwj0pBQ) |
| **Head up → head down, tyłem**   | head up → head down         | Ręce i barki lekko w przód, wiatr podnosi nogi.                                                  | Static 4      | [IBA](https://www.youtube.com/watch?v=LEuNcQ86BQM) |
| **Head down → head up, przodem** | head down → head up         | Broda do klatki i salto w przód.                                                                 | Static 4      | [IBA](https://www.youtube.com/watch?v=2Fa8AovLdjg) |
| **Head down → head up, tyłem**   | head down → head up         | do opisania                                                                                      | Static 4      | [IBA](https://www.youtube.com/watch?v=rPkL4E-jpj8) |
| **Front layout**                 | kończysz tak, jak zaczynasz | Biodra w łuku, barki w przód, proste nogi napędzają obrót, broda w górze.                        | Dynamic 3     | [IBA](https://www.youtube.com/watch?v=fqqRkjROlGw) |
| **Back layout**                  | kończysz tak, jak zaczynasz | Start głową przy ścianie, biodra w górę, głowa w tył. Klatkę i ręce otwierasz dopiero po pionie. | Dynamic 3     | [IBA](https://www.youtube.com/watch?v=S98wSLVQ9dM) |
| **Barrel roll 360°**             | kończysz tak, jak zaczynasz | Pełny obrót wokół osi głowa–stopy.                                                               | Dynamic 3     | –                                                  |
| **Bottom loop**                  | kończysz w head down        | Głową naprzód przez brzuch, do tego pół salta w tył (definicja FAI).                             | Dynamic 4     | –                                                  |
| **Head up, salto w tył**         | head up → head up           | do opisania                                                                                      | Static Pro    | –                                                  |
| **Half eagle**                   | head down → head up         | Pół okręgu w pionie, cały czas głową naprzód.                                                    | Static Pro    | [IBA](https://www.youtube.com/watch?v=1dfjgnLTr_I) |
| **Full eagle**                   | kończysz tak, jak zaczynasz | Cały okrąg w pionie, głową naprzód.                                                              | Static Pro    | –                                                  |
| **Half reverse eagle**           | head up → head down         | Pół okręgu w pionie, stopami naprzód.                                                            | Static Pro    | –                                                  |
| **Full reverse eagle**           | kończysz tak, jak zaczynasz | Cały okrąg w pionie, stopami naprzód.                                                            | Static Pro    | –                                                  |
| **Breaker head up**              | –                           | do opisania                                                                                      | Dynamic Pro   | –                                                  |
| **Breaker head down**            | –                           | do opisania                                                                                      | Dynamic Pro   | –                                                  |

## Dynamic Speed

### Komora i linie

- Dwie linie Sideline leżą naprzeciw siebie, Centreline jest do nich pod kątem 90°.
- Ring wisi 2 m nad siatką. Komora ma co najmniej 4,25 m średnicy (przepisy 2025).
- Snake przecina Sideline sześć razy i Centreline trzy razy.

### Przebieg rundy

- **Solo:** wejście, Snake, przejście, Vertical, Mixer, przejście, ten sam Mixer drugi raz, wyjście.
- **2-way i 4-way:** wejście, potem Snake, przejście, Vertical, Mixer i przejście. Ta część leci trzy razy, za drugim razem w lustrze. Na końcu wyjście.

### Wymagania dla Verticali

- Każda osoba robi dwie pełne orbity wokół Ringu, czyli cztery razy przecina Sideline.
- Vertical zaczyna się i kończy w head down.
- Piruety 180° i 360° robi się nad płaszczyzną Ringu, w stronę od Start Sideline.
- W V-2, V-6 i V-8 każdy dwa razy przecina Centreline, w stałej kolejności: P1 przed P2, P2 przed P3, P3 przed P4.

### Kary

- Błąd we wzorze: 5 sekund.
- Pominięty wzór: 20 sekund.

### Snake

| Kod | Nazwa                      | Od → do      | Intermediate |
|-----|----------------------------|--------------|--------------|
| S-1 | Head-down Inface Snake     | HD → HD      | tak          |
| S-2 | Head-down Switching Snake  | HD → HD      | –            |
| S-3 | Head-up Inface Snake       | HU → HU      | tak          |
| S-4 | Head-up Switching Snake    | HU → HU      | –            |
| S-5 | Head-down Mixed Snake      | HD → HU → HD | tak          |
| S-6 | Head-up Mixed Snake        | HU → HD → HU | –            |
| S-7 | Head-down Inface 360 Snake | HD → HD      | –            |
| S-8 | Head-up Inface 360 Snake   | HU → HU      | tak          |

S-7 i S-8 są tylko w Solo. S-8 należy tam do puli Intermediate. Obie to carving inface z piruetem 360° i zmianą kierunku przy każdym przecięciu Centreline: S-7 w head down, start w lewo; S-8 w head up, start w prawo.

### Vertical

| Kod | Nazwa            | Od → do | Intermediate |
|-----|------------------|---------|--------------|
| V-1 | Back Layout      | HD → HD | tak          |
| V-2 | Butterfly        | HD → HD | –            |
| V-3 | Classic          | HD → HD | tak          |
| V-4 | Head-down 360°   | HD → HD | –            |
| V-5 | Head-up 360°     | HD → HD | tak          |
| V-6 | Crossing Classic | HD → HD | –            |
| V-7 | Bottom Loop      | HD → HD | tak          |
| V-8 | Crossing Layout  | HD → HD | –            |

V-8 jest w puli Solo 2026.

### Mixer

| Kod | Nazwa                     | Pozycja | Intermediate |
|-----|---------------------------|---------|--------------|
| M-1 | Head-down Inface Circles  | HD      | tak          |
| M-2 | Head-up Inface Circles    | HD → HU | tak          |
| M-3 | Mixed Circles             | HD ↔ HU | –            |
| M-4 | Reverse Mixed Circles     | HD ↔ HU | –            |
| M-5 | Head-down Shuffler        | HD      | –            |
| M-6 | Head-up Shuffler          | HD → HU | tak          |
| M-7 | Mixed Shuffler            | HD ↔ HU | –            |
| M-8 | Head-down Inface Shuffler | HD      | –            |
| M-9 | Head-up Inface Shuffler   | HD → HU | tak          |

M-2, M-6 i M-9 zaczynają się połową salta w tył do head up.

### Przejścia, 2-way i 4-way

| Kod     | Nazwa                         | Opis                                                                                                 |
|---------|-------------------------------|------------------------------------------------------------------------------------------------------|
| ENT     | Wejście                       | P1 przed P2, przez Sideline, przeciwnie do zegara, prosto w Snake.                                   |
| T-HD-SV | Przejście HD Snake → Vertical | Cały czas HD, przez Centreline i Start Sideline.                                                     |
| T-HU-SV | Przejście HU Snake → Vertical | HU przez Centreline, na Sideline do HD: nogami, przez plecy.                                         |
| T-M-HD  | Przejście Mixer → HD          | Bottom loop przez Sideline do HD, potem inface carve przez Sideline i Centreline, zgodnie z zegarem. |
| T-M-HU  | Przejście Mixer → HU          | Głową przez brzuch do HU, tyłem przez Sideline i Centreline, zgodnie z zegarem.                      |
| EXIT-HD | Wyjście HD                    | HD, inface carve w prawo przez Start Sideline, wyjście dalszą stroną.                                |
| EXIT-HU | Wyjście HU                    | HU, inface carve w lewo przez Start Sideline.                                                        |

Między Verticalem a Mixerem przepisy nie opisują osobnego przejścia.

### Przejścia Solo między dwoma lotami Mixera

| Po Mixerze    | Przejście                                |
|---------------|------------------------------------------|
| M-1, M-5, M-8 | bottom loop, przez środek, bottom loop   |
| M-2, M-6, M-9 | pół salta w tył przez środek, do head up |
| M-3, M-7      | przez środek, potem bottom loop          |
| M-4           | bottom loop, potem przez środek          |

Przed wyjściem: bottom loop po M-1, M-4, M-5 i M-8, po pozostałych nic. Drugi lot M-2, M-4, M-6 i M-9 ma w przepisach osobny opis. Wyjście: head down dookoła Ringu, dwa razy przez Sideline, dalszą stroną.

Podział na Intermediate pochodzi z generatora dynamicflying.com. FAI w Solo ma tylko Open i Junior.

## Formation Skydiving

Random to jedna formacja. Blok to formacja, obrót i druga formacja. Kształtów nie rysujemy: diagramy należą do USPA i są w przepisach pod linkiem w źródłach.

### FS 2-way, pula AXIS 2023

FAI nie ma puli 2-way. Nie wiemy, z jakiej losuje Flyspot. Formacje A–D są te same co w prostszej puli USPA Collegiate. M, N i O mają chwyt za stopę.

### Randomy

  
**A** Caterpillar  
**B** Star  
**C** Compressed  
**D** Sidebody  
**E** Line  
**F** Open  
**G** Bipole  
**H** Spock  
**J** Double Spock  
**K** Cpt. Kirk  
**L** Phalanx  
**M** Stairlanx  
**N** Stairpole  
**O** Stairpillar

### Bloki

| Nr  | Formacja → formacja        | Obroty                                 |
|-----|----------------------------|----------------------------------------|
| 1   | Double Spock → Compressed  | 270° / 270°                            |
| 2   | Compressed → Compressed    | 360° jednej osoby                      |
| 3   | Caterpillar → Caterpillar  | zamiana miejsc                         |
| 4   | Open → Open                | 360° / 360°                            |
| 5   | Star → Star                | 360° / 360°                            |
| 6   | Phalanx → Phalanx          | zamiana miejsc                         |
| 7   | Sidebody → Sidebody        | 270°                                   |
| 8   | Star → Caterpillar         | 180° / 360°                            |
| 9   | Sidebody → Sidebody        | 180° / 360°                            |
| 10  | Caterpillar → Star         | 180° / 360°                            |
| 11  | Open → Phalanx             | 180° / 360°                            |
| 12  | Phalanx → Bipole           | 270° / 180°                            |
| 13  | Line → Line                | 180° / 180°                            |
| 14  | Bipole → Phalanx           | 270°                                   |
| 15  | Caterpillar → Sidebody     | 360°                                   |
| 16  | Compressed → Compressed    | jedna osoba przechodzi na drugą stronę |
| 17  | Sidebody → Sidebody        | jedna osoba przechodzi na drugą stronę |
| 18  | Spock → Stairlanx          | 360° / 540°                            |
| 19  | Stairpole → Stairpole      | 180° / 360°                            |
| 20  | Double Spock → Stairpillar | 540° / 720°                            |
| 21  | Stairlanx → Cpt. Kirk      | bez stopni na diagramie                |
| 22  | Line → Compressed          | 180° / 360°                            |

### FS 4-way, FAI 2026

- Runda to 5–6 punktowanych formacji, czas pracy 35 sekund, do 10 rund.
- W tunelu 14 stóp i większym lata się wszystkie 22 bloki. W tunelu 12 stóp: 3, 5, 6, 7, 9, 11, 14, 15, 16, 17, 18 i 21.
- Blok 1 to w 2026 Molar. Starsze listy mają tam Snowflake.

### Randomy

  
**A** Unipod  
**B** Stairstep Diamond  
**C** Murphy Flake  
**D** Yuan  
**E** Meeker  
**F** Open Accordion  
**G** Cataccord  
**H** Bow  
**J** Donut  
**K** Hook  
**L** Adder  
**M** Star  
**N** Crank  
**O** Satellite  
**P** Sidebody  
**Q** Phalanx

### Bloki

| Nr  | Formacja → formacja                 | Obroty                  |
|-----|-------------------------------------|-------------------------|
| 1   | Molar → Molar                       | 360° / 360°             |
| 2   | Sidebody Donut → Side Flake Donut   | 360°                    |
| 3   | Side Flake Opal → Turf              | 540° / 180°             |
| 4   | Monopod → Monopod                   | 360° / 360°             |
| 5   | Opal → Opal                         | bez stopni na diagramie |
| 6   | Stardian → Stardian                 | 360° / 360°             |
| 7   | Sidebuddies → Sidebuddies           | 4 × 360°                |
| 8   | Canadian Tee → Canadian Tee         | 360° / 360°             |
| 9   | Cat + Accordion → Cat + Accordion   | bez stopni na diagramie |
| 10  | Diamond → Bunyip                    | 360° / 180°             |
| 11  | Photon → Photon                     | 360° / 360°             |
| 12  | Bundy → Bundy                       | 540° / 360°             |
| 13  | Mixed Accordions → Mixed Accordions | 360° / 360°             |
| 14  | Bipole → Bipole                     | 4 × 540°                |
| 15  | Caterpillar → Caterpillar           | 4 × 360°                |
| 16  | Compressed → Box                    | 270° / 270°             |
| 17  | Danish Tee → Murphy                 | bez stopni na diagramie |
| 18  | Zircon → Zircon                     | 360° / 360°             |
| 19  | Ritz → Icepick                      | 360° / 270°             |
| 20  | Zipper → Zipper                     | 360° / 360°             |
| 21  | Zig Zag → Marquis                   | 360° / 360°             |
| 22  | Tee → Chinese Tee                   | 270° / 360° / 270°      |

## Vertical Formation Skydiving

### VFS 2-way, pula IBA i USIS 2023

- Rookie: tylko BB, 3–4 formacje w rundzie.
- Intermediate: rundy 1–2 z BB, dalej HU bez HU-3, 3–4 formacje.
- Advanced: rundy 1–2 z BB, dalej HU i HD bez pozycji zarezerwowanych dla Open, 4–5 formacji.
- Open: cała pula, 5–6 formacji.
- Czas pracy 35 sekund. Kody z cyfrą to bloki.

### BB: belly i back

  
**BB-A** Belly Star  
**BB-B** Back Star  
**BB-C** Belly Closed Accordion  
**BB-D** Mixed Closed Accordion  
**BB-E** Back Open Accordion  
**BB-F** Mixed Open Accordion  
**BB-G** Back Side Body  
**BB-H** Mixed Side Body  
**BB-J** Back Cat  
**BB-K** Mixed Cat  
**BB-L** Back Stair Step  
**BB-1** Back Grip 360 Grip  
**BB-2** Back Grip Over/Under Grip

### HU: head up

  
**HU-A** Single Grip  
**HU-B** In-Facing Double Grip  
**HU-C** Out-Facing Double Grip  
**HU-D** Hand-to-Foot  
**HU-E** Hands-to-Feet  
**HU-F** Feet-to-Knees  
**HU-G** Totem  
**HU-H** Foot-to-Foot  
**HU-J** Double Spock  
**HU-1** Grip 360 Grip  
**HU-2** Grip Carve Grip  
**HU-3** Grip Flip Grip  
**HU-4** Grip Over/Under Grip

### HD: head down

  
**HD-A** Joker  
**HD-B** In-Facing Double Grip  
**HD-C** Mixed In-Facing Double Grip  
**HD-D** Out-Facing Double Grip  
**HD-E** Mind Warp  
**HD-F** Double Spock  
**HD-G** Sole-to-Sole  
**HD-H** Stair Step  
**HD-J** Vertical Closed Accordion  
**HD-K** Sixty-Nine  
**HD-1** Sixty-Nine, zamiana HU i HD, Sixty-Nine  
**HD-2** Grip 360 Grip  
**HD-3** Grip Carve Grip  
**HD-4** Grip Flip Grip  
**HD-5** Grip Half-Eagle Grip  
**HD-6** Grip Half-Cradle Grip

### VFS 4-way, FAI 2026

Czas pracy 35 sekund. Blok 12 zmienił się w 2026.

### Randomy

  
**A** Cross  
**B** Gulley  
**C** Shoeshine  
**D** Box  
**E** Wave  
**F** Double Joker  
**G** Mixed Star  
**H** T-Bird  
**J** Flock  
**K** Anchor  
**L** Rebel  
**M** Chemtrails  
**N** Double Rebel  
**O** Trident  
**P** Cortex  
**Q** Mixed Wave

### Bloki

| Nr  | Formacja → formacja               | Obroty                           |
|-----|-----------------------------------|----------------------------------|
| 1   | Arrowhead → Arrowhead             | 360°                             |
| 2   | Claw → Craw                       | bez stopni na diagramie          |
| 3   | HD Accordion → HD Accordion       | 360° / 360°                      |
| 4   | Chain Gang → Chain Gang           | zmiana pozycji                   |
| 5   | Mixed Accordion → Mixed Accordion | 360° / 360°                      |
| 6   | Snowflake → End of Snowflake      | 180° / 180°                      |
| 7   | Flower → Flower                   | wszyscy 360°                     |
| 8   | Buddy → Buddy                     | bez stopni na diagramie          |
| 9   | Shorty → Shorty                   | bez stopni na diagramie          |
| 10  | Mixed Anthem → Mixed Anthem       | 360° / 360°                      |
| 11  | Fun Buddies → Fun Buddies         | bez stopni na diagramie          |
| 12  | Pinwheel → Pinned Wheel           | 180° / 180°                      |
| 13  | HD Star → HD Star                 | wszyscy 360°                     |
| 14  | Satellite → Satellite             | 360° / 360° / 360°               |
| 15  | Bipole → Bipole                   | wszyscy 360°                     |
| 16  | Chimmy → Chimmy                   | 360° i zmiana pozycji dwóch osób |
| 17  | Zins → Zins                       | zmiana pozycji                   |
| 18  | Ding → Ding                       | zmiana pozycji                   |
| 19  | Angry Pelican → Angry Pelican     | 360° / 360°                      |
| 20  | Focus Buddies → Focus Buddies     | zmiana pozycji                   |
| 21  | Top Spot → Top Spot               | bez stopni na diagramie          |
| 22  | Core Buddies → Core Buddies       | bez stopni na diagramie          |

## Poziomy IBA

| Poziom        | Co obejmuje                                                                           |
|---------------|---------------------------------------------------------------------------------------|
| Flyer 1       | belly: pozycja neutralna, przód i tył, obroty, góra i dół, na boki, wejście i wyjście |
| Back Flying 2 | back i te same ruchy, barrel roll, salta między belly a back, walking, knee flying    |
| Formation 2–4 | 2-way, 3-way, 4-way                                                                   |
| Static 3      | head up i ruchy, back → head up, salto w przód, high speed control                    |
| Static 4      | head down i ruchy, salta między head up a head down, 2-way VFS                        |
| Dynamic 3     | front i back layout, wolny carving inface i outface, barrel roll                      |
| Dynamic 4     | szybki carving, bottom loop, flares, carve switch w head up, 2-way w head up          |
| Static Pro    | eagle i reverse eagle, salto w tył w head up                                          |
| Dynamic Pro   | breakers, carve switch w head down                                                    |

## Źródła i luki

| Źródło                          | Co z niego jest                                                                                   | Link                                                                                                       |
|---------------------------------|---------------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------|
| FAI, Indoor FS i VFS 2026       | FS 4-way i VFS 4-way. Diagramy: strony 17–25.                                                     | [Otwórz PDF](https://www.dfv.aero/downloads/2026_ISC_CR_FS_-_Indoor.pdf)                                   |
| FAI, Dynamic 2-way i 4-way 2026 | Kody i nazwy. Diagramy: Annex A. Słownik pozycji i obrotów: Annex B.                              | [Otwórz PDF](https://www.windoor-realfly.com/wp-content/uploads/2026/08/4-way-dynamic-regulation-2026.pdf) |
| FAI, Solo Speed 2026            | Dynamic Solo: przebieg rundy i przejścia między Mixerami.                                         | [Otwórz PDF](https://www.dfv.aero/downloads/tgieoN-2026_ISC_CR_Dynamic_-_Solo-Speed.pdf)                   |
| AXIS, pula FS 2-way 2023        | FS 2-way. FAI nie ma puli 2-way.                                                                  | [Otwórz PDF](https://formations.axis.center/pdf/_DivePool_FS_2Way_(AXIS).pdf)                              |
| USPA Collegiate, FS 2-way 2026  | Prostsza pula na start. Pierwsze cztery formacje są te same co w AXIS.                            | [Otwórz PDF](https://formations.axis.center/pdf/_DivePool_FS_2Way_(USPA)_Collegiate.pdf)                   |
| IBA i USIS, pula VFS 2-way 2023 | VFS 2-way. FAI nie ma puli 2-way.                                                                 | [Otwórz PDF](https://formations.axis.center/pdf/_DivePool_VFS_2Way_(USIS)_Indoor.pdf)                      |
| IBA, lista umiejętności         | Tory i Figury, poziomy.                                                                           | [Otwórz stronę](https://www.tunnelflight.com/skills/)                                                      |
| dynamicflying.com, generator    | Podział na Intermediate i Open.                                                                   | [Otwórz stronę](https://www.dynamicflying.com/generator/)                                                  |
| Nasze docs/pozycje.md (PR \#32) | Opisy pozycji i ruchów, linki do filmów IBA.                                                      | [Otwórz PR](https://github.com/RKJO/tunnel.lab/pull/32)                                                    |
| Nasz docs/katalog-figur.md      | Kody przejść i kolumna „Jak nagrać” w Dynamic. To wstępne rozpoznanie: potwierdź przy nagrywaniu. | [Otwórz plik](https://github.com/RKJO/tunnel.lab/blob/main/docs/katalog-figur.md)                          |

### Czego jeszcze nie wiemy

- Z jakiej puli FS 2-way losuje Flyspot.
- Jak dokładnie lecą breaker, flare, carve switch i tranzycja przez stopy. W tym, co przejrzeliśmy, są tylko nazwy.
- Jak wygląda shelf (stall) w VFS.
- Side slide w head down: nie ma go na liście IBA.
- Co mówią filmy i plany lekcji IBA. Nie oglądaliśmy ich jeszcze, a linki są z października 2026.

Opisy pozycji i ruchów to robocze tłumaczenia z IBA i USPA. Popraw je tak, jak uczysz.
