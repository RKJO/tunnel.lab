# Szkielet awatara i zakresy ruchu stawów

Stan: 2026-10-25. Decyzja o szkielecie (żeby nie wracać do niej przy każdym nowym awatarze) i wstępne
zestawienie zakresów suwaków z normami anatomicznymi. Powiązane: `docs/awatary.md` (sekcja 5 — kontrakt
kości), `src/poses/joints.js` (osie i kolejność obrotów), `src/poses/tunable.js` (zakresy suwaków).

## 1. Jaki szkielet jest dziś

**Szkielet Mixamo (`mixamorig:*`) — bez zmian od początku projektu.** Zmieniły się tylko modele:
X Bot (Adobe/Mixamo) zastąpiły postacie z Tripo, ale Tripo riguje je z `--spec mixamo`, więc kości są te
same. W silniku zależy od tego:

- `src/scene/retarget.js` — `JOINT_BONES` / `TIP_JOINT_BONES`: 20 stawów + 5 końcówek po nazwach Mixamo,
- `scripts/glb-rig-check.mjs` — bramka dla każdego nowego `.glb`,
- `src/scene/segments.js` — długości `SEG` strojone pod ten szkielet.

Ważne: **silnik nie steruje kośćmi Mixamo wprost.** Pozy żyją w naszym własnym, niezależnym od modelu
drzewie stawów (`joints.js`, +X w lewo, +Y w górę, +Z przód, kąty w stopniach), a `retarget.js`
przelicza je na kości modelu z kalibracją pozy zerowej. Mixamo to tylko „wtyczka” na końcu łańcucha.

## 2. Decyzja: zostajemy przy Mixamo jako formacie pliku, nasz rig jest kanoniczny

| Opcja | Za | Przeciw | Werdykt |
|---|---|---|---|
| **Mixamo (65 kości)** | Już działa; Tripo, Meshy, Mixamo, Accurig, Blender (Rigify → eksport) dają go wprost; ogromna baza animacji (idle, machanie) | Brak kości twist; 3 kręgi + szyja; nazwy z prefiksem | **Zostaje** jako format wejściowy |
| VRM / VRM Humanoid | Standard (Khronos-podobny), three-vrm, limity i wymagane kości opisane w specyfikacji | Ekosystem anime/VTuber; Tripo go nie wypluwa; przepisanie retargetu | Tylko jako **mapa nazw** (sekcja 3) |
| Unity/Unreal Humanoid | Standard gier, gotowe „muscle limits” | Nie nasz silnik | Tylko jako referencja limitów |
| SMPL / SMPL-X | Wyjście większości modeli rozpoznawania pozy z wideo (pkt S6 w `pomysly.md`) | Nie do renderu postaci w kombinezonie | **Adapter** dla funkcji wideo, nie szkielet awatara |

Wniosek: **kanoniczny jest nasz rig z `joints.js`** (kąty anatomiczne), a każde źródło — model 3D, plik
z innego narzędzia, wynik rozpoznawania pozy z filmu — dostaje własny adapter na ten rig. Dla modeli
adapterem jest `retarget.js` + Mixamo. Nowy awatar = dowolny model z rigiem Mixamo, który przechodzi
`glb-rig-check.mjs`; nic więcej w kodzie.

Co by to zmieniło: gdyby kiedyś potrzebne były kości twist albo więcej kręgów, dodaje się je jako dzieci
poza łańcuchem stawów (dozwolone, `awatary.md` sekcja 5) — szkielet bazowy zostaje.

## 3. Mapa nazw (do adapterów)

| Nasz staw | Mixamo | VRM Humanoid | SMPL (indeks) |
|---|---|---|---|
| pelvis | Hips | hips | pelvis (0) |
| spineA / B / C | Spine / Spine1 / Spine2 | spine / chest / upperChest | spine1 / spine2 / spine3 (3, 6, 9) |
| neck / head | Neck / Head | neck / head | neck (12) / head (15) |
| clavicle_L | LeftShoulder | leftShoulder | left_collar (13) |
| shoulder_L | LeftArm | leftUpperArm | left_shoulder (16) |
| elbow_L | LeftForeArm | leftLowerArm | left_elbow (18) |
| wrist_L | LeftHand | leftHand | left_wrist (20) |
| hip_L | LeftUpLeg | leftUpperLeg | left_hip (1) |
| knee_L | LeftLeg | leftLowerLeg | left_knee (4) |
| ankle_L | LeftFoot | leftFoot | left_ankle (7) |
| foot_L (końcówka) | LeftToeBase | leftToes | left_foot (10) |

Strona prawa analogicznie. Nazwy SMPL i indeksy do potwierdzenia przy budowie adaptera.

## 4. Zakresy suwaków a anatomia — wstępnie

`tunable.js` ma zakresy **celowo szersze niż anatomia** („lepiej pozwolić przesadzić”). Tabela pokazuje,
gdzie są szersze i o ile. Normy: wartości typu AAOS / Norkin & White dla zdrowego dorosłego, **z pamięci,
do potwierdzenia w researchu** (sekcja 5). Kierunki znaków w kolumnie „anatomia” przełożone na znaki
naszych suwaków — **do sprawdzenia na modelu**, szczególnie `shoulder.forward` i `wrist`.

| Suwak | Teraz | Anatomia (norma) | Uwaga |
|---|---|---|---|
| `spineLower/Mid/Upper.arch` | −40…70 **każdy** | odcinek piersiowo-lędźwiowy razem: wyprost ~25–35, zgięcie ~60–90 | **Największy rozjazd:** trzy kręgi po 70 = 210° łuku. Łuk w belly to kilkadziesiąt stopni łącznie |
| `spine*.sideBend` | ±40 każdy | razem ~30–35 na stronę | 3× za szeroko |
| `spine*.twist` | ±45 każdy | razem ~30–45 na stronę | 3× za szeroko |
| `head.pitch` (szyja+głowa) | −60…100 | zgięcie ~45–50, wyprost ~60–75 | „Patrz przed siebie” w belly wymaga dużego wyprostu — sprawdzić z instruktorem |
| `head.turn` | ±80 | 70–90 | OK |
| `head.tilt` | ±40 | ~45 | OK |
| `clavicle.lift` | −20…40 | uniesienie ~40, obniżenie ~10 | dół za szeroko |
| `clavicle.forward` | ±30 | protrakcja/retrakcja ~15–25 | lekko za szeroko |
| `shoulder.abduct` | 0…180 | 180 | OK |
| `shoulder.forward` | ±120 | w przód (przywodzenie horyzontalne) ~130, w tył ~45 | **w tył za szeroko** (−120 → ok. −45) |
| `shoulder.twist` | ±90 | zewn. ~90, wewn. ~70 | asymetria |
| `elbow.bend` | −20…150 | 0…145–150, przeprost 0–10 | −20 → −10 |
| `wrist.bend` | ±80 | zgięcie ~80, wyprost ~70 | OK |
| `wrist.deviate` | ±40 | promieniowe ~20, łokciowe ~30 | asymetria |
| `wrist.twist` | ±90 | pronacja/supinacja ~80 (przedramię) | OK |
| `pelvis.tuck` | ±40 | sama miednica ~±15–20 | łączy miednicę z lędźwiami — zostawić, ale opisać |
| `hip.extend` | −120…70 | zgięcie ~120 (z prostym kolanem ~90), wyprost ~30 | **+70 do tyłu to ponad 2× normy** — reszta musi iść z łuku lędźwi |
| `hip.spread` | −20…90 | odwodzenie ~45, przywodzenie ~30 | 90 to szpagat boczny |
| `hip.rotate` | ±60 | ~45 / 45 | lekko za szeroko |
| `knee.bend` | 0…150 | 0…135–150 | OK |
| `ankle.point` | −40…60 | zgięcie grzbietowe ~20, podeszwowe ~50 | grzbietowe 2× za szeroko |
| `ankle.roll` | ±30 | inwersja ~35, ewersja ~15–20 | asymetria |

### Propozycja, jak to wpiąć (bez psucia istniejących pozycji)

1. **Dwa poziomy limitów zamiast jednego.** Obecne `min/max` zostają jako twarde (nic nie odcinamy).
   Dochodzi `anat: [min, max]` — na suwaku pas poza normą robi się bursztynowy, a uchwyt w scenie
   lekko „opiera się” za granicą (miękki limit). Instruktor dalej może przesadzić, ale widzi, że przesadza.
2. **Limity sumaryczne dla kręgosłupa** — granica dla sumy trzech kręgów, nie dla każdego osobno.
3. **Weryfikator** (`verify-poses.mjs`): ostrzeżenie dla zapisanych Pozycji poza normą — od razu widać,
   które pozycje trzeba obejrzeć z instruktorem.
4. Później: dla barku i biodra **stożek ruchu (swing-twist)** zamiast niezależnych kątów Eulera — zakres
   barku zależy od tego, jak ramię jest uniesione, czego per-oś nie da się wyrazić.

## 5. Stan wdrożenia (2026-10-26)

Plan etapów i decyzje: artefakt „tunnel.lab — nowe sterowanie ciałem: plan etapów”
(https://claude.ai/artifact/M93ebdbGF14RrTAvzubveQ); makiety panelu: warianty A/B/C
(https://claude.ai/artifact/PwtF84wm49neDhzMu9NwBe) i rekomendacja (https://claude.ai/artifact/HTpP1tUbPtknxoFXajCG7j).

Zrobione na gałęzi `claude/miednica-pady` (prototyp do oceny przez właściciela na modelu):

- **Etap 1 — miednica w 3 osiach względem tułowia.** `pelvis.tuck/hike/spin` jako kąty lokalne
  (`local` w `joints.js`): nogi idą z miednicą, tułów zostaje. Domyślne zero; zapisane Pozycje dają
  identyczny rig (`src/scene/rig.test.mjs`, złoty zrzut 25 pozycji). Schemat przegenerowany.
- **Etap 3 — ruchy złożone i pola 2D.** `src/poses/synergies.js`: łuk (miednica 30 % + kręgi 45/15/10,
  wariant A), skręt (10/30/60), skłon w bok (35/35/30). Wartość suwaka to rzut kątów na synergię,
  ruch przyrostowy; w bazie dalej tylko kąty stawów. `src/ui/Pad2D.jsx`: pole 2D z pasmami normy
  (pasma wpięte dopiero w etapie 4). W partii „Tors”: pole łuk × skłon + suwak skrętu; w „Biodra i nogi”:
  pole podwinięcie × unoszenie biodra.

**Decyzja właściciela (2026-10-26):** cel to pełny panel z artefaktu rekomendowanego (pięć pól 2D naraz +
kolumna stawów jednej osi + rozwijane „Szczegóły”), zwijany/rozwijany, tylko desktop i tablet. Dzisiejsze pola nad
kolumnami suwaków to prototyp mechaniki, nie docelowy układ. Panel pozostaje do edycji UX/UI (skille: frontend-design,
przegląd designu) — następna sesja w Claude CLI na komputerze właściciela. Szczegóły: `docs/handoff.md`.

**2026-10-26 (CLI): pola 2D ODRZUCONE po próbie w studiu** („sterowanie polami jest trudne, suwaki były
lepsze”) — `Pad2D.jsx` usunięty, `PoseTuner` to panel z suwakami z 13.10 plus: kolumna „Cały tułów” (łuk / skręt /
skłon jako synergie) z przełącznikiem rozkładu łuku A/B/C, pasma normy pod suwakami (etap 4: META `tunable.js`,
5. element `{ norm, athl }`, i synergie tułowia; kręgi osobno bez pasm, bo norma jest dla całego odcinka),
edycja jako kolumna po prawej od sceny (pod sceną flyer miał 215 px przy 1440×900). Etapy 1, 3 (synergie)
i 4 zostają; etap 5 (panel pól) wycofany. Szczegóły: `docs/handoff.md`.

Do decyzji właściciela po tygodniu pracy: rozkład łuku (A/B/C — przełącznik w „Szczegółach”, potem stała
`ARCH_VARIANT`), znaki pasm symetrycznych (skręty, nadgarstki, stopy na boki) na modelu.

## 6. Do researchu przed zmianą w kodzie

- Normy ze źródłami (AAOS, Norkin & White, przeglądy w PubMed) — z rozrzutem, nie jedna liczba.
- Zakresy u osób wysportowanych i gimnastyków (flyerzy zwykle są ponad normą, zwłaszcza łuk i barki).
- Modele biomechaniczne z gotowymi limitami: OpenSim (Rajagopal 2016, gait2392), VRM, Unity Humanoid.
- Biomechanika body flight: kąty w belly / back / sit / head-down z literatury lub nagrań.
- Wynik: plik danych z limitami (`anat` per kąt + sumaryczne dla kręgosłupa), z cytowanym źródłem przy
  każdej liczbie.
