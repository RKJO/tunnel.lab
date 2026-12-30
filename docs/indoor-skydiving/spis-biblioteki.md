# Spis biblioteki

Wszystko, co ma być w bibliotece Laba, z numerem K. Po tym numerze mówimy o rzeczach, których jeszcze nie ma. Co znaczą poziomy:
[Pozycja, Tor, Figura, Sekwencja](klasyfikacja.md). Co jest już zrobione, pokazuje Lab.

Plik robi `docs/biblioteka/generator/katalog.py` z `dane.py`: poprawiaj tam, nie tutaj.

## Pozycje i Tory

| ID | Poziom | Nazwa | Co robi ciało |
| --- | --- | --- | --- |
| K1 | Pozycja | Belly mantis | Jak belly, ale łokcie trochę poniżej barków i mocniej zgięte, dłonie bliżej siebie, klatka i głowa wyżej. |
| K2 | Tor | Belly: przód i tył | Przód: lekko prostujesz nogi. Tył: zginasz nogi, ręce idą do przodu. |
| K3 | Tor | Belly: na boki | Kolano i łokieć po tej samej stronie opadają razem. Jeden z nich osobno daje obrót. |
| K4 | Tor | Belly: obroty | Przechylasz barki bez skłonu w bok, przeciwne kolano działa jak ster. |
| K5 | Tor | Belly: góra i dół | Góra: spłaszczasz tułów. Dół: mocniejszy łuk, nadgarstki do barków, broda w górę. |
| K6 | Tor | Belly: symulacja otwarcia | Prawa ręka sięga do uchwytu, lewa idzie nad głowę, łuk zostaje. |
| K7 | Tor | Belly: delta | Ręce po skosie do tyłu, nogi wyprostowane: szybko do przodu. |
| K8 | Tor | Belly: carving | Lot po okręgu, cały czas na brzuchu. |
| K9 | Tor | Belly: flare | – |
| K10 | Tor | Back: przód i tył | Przód, w stronę głowy: prostujesz nogi, stopy nisko, łokcie przy bokach. Tył, w stronę stóp: pięty do pośladków, ręce lekko nad głowę. |
| K11 | Tor | Back: na boki | Dłoń od strony ruchu do dolnych żeber, łokieć w wiatr, druga ręka prosto w bok. |
| K12 | Tor | Back: obroty | Kostki pokazują kierunek. Jedna ręka prosta, dłonią pod wiatr, druga zgięta nad głową. |
| K13 | Tor | Back: góra i dół | Góra: plecy płasko, ręce i nogi szerzej. Dół: ręce i kolana bliżej ciała. |
| K14 | Tor | Back: carving | Lot po okręgu, cały czas na plecach. |
| K15 | Tor | Back: flare | – |
| K16 | Pozycja | Knee fly | Zgięty w pasie, nisko nad siatką. Kolana szeroko i blisko klatki, palce stóp na boki, ręce jakby obejmowały dużą piłkę. |
| K17 | Tor | Head up: przód i tył | Przód: plecy pod wiatr. Tył: klatka pod wiatr. Pięty doprecyzowują ruch. |
| K18 | Tor | Head up: na boki | Łokieć od strony ruchu ciągnie w dół, wnętrze uda tej samej nogi idzie pod wiatr. |
| K19 | Tor | Head up: obroty | Najpierw stopa w bok, potem łokcie: ten od strony obrotu w dół. |
| K20 | Tor | Head up: góra i dół | Góra: wnętrza nóg pod wiatr, nadgarstki poniżej barków. Dół: ręce nad barki, nogi węziej. |
| K21 | Tor | Head up: carving in-face | Lot po okręgu, twarzą do środka tunelu. |
| K22 | Tor | Head up: carving out-face | Lot po okręgu, twarzą do ściany. |
| K23 | Tor | Head up: carve switch | – |
| K24 | Pozycja | Head down daffy | Jedna noga z przodu, druga z tyłu, oba kolana około 90°. Tułów i ręce jak w head down. |
| K25 | Pozycja | Head down shelf (stall) | Opis do uzupełnienia: w tym, co przejrzałem, jest tylko nazwa. |
| K26 | Tor | Head down: przód i tył | Przód: prostujesz tylną nogę. Tył: prostujesz przednią. Głową sterujesz pochyleniem. |
| K27 | Tor | Head down: na boki | – |
| K28 | Tor | Head down: obroty | Podudzie przedniej nogi idzie pod wiatr. |
| K29 | Tor | Head down: góra i dół | Góra: nogi szerzej, ręce w bok, nie wyżej niż barki. Dół: nogi razem, ręce bliżej ciała. |
| K30 | Tor | Head down: carving in-face | Lot po okręgu, twarzą do środka tunelu. |
| K31 | Tor | Head down: carving out-face | Lot po okręgu, twarzą do ściany. Nogi złączone, ciało wydłużone, równy okrąg bez zatrzymań. |
| K32 | Tor | Head down: carve switch | – |

## Figury: nauka

| ID | Kod | Nazwa | Od → do |
| --- | --- | --- | --- |
| K33 | – | Wejście na brzuchu | drzwi → belly |
| K34 | – | Wyjście z brzucha | belly → drzwi |
| K35 | – | Wejście na plecach | drzwi → back |
| K36 | – | Wyjście z pleców | back → drzwi |
| K37 | – | Belly → back, barrel roll | belly → back |
| K38 | – | Back → belly, barrel roll | back → belly |
| K39 | – | Belly → back, salto w tył | belly → back |
| K40 | – | Back → belly, salto w przód | back → belly |
| K41 | – | Tranzycja przez stopy | belly ↔ back |
| K42 | – | Back → head up | back → head up |
| K43 | – | Head up → head down, przodem | head up → head down |
| K44 | – | Head up → head down, tyłem | head up → head down |
| K45 | – | Head down → head up, przodem | head down → head up |
| K46 | – | Head down → head up, tyłem | head down → head up |
| K47 | – | Head up, salto w przód | head up → head up |
| K48 | – | Head up, salto w tył | head up → head up |
| K49 | – | Front layout | kończysz tak, jak zaczynasz |
| K50 | – | Back layout | kończysz tak, jak zaczynasz |
| K51 | – | Barrel roll 360° | kończysz tak, jak zaczynasz |
| K52 | – | Bottom loop | kończysz w head down |
| K53 | – | Half eagle | head down → head up |
| K54 | – | Full eagle | kończysz tak, jak zaczynasz |
| K55 | – | Half reverse eagle | head up → head down |
| K56 | – | Full reverse eagle | kończysz tak, jak zaczynasz |
| K57 | – | Breaker head up | – |
| K58 | – | Breaker head down | – |

## Figury: Dynamic Speed, Solo

| ID | Kod | Nazwa | Od → do |
| --- | --- | --- | --- |
| K59 | ENT | Wejście | drzwi → Snake |
| K60 | T-HD-SV | Przejście HD Snake → Vertical | HD → HD |
| K61 | T-MM-1 | Przejście Mixer → Mixer po M-1, M-5, M-8 | Mixer → Mixer |
| K62 | T-M-EXIT | Przejście Mixer → wyjście | Mixer → HD |
| K63 | EXIT-HD | Wyjście HD | HD → drzwi |
| K64 | T-HU-SV | Przejście HU Snake → Vertical | HU → HD |
| K65 | T-MM-2 | Przejście Mixer → Mixer po M-2, M-6, M-9 | Mixer → Mixer |
| K66 | T-MM-3 | Przejście Mixer → Mixer po M-3, M-7 | Mixer → Mixer |
| K67 | T-MM-4 | Przejście Mixer → Mixer po M-4 | Mixer → Mixer |
| K68 | S-1 | Head-down Inface Snake | HD → HD |
| K69 | S-5 | Head-down Mixed Snake | HD → HU → HD |
| K70 | S-3 | Head-up Inface Snake | HU → HU |
| K71 | S-8 | Head-up Inface 360 Snake | HU → HU |
| K72 | S-2 | Head-down Switching Snake | HD → HD |
| K73 | S-4 | Head-up Switching Snake | HU → HU |
| K74 | S-6 | Head-up Mixed Snake | HU → HD → HU |
| K75 | S-7 | Head-down Inface 360 Snake | HD → HD |
| K76 | V-1 | Back Layout | HD → HD |
| K77 | V-3 | Classic | HD → HD |
| K78 | V-5 | Head-up 360° | HD → HD |
| K79 | V-7 | Bottom Loop | HD → HD |
| K80 | V-2 | Butterfly | HD → HD |
| K81 | V-4 | Head-down 360° | HD → HD |
| K82 | V-6 | Crossing Classic | HD → HD |
| K83 | V-8 | Crossing Layout | HD → HD |
| K84 | M-1 | Head-down Inface Circles | HD |
| K85 | M-2 | Head-up Inface Circles | HD → HU |
| K86 | M-2/2 | Head-up Inface Circles, drugi lot | HU |
| K87 | M-6 | Head-up Shuffler | HD → HU |
| K88 | M-6/2 | Head-up Shuffler, drugi lot | HU |
| K89 | M-9 | Head-up Inface Shuffler | HD → HU |
| K90 | M-9/2 | Head-up Inface Shuffler, drugi lot | HU |
| K91 | M-3 | Mixed Circles | HD ↔ HU |
| K92 | M-4 | Reverse Mixed Circles | HD ↔ HU |
| K93 | M-4/2 | Reverse Mixed Circles, drugi lot | HD ↔ HU |
| K94 | M-5 | Head-down Shuffler | HD |
| K95 | M-7 | Mixed Shuffler | HD ↔ HU |
| K96 | M-8 | Head-down Inface Shuffler | HD |

## Figury: Dynamic Speed, 2-way

| ID | Kod | Nazwa | Od → do |
| --- | --- | --- | --- |
| K97 | ENT | Wejście | drzwi → Snake |
| K98 | T-HD-SV | Przejście HD Snake → Vertical | HD → HD |
| K99 | T-M-HD | Przejście Mixer → HD | Mixer → HD |
| K100 | EXIT-HD | Wyjście HD | HD → drzwi |
| K101 | T-HU-SV | Przejście HU Snake → Vertical | HU → HD |
| K102 | T-M-HU | Przejście Mixer → HU | Mixer → HU |
| K103 | EXIT-HU | Wyjście HU | HU → drzwi |
| K104 | S-1 | Head-down Inface Snake | HD → HD |
| K105 | S-5 | Head-down Mixed Snake | HD → HU → HD |
| K106 | S-3 | Head-up Inface Snake | HU → HU |
| K107 | S-2 | Head-down Switching Snake | HD → HD |
| K108 | S-4 | Head-up Switching Snake | HU → HU |
| K109 | S-6 | Head-up Mixed Snake | HU → HD → HU |
| K110 | V-1 | Back Layout | HD → HD |
| K111 | V-3 | Classic | HD → HD |
| K112 | V-5 | Head-up 360° | HD → HD |
| K113 | V-7 | Bottom Loop | HD → HD |
| K114 | V-2 | Butterfly | HD → HD |
| K115 | V-4 | Head-down 360° | HD → HD |
| K116 | V-6 | Crossing Classic | HD → HD |
| K117 | V-8 | Crossing Layout | HD → HD |
| K118 | M-1 | Head-down Inface Circles | HD |
| K119 | M-2 | Head-up Inface Circles | HD → HU |
| K120 | M-6 | Head-up Shuffler | HD → HU |
| K121 | M-9 | Head-up Inface Shuffler | HD → HU |
| K122 | M-3 | Mixed Circles | HD ↔ HU |
| K123 | M-4 | Reverse Mixed Circles | HD ↔ HU |
| K124 | M-5 | Head-down Shuffler | HD |
| K125 | M-7 | Mixed Shuffler | HD ↔ HU |
| K126 | M-8 | Head-down Inface Shuffler | HD |

## Figury: Dynamic Speed, 4-way

| ID | Kod | Nazwa | Od → do |
| --- | --- | --- | --- |
| K127 | ENT | Wejście | drzwi → Snake |
| K128 | T-HD-SV | Przejście HD Snake → Vertical | HD → HD |
| K129 | T-M-HD | Przejście Mixer → HD | Mixer → HD |
| K130 | EXIT-HD | Wyjście HD | HD → drzwi |
| K131 | T-HU-SV | Przejście HU Snake → Vertical | HU → HD |
| K132 | T-M-HU | Przejście Mixer → HU | Mixer → HU |
| K133 | EXIT-HU | Wyjście HU | HU → drzwi |
| K134 | S-1 | Head-down Inface Snake | HD → HD |
| K135 | S-5 | Head-down Mixed Snake | HD → HU → HD |
| K136 | S-3 | Head-up Inface Snake | HU → HU |
| K137 | S-2 | Head-down Switching Snake | HD → HD |
| K138 | S-4 | Head-up Switching Snake | HU → HU |
| K139 | S-6 | Head-up Mixed Snake | HU → HD → HU |
| K140 | V-1 | Back Layout | HD → HD |
| K141 | V-3 | Classic | HD → HD |
| K142 | V-5 | Head-up 360° | HD → HD |
| K143 | V-7 | Bottom Loop | HD → HD |
| K144 | V-2 | Butterfly | HD → HD |
| K145 | V-4 | Head-down 360° | HD → HD |
| K146 | V-6 | Crossing Classic | HD → HD |
| K147 | V-8 | Crossing Layout | HD → HD |
| K148 | M-1 | Head-down Inface Circles | HD |
| K149 | M-2 | Head-up Inface Circles | HD → HU |
| K150 | M-6 | Head-up Shuffler | HD → HU |
| K151 | M-9 | Head-up Inface Shuffler | HD → HU |
| K152 | M-3 | Mixed Circles | HD ↔ HU |
| K153 | M-4 | Reverse Mixed Circles | HD ↔ HU |
| K154 | M-5 | Head-down Shuffler | HD |
| K155 | M-7 | Mixed Shuffler | HD ↔ HU |
| K156 | M-8 | Head-down Inface Shuffler | HD |

## Figury: Formation Skydiving, 2-way

| ID | Kod | Nazwa | Od → do |
| --- | --- | --- | --- |
| K157 | FS2-A | Caterpillar | random: jedna formacja |
| K158 | FS2-B | Star | random: jedna formacja |
| K159 | FS2-C | Compressed | random: jedna formacja |
| K160 | FS2-D | Sidebody | random: jedna formacja |
| K161 | FS2-E | Line | random: jedna formacja |
| K162 | FS2-F | Open | random: jedna formacja |
| K163 | FS2-G | Bipole | random: jedna formacja |
| K164 | FS2-H | Spock | random: jedna formacja |
| K165 | FS2-J | Double Spock | random: jedna formacja |
| K166 | FS2-K | Cpt. Kirk | random: jedna formacja |
| K167 | FS2-L | Phalanx | random: jedna formacja |
| K168 | FS2-M | Stairlanx | random: jedna formacja |
| K169 | FS2-N | Stairpole | random: jedna formacja |
| K170 | FS2-O | Stairpillar | random: jedna formacja |
| K171 | FS2-1 | Double Spock → Compressed | blok: formacja, obrót, formacja |
| K172 | FS2-2 | Compressed → Compressed | blok: formacja, obrót, formacja |
| K173 | FS2-3 | Caterpillar → Caterpillar | blok: formacja, obrót, formacja |
| K174 | FS2-4 | Open → Open | blok: formacja, obrót, formacja |
| K175 | FS2-5 | Star → Star | blok: formacja, obrót, formacja |
| K176 | FS2-6 | Phalanx → Phalanx | blok: formacja, obrót, formacja |
| K177 | FS2-7 | Sidebody → Sidebody | blok: formacja, obrót, formacja |
| K178 | FS2-8 | Star → Caterpillar | blok: formacja, obrót, formacja |
| K179 | FS2-9 | Sidebody → Sidebody | blok: formacja, obrót, formacja |
| K180 | FS2-10 | Caterpillar → Star | blok: formacja, obrót, formacja |
| K181 | FS2-11 | Open → Phalanx | blok: formacja, obrót, formacja |
| K182 | FS2-12 | Phalanx → Bipole | blok: formacja, obrót, formacja |
| K183 | FS2-13 | Line → Line | blok: formacja, obrót, formacja |
| K184 | FS2-14 | Bipole → Phalanx | blok: formacja, obrót, formacja |
| K185 | FS2-15 | Caterpillar → Sidebody | blok: formacja, obrót, formacja |
| K186 | FS2-16 | Compressed → Compressed | blok: formacja, obrót, formacja |
| K187 | FS2-17 | Sidebody → Sidebody | blok: formacja, obrót, formacja |
| K188 | FS2-18 | Spock → Stairlanx | blok: formacja, obrót, formacja |
| K189 | FS2-19 | Stairpole → Stairpole | blok: formacja, obrót, formacja |
| K190 | FS2-20 | Double Spock → Stairpillar | blok: formacja, obrót, formacja |
| K191 | FS2-21 | Stairlanx → Cpt. Kirk | blok: formacja, obrót, formacja |
| K192 | FS2-22 | Line → Compressed | blok: formacja, obrót, formacja |

## Figury: Formation Skydiving, 4-way

| ID | Kod | Nazwa | Od → do |
| --- | --- | --- | --- |
| K193 | FS4-A | Unipod | random: jedna formacja |
| K194 | FS4-B | Stairstep Diamond | random: jedna formacja |
| K195 | FS4-C | Murphy Flake | random: jedna formacja |
| K196 | FS4-D | Yuan | random: jedna formacja |
| K197 | FS4-E | Meeker | random: jedna formacja |
| K198 | FS4-F | Open Accordion | random: jedna formacja |
| K199 | FS4-G | Cataccord | random: jedna formacja |
| K200 | FS4-H | Bow | random: jedna formacja |
| K201 | FS4-J | Donut | random: jedna formacja |
| K202 | FS4-K | Hook | random: jedna formacja |
| K203 | FS4-L | Adder | random: jedna formacja |
| K204 | FS4-M | Star | random: jedna formacja |
| K205 | FS4-N | Crank | random: jedna formacja |
| K206 | FS4-O | Satellite | random: jedna formacja |
| K207 | FS4-P | Sidebody | random: jedna formacja |
| K208 | FS4-Q | Phalanx | random: jedna formacja |
| K209 | FS4-1 | Molar → Molar | blok: formacja, obrót, formacja |
| K210 | FS4-2 | Sidebody Donut → Side Flake Donut | blok: formacja, obrót, formacja |
| K211 | FS4-3 | Side Flake Opal → Turf | blok: formacja, obrót, formacja |
| K212 | FS4-4 | Monopod → Monopod | blok: formacja, obrót, formacja |
| K213 | FS4-5 | Opal → Opal | blok: formacja, obrót, formacja |
| K214 | FS4-6 | Stardian → Stardian | blok: formacja, obrót, formacja |
| K215 | FS4-7 | Sidebuddies → Sidebuddies | blok: formacja, obrót, formacja |
| K216 | FS4-8 | Canadian Tee → Canadian Tee | blok: formacja, obrót, formacja |
| K217 | FS4-9 | Cat + Accordion → Cat + Accordion | blok: formacja, obrót, formacja |
| K218 | FS4-10 | Diamond → Bunyip | blok: formacja, obrót, formacja |
| K219 | FS4-11 | Photon → Photon | blok: formacja, obrót, formacja |
| K220 | FS4-12 | Bundy → Bundy | blok: formacja, obrót, formacja |
| K221 | FS4-13 | Mixed Accordions → Mixed Accordions | blok: formacja, obrót, formacja |
| K222 | FS4-14 | Bipole → Bipole | blok: formacja, obrót, formacja |
| K223 | FS4-15 | Caterpillar → Caterpillar | blok: formacja, obrót, formacja |
| K224 | FS4-16 | Compressed → Box | blok: formacja, obrót, formacja |
| K225 | FS4-17 | Danish Tee → Murphy | blok: formacja, obrót, formacja |
| K226 | FS4-18 | Zircon → Zircon | blok: formacja, obrót, formacja |
| K227 | FS4-19 | Ritz → Icepick | blok: formacja, obrót, formacja |
| K228 | FS4-20 | Zipper → Zipper | blok: formacja, obrót, formacja |
| K229 | FS4-21 | Zig Zag → Marquis | blok: formacja, obrót, formacja |
| K230 | FS4-22 | Tee → Chinese Tee | blok: formacja, obrót, formacja |

## Figury: Vertical Formation Skydiving, 2-way

| ID | Kod | Nazwa | Od → do |
| --- | --- | --- | --- |
| K231 | VFS2-BB-A | Belly Star | random: jedna formacja |
| K232 | VFS2-BB-B | Back Star | random: jedna formacja |
| K233 | VFS2-BB-C | Belly Closed Accordion | random: jedna formacja |
| K234 | VFS2-BB-D | Mixed Closed Accordion | random: jedna formacja |
| K235 | VFS2-BB-E | Back Open Accordion | random: jedna formacja |
| K236 | VFS2-BB-F | Mixed Open Accordion | random: jedna formacja |
| K237 | VFS2-BB-G | Back Side Body | random: jedna formacja |
| K238 | VFS2-BB-H | Mixed Side Body | random: jedna formacja |
| K239 | VFS2-BB-J | Back Cat | random: jedna formacja |
| K240 | VFS2-BB-K | Mixed Cat | random: jedna formacja |
| K241 | VFS2-BB-L | Back Stair Step | random: jedna formacja |
| K242 | VFS2-BB-1 | Back Grip 360 Grip | blok: formacja, obrót, formacja |
| K243 | VFS2-BB-2 | Back Grip Over/Under Grip | blok: formacja, obrót, formacja |
| K244 | VFS2-HU-A | Single Grip | random: jedna formacja |
| K245 | VFS2-HU-B | In-Facing Double Grip | random: jedna formacja |
| K246 | VFS2-HU-C | Out-Facing Double Grip | random: jedna formacja |
| K247 | VFS2-HU-D | Hand-to-Foot | random: jedna formacja |
| K248 | VFS2-HU-E | Hands-to-Feet | random: jedna formacja |
| K249 | VFS2-HU-F | Feet-to-Knees | random: jedna formacja |
| K250 | VFS2-HU-G | Totem | random: jedna formacja |
| K251 | VFS2-HU-H | Foot-to-Foot | random: jedna formacja |
| K252 | VFS2-HU-J | Double Spock | random: jedna formacja |
| K253 | VFS2-HU-1 | Grip 360 Grip | blok: formacja, obrót, formacja |
| K254 | VFS2-HU-2 | Grip Carve Grip | blok: formacja, obrót, formacja |
| K255 | VFS2-HU-3 | Grip Flip Grip | blok: formacja, obrót, formacja |
| K256 | VFS2-HU-4 | Grip Over/Under Grip | blok: formacja, obrót, formacja |
| K257 | VFS2-HD-A | Joker | random: jedna formacja |
| K258 | VFS2-HD-B | In-Facing Double Grip | random: jedna formacja |
| K259 | VFS2-HD-C | Mixed In-Facing Double Grip | random: jedna formacja |
| K260 | VFS2-HD-D | Out-Facing Double Grip | random: jedna formacja |
| K261 | VFS2-HD-E | Mind Warp | random: jedna formacja |
| K262 | VFS2-HD-F | Double Spock | random: jedna formacja |
| K263 | VFS2-HD-G | Sole-to-Sole | random: jedna formacja |
| K264 | VFS2-HD-H | Stair Step | random: jedna formacja |
| K265 | VFS2-HD-J | Vertical Closed Accordion | random: jedna formacja |
| K266 | VFS2-HD-K | Sixty-Nine | random: jedna formacja |
| K267 | VFS2-HD-1 | Sixty-Nine, zamiana HU i HD, Sixty-Nine | blok: formacja, obrót, formacja |
| K268 | VFS2-HD-2 | Grip 360 Grip | blok: formacja, obrót, formacja |
| K269 | VFS2-HD-3 | Grip Carve Grip | blok: formacja, obrót, formacja |
| K270 | VFS2-HD-4 | Grip Flip Grip | blok: formacja, obrót, formacja |
| K271 | VFS2-HD-5 | Grip Half-Eagle Grip | blok: formacja, obrót, formacja |
| K272 | VFS2-HD-6 | Grip Half-Cradle Grip | blok: formacja, obrót, formacja |

## Figury: Vertical Formation Skydiving, 4-way

| ID | Kod | Nazwa | Od → do |
| --- | --- | --- | --- |
| K273 | VFS4-A | Cross | random: jedna formacja |
| K274 | VFS4-B | Gulley | random: jedna formacja |
| K275 | VFS4-C | Shoeshine | random: jedna formacja |
| K276 | VFS4-D | Box | random: jedna formacja |
| K277 | VFS4-E | Wave | random: jedna formacja |
| K278 | VFS4-F | Double Joker | random: jedna formacja |
| K279 | VFS4-G | Mixed Star | random: jedna formacja |
| K280 | VFS4-H | T-Bird | random: jedna formacja |
| K281 | VFS4-J | Flock | random: jedna formacja |
| K282 | VFS4-K | Anchor | random: jedna formacja |
| K283 | VFS4-L | Rebel | random: jedna formacja |
| K284 | VFS4-M | Chemtrails | random: jedna formacja |
| K285 | VFS4-N | Double Rebel | random: jedna formacja |
| K286 | VFS4-O | Trident | random: jedna formacja |
| K287 | VFS4-P | Cortex | random: jedna formacja |
| K288 | VFS4-Q | Mixed Wave | random: jedna formacja |
| K289 | VFS4-1 | Arrowhead → Arrowhead | blok: formacja, obrót, formacja |
| K290 | VFS4-2 | Claw → Craw | blok: formacja, obrót, formacja |
| K291 | VFS4-3 | HD Accordion → HD Accordion | blok: formacja, obrót, formacja |
| K292 | VFS4-4 | Chain Gang → Chain Gang | blok: formacja, obrót, formacja |
| K293 | VFS4-5 | Mixed Accordion → Mixed Accordion | blok: formacja, obrót, formacja |
| K294 | VFS4-6 | Snowflake → End of Snowflake | blok: formacja, obrót, formacja |
| K295 | VFS4-7 | Flower → Flower | blok: formacja, obrót, formacja |
| K296 | VFS4-8 | Buddy → Buddy | blok: formacja, obrót, formacja |
| K297 | VFS4-9 | Shorty → Shorty | blok: formacja, obrót, formacja |
| K298 | VFS4-10 | Mixed Anthem → Mixed Anthem | blok: formacja, obrót, formacja |
| K299 | VFS4-11 | Fun Buddies → Fun Buddies | blok: formacja, obrót, formacja |
| K300 | VFS4-12 | Pinwheel → Pinned Wheel | blok: formacja, obrót, formacja |
| K301 | VFS4-13 | HD Star → HD Star | blok: formacja, obrót, formacja |
| K302 | VFS4-14 | Satellite → Satellite | blok: formacja, obrót, formacja |
| K303 | VFS4-15 | Bipole → Bipole | blok: formacja, obrót, formacja |
| K304 | VFS4-16 | Chimmy → Chimmy | blok: formacja, obrót, formacja |
| K305 | VFS4-17 | Zins → Zins | blok: formacja, obrót, formacja |
| K306 | VFS4-18 | Ding → Ding | blok: formacja, obrót, formacja |
| K307 | VFS4-19 | Angry Pelican → Angry Pelican | blok: formacja, obrót, formacja |
| K308 | VFS4-20 | Focus Buddies → Focus Buddies | blok: formacja, obrót, formacja |
| K309 | VFS4-21 | Top Spot → Top Spot | blok: formacja, obrót, formacja |
| K310 | VFS4-22 | Core Buddies → Core Buddies | blok: formacja, obrót, formacja |

## Sekwencje

| ID | Nazwa | Osób | Z czego |
| --- | --- | --- | --- |
| K311 | Od brzucha do head down | 1 | Belly → back, barrel roll, Back → head up, Head up → head down, przodem |
| K312 | Belly → back → belly | 1 | Belly → back, barrel roll, Back → belly, barrel roll |
| K313 | Belly → back → head up | 1 | Belly → back, barrel roll, Back → head up |
| K314 | Head up → head down → head up | 1 | Head up → head down, przodem, Head down → head up, przodem |
| K315 | Back layout i tranzycja | 1 | Back layout, Head down → head up, przodem |
| K316 | Front layout i tranzycja | 1 | Front layout, Head down → head up, przodem |
| K317 | Dynamic Solo: S-1, V-1, M-1 | 1 | ENT, S-1, T-HD-SV, V-1, M-1, T-MM-1, M-1, T-M-EXIT, EXIT-HD |
| K318 | Dynamic 2-way Intermediate: S-1, V-1, M-1 | 2 | ENT, S-1, T-HD-SV, V-1, M-1, T-M-HD, S-1, T-HD-SV, V-1, M-1, T-M-HD, S-1, T-HD-SV, V-1, M-1, T-M-HD, EXIT-HD |
| K319 | Dynamic 2-way Open: S-2, V-2, M-3 | 2 | ENT, S-2, T-HD-SV, V-2, M-3, T-M-HD, S-2, T-HD-SV, V-2, M-3, T-M-HD, S-2, T-HD-SV, V-2, M-3, T-M-HD, EXIT-HD |
| K320 | Dynamic 4-way: S-1, V-1, M-1 | 4 | ENT, S-1, T-HD-SV, V-1, M-1, T-M-HD, S-1, T-HD-SV, V-1, M-1, T-M-HD, S-1, T-HD-SV, V-1, M-1, T-M-HD, EXIT-HD |
| K321 | FS 2-way | 2 | FS2-B, FS2-4, FS2-A |
| K322 | FS 4-way | 4 | FS4-M, FS4-7, FS4-A, FS4-16 |
| K323 | VFS 2-way | 2 | VFS2-BB-A, VFS2-BB-1, VFS2-BB-B |
| K324 | VFS 4-way | 4 | VFS4-B, VFS4-3, VFS4-G |
