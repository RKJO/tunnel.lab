# Katalog do zasilenia bazy — Pozycje, Tory, Figury, Pule

Lista robocza na **osobną sesję treści** (etap C specu
`docs/superpowers/specs/2026-09-23-sekwencja-figury-design.md`). Mówi, CO trzeba
nagrać i poukładać; jak ma wyglądać — ustala instruktor w edytorze.
Kolejność nagrań i lista do odhaczania (paczki 0–3, 60 Figur): `docs/etap-c-lista.md`.

Legenda: ✅ jest w bazie · 🟨 szkic — do poprawki przez właściciela (plik w `src/poses/`,
kąty startowe, nie pomiar) · ⬜ do zrobienia · **HD** head-down · **HU** head-up ·
„wspólny tor + dt" = wszyscy flyerzy lecą tym samym Torem z opóźnieniem (follow the leader).

Kolumna „Tory" to **wstępne** rozpoznanie z opisów regulaminu — do potwierdzenia
z instruktorem przy nagrywaniu.

## 1. Dyscypliny (seed w migracji)

| slug | nazwa | źródło |
|---|---|---|
| `static` | Body Flight (Static) | IBA ścieżka Static |
| `dynamic` | Dynamic | FAI Dynamic, IBA ścieżka Dynamic |
| `fs` | FS | FAI FS, IBA ścieżka Formation |
| `vfs` | VFS | FAI VFS |

## 2. Pozycje (Pose) — po orientacji

| orientacja | Pozycja | status | skąd |
|---|---|---|---|
| belly | Neutral Belly | ✅ (2 rekordy — sprawdzić duplikat) | IBA L1 |
| belly | Belly Forward (`belly-forward`) | 🟨 szkic | IBA L1 Belly Forward & Backward |
| belly | Belly Backward (`belly-backward`) | 🟨 szkic | IBA L1 Belly Forward & Backward |
| belly | Belly Fly Up (`belly-up`) | 🟨 szkic | IBA L1 Belly Fly Up & Down |
| belly | Belly Fly Down (`belly-down`) | 🟨 szkic | IBA L1 Belly Fly Up & Down |
| back | Neutral Back | ✅ | IBA L2 |
| back | Back Forward (`back-forward`) | 🟨 szkic | IBA L2 Back Forward & Backward |
| back | Back Backward (`back-backward`) | 🟨 szkic | IBA L2 Back Forward & Backward |
| back | Back Fly Up (`back-up`) | 🟨 szkic | IBA L2 Back Fly Up & Down |
| back | Back Fly Down (`back-down`) | 🟨 szkic | IBA L2 Back Fly Up & Down |
| head-up | Neutral Sit | ✅ (dziś `sit`) | IBA L3 Static |
| head-up | Head Up Forward (`head-up-forward`) | 🟨 szkic | IBA L3 Head Up Forward & Backward |
| head-up | Head Up Backward (`head-up-backward`) | 🟨 szkic | IBA L3 Head Up Forward & Backward |
| head-up | Head Up Up (`head-up-up`) | 🟨 szkic | IBA L3 Head Up Up & Down |
| head-up | Head Up Down (`head-up-down`) | 🟨 szkic | IBA L3 Head Up Up & Down |
| head-up | Knee Fly (`head-up-knee-fly`) | 🟨 szkic | IBA L2 Knee Flying |
| head-up | Stand (`head-up-stand`) | 🟨 szkic | tunnel.lab — stanie na nogach, nie ma go w IBA L1 |
| head-down | Head Down Neutral | ✅ | IBA L4 Static |
| head-down | Head Down Forward (`head-down-forward`) | 🟨 szkic | IBA L4 Head Down Forward & Backward |
| head-down | Head Down Backward (`head-down-backward`) | 🟨 szkic | IBA L4 Head Down Forward & Backward |
| head-down | Head Down Up (`head-down-up`) | 🟨 szkic | IBA L4 Head Down Up & Down |
| head-down | Head Down Down (`head-down-down`) | 🟨 szkic | IBA L4 Head Down Up & Down |
| door | Door (poza strugą) | ✅ | wejście/wyjście |
| side | — | na razie nic | FAI A-3, tylko w przejściach |

Świadomie **bez Pozycji**: Turns i Side Slide (to ruch, czyli Tory z `tune`), a także
Half/Full Eagle i Half/Full Reverse Eagle. Eagle to już Tor: `verticalOrbit` w
`src/anim/patterns.js` (FAI Annex B, D-2), czyli pętla w pionie w TEJ SAMEJ pozycji
(head-down albo head-up). Half i Full to pół pętli albo cała, a Reverse znaczy, że
prowadzą stopy. Osobna sylwetka byłaby zgadywaniem.

Sylwetki przejść (nie osobne orientacje, tylko Pozycje na waypointach przejść):

| Pozycja | orientacja zapisu | status | gdzie potrzebna |
|---|---|---|---|
| Front Layout (`head-down-front-layout`) | head-down (wejście) | 🟨 szkic | V-1, V-8, przejścia HD↔HU, IBA Full Front Layout |
| Back Layout (`back-layout`) | back | 🟨 szkic | V-1 Back Layout, IBA Full Back Layout |

## 3. Figury Dynamic — pula zawodnicza (FAI 2026 Annex A, Solo Speed)

Każdy kod to rodzina: warianty **1** (Solo), **2** (D2W), **4** (D4W) = osobne rekordy
Figure z tym samym `code`. Wariant „1" tylko tam, gdzie kod jest w puli Solo.

### Snakes (grupa `snake`)

| kod | nazwa | wejście → wyjście | warianty | Tory |
|---|---|---|---|---|
| S-1 | Head-down Inface Snake | HD → HD | 1 · 2 · 4 | 1 wspólny tor + dt |
| S-2 | Head-down Switching Snake | HD → HD | 1 · 2 · 4 | 1 wspólny tor + dt |
| S-3 | Head-up Inface Snake | HU → HU | 1 · 2 · 4 | 1 wspólny tor + dt |
| S-4 | Head-up Switching Snake | HU → HU | 1 · 2 · 4 | 1 wspólny tor + dt |
| S-5 | Head-down Mixed Snake | HD → (HU) → HD | 1 · 2 · 4 | 1 wspólny tor + dt |
| S-6 | Head-up Mixed Snake | HU → (HD) → HU | 1 · 2 · 4 | 1 wspólny tor + dt |
| S-7 | Head-down Inface 360 Snake | HD → HD | 1 | 1 |
| S-8 | Head-up Inface 360 Snake | HU → HU | 1 | 1 |

Snake to najtańsza rodzina: **jeden Tor obsługuje trzy Figury** (1/2/4).

**Zasada nagrywania Dynamic:** Tory nagrywamy przy przesunięciu flyera 0 (we
współrzędnych komory). „Wspólny tor + dt" działa tylko przy przesunięciu 0 — w edytorze
Figury akcja „Za liderem" ustawia to jednym klikiem (opóźnienia 0, Δ, 2Δ, 3Δ).

### Verticals (grupa `vertical`) — każdy zaczyna i kończy HD

Każdy Vertical = **2 orbity (4× Sideline) w JEDNYM Torze** — `verticalOrbit` daje
jedną orbitę, a w Sekwencji pętla gra się raz, więc jednej orbity nie zapętlać.
Piruet nagrywać co najwyżej co 90° na przęsło (180° = 3 waypointy, 360° = 5):
przy dokładnie 180° między sąsiednimi waypointami kierunek obrotu jest umowny
i w lustrze się nie odwróci.

| kod | nazwa | warianty | Tory |
|---|---|---|---|
| V-1 | Back Layout | 1 · 2 · 4 | para: 1–2 tory, w D4W druga para + dt |
| V-2 | Butterfly | 1 · 2 · 4 | 2 tory (krzyżują się), P#1 przed P#2 |
| V-3 | Classic | 1 · 2 · 4 | para jak V-1 |
| V-4 | Head-down 360° | 1 · 2 · 4 | para jak V-1 |
| V-5 | Head-up 360° | 1 · 2 · 4 | para jak V-1 |
| V-6 | Crossing Classic | 1 · 2 · 4 | 2 tory (krzyżują się) |
| V-7 | Bottom Loop | 1 · 2 · 4 | para |
| V-8 | Crossing Layout | 1? · 2 · 4 | 2 tory (krzyżują się) |

⚠ V-8 w Solo: regulamin Solo Speed (wyd. 2023/24) wymienia V-1…V-7, generator
dynamicflying.com ma V-8 w puli Solo. Sprawdzić w najnowszym regulaminie Solo.

### Mixers (grupa `mixer`) — zaczynają po Verticalu (HD)

| kod | nazwa | orientacja | warianty | Tory |
|---|---|---|---|---|
| M-1 | Head-down Inface Circles | HD | 1 · 2 · 4 | 2 tory w przeciwne strony (D4W: pary + dt) |
| M-2 | Head-up Inface Circles | HU (½ back loop na start) | 1 · 2 · 4 | j.w. |
| M-3 | Mixed Circles | HD ↔ HU | 1 · 2 · 4 | j.w. |
| M-4 | Reverse Mixed Circles | HD ↔ HU | 1 · 2 · 4 | j.w. |
| M-5 | Head-down Shuffler | HD, inface/outface | 1 · 2 · 4 | j.w. |
| M-6 | Head-up Shuffler | HU (½ back loop na start) | 1 · 2 · 4 | j.w. |
| M-7 | Mixed Shuffler | HD ↔ HU | 1 · 2 · 4 | j.w. |
| M-8 | Head-down Inface Shuffler | HD | 1 · 2 · 4 | j.w. |
| M-9 | Head-up Inface Shuffler | HU (½ back loop na start) | 1 · 2 · 4 | j.w. |

Wyjście z Mixera zależy od następnego kroku — decyduje przejście (niżej).

### Przejścia, wejście, wyjście (grupy `transition` / `entry` / `exit`)

Z FAI Dynamic 2026 Annex A. Każde w wariancie 2 i 4 (Solo ma własne opisy — ⬜ sprawdzić).

| kod | slug roboczy | grupa | co robi | pasuje po → przed |
|---|---|---|---|---|
| `ENT` | `entrance` | entry | P#1 przed P#2(…P#4) przez płaszczyznę Sideline, przeciwnie do wskazówek zegara w pierwszy Snake | start → Snake |
| `T-HD-SV` | `t-hd-snake-vertical` | transition | cały czas HD, przez Centreline i Start Sideline | S-1/2/5/7 → Vertical |
| `T-HU-SV` | `t-hu-snake-vertical` | transition | HU przez Centreline; na Sideline do HD nogami przez back-down | S-3/4/6/8 → Vertical |
| `T-M-HD` | `t-mixer-hd` | transition | bottom loop przez Sideline do HD, inface carve przez Sideline i Centreline; nagrywać zgodnie z ruchem wskazówek (widok z góry) | Mixer → HD Snake / HD exit |
| `T-M-HU` | `t-mixer-hu` | transition | głową przez belly-down do HU, tyłem przez Sideline i Centreline; nagrywać zgodnie z ruchem wskazówek | Mixer → HU Snake / HU exit |
| `EXIT-HD` | `exit-hd` | exit | HD inface carve w prawo przez Start Sideline, wyjście dalszą stroną (zgodnie z ruchem wskazówek, odwrotnie niż wejście) | HD → koniec |
| `EXIT-HU` | `exit-hu` | exit | HU inface carve w lewo przez Start Sideline, wyjście (zgodnie z ruchem wskazówek) | HU → koniec |

**Kod jest kluczem generatora rund** (etap B, spec `2026-10-02-etap-b-pula-generator-design.md`):
Figurę do rundy dobiera para (kod, liczba flyerów), więc przy nagrywaniu wpisz kod z tej tabeli
albo z §3 (formularz Figury go podpowiada i ustawia grupę). Wielkość liter, spacje i myślniki nie
mają znaczenia (`s1` = `S-1`).

Vertical → Mixer: regulamin nie nazywa osobnego przejścia (Vertical kończy HD,
Mixer z niego rusza) — styk bez przejścia.

Przejścia zmieniające szyk (lot za liderem ↔ para: T Snake→V, T Mixer→Snake) mają
**osobny Tor dla każdego flyera** — P#2 (P#3, P#4) dogania albo zostaje w tyle,
a jego `dt` na wejściu = opóźnienie z poprzedniej Figury. Inaczej player pokaże
„nie zdąży" w każdym kolejnym kroku.

### Solo Speed — inna budowa

- Przebieg: Snake, Vertical, Mixer ×2 (wyd. 2023/24).
- M-2, M-4, M-6, M-9 mają po **dwa rekordy** (Mixer 1 i Mixer 2 — w Mixerze 2 bez
  otwarcia: ½ back loop albo „flies forwards"); M-1, M-3, M-5, M-7, M-8 — jeden
  rekord grany dwa razy.
- Przejścia Solo między Mixerami: 4 typy (tabela REMINDER w regulaminie Solo);
  do wyjścia 1 typ (bottom loop do HD po M-1/4/5/8, po reszcie brak).
- Wejście Solo w dowolnej orientacji; wyjście nad Ringiem, ½ outface Eagle pod Ringiem,
  dalszą stroną.

### Liczba rekordów (rząd wielkości)

| co | ile |
|---|---|
| Figury pula Open D2W + D4W | 23 kody × 2 = 46 |
| Figury Solo | 28–29 (Mixery 2) |
| Przejścia / wejścia / wyjścia | 7 × 2 + Solo ok. 7 ≈ 21 |
| Tory (dzięki wspólnym + dt; przejścia zmieniające szyk — osobny Tor na flyera) | ~60–80 |
| Pozycje | 6 bazowych + 2 sylwetki |

Za dużo na jedną sesję — kolejność: **najpierw pula Intermediate D2W** (11 Figur
+ przejścia), bo z niej od razu da się wylosować pełną rundę.

## 4. Pule (etap B) — z generatora dynamicflying.com

| pula | flyerzy | Snakes | Verticals | Mixers |
|---|---|---|---|---|
| D2W & D4W | 2, 4 | S-1…S-6 | V-1…V-8 | M-1…M-9 |
| D2W & D4W Intermediate | 2, 4 | S-1, S-3, S-5 | V-1, V-3, V-5, V-7 | M-1, M-2, M-6, M-9 |
| Solo Speed | 1 | S-1…S-8 | V-1…V-8 (⚠ V-8) | M-1…M-9 |
| Solo Speed Intermediate | 1 | S-1, S-3, S-5, S-8 | V-1, V-3, V-5, V-7 | M-1, M-2, M-6, M-9 |

Runda = po jednej Figurze z grupy, kolejność Snake → Vertical → Mixer.
Speed Routine D2W/D4W: runda ×3 z przejściami, wejście i wyjście; **runda 2
w lustrze w całości** — Snake, przejście, Vertical, Mixer i przejście do Snake'a 3
(kroki z `mirror`, nie osobne Figury). Solo Speed:
Snake, Vertical, Mixer ×2 (wyd. 2023/24).

Pule D2W & D4W (Open i Intermediate) są w bazie (`Pool`, admin → Pule); generator rund jest w
zakładce Sekwencje. Solo — poza etapem B (decyzja właściciela: Mixer 1/2).

## 5. Figury treningowe IBA (grupa `skill`, 1 flyer)

Nie są w pulach zawodniczych; to biblioteka do nauki. Większość to Pozycja
bazowa + Tor (ruch) — `tune` na waypointach, nie nowe Pozycje.

| orientacja | Figury (Tory) | przejścia do innych orientacji | dyscyplina |
|---|---|---|---|
| belly | Turns · Fwd & Bwd · Up/Down · Side Slides · Belly Carving | Barrel Roll, Back Flip → back; Front Flip (L3); Belly Flare | static / dynamic |
| back | Turns · Fwd & Bwd · Up/Down · Side Slides · Back Carving | Barrel Roll, Front Flip → belly; Back to Sit → HU; Back Flare | static / dynamic |
| head-up | Turns · Fwd/Bwd · Up/Down · Side Sliding · In/Out-Face Carve · Carve Switches | Sit to Head Front/Back Flip → HD; Half/Full Reverse Eagle; Breakers HU | static / dynamic |
| head-down | Up/Down · Turns · Fwd/Bwd · In/Out-Face Carve · Carve Switches | Head to Sit Front/Back Flip → HU; Half/Full Eagle; Bottom Loop; Half Breakers; Breakers HD | static / dynamic |
| door | Walking | Belly/Back Enter & Exit | static |

⚠ Konwencja: `carve({ direction: 'ccw' })` leci dziś ZGODNIE z ruchem wskazówek zegara
(widok z góry) — w repo są dwie przeciwne konwencje kąta. Przy nagrywaniu sprawdzać
kierunek w scenie, nie po nazwie parametru (do poprawki przy okazji etapu C).

Część ruchów ma już generator w `src/anim/patterns.js` (`carve`, `verticalOrbit`,
`line`, `turn`) — od nich zaczynać nagrywanie.

## 6. FS / VFS — później

Pule FAI (FS 4-way: randomy A… i bloki 1…; VFS 4-way analogicznie) są w
załącznikach regulaminu jako **grafiki** — listy nie da się wyciągnąć z tekstu.
Do spisania z instruktorem. Model już je mieści: random = Figura `group: "random"`
(jedna formacja), blok = Figura `group: "block"` (formacja → inter → formacja).
Brakuje tylko chwytów między flyerami — osobny temat.

## Źródła

- FAI Dynamic 2026: https://www.dfv.aero/downloads/XwWxSR-2026_ISC_CR_Dynamic.pdf
- FAI FS/VFS 2026: https://www.fai.org/sites/default/files/document/file/2026_ISC_CR%20FS.pdf
- FAI Solo Speed: https://www.fai.org/sites/default/files/isc/documents/2024/2024_isc_cr_dynamic_solo-speed.pdf
- IBA progression: https://www.indoorskydiving.world/iba-flight-skills-progression/
- Generator: https://www.dynamicflying.com/generator/ (pule w `js/generator-*.js`)
