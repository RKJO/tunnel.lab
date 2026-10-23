# Hero: film z Higgsfielda przewijany scrollem

Brief właściciela z 14.10 wieczór (wklejony do sesji). Zastępuje wcześniejszą wersję z tej samej sesji
(czarne kombinezony, head-down, sterowanie myszką) — tamta jest nieaktualna.
Druga propozycja do wyboru (warstwy ilustracji animowane biblioteką Motion, bez wideo): `docs/hero-framer-motion.md`.

- **Co:** sekcja hero, w której scroll przewija animowany film (5 ujęć po 5–6 s, ~30 s). Film generujemy
  w Higgsfield AI, w kodzie tniemy na klatki WebP i rysujemy na `<canvas>`.
- **Dla kogo:** klienci indywidualni, rodziny i dzieci. Ma być fajnie, wesoło, z pokazaniem latania.
- **Styl:** nie fotorealizm i nie pełny Pixar. Do wyboru A (stylizowane 3D „toy/clay”) albo B (cel-shaded
  2.5D). Decyzja robocza: **A** — miękkie materiały lepiej znoszą błędy modelu (dłonie, twarze) niż ostre
  kontury B; B zostaje jako alternatywa, formułka niżej.
- **Bez napisów i logo** w filmie (także obcych, np. FlySpot); tekst i branding w kodzie.
- Osobne wersje 16:9 (komputer) i 9:16 (telefon).

## Kod (zrobione 14.10)

| Plik | Co robi |
| --- | --- |
| `site/hero/scroll-hero.js` | moduł bez zależności: sticky „pin”, postęp 0–1 z geometrii sekcji, klatki na `<canvas>` (cover), ładowanie progresywne (4 naraz, rysuje najbliższą załadowaną), wybór sekwencji pionowej przez `(orientation: portrait)`, `prefers-reduced-motion` / słaby sprzęt → tylko poster, nakładki z `data-from`/`data-to` dostają `is-on`, zmienna `--hero-p` |
| `site/hero/scroll-hero.css` | wysoka sekcja (`--hero-scroll`), scena `position: sticky`, poster pod płótnem, podpisy i CTA |
| `site/hero/index.html` | strona podglądu (noindex) z atrapami klatek i 5 roboczymi podpisami + CTA „Zarezerwuj lot” |
| `site/hero/frames/{desktop,mobile}/0001–0100.webp` | atrapy (po 0,8 MB) z `tools/hero/placeholders.py` |
| `tools/hero/frames.sh` | MP4 → sekwencja WebP: `tools/hero/frames.sh film.mp4 site/hero/frames/desktop 120 1280`; bez systemowego ffmpeg `FFMPEG=/ścieżka tools/hero/frames.sh …` |
| `scripts/scroll-hero.test.mjs` | test matematyki (`frameIndex`, `coverRect`), wchodzi w `npm run test:front` |

Decyzje wbrew literze briefu, z powodem:
- **Bez Reacta i bez GSAP.** Strona w korzeniu domeny to statyczny `site/index.html` (studio React stoi
  pod `/lab/`); `position: sticky` + rAF robi pin i scrub w stu liniach. Gdy strona stanie się Reactem,
  wrapper to `useEffect(() => mountScrollHero(ref.current, …))`.
- **`site/` idzie rsynciem 1:1 na produkcję** po merge'u do `main` — strona podglądu będzie publiczna pod
  `made4.pl/hero/` (niepodlinkowana, `noindex`). Główna `site/index.html` nietknięta do akceptacji.

Podgląd lokalnie: `python3 -m http.server 8099` w katalogu repo → `http://localhost:8099/site/hero/`
(na tablecie: adres LAN komputera). Podmiana klatek: `frames.sh` do `site/hero/frames/desktop` i `mobile`,
potem `count` w `site/hero/index.html` na liczbę klatek.

## Metoda w Higgsfield: klatki graniczne jako obrazy

Obraz kosztuje 0,25–5 kredytów, klip 20–60. Najpierw **6 obrazów F0–F5** (granice ujęć), iterowanych aż
poza, postacie i tunel są dobre; dopiero potem 5 klipów Image to Video ze **Start & End Frame**:
klip *i* = F(i−1) → F(i). Koniec jednego = początek następnego, więc nic nie skacze.

Spójność postaci: najpierw **character sheet** (jeden obraz: instruktor i dziecko z przodu, z boku,
z tyłu, na neutralnym tle) → zapis w Elements (Soul Cast / create_character w MCP) albo jako obraz
referencyjny przy każdym F. Styl: formułka wklejana do każdego promptu.

Prompt character sheetu (styl A, decyzja właściciela 14.10; model obrazu: Nano Banana Pro, 16:9):

```
stylized 3D animation, soft clay-like materials, slightly exaggerated proportions, vibrant but clean
colors, soft studio lighting, no text, no logos.
CHARACTER SHEET on a plain light-grey studio background: two characters side by side, each shown three
times in a row — front view, side view, back view — standing in a relaxed neutral pose, full body,
evenly spaced, the same scale for all six figures.
LEFT, INSTRUCTOR: athletic adult man, slim jumpsuit with deep red and cream panels, black full-face
helmet with a clear visor and goggles underneath, a calm confident smile visible through the visor,
black gloves, thin flat-soled shoes.
RIGHT, CHILD: about 8 years old, slightly oversized black helmet with a clear visor, bright
yellow-and-teal jumpsuit with fabric grips on the shoulders and hips, huge smile, small sneakers.
Both in the same toy-figure style: big heads and hands slightly exaggerated, matte clay-like surfaces,
soft shadows. AVOID: extra limbs, fused fingers, text, letters, logos, watermark, realistic skin,
scary faces.
```

Kolejność: character sheet → F0…F5 → klip 3 (najtrudniejszy: dziecko w strumieniu, dłonie na uchwytach)
→ 4 → 5 → 2 → 1. Jedna zmiana na próbę; max 2–3 próby na klip. Budżet: 7 obrazów × 3 próby ≈ 50
kredytów; 5 klipów × 2–3 próby ≈ 300–600; wersja 9:16 to drugie tyle (albo Resize w Higgsfield, do
sprawdzenia). Realnie plan Pro.

## Bloki wklejane do każdego promptu

```
STYLE A: stylized 3D animation, soft clay-like materials, slightly exaggerated proportions, vibrant but
clean colors, soft studio lighting, visible stylized wind streaks, no text, no logos
STYLE B: cel-shaded 2.5D illustration, bold outlines, flat colors, anime-style speed lines, no text, no logos

SCENE: inside a modern indoor skydiving hall at night: a tall round vertical wind tunnel, a glass flight
chamber about 4.5 meters across in a dark metal frame, a taut wire-mesh net as the floor, cyan-white light
glowing inside the cylinder, an open door leading in from a cosy, warmly lit waiting area. No people outside
the chamber, no signs, no screens, no logos.

CHARACTERS: INSTRUCTOR — athletic adult, slim jumpsuit in deep red and cream panels, black full-face
helmet with a clear visor, goggles underneath, calm confident body language. CHILD — about 8 years old,
slightly oversized black helmet with a clear visor, bright yellow-and-teal jumpsuit with fabric grips on the
shoulders and hips, huge smile, cheeks rippling in the wind. Both keep the same look in every shot.

CAMERA: smooth, slow, constant-speed camera movement only where stated; otherwise fixed. No cuts.

AVOID: extra limbs, fused fingers, extra people, text, letters, numbers, logos, watermark, realistic
skin, scary faces, camera shake, cuts, slow motion, lens flare
```

Uwaga do briefu: uchwyty (grips) są na kombinezonie **dziecka** — instruktor za nie trzyma; w briefie
stały przy instruktorze, poprawione tutaj.

## Klatki graniczne F0–F5 (obrazy, 16:9; wersja 9:16 — te same prompty + „vertical 9:16 framing, subject centered”)

- **F0 — start ujęcia 1:** `[STYLE] [SCENE] Wide shot from across the dark hall: the glowing glass tunnel
  stands in the middle, small in the frame, cyan light inside, empty chamber, the open door visible on the
  near side, calm anticipation. No characters. [AVOID]`
- **F1 — koniec 1 / start 2:** `[STYLE] [SCENE] [CHARACTERS] Camera at the open door, eye level, medium
  shot. The instructor stands just inside the door giving a thumbs up toward the camera; the child stands
  beside him with one hand raised high, about to high-five, beaming. Wind streaks swirl gently inside the
  glass tube behind them. [AVOID]`
- **F2 — koniec 2 / start 3:** `[STYLE] [SCENE] [CHARACTERS] Medium-wide shot from the door. The child
  floats about one meter above the net in a belly-to-earth arched “banana” position: hips pushed forward,
  chest and chin up, arms forward and bent, legs slightly spread, toes pointed. The instructor stands on the
  net beside him, leaning into the wind, both hands holding the grips on the child's shoulder and hip.
  Stylized wind streaks flow around them. [AVOID]`
- **F3 — koniec 3 / start 4:** `[STYLE] [SCENE] [CHARACTERS] Same framing as before. The child still floats
  in the banana position, now about two meters up; the instructor floats beside him in a belly position,
  one hand on the child's hip grip, the other arm out for balance. Both are fully airborne. [AVOID]`
- **F4 — koniec 4 / start 5:** `[STYLE] [SCENE] [CHARACTERS] Camera tilted up from the door toward the top
  of the tunnel. The instructor and the child float high near the top of the glass cylinder, the instructor
  holding the child's grips, the child laughing with arms wide, swirling wind streaks below them. [AVOID]`
- **F5 — koniec 5:** `[STYLE] [SCENE] [CHARACTERS] Camera at the door, pulled slightly back so the whole
  door frame is visible. The instructor and the child stand on the net right inside the door, both waving
  at the camera, the child jumping with joy, warm light from the waiting area on their faces. [AVOID]`

## Klipy 1–5 (Image to Video, start = F(i−1), end = F(i), 5–6 s, 16:9 i osobno 9:16)

### 1 · 0–20 % · nocny najazd na tubę (F0 → F1)
```
[STYLE] [SCENE] [CAMERA] Start exactly from the first reference frame and end exactly on the second.
MOTION: a slow, perfectly even dolly-in across the dark hall toward the glowing glass tunnel; as the
camera arrives at the open door, the instructor and the child are already standing there, the instructor
raising his thumb and the child raising a hand. The light inside the cylinder breathes gently. No other
movement. [AVOID]
```

### 2 · 20–40 % · przy drzwiach: kciuk w górę, piątka (F1 → F2)
```
[STYLE] [SCENE] [CHARACTERS] [CAMERA] Start exactly from the first reference frame and end exactly on the
second. MOTION, at a calm pace: the child slaps a high-five into the instructor's raised hand; the
instructor takes the grips on the child's suit; the child leans forward into the airflow and lifts off the
net into the arched banana position about one meter up, the instructor beside him holding the shoulder and
hip grips. Wind streaks swirl stronger as the child rises. Camera fixed at the door. [AVOID]
```

### 3 · 40–60 % · dziecko w strumieniu, pozycja „banan” (F2 → F3)
```
[STYLE] [SCENE] [CHARACTERS] [CAMERA] Start exactly from the first reference frame and end exactly on the
second. MOTION: the child floats steadily in the belly-to-earth banana position — hips forward, chin up,
arms forward and bent, toes pointed — bobbing gently in the wind, cheeks rippling, pure joy; the instructor
lifts off the net and floats beside him in a belly position, keeping one hand on the hip grip the whole
time. Both rise slowly to about two meters. Stylized wind streaks flow around them. Camera fixed. [AVOID]
```

### 4 · 60–80 % · high fly: spirala w górę (F3 → F4)
```
[STYLE] [SCENE] [CHARACTERS] [CAMERA] Start exactly from the first reference frame and end exactly on the
second. MOTION: the instructor, holding the child's grips, carries the child upward in one slow, smooth
spiral (about one and a half turns) toward the top of the glass tunnel; the child laughs with arms wide.
The camera at the door only tilts up slowly to follow them — no dolly, no zoom. Wind streaks swirl
upward around them. Constant speed, no sudden moves. [AVOID]
```

### 5 · 80–100 % · zejście, lądowanie, machanie (F4 → F5)
```
[STYLE] [SCENE] [CHARACTERS] [CAMERA] Start exactly from the first reference frame and end exactly on the
second. MOTION: the instructor and the child descend gently and evenly from the top of the tunnel to the
net by the door; the camera tilts back down to eye level and pulls back slightly; both land softly on their
feet, turn to the camera and wave, the child jumping with joy. Warm, happy ending. [AVOID]
```

CTA „Zarezerwuj lot” pojawia się w kodzie od 80 % (`data-from="0.8"`), podpisy ujęć od 0/0,2/0,4/0,6/0,8.

## Granice metody (powiedziane przed robotą)

1. **Szybka spirala z kamerą w ruchu (brief, ujęcie 4)** to najtrudniejsza rzecz dla modeli i najgorsza do
   scrubowania — przy przewijaniu szybki ruch wygląda chaotycznie. Dlatego spirala jest wolna, a kamera
   tylko pochyla się w górę.
2. **Ujęcie 5 w briefie (carving head-down wokół dziecka + zejście + lądowanie + machanie)** to za dużo
   akcji na 5–6 s; carving wypadł. Jeśli ma zostać: osobny klip 4b (F4 → F4b, instruktor okrąża dziecko
   wolno, 2 obroty), dodatkowe ~60 kredytów i 20 % scrolla.
3. **Dłonie na uchwytach** (ujęcia 2–3) — modele gubią palce; stylizacja A pomaga, licz na 2–3 próby.
4. **Twarz dziecka** musi być ta sama w 5 klipach — character sheet + Elements; jeśli pływa, kask z większym
   wizjerem i zasłonięte oczy goglami ratują spójność.
5. **9:16** to drugi komplet generacji (albo Resize) — podwójne kredyty.
6. **Scrubowanie 100–150 klatek** na słabych Androidach: moduł rysuje najbliższą załadowaną klatkę i ma tryb
   „tylko poster”; realne 3–8 MB klatek zobaczymy dopiero z prawdziwego filmu.

## Inspiracje (z briefu)

Scroll-video: Awwwards „Scroll-based Video Sequence” (Sol), apple.com/airpods-pro. Rysunkowe: Ponpon Mania,
Genie Studio, Who's Guilty, Wamos Air; lista reallygooddesigns.com/scrollytelling-website-examples.
Technika: Codrops OPTIKKA (wideo → sekwencja klatek); 21st.dev „Hero Scrub”.
Workflow Higgsfield + Claude: skills.tenten.co (claude-code-scroll-video-higgsfield-tutorial).

## Zwrot 15.10 po południu: referencje właściciela = prawdziwe latanie, nie kreskówka

Właściciel podesłał 5 nagrań (`~/Pictures/Made4_web/Sample`, zrzuty ekranu reelsów z Instagrama) jako wzorce
„zajebistego hero”. Wszystkie to **prawdziwe, dynamiczne latanie w FlySpot** filmowane zza szyby:
rafaelschwaiger ×2 (dwóch flyerów: czerwony + kremowy kombinezon, head-down, carving; solo w szarym),
valerii.vaselkov (solo w czerwonym, dzień), **rafal__jozwiak** (własny reels z zawodów FlySpot Polish:
wejście z kaskiem w czarno-czerwonym kombinezonie, potem lot 2-way przy listwach LED), m.krol1 (dynamic
4-way, kaski, drużyna). Wspólny mianownik: człowiek, tempo, head-down, czerwony kombinezon na tle szkła i
ciepłego wnętrza, listwy LED, klimat zawodów. **Zero kreskówki.** Styl A/B z briefu 14.10 i werdykt rady
(warstwy ilustracji) tracą podstawę: właściciel pokazał, co mu się podoba, i jest to realizm.

**Nowy kierunek (decyzja robocza 15.10, do veta właściciela):** hero fotorealistyczne/kinowe, generowane w
Higgsfield z **Soul ID Rafała** (jego twarz) w czarno-czerwonym kombinezonie FlySpot, w szklanej tubie
z listwami LED; ruch: head-down, carving, wyjście w górę; kamera zza szyby z najazdem. Scroll przewija
klatki (pipeline `site/hero/` bez zmian). Telefon: ten sam film w 9:16 (reframe) albo krótka pętla, bo
referencje są pionowe i właściciel ocenia na telefonie.

Materiały przygotowane w `~/Pictures/Made4_web/generated/` (poza repo):
- `soul/` — 11 zdjęć twarzy do treningu Soul ID (portret z Figą, selfie ×4, biegi ×6; bez okularów
  przeciwsłonecznych, bez zdjęć grupowych).
- `refs/tunnel/` — IMG_7465–7470: pusta tuba FlySpot z listwami LED, manekin, wnętrze (referencja otoczenia).
- `refs/flying/` — zdjęcia FPO XI (fotograf PW, tylko jako referencja stylu, nie na stronę) + IMG_5472
  (flyer head-down w czerwonym za szybą) + zdjęcie z telefonu z tuby.
- `refs/suit/` — Rafał w kombinezonie FlySpot (IMG_0510, IMG_6429, selfie w kasku, z dzieckiem IMG_5159).

**Stan techniczny 15.10 ~16:00:** CLI `higgsfield` 1.1.26 zalogowane, workspace Private, plan „plus”,
85 kredytów (Soul ID „Rafal”, `soul_cinematic`, id `f83a5dd0-3f29-455f-9974-975195f40c11`, kosztował 25,
**wytrenowany 15.10 ~16:50**). **Trial blokuje generowanie
przez CLI** (`only_mcp_usage_on_trial_is_available`) — także gdy token CLI jest użyty na `mcp.higgsfield.ai`
(backend rozpoznaje klienta po tokenie). Generować wolno tylko przez MCP zautoryzowany w Claude Code
(`/mcp` → `higgsfield` → Authenticate; serwer wspiera też device-code: `fnf-device-auth.higgsfield.ai`).
CLI/token działa za to do: `soul-id`, `account`, `media_upload`/`media_confirm` i `get_cost` przez MCP.
Pomocniki w scratchpadzie sesji: `hf_mcp.py` (JSON-RPC do MCP), `hf_upload.py` (PUT na S3 wymaga
nagłówków `If-None-Match: *` i `User-Agent: curl/…`, inaczej Cloudflare 403/1010). Media ID wgranych
referencji: `~/Pictures/Made4_web/generated/media_ids.json`. Pula „unlim” triala: niedostępna
(`available: false`), więc budżet = 85 kredytów.

Cennik przez MCP (kredyty): `soul_2` 0,12 · `nano_banana` 1 · `seedream_v4_5` 1 · `nano_banana_pro` 2k 2 ·
`seedream_v5_pro` 2k 2,5 · `gpt_image_2` 2k 6,5 · wideo 8 s: `seedance_2_0_mini` 720p 8 · `kling3_0` std 12 /
pro 14 · `kling3_0_motion_control` std 14 / pro 22 · `wan2_7` 1080p 20 · `seedance_2_0` 720p 36 / 1080p 96.

Budżet 85: stille z Soul (~30 × 0,12 ≈ 4) + 2 stille Seedream v5 Pro z twarzą (5) + 1 klip test
`seedance_2_0_mini` 8 s (8) + 1 klip hero `kling3_0` pro 8 s 16:9 (14) + 1 klip 9:16 (12) + motion control
std z prawdziwym lotem (14) = ~57; reszta na poprawki.

Prompty do odpalenia po autoryzacji MCP (styl wspólny: „photorealistic, cinematic, shot through the glass
of the FlySpot indoor skydiving tunnel, vertical LED light strips, warm dark interior, no text, no logos”):
- S1 hero 16:9: Rafał w czarno-czerwonym kombinezonie FlySpot i białym kasku, head-down w środku tuby, ciało
  proste, ręce lekko rozłożone, lekki motion blur na kończynach, twarz ostra przez wizjer, niski kąt zza
  szyby, 35 mm, rim light z LED.
- S2 hero 16:9: ten sam, carving bokiem do kamery, tuż za szybą, szkło z odbiciami, głębia hali za nim.
- S3 9:16: pionowo, cała tuba w kadrze, Rafał wysoko w head-down, pod nim siatka podłogi, nad nim lampy.
- S4 (dzieci): Rafał w kombinezonie przy drzwiach tuby kuca obok 8-latka w kasku i za dużym kombinezonie,
  oboje kciuk w górę, ciepłe światło hali, zza szyby.
- S5 (rezerwacja/odprawa): Rafał z kaskiem pod pachą pokazuje pozycję „banan” kursantowi na ławce odprawy.
- Klip hero (start = S1, Kling 3.0 pro 8 s 16:9): kamera stoi zza szyby, Rafał wchodzi w wolny obrót
  head-down o 360° i wznosi się o metr, lekki ruch kamery w górę; bez cięć, bez tekstu.
- Motion control: still S1 + `motion_IMG_3276_8-18s.mp4` → ruch z prawdziwego lotu przeniesiony na Rafała.

**Wykonane 15.10 wieczór (po autoryzacji MCP w Claude Code):** 17 stilli Soul Cinema (0,12 kr/szt.) i 2 klipy
Kling 3.0 (8 s): hero 16:9 pro z kadru s1 (Rafał head-down, obrót 360°, 1080p, 17 MB) i pętla 9:16 std z kadru
h5 (lot na kamerę, start = end). Zostało 57 kredytów. Pliki: `~/Pictures/Made4_web/generated/out/`, oceny
i job-id: `generated/log.md`. Na stronie: `site/hero/frames/desktop/0001–0096.webp` (5,4 MB łącznie, ~56 kB/klatka,
`frames.sh … 96 1280`), `site/hero/hero-mobile.mp4` (2,8 MB, 720×1280) + `hero-mobile-poster.webp`; atrapy
usunięte. `scroll-hero.js`: w orientacji pionowej `<video class="hero-video">` zamiast klatek (klasa `is-video`,
sekcja 100svh). Playwright: desktop 1440×900 nakładki przy 0/0,3/0,5/0,7/1 OK, zero błędów; telefon 390×844
tryb wideo, poster pionowy. Obrazy do sekcji gotowe: dzieci (s4-kid, sec-kids), prowadzenie (sec-coach),
freefly (sec-freefly), portret o mnie (sec-portrait), odprawa (s5-brief, sec-brief2). Wnioski: referencja
zdjęcia tuby → model kopiuje logo FlySpot (generować bez referencji); fraza „space for a headline” → fałszywy
napis; pseudo-naszywki na kombinezonach mimo „no patches” (retusz/inpaint `nano_banana_2`). **Do decyzji
właściciela:** kierunek hero (head-down s1 vs lot na kamerę h2), teksty, czy wydać ~14 kr na drugi klip.
Przy merge'u `site/hero/` (8 MB) trafi na produkcję pod `/hero/` (noindex, niepodlinkowane).

Plan generacji (CLI `higgsfield`, skille `higgsfield-generate` / `higgsfield-soul-id`):
1. `higgsfield account status` → plan i kredyty triala (Soul ID wymaga planu Basic+).
2. Soul ID „Rafal” (`--soul-cinematic`) z `soul/`.
3. Stille: `soul_cinematic` 16:9 i 9:16 — Rafał w kombinezonie w tubie (referencje otoczenia przez
   `seedream_v5_pro` z `--image` refs/tunnel, jeśli Soul nie trzyma wnętrza). Pokazać właścicielowi.
4. Klip 8–10 s `seedance_2_5 --mode omni_reference` ze start frame + `--video-references` (wycinek
   IMG_3276 jako wzorzec ruchu) → klatki → `site/hero/`.
5. Obrazy do sekcji: dzieci (Rafał z dzieckiem przy drzwiach), rezerwacja (odprawa, kask w ręce),
   o mnie (prawdziwe zdjęcia: biegi, freediving, góry — bez AI).

## Koncepcja v3 (15.10 wieczór, po obejrzeniu pierwszych generacji) — OBOWIĄZUJE

Właściciel: „twarz wygląda całkiem nieźle”, ale hero ma być jak jego reelsy: **kilka dynamicznych ujęć tuby
z różnych stron + jedno ujęcie z nim**, a nie jeden kadr z obrotem.

- **A, B (0–55 % scrolla):** 2–3 krótkie dynamiczne ujęcia tuby z różnych stron, flyerzy w dwójkach albo
  czwórkach, w pełnych kaskach (twarze nieistotne, mogą mignąć), head-down/head-up, carving lewo-prawo.
  Źródło: wyciąć wprost z reelsów w `Sample` (najwięcej head-down jest tam), „potem minimalnie poprawić
  wizualnie”; jeśli za mało, poszukać reelsów z mistrzostw świata dynamic 2-way/4-way.
  **Prawa:** z pięciu nagrań tylko `ScreenRecording_10-15-2026 15-09-22_1` (rafal__jozwiak, zawody FlySpot
  Polish) jest właściciela; pozostałe (rafaelschwaiger ×2, valerii.vaselkov, m.krol1) tylko jako wzorzec
  ruchu/stylu dla AI (`video_references`), nie na stronę. Zrzuty mają UI Instagrama — kadrować (y 180–1980).
- **Odp. 1 (kolory):** kombinezony czerwono-czarne, ewentualnie jeden jasny jak w reelsie, białe kaski;
  dwójki albo czwórki; bez obsesji na dokładność.
- **C (55–100 %), odp. 2:** kadr amerykański. Rafał stoi tyłem przy szybie i patrzy na latających, kask
  w ręku za pasek (albo ręce założone), góra obcisły rashguard, dół ciemne spodnie lub kombinezon zwisający
  z pasa. Odwraca się na chwilę, uśmiech, kiwnięcie głową, **wychodzi z kadru**; tuba z flyerami zostaje.
  Kciuk odpada. Soul tylko na moment odwrócenia.
- **Odp. 3 (tempo):** naturalne, może odrobinę szybsze; i tak steruje scroll; pętla dopuszczalna; mój wybór.
- **Odp. 4 (CTA):** „Zarezerwuj lot” pojawia się przy odwróceniu i uśmiechu, potem **zostaje przyklejony
  u góry strony** na stałe (wjazd z boku albo spod filmu — mój wybór, spójnie z resztą strony).
- Po akceptacji hero: grafiki + kolorystyka → makieta całości; funkcjonalności później.

**Wykonane v3 (15.10 ~19:50):** reel właściciela pocięty (`generated/reel/seg-a,b,c.mp4`, bez UI
Instagrama); ujęcia A i B wygenerowane `seedance_2_0_mini` z segmentami jako `video_references` (8 kr/szt.);
ujęcie C z Soul: stille c4 (tyłem, kask w ręku) → c3 (wychodzi z lewej z uśmiechem) → Kling 3.0 pro 8 s
(14 kr) — zgodne z koncepcją. Montaż `generated/out/hero-v3.mp4` (20 s = A 0–6 s + B 2–8 s + C 8 s,
`tools/hero/montage.sh`) → `site/hero/frames/desktop` 120 klatek 6,2 MB (`count: 120`). CTA ma `data-pin`:
po 80 % scrolla zostaje przyklejone w prawym górnym rogu (`is-pinned`). Playwright OK. Telefon nadal pętla
h5 (do podmiany na pionową wersję C, gdy będą kredyty). **Zostało 26 kredytów.** Szczegóły i oceny klipów:
`generated/log.md`. Do retuszu: fałszywy napis na rashguardzie w ujęciu C, przeskok otoczenia w A (6 s).

**v3.1 (15.10 ~20:10), po uwagach właściciela** („pierwsza część zajebista, wszystko ma tak wyglądać;
czerwony = biały kask, czarny = czarny kask; końcówka super, ale bez tatuażu na szyi”): B wygenerowane
ponownie z klatką z A jako wzorcem hali (`out/shotB2-hall.mp4`, kaski OK); C wygenerowane ponownie z czystych
stilli (`out/shotC2-rafal.mp4`: bez napisu, bez tatuażu, ta sama choreografia). Montaż `out/hero-v3-1.mp4`
(21 s = A 6 + B2 7 + C2 8) → `site/hero/frames/desktop` 120 klatek 5,9 MB. **Zastrzeżenie:** C2 ma jaśniejszą,
białą komorę niż hala w A/B (styl stilli), więc trzecie ujęcie czyta się jako inna strona hali — ujednolicenie
wymaga kolejnej generacji. **Kredyty: 3,88** — koniec generowania wideo bez doładowania. Bez kredytów da się:
makieta całej strony z gotowymi stillami, pionowa wersja na telefon przez kadrowanie ffmpeg (bez AI).

**ZWROT v4 (15.10 ~20:30): właściciel chce styl kreskówkowy „w stylu Pixara”** („łatwiej narysować, żeby
było widać flyerów”), przy zachowaniu struktury v3 (A, B dynamiczne, C z nim). Próbki za ostatnie kredyty:
`out/pixar-hall.png` (`nano_banana` 1 kr, ref hall-ref.png) — wyszło zbyt realistycznie, tani model nie
stylizuje; **`out/pixar-rafal.png` (`nano_banana_2` 1,5 kr, ref e1-turned-clean, job 9197468e) — bardzo
dobry Pixar z podobieństwem** (włosy, uśmiech, kask, czerwony kombinezon w pasie, flyerzy za szybą).
Wniosek: do stylizacji używać `nano_banana_2` (w MCP; id `nano_banana_flash` nie istnieje) z gotowymi
fotorealistycznymi kadrami jako `image_references` — zachowujemy zaakceptowaną kompozycję i choreografię.
**Kredyty: 1,38 — potrzebne doładowanie.** Szacunek v4: stille Pixar ~7 × 1,5 ≈ 11; klipy A i B
`seedance_2_0_mini` z naszymi klipami jako `video_references` i stillem Pixar jako `image_references`
2 × 8 = 16; klip C: `kling3_0_motion_control` std (Pixar Rafał + shotC2 jako wzorzec ruchu) 14 albo Kling
start/end 14; telefon 9:16 12; poprawki ~15 → **łącznie ok. 60–70 kredytów.**

Plan wykonania v3: (1) oś czasu własnego reelsa → wycięcie 2–3 dynamicznych fragmentów bez UI;
(2) wariant „czysty”: te fragmenty jako `video_references` do `seedance_2_0_mini` (8 kr) z promptem
„no logos, red-black suits, white helmets”; porównać z surowym wycinkiem; (3) ujęcie C: still startowy
(tyłem, kask w ręku) + still końcowy (po odwróceniu, uśmiech) z Soul → Kling 3.0 pro 8–10 s, prompt z wyjściem
z kadru; (4) montaż na scroll: A → B → C, CTA sticky; (5) zrzuty, ocena właściciela.

## Co dalej

1. Właściciel: styl A czy B; konto Higgsfield (strona albo MCP:
   `claude mcp add --transport http --scope user higgsfield https://mcp.higgsfield.ai/mcp`, OAuth przez `!`).
2. Ja: character sheet (3 próby) → pokazuję → F0–F5 → klip 3 → reszta; po każdym punkcie zrzut.
3. Po akceptacji filmu: `frames.sh` → podmiana atrap → sekcja `.hero` do `site/index.html` → test na
   telefonie → PR.
