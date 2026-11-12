# Materiały wideo do pozycji i figur — YouTube i Instagram

Stan: 2026-10-31. Lista filmów, na których widać pozycje IBA i figury zawodnicze z naszego katalogu
(`docs/katalog-figur.md`), zebrana pod potok „Pozycja z filmu” (`docs/research-pozycje-z-wideo.md`, sekcja 11).
Każdy wiersz = etykieta (nazwa z katalogu) + film; opis techniki jest zwykle w tytule, w planszach w filmie albo w
opisie pod filmem. **Kamera**: „komora” = ujęcie z wnętrza komory lub z kamery sędziowskiej (najlepsze do potoku),
„szyba” = szeroki kadr zza szyby, „niebo + tunel” = montaż ze skoków i tunelu. Wartości z miniatur
(arkusz 24 miniatur, 31.10): seria umiejętności IBA to zbliżenia z wnętrza komory iFLY (czerwony kombinezon),
nagrania ligi iFLY i figur Dynamic na kanale IBA to kamera sędziowska z flyerem małym w kadrze. Czas trwania i liczba wyświetleń z YouTube (tys.).

Skąd lista: `yt-dlp` (wyszukiwanie 43 zapytań + pełne listy kanałów), Instagram przez Chrome (sesja
właściciela). Pobieranie do pracy: `yt-dlp -f 'bestvideo[ext=mp4][height<=1080]' https://youtu.be/<id>`
(wideo bez dźwięku wystarcza do pozy; venv w scratchpadzie sesji ma yt-dlp).

Prawa: filmy należą do kanałów; używamy ich wyłącznie lokalnie jako materiału do pomiaru i strojenia, nic z nich nie
trafia na stronę ani do bazy jako treść.

## 1. Kanały, które mają po filmie na umiejętność

| kanał | co | ile filmów | link |
|---|---|---|---|
| **TheIBAchannel** (IBA, „Indoor Skydiving Tips”) | **oficjalna biblioteka umiejętności IBA**: 1 umiejętność = 1 film ok. 1 min, 1 flyer, nazwy = nazwy z naszego katalogu; plus figury Dynamic i dive-pool FS/VFS; plus setki nagrań rund zawodów ligowych iFLY (Freestyle, 2-way FS) z kamery sędziowskiej | 320 | <https://www.youtube.com/@TheIBAchannel/videos> |
| **AXIS Flight School** — „Foundations of Flight” | 1 umiejętność = 1 film ok. 1–1,5 min, tunel + niebo, bardzo oglądane (do 93 tys.) | ~40 z 263 | <https://www.youtube.com/channel/UCD9rcDqlSp_6x3HcyRD0yTA/videos> |
| **RealFly** (Sion, CH) | krótkie (40–60 s) „how to” z planszami z regułami, kamery w komorze | 7 z 32 | <https://www.youtube.com/@RealflySion/videos> |
| **Downunder Dynamics** (Mason Corby) | dłuższe lekcje Dynamic (carving, snake, layouty), 5–12 min, komentarz trenera | ~15 z 384 | <https://www.youtube.com/channel/UCk8r1qj379tYM9mQl5UpQVw/videos> |
| **Australian Parachute Federation** — „Freefly Fundamentals” | sit, back, head-down, przejścia; 2–6 min; tunel + niebo | 5 | wiersze niżej |
| **Windoor** (Empuriabrava) | **pełne streamy WINDGAMES** (2WD, 4WD, FS, VFS, Solo Speed) — kamera sędziowska, 25–120 min na rundę | ~180 z 327 | <https://www.youtube.com/channel/UCeTk4I9LGdGSwns1MemuL3g/videos> |
| IndoorSkydiving.World, WISC 2019, Skyleague, Inflight Dubai | finały i rundy zawodów (D2W, D4W, FS 4-way, speed test) | kilkanaście | wiersze w sekcji 4 |

## 2. Pozycje (Pose) — mapowanie na katalog

Nazwy w nawiasie = slug w `katalog-figur.md`. IBA = TheIBAchannel, AXIS = Foundations of Flight, RF = RealFly,
APF = Australian Parachute Federation, DD = Downunder Dynamics.

### belly

| pozycja / umiejętność | film | kanał | czas | wyśw. | kamera |
|---|---|---|---|---|---|
| Neutral Belly | <https://youtu.be/YG6JhRacjfU> Belly Flying Neutral Position | IBA | 1:06 | 134 | komora (zbliżenie, iFLY) |
| Neutral Belly (zaawansowana) | <https://youtu.be/aq1oUZVgeYA> Perfecting the Advanced Belly Neutral Position | AXIS | 1:26 | 93 | niebo + tunel |
| Belly Forward / Backward (`belly-forward`, `belly-backward`) | <https://youtu.be/HVMWTRWnDC0> Belly Flying Forward & Backward | IBA | 1:13 | 80 | komora (zbliżenie, iFLY) |
| Belly Fly Up / Down (`belly-up`, `belly-down`) | <https://youtu.be/CaRpPHKutII> Belly Flying Up & Down | IBA | 1:14 | 65 | komora (zbliżenie, iFLY) |
| Belly Turns (skill) | <https://youtu.be/LN_kPKMtHgw> Belly Flying Left/Right Turns | IBA | 1:09 | 74 | komora (zbliżenie, iFLY) |
| Belly Turns nogami (skill) | <https://youtu.be/GhAjhFoeQzw> Advanced Belly Turns (Leg Turns) | AXIS | 1:02 | 72 | niebo + tunel |
| Belly Side Slides (skill) | <https://youtu.be/m0vXVlzREOU> Belly Fly Side Sliding | IBA | 1:11 | 69 | komora (zbliżenie, iFLY) |
| Belly Backslide (skill) | <https://youtu.be/iH-Y8pv0zgA> Belly Backslide | AXIS | 1:33 | 13 | niebo + tunel |
| Door → belly (`door`, Belly Enter) | <https://youtu.be/7I0w14QxC8M> Belly Flying Entrance | IBA | 0:49 | 49 | komora (zbliżenie, iFLY) |
| Belly Exit (`door`) | <https://youtu.be/OP3Tx0W6GaA> Belly Flying Exit | IBA | 0:52 | 38 | komora (zbliżenie, iFLY) |
| Belly super-positioning | <https://youtu.be/xZrVEngZ3WY> Belly Fly Super Positioning | IBA | 1:00 | 43 | komora (zbliżenie, iFLY) |
| Back & Belly Flares | <https://youtu.be/LMPmvaH5Ib0> Back & Belly Flares | IBA | 1:01 | 15 | komora (zbliżenie, iFLY) |
| Belly — podstawy (lekcja) | <https://youtu.be/64UnVu70uSc> Basics of Belly flying | DD | 11:34 | 22 | szyba, szeroki kadr |
| Belly outface carve | <https://youtu.be/cvs_4j-vVDI> How to outface belly carve | DD | 8:08 | 2 | szyba, szeroki kadr |
| 2-way / 3-way belly | <https://youtu.be/ljoQfn3e-DY> 2-Way Belly Flying · <https://youtu.be/LONC2e09TTQ> 3-way Belly Flying | IBA | 1:05 · 2:13 | 35 · 4 | komora (zbliżenie, iFLY) |

### back

| pozycja / umiejętność | film | kanał | czas | wyśw. | kamera |
|---|---|---|---|---|---|
| Neutral Back | <https://youtu.be/7R0FsROU2bU> Back Fly Neutral Body Position | IBA | 1:04 | 77 | komora (zbliżenie, iFLY) |
| Neutral Back (zaawansowana) | <https://youtu.be/uNgvf6GJgxw> Mastering the Back-fly Neutral Position | AXIS | 1:37 | 86 | niebo + tunel |
| Back Forward / Backward (`back-forward`, `back-backward`) | <https://youtu.be/ptYqyClDjUE> Back Fly Forward & Backward | IBA | 1:00 | 38 | komora (zbliżenie, iFLY) |
| Back Fly Up / Down (`back-up`, `back-down`) | <https://youtu.be/VcUDWwqzx-Q> Back Fly Up & Down | IBA | 1:11 | 35 | komora (zbliżenie, iFLY) |
| Back Fly Up / Down (opis: 3 reguły) | <https://youtu.be/W_gkJxJ_eFM> How to back fly (up and down) | RF | 0:48 | 0 | **komora** (sprawdzone 31.10) |
| Back Turns (skill) | <https://youtu.be/vppANoWdAgY> Back Fly Left/Right Turns · <https://youtu.be/CkjFA7ZY7f4> Back-fly Turns | IBA · AXIS | 1:09 · 0:47 | 51 · 11 | komora (zbliżenie, iFLY) · niebo + tunel |
| Back Side Slides (skill) | <https://youtu.be/ALbUJOBI8WE> Back Fly Side Sliding | IBA | 0:53 | 32 | komora (zbliżenie, iFLY) |
| Back Enter & Exit (`door`) | <https://youtu.be/wDssu29hoHs> Back Fly Enter & Exit | IBA | 1:32 | 33 | komora (zbliżenie, iFLY) |
| Back fly — lekcja | <https://youtu.be/akljsGY5cyk> Freefly Fundamentals - How to Back Fly | APF | 4:41 | 44 | niebo |
| Back flying — techniki | <https://youtu.be/4woWiSGKrQE> Back flying techniques | DD | 19:35 | 17 | szyba, szeroki kadr |
| Back carve | <https://youtu.be/0YiZyw0YAQo> How to Back carve | DD | 10:15 | 5 | szyba, szeroki kadr |
| Back Flying Verticals / 2-way | <https://youtu.be/5CCTKXt6eag> · <https://youtu.be/4o677QC9f7Y> | IBA | 2:26 · 2:00 | 11 · 4 | komora (zbliżenie, iFLY) |

### przejścia belly ↔ back (figury `skill`: Barrel Roll, Back/Front Flip)

| figura | film | kanał | czas | wyśw. |
|---|---|---|---|---|
| Belly → Back Transition | <https://youtu.be/JezRB0n3zxM> | IBA | 1:13 | 62 |
| Back → Belly Transition | <https://youtu.be/Mv7OLpMB_Xw> · <https://youtu.be/M_fFePthAao> (RF) | IBA · RF | 1:08 · 0:38 | 44 · 0 |
| Belly → Back Barrel Roll | <https://youtu.be/qXftXn6KMq8> | IBA | 1:04 | 39 |
| Back → Belly Barrel Roll | <https://youtu.be/g5sxJjlkbn4> | IBA | 1:05 | 38 |
| Full Barrel Roll | <https://youtu.be/RzErf8BcMaU> | IBA | 0:47 | 37 |
| Belly → Back Layout transition | <https://youtu.be/CPed9IEOYM8> | RF | 0:44 | 0 |

### head-up (sit)

| pozycja / umiejętność | film | kanał | czas | wyśw. | kamera |
|---|---|---|---|---|---|
| Neutral Sit | <https://youtu.be/ma1_qTxn2QA> Neutral Sit Position · <https://youtu.be/yGsufy3UIZk> Head Up (Sit-fly) Neutral Position | IBA · AXIS | 1:23 · 1:05 | 61 · 31 | komora (zbliżenie, iFLY) · niebo + tunel |
| Head Up Forward / Backward (`head-up-forward`, `-backward`) | <https://youtu.be/PHxwDgXrCSg> Sit Forward & Backward | IBA | 1:28 | 31 | komora (zbliżenie, iFLY) |
| Head Up Up / Down (`head-up-up`, `-down`) | <https://youtu.be/6Ps6UULKqoc> Sit Fly Up & Down | IBA | 0:58 | 22 | komora (zbliżenie, iFLY) |
| Sit Turns (skill) | <https://youtu.be/e4M9mC0Tp60> Sit Fly Turns | IBA | 0:53 | 24 | komora (zbliżenie, iFLY) |
| Sit Side Slides (skill) | <https://youtu.be/--EVE78obVo> Sit Side Slides | IBA | 0:49 | 18 | komora (zbliżenie, iFLY) |
| Knee Fly (`head-up-knee-fly`) | <https://youtu.be/CUMukbb4jp8> Knee Flying | IBA | 0:53 | 39 | komora (zbliżenie, iFLY) |
| Head-up — warianty (w tym stand) | <https://youtu.be/vZns39hfJRs> Head-Up Variations | AXIS | 1:47 | 47 | niebo + tunel |
| Back → Sit Transition | <https://youtu.be/U0AOMPKObKQ> · <https://youtu.be/jzdphDnPFTE> Backfly to Sitfly | IBA · AXIS | 0:53 · 1:21 | 27 · 56 | komora (zbliżenie, iFLY) · niebo + tunel |
| Sit fly — lekcja | <https://youtu.be/pm6jos-K_mQ> How to Sit Fly · <https://youtu.be/OfqN-qkjcwo> Transition to Sit Fly | APF | 4:28 · 2:05 | 78 · 40 | niebo |
| Sit stability drills | <https://youtu.be/E-ABczU47mI> | AXIS | 1:04 | 8 | niebo + tunel |
| Head Up Front Flip / Sit to Sit Backflip | <https://youtu.be/sx4vvYp7-jg> · <https://youtu.be/bVHM7cAwDiQ> (IBA) · <https://youtu.be/o_t49xNp01I> · <https://youtu.be/iaZAZWeOAlQ> (AXIS) | IBA · AXIS | ~1:00 | 17–20 | komora (zbliżenie, iFLY) · niebo + tunel |
| Head Up In/Out-face Carve, low speed | <https://youtu.be/Q3Iub8VcVZc> In-face · <https://youtu.be/5sI6vrEQ0bU> Outface | IBA | 1:06 · 1:14 | 16 · 21 | komora (zbliżenie, iFLY) |
| Head Up In/Out-face Carve, high speed | <https://youtu.be/k81UsnprVC8> In Face · <https://youtu.be/SS3P9u2Zf2k> Outface · <https://youtu.be/1rlNisKXvpM> Switches | IBA | ~1:10 | 11–15 | komora (zbliżenie, iFLY) |
| Head Up Breaker | <https://youtu.be/PCDGFbe8lbs> | IBA | 1:35 | 17 | komora (zbliżenie, iFLY) |
| Head up carve — lekcje | <https://youtu.be/kXEJo-iRzcU> HU carve low speed · <https://youtu.be/MG6gnJjeans> Outface carving HU | DD | 5:30 · 7:22 | 2 · 2 | szyba, szeroki kadr |

### head-down

| pozycja / umiejętność | film | kanał | czas | wyśw. | kamera |
|---|---|---|---|---|---|
| Head Down Neutral | <https://youtu.be/FgK1un9MbLU> Head Down · <https://youtu.be/6M-3f7C2x0o> Head Down Basics | IBA · AXIS | 1:45 · 1:25 | 45 · 73 | komora (zbliżenie, iFLY) · niebo + tunel |
| Head Down Forward / Backward (`head-down-forward`, `-backward`) | <https://youtu.be/NwBzRqWvvM4> Head Down Forward & Backward | IBA | 1:13 | 16 | komora (zbliżenie, iFLY) |
| Head Down Up / Down (`head-down-up`, `-down`) | <https://youtu.be/w1P0FWMxTgE> Head Down Up & Down | IBA | 1:21 | 19 | komora (zbliżenie, iFLY) |
| HD Turns (skill) | <https://youtu.be/fw1QOchA6qI> · <https://youtu.be/s85LQqG6R64> (AXIS) | IBA · AXIS | 1:10 · 1:09 | 14 · 12 | komora (zbliżenie, iFLY) · niebo + tunel |
| HD In/Out-face Carve, low speed | <https://youtu.be/5ggCq9jY5og> In-face · <https://youtu.be/INqeEdWkn8g> Outface | IBA | 1:27 · 1:16 | 22 · 19 | komora (zbliżenie, iFLY) |
| HD In/Out-face Carve, high speed | <https://youtu.be/YtCqkLKeBl0> In-face · <https://youtu.be/vciNYztAKG4> Outface · <https://youtu.be/TbgvUEluCj0> Switches | IBA | ~1:10 | 11–18 | komora (zbliżenie, iFLY) |
| HD carving (AXIS) | <https://youtu.be/A9OppP0N6_c> In-face · <https://youtu.be/AbVBnLOw1OY> Outface | AXIS | 1:23 · 1:15 | 25 · 11 | niebo + tunel |
| HD carving — lekcje | <https://youtu.be/xvIeq-GvVPQ> inface · <https://youtu.be/5sGKkVci2r0> outface | DD | 11:30 · 6:12 | 4 · 3 | szyba, szeroki kadr |
| HD inface / outface carve (RF) | <https://youtu.be/ecwc3unZP0c> · <https://youtu.be/KWuYDzxPrN4> | RF | 1:00 · 0:39 | 1 · 0 | komora |
| HD Breaker | <https://youtu.be/tw7nIbm3r-Q> | IBA | 1:45 | 15 | komora (zbliżenie, iFLY) |
| Head down — lekcja | <https://youtu.be/ZdVAkF029eQ> How to Fly Head Down · <https://youtu.be/JbYvLWcFLe8> Transition to Head Down | APF | 6:26 · 2:33 | 56 · 27 | niebo |

### przejścia head-up ↔ head-down (figury `skill`: flipy, eagle, cartwheel)

| figura | film | kanał | czas | wyśw. |
|---|---|---|---|---|
| Sit → Head Backflip / Front Flip | <https://youtu.be/LEuNcQ86BQM> · <https://youtu.be/bzowvwj0pBQ> (IBA) · <https://youtu.be/HN_h3VbBH7U> · <https://youtu.be/P5UFi6RS4BA> (AXIS) | IBA · AXIS | ~1:10 | 13–27 |
| Head → Sit Backflip / Front Flip | <https://youtu.be/rPkL4E-jpj8> · <https://youtu.be/2Fa8AovLdjg> | IBA | 1:03 · 1:04 | 9 · 4 |
| Half / Full Eagle | <https://youtu.be/1dfjgnLTr_I> Half · <https://youtu.be/f70AVpwx9kU> Full | IBA | 1:10 · 1:00 | 12 · 13 |
| Half / Full Reverse Eagle | <https://youtu.be/pehNQRFyZ7E> Half · <https://youtu.be/mWixexxRQ4U> Full | IBA | 1:22 · 0:58 | 8 · 11 |
| Cartwheel: Head→Head, Head→Sit, Sit→HD | <https://youtu.be/pVxQsGiKu1w> · <https://youtu.be/-t2swBODMBA> (IBA) · <https://youtu.be/-BBU0yfD_14> (AXIS) | IBA · AXIS | ~2:00 | 2–19 |
| Head→Head Back / Front Flip | <https://youtu.be/GgrgRKgqjj4> · <https://youtu.be/REwCCTROan0> | IBA | 2:14 · 1:45 | 2 · 3 |

### layouty (sylwetki w przejściu) i door

| pozycja | film | kanał | czas | wyśw. |
|---|---|---|---|---|
| Back Layout (`back-layout`) | <https://youtu.be/S98wSLVQ9dM> (skill, 49 tys.) · <https://youtu.be/ddAldC5llik> (Dynamic) · <https://youtu.be/p2kidWtRkTk> (RF) | IBA · IBA · RF | 1:50 · 1:08 · 0:39 | 49 · 2 · 2 |
| Front Layout (`head-down-front-layout`) | <https://youtu.be/fqqRkjROlGw> (skill) · <https://youtu.be/cec5L97SqbQ> (Dynamic) · <https://youtu.be/C9g_xtqZs1s> (RF) | IBA · IBA · RF | 1:38 · 1:28 · 0:42 | 42 · 1 · 1 |
| HD layouts / transitions — lekcja | <https://youtu.be/6YfU0h9mo3U> | DD | 9:16 | 6 |
| Door — Walking | <https://youtu.be/viZxh9ku5Zc> Walking | IBA | 1:19 | 23 |

## 3. Figury Dynamic (FAI Annex A) — po jednym filmie IBA na figurę

| kod w katalogu | film IBA | czas | wyśw. | inne |
|---|---|---|---|---|
| S-1 Head-down Inface Snake | <https://youtu.be/nKBUT6_kIWU> Snake | 1:32 | 6 | — |
| S-2 Head-down Switching Snake | <https://youtu.be/4cU0FMLcve4> Switching Snake | 1:24 | 2 | — |
| S-3 Head-up Inface Snake | <https://youtu.be/nH_6zSCEj5U> Head Up Snake | 1:31 | 1 | DD <https://youtu.be/VURHhBSaOUA> (8:44) |
| S-4 Head-up Switching Snake | <https://youtu.be/CevHg5mNc-4> Head Up Switching Snake | 1:34 | 1 | DD <https://youtu.be/Y3POGXm8EIY> (7:05) |
| S-5 / S-6 Mixed Snake | <https://youtu.be/g4c3XWGmbrs> Mixed Snake | 1:41 | 1 | — |
| V-1 Back Layout | <https://youtu.be/ddAldC5llik> | 1:08 | 2 | sekcja 2 |
| V-2 Butterfly | <https://youtu.be/KiqKeL6y2iA> Butterfly | 1:25 | 1 | — |
| V-3 Classic | <https://youtu.be/Uk5xWDey9Go> Classic | 1:27 | 1 | — |
| V-7 Bottom Loop | <https://youtu.be/lLXVoxrn2ow> (Dynamic) · <https://youtu.be/f1meXTjdAyY> (skill) | 1:32 · 1:04 | 1 · 15 | — |
| M-1 Head-down Inface Circles | <https://youtu.be/dauKHJiL36s> Circles | 1:19 | 1 | — |
| M-2 Head-up Inface Circles | <https://youtu.be/A-nRpubDc-A> Head Up Circles | 1:28 | 0 | — |
| M-5 Head-down Shuffler | <https://youtu.be/kGuRUfKILHM> Shuffler | 1:49 | 1 | — |
| M-6 Head-up Shuffler | <https://youtu.be/oIGp1uhHdXQ> Head Up Shuffler | 1:57 | 1 | — |
| M-8 Head-down Inface Shuffler | <https://youtu.be/JTKyv6tyDj4> In Face Shuffler | 1:41 | 1 | — |
| cała linia Dynamic | <https://youtu.be/qDCklSw725w> Full Dynamic Lines | 1:16 | 11 | — |

Brak osobnych filmów IBA: S-7/S-8 (360 Snake), V-4/V-5 (360°), V-6 Crossing Classic, V-8 Crossing Layout, M-3/M-4
Mixed Circles, M-7 Mixed Shuffler, M-9 — szukać w streamach zawodów (sekcja 4).

## 4. Zawody — kamera sędziowska, wiele figur w jednym nagraniu

| co | film | kanał | czas | uwagi |
|---|---|---|---|---|
| WINDGAMES 2024, 2WD rundy 1–3 | <https://youtu.be/x4p1RktTG8U> (R1–2, 104 min) · <https://youtu.be/I-MpH2q5B08> (R3, 41 min) | Windoor | — | pełne streamy, D2W speed: snakes/verticals/mixers po kolei |
| WINDGAMES 2024, 4WD rundy 1–3 | <https://youtu.be/8pZLQoW0KjE> | Windoor | 43 min | D4W |
| WINDGAMES 2024, FS rundy 2, 3, 5; VFS runda 1 | <https://youtu.be/Zo6wWyhwqAs> · <https://youtu.be/6HJdQnU87C4> · <https://youtu.be/NIN6xcCbYUE> · <https://youtu.be/NNQGRPRnG4A> | Windoor | 26–87 min | FS/VFS |
| WINDGAMES (starsze): Solo Speed rundy 1–9, 2WD finały, 4 Speed | <https://youtu.be/ozeNGQELCfQ> (Solo R1–3) · <https://youtu.be/0cMlJmudNZY> (Solo R9) · <https://youtu.be/qtPK8Man-LU> (2WD finals) · <https://youtu.be/KLzBo_IfFQk> (4 Speed Q) | Windoor | 35–103 min | Solo Speed = 1 flyer, pula S-1…S-8 |
| Sakura Cup 2018 — D4W i D2W finały | <https://youtu.be/RfmITEUXmM4> (Windoor Vengadores) · <https://youtu.be/ua4fnWAZwgA> (Flyspot Unlimited) | IndoorSkydiving.World | 2:02 · 2:01 | krótkie, 1 przelot |
| WISC 2019 — Dynamic 4-way Francja | <https://youtu.be/I4ZO4kMsVi4> | IndoorSkydiving.World | 1:52 | — |
| WISC 2019 — FS 4-way Open runda 10 (finał) | <https://youtu.be/1ypzFYC-jy8> | WISC 2019 | 21:45 | — |
| FAI Indoor World Cup 2022 — speed test 4-way | <https://youtu.be/-7RvmAxMAGI> | Skyleague | 10:47 | — |
| Clash of Champions — 4-way FS AA runda 8 | <https://youtu.be/J7l0ZX0Zwio> | Inflight Dubai | 9:46 | — |
| Team Singapore — 4-way Dynamic free routine, WISC | <https://youtu.be/zLkezc2CkTY> | Mr Miyagi | 3:18 | — |
| Liga iFLY — Freestyle Beginner/Intermediate, rundy 1–4 (po ~1 min, 1 flyer, kamera sędziowska) | np. <https://youtu.be/hMzhw0ELuLs> (Sophie R1) · <https://youtu.be/yLzUDS1fJjU> (Benson R4) — na kanale IBA ok. 70 takich | IBA | ~1:00 | **najprostszy materiał zawodniczy solo**: stała kamera, jeden flyer, cała runda |
| Liga iFLY — 2-way FS Beginner/Intermediate, rundy 1–4 | np. <https://youtu.be/e63m-Kx_VGo> (Sophie & Allegra R1) — na kanale IBA ok. 180 takich | IBA | ~1:00 | 2 flyerów belly, kamera sędziowska |
| Dive-pool FS / VFS (IBA) | <https://youtu.be/Y2B4S3lGf54> 4-way FS · <https://youtu.be/h30_fM_mzcI> 4-way VFS · <https://youtu.be/OrH_wmyvSNs> 2-way FS · <https://youtu.be/cpSVIAnPypo> 3-way FS · <https://youtu.be/G6x5W-eIxvE> 2-way VFS Open · <https://youtu.be/9neJYvGW16g> Intermediate · <https://youtu.be/yWDminfWifU> Rookie | IBA | 1:43–6:09 | formacje po kolei z nazwami |

## 5. Instagram (sesja właściciela, Chrome, 31.10)

Wniosek: **Instagram słabo nadaje się na etykietowany materiał** — opisy reelsów rzadko nazywają pozycję
(RealFly: promo, „Full send”, „Book now”; AXIS: „Stall it like a boss”; Downunder: ogłoszenia obozów), a siatka
hashtagu nie daje opisów bez otwierania każdego posta. Przydatne konta (do przeglądania ręcznie, nie do potoku):

| konto | co | posty |
|---|---|---|
| <https://www.instagram.com/realfly_sion/> | tunel RealFly Sion; reelsy z komory, bez etykiet | 965 |
| <https://www.instagram.com/realfly_academy/> | pro flyerzy RealFly, treningi | 197 |
| <https://www.instagram.com/axisflightschool/> | AXIS, mieszanka niebo/tunel | 112 |
| <https://www.instagram.com/downunderdynamics/> | Mason Corby, Dynamic, ogłoszenia obozów | 275 |
| <https://www.instagram.com/explore/tags/backfly/> | hashtag; 24 posty w siatce, w większości bez opisu | — |

Nie znalazłem (przez wyszukiwarkę IG) kont: IBA (`@theiba` to puste konto), Flyspot, Windoor, Wind Games —
do sprawdzenia ręcznie, jeśli potrzebne.

## 6. Od czego zacząć w potoku

1. **IBA, pozycje bazowe** (po jednym filmie, 1 flyer, ~1 min): Neutral Belly, Neutral Back, Neutral Sit, Head Down,
   plus Forward/Backward i Up/Down w każdej orientacji — 16 filmów, etykieta = tytuł.
2. **RealFly** (plansze z regułami w filmie = opis gotowy do porównania z kątami): back up/down, oba layouty.
3. **Liga iFLY Freestyle** (1 flyer, kamera sędziowska, cała runda): do toru i segmentacji figur.
4. **WINDGAMES Solo Speed**: pula S-1…S-8 wykonywana przez zawodników — do figur Dynamic i toru.
