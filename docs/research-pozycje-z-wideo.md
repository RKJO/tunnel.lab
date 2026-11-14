# Research: pozycje, tor i figury z filmu lotu (szkice do poprawy przez człowieka)

Pytanie: czy z nagrania flyera w tunelu da się zrobić (a) pozy w formacie aplikacji, (b) tor lotu
(położenie w komorze w czasie), (c) rozpoznane figury — jako **szkice** do poprawienia i zaakceptowania
przez człowieka, nigdy jako automatyczną publikację. Stan na 2026-10-31. **Nic tu nie jest decyzją.**
Nie uruchamiałem żadnego z opisanych modeli na filmach z tunelu, więc każda ocena dokładności *dla lotu*
jest szacunkiem (S). Nie jest to porada prawna. Powiązane: `docs/szkielet-i-zakresy.md` (sekcja 3, mapa nazw),
`docs/pomysly.md` (S6), `docs/katalog-figur.md`.

Oznaczenia statusu: **D-kod** dana z kodu (to repo albo kod cudzego projektu), **D-doc** dana z oficjalnej
dokumentacji, README, strony cennika lub regulaminu, **D-praca** dana z pracy naukowej (arXiv, materiały
konferencji), **S** szacunek (mój), **Q** informacja z wyniku wyszukiwarki — strony źródłowej nie otworzyłem
albo zwróciła 403; do sprawdzenia przed poleganiem.

## 0. Najkrócej

1. **Format docelowy jest prosty i ma już drzwi do szkiców.** Poza = kąty stawów w stopniach (`joints`) +
   osobna orientacja ciała `body {pitch, roll, yaw}`; klip = waypointy `{t, at{x,y,z}, poseId, tune, heading}`.
   Rekordy w bazie mają `published = False` domyślnie, a `import_poses` / `import_clips` wgrywają JSON — szkic
   z filmu może wejść jako niepublikowany już dziś (D-kod, sekcja 1). **Brakuje tylko kierunku film → stawy:**
   `retarget.js` robi wyłącznie stawy → kości Mixamo.
2. **Nie znalazłem żadnego źródła pierwotnego, które mierzy te modele na ciele poziomym lub odwróconym.**
   Najbliższe analogie (trampolina, skoki do wody, łyżwiarstwo) pokazują wyraźny spadek jakości na pozach
   „poza rozkładem” (sekcja 3.4). Największe ryzyko całego pomysłu jest więc **nieprzetestowane** — pierwszy
   krok to 1–2 dni na własnych filmach, zanim powstanie jakikolwiek adapter (sekcja 10).
   Własna próba na klatkach z filmów hero (sekcja 3.5): w komorze przez szybę RTMPose trafia (0,58–0,66),
   MediaPipe nie (0,44–0,48); poza komorą oba czytają ciało poziome i odwrócone.
3. **Najlepsze wideo ma regulamin:** FAI wymaga od organizatora nagrania każdego lotu w min. 50 kl./s,
   720p progresywnie, z kamerą na Sideline i na Centreline na wysokości Ringu (D-doc, sekcja 2). Flyer ma
   wtedy ok. 220–330 px wysokości w 720p/1080p (S).
4. **Kamera stoi w miejscu, więc „świat” = kamera + stała kalibracja.** Metody „world-grounded” (WHAM, TRAM,
   GVHMR) rozwiązują problem ruchomej kamery i opierają się na kontakcie stóp/dłoni z podłożem; we flycie
   kontaktu nie ma (S, na podstawie opisu metod). Bardziej opłaca się model w układzie kamery + własna
   kalibracja z geometrii komory (sekcja 5).
5. **Licencje są głównym ograniczeniem, nie technika.** SMPL jest **tylko niekomercyjny** (zakaz m.in. użycia w
   usłudze komercyjnej i „produkcji innych artefaktów dla celów komercyjnych”); GVHMR i PromptHMR to
   licencje niekomercyjne; Ultralytics YOLO wymaga AGPL albo płatnej licencji; wagi NLF tylko do badań.
   Wolne od SMPL: RTMPose/rtmlib (Apache-2.0), MotionBERT (Apache-2.0), SAM 3D Body (licencja SAM; ciało MHR
   na Apache-2.0) (sekcje 3, 4.4).
6. **Z SMPL na nasze stawy da się przejść mechanicznie:** pozy SMPL to rotacje osiowo-kątowe względem rodzica
   w osiach pozy spoczynkowej; nasze grupy stawów to rozkłady Eulera o znanej kolejności z `joints.js`. Dodatkowo
   potrzebna jest poza zerowa (SMPL = T-poza, nasze zero = ręce wzdłuż ciała) — dokładnie ten krok, który robi
   `retarget.js` w drugą stronę (sekcja 4). Przy belly/back (`pitch` ±90°) `roll` i `heading` stają się tym
   samym obrotem wokół pionu (wyprowadzone z `clip.js`, S).
7. **Figury najlepiej rozpoznawać regułami na naszych własnych danych**, bo FAI definiuje orientacje i obroty
   przez oś tułowia względem pionu (Annex B) i przez przecięcia Sidelines/Centreline (Annex A) — to wprost
   funkcje `body` + toru (D-doc, sekcja 6). Sieć szkieletowa (ST-GCN/PoseC3D) wymaga etykietowanych lotów,
   których nie mamy; LLM nadaje się do **wyboru z zamkniętej listy kodów** katalogu, nie do geometrii.
8. **Usługi komercyjne** (Move, Rokoko Vision, DeepMotion, Flow Studio, Plask, Cascadeur) dają FBX/BVH z jednego
   filmu za dziesiątki dolarów miesięcznie albo ok. 1–2 USD za minutę przez API Move; **żadna nie deklaruje
   pozycji innych niż pionowe**. Meshcapade (wyłączny licencjobiorca SMPL) ma wyłączone platformy online (sekcja 7).
9. **LLM jako łącznik:** Claude przyjmuje obrazy, nie wideo (do 600 obrazów na żądanie, 100 dla modeli z
   kontekstem 200k); Gemini ma natywne wideo (domyślnie 1 kl./s — za mało dla obrotów). Jedyny twardy pomiar
   starszych LLM na pozie 3D: 322–461 mm MPJPE kontra 91 mm dla HMR 2.0 (sekcja 8) — nie jako źródło kątów.
10. **Rekomendacja (S):** potok A (lokalny, 2D + 3D z modelu w układzie kamery + kalibracja komory) z regułową
    detekcją figur i LLM tylko jako weryfikator wyboru z katalogu; wynik jako niepublikowane Pozycje i Tor z
    `tune` względem najbliższej pozycji katalogu (sekcja 9).

## 1. Format aplikacji, do którego celujemy (D-kod)

### 1.1 Poza i stawy

- Rig stoi „na baczność”, **+X w lewo postaci, +Y w górę, +Z do przodu**; kąty w stopniach; `rot` to lista
  `[kąt, oś, znak]` od najbardziej wewnętrznego, wynik `q = R_ostatni · … · R_pierwszy` (`src/poses/joints.js`).
- Grupy kątów (strona lewa/prawa jako `mirror`): `pelvis` (lokalne `tuck`/`hike`/`spin` + globalne `tilt`/`roll`/`turn`),
  trzy kręgi `spineLower`/`spineMid`/`spineUpper` (`arch` X, `sideBend` Z, `twist` Y), `head` (`pitch`/`tilt`/`turn`,
  rozkładana po połowie na `neck` i `head`), `clavicle` (`lift`, `forward`), `shoulder` (`twist`→`abduct`→`forward`),
  `elbow` (`bend`), `wrist` (`bend`/`deviate`/`twist`), `hip` (`extend`/`spread`/`rotate`), `knee` (`bend`),
  `ankle` (`point`/`roll`). Drzewo: pelvis → spineA/B/C → neck → head; clavicle → shoulder → elbow → wrist;
  pelvis → hip → knee → ankle (`JOINT_TREE`).
- Zakresy suwaków `tunable.js` są **celowo szersze niż anatomia** („lepiej pozwolić przesadzić”), z pasmami
  `norm`/`athl` tylko do wyświetlania — nic nie jest obcinane. Szkic z filmu powinien więc **flagować**, nie
  obcinać: np. `shoulder.abduct` 0–180, `hip.extend` −120…70, `knee.bend` 0…150, `elbow.bend` −20…150.
- Rekord pozy (`src/poses/schema.js`): `{id, name, orientation, category, body:{pitch,roll,yaw}, joints, cues}`;
  `orientation` ∈ `belly | back | head-up | head-down | side | door`. Konwencja `body.pitch`: 0 head-up, +90 belly,
  180 head-down, −90 back (obrót wokół X, postać stojąca patrzy w +Z). `poseToJSON` zapisuje WSZYSTKIE wartości.

### 1.2 Klip (tor) i orientacja ciała

- Waypoint (`src/anim/clip.js`, `defineClip`): `t` (s, ściśle rosnące), `at {x,y,z}` w metrach — **biodra flyera**,
  `y = 0` to siatka; opcjonalnie `poseId` (dziedziczone „od tego waypointu w przód”), `tune {body, joints}`
  (nadpisania w kształcie `tunable.js`, te same białe listy co poza), `heading` (kurs, stopnie, też dziedziczony),
  `facing`. Klip: `{id, label, closed, facing, aimAt, waypoints}`. Krzywa to Catmull-Rom centripetal; 12 waypointów
  na obrót trzyma okrąg z błędem 1,7 mm, 8 — 8,5 mm (komentarz w `clip.js`).
- Orientacja w scenie = `Ry(heading) · Euler_XYZ(body.pitch, body.yaw, body.roll)` (`sampleClip`, `orientation.js`:
  „kurs” należy do toru, „ułożenie” do pozycji). Czyli pełną rotację tułowia w świecie trzeba rozłożyć na
  **heading + pitch + roll** (yaw zostaje w `body` pozycji, zwykle 0).
- Granice: `CHAMBER.radius` 2,1336 m (14 stóp = 4,267 m), `FLIGHT_CEILING` 4,5 m, `FLYER_HEIGHT` 1,8 m,
  zasięg sylwetki od bioder 1,12 m w poziomie / 1,03 m w dół (`src/scene/dimensions.js`).

### 1.3 Figury i baza

- Figura (`Formation` w bazie) = Tory + Pozycje; kod (`S-1`, `V-3`, `M-6`…) jest kluczem generatora rund;
  grupy `snake`, `vertical`, `mixer`, `transition`, `entry`, `exit`, `skill` (`docs/katalog-figur.md`).
  Generatory ruchu istnieją: `carve`, `verticalOrbit`, `line`, `turn` w `src/anim/patterns.js`.
- `Record.published` ma `default=False` (`server/library/models.py`); komendy `import_poses` i `import_clips`
  wgrywają JSON przypisany do autora, a import klipu odmawia, gdy `poseId` nie istnieje w bazie. Czyli
  **szkic z filmu ma gotowy tor wejścia jako rekord niepublikowany**; opublikowanie zostaje ręczne.
- `retarget.js` ma tylko kierunek stawy → kości Mixamo (`applyPoseToBones`, poza zerowa liczona z modelu:
  „model z Mixamo stoi w T-pozie, a nasz schemat opisuje kąty względem «ręce wzdłuż ciała»”). Odwrotności
  (kości/SMPL → nasze kąty) w repo nie ma. `docs/pomysly.md` S6 już wskazuje „dokładność niesprawdzona” i
  zgodę na wizerunek (RODO).

## 2. Wideo: skąd je wziąć i co w nim będzie

- **Regulamin FAI (Dynamic 2026, w mocy od 1 maja 2026)**: organizator nagrywa każdy lot w HD, min. 50 kl./s i
  720p progresywnie (zalecane 1080p) (4.2.7); dla Speed Routines min. dwie kamery — jedna na Sideline, jedna
  na Centreline, **wszystkie na wysokości Ringu**, trzecia opcjonalnie na drugiej Sideline (4.2.7.1); kadr ma
  obejmować podłogę z siatki do min. 3 m nad Ringiem (4.2.7.2); dla Free Routines jedna kamera na środku łuku
  widowni (4.2.7.3); obraz musi nieść identyfikację zespołu (4.2.8)
  <https://www.dfv.aero/downloads/XwWxSR-2026_ISC_CR_Dynamic.pdf>. Prawa do takich nagrań i zgody zawodników
  to osobna sprawa (S, RODO — `docs/pomysly.md` S6).
- **Kamera sędziowska w aplikacji** stoi tam, gdzie każe reguła 6.5.2.3.1: `JUDGE_EYE_RADIUS` ≈ 3,91 m od osi
  (1,78 m za szybą), pionowe pole widzenia `JUDGE_FOV_DEG` = 75° (wyliczone w `dimensions.js` z 4.2.7.2) (D-kod).
  Z tych liczb (S, kamera pinhole, 1080p, f ≈ 704 px): flyer 1,8 m na osi ma ok. **324 px** wysokości (5,6 mm/px),
  gdy flyer jest 1,6 m bliżej kamery niż oś ok. 550 px, gdy 1,6 m dalej ok. 230 px; w 720p (f ≈ 469 px) odpowiednio ok. 216 / 365 / 153 px.
  Skala zmienia się o czynnik 0,71–1,69 w obrębie ±1,6 m wzdłuż osi widzenia.
- **Kamera z drzwi / przy szybie (telefon)**: w odległości 2,13 m od osi flyer o wzroście 1,8 m wymaga pionowego
  kąta widzenia ≥ 46° (2·atan(0,9/2,13)), a flyer bliżej kamery niż oś w ogóle nie mieści się w kadrze (S, geometria).
- **Co utrudnia obraz niezależnie od modelu (S):** pełnotwarzowy kask i luźny kombinezon (regulamin 4.1 mówi o
  „flight suits, full face helmets and ear plugs” — ten sam PDF) zasłaniają twarz i kształt ciała; rękawice
  z błoną zakazane (4.1.1); odbicia i załamanie w szybie; skrzywienie szerokiego kąta telefonu; **rolling shutter
  i rozmycie ruchu** — praca o rekonstrukcji ciała z wielu kamer pokazuje, że rozmycie psuje korespondencje 2D w
  szybkich sekwencjach, a kalibracja rolling shutter obniża błąd pozy (D-praca, Q: <https://arxiv.org/abs/2007.12806>).

## 3. Poza 3D z jednego filmu: modele

### 3.1 Co robi każdy (otwarte, lokalnie na Linuksie)

| Model | Wyjście | Układ | GPU / szybkość | Licencja |
| --- | --- | --- | --- | --- |
| **MediaPipe Pose Landmarker** (BlazePose GHUM 3D) | 33 punkty: znormalizowane obrazowe + „world”; opcjonalna maska | `world` = metry, **początek w środku bioder** (względem bioder, nie względem sceny) | modele lite/full/heavy; Pixel 3 GPU 20/25/53 ms, MacBook Pro 2017 25/27/38 ms; CPU Pixel 3: ~44/18/4 kl./s | dok. CC BY 4.0, próbki kodu Apache-2.0 |
| **RTMPose / rtmlib** (MMPose) | 2D COCO-17 / 133 pkt całego ciała; RTMW3D: 3D całego ciała | 2D w pikselach; 3D: układ i jednostki nieopisane na stronie | rtmlib: ONNXRuntime/OpenVINO, CPU lub GPU, bez PyTorch; MMDeploy 6–10× szybciej niż PyTorch | Apache-2.0 (rtmlib, MMPose) |
| **Ultralytics YOLO26-pose** | 2D COCO-17 + pewność | piksele | n: 40,3 ms CPU ONNX, 1,8 ms T4 TensorRT (640 px) | **AGPL-3.0 albo płatna Enterprise** |
| **4D-Humans / HMR 2.0** | SMPL (θ, β) + translacja kamery; śledzenie PHALP | **układ kamery** | ViT-H; brak liczb szybkości w pracy | kod MIT; wymaga modelu SMPL (rejestracja, niekomercyjny) |
| **WHAM** (CVPR 2024) | SMPL + obrót i położenie korzenia **w świecie**, kontakt stóp | świat, przez całkowanie prędkości | rdzeń 200 kl./s; cały potok ok. 8,8 kl./s (batch 1) / 49,3 (batch 64), A100 | kod MIT; SMPL niekomercyjny |
| **TRAM** | SMPL w świecie; skala z SLAM + głębia metryczna ZoeDepth | świat (metryczny) | brak liczb | kod MIT, „modele zewnętrzne mają własne licencje”; SMPL |
| **GVHMR** | SMPL-X (opis w pracy niespójny: SMPL/SMPL-X), współrzędne gravity-view, świat | świat | 0,28 s na film 1430 kl. (RTX 4090) + 46 s przygotowania | **niekomercyjna, modyfikacje muszą być otwarte** |
| **Sapiens** (Meta) | 2D poza, segmentacja, głębia, normalne; **bez 3D** | piksele | modele 0,3–2 mld par., wejście 1024 px | **CC BY-NC 4.0** |
| **NLF** (Sárándi) | dowolne punkty 3D (stawy, wierzchołki), SMPL dopasowywany po fakcie | **absolutny układ kamery** | NLF-S 79 kl./s (410 w batchu), NLF-L 41 (109), RTX 3090; klatka po klatce | kod MIT; **wagi tylko do badań** |
| **SAM 3D Body** (Meta) | siatka MHR z jednego obrazu (README: premiera 19.11.2025; praca arXiv z 17.02.2026), podpowiedzi: punkty 2D, maski | kamera; bez wideo | modele 631 mln / 840 mln par.; dostęp do wag na wniosek | licencja SAM; MHR Apache-2.0 |
| **PromptHMR** | SMPL-X, wielu ludzi, potok „world video” z DROID-SLAM | świat | nie podano | **niekomercyjna (naukowa)**, bez kodu treningu |
| **MotionBERT** | z sekwencji 2D (17 pkt H36M, ≤ 243 kl.) → 3D / akcja / siatka | względem korzenia (S) | — | Apache-2.0; demo na własne filmy „TODO” |

Źródła tabeli: MediaPipe <https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker>,
<https://github.com/google-ai-edge/mediapipe/blob/master/docs/solutions/pose.md>; RTMPose
<https://github.com/open-mmlab/mmpose/tree/main/projects/rtmpose>, rtmlib <https://github.com/Tau-J/rtmlib>,
RTMW3D <https://github.com/open-mmlab/mmpose/tree/main/projects/rtmpose3d> (RTMW3D-L: AP 0,678 COCO-Wholebody,
MPJPE 0,056 na H3WB), <https://arxiv.org/abs/2407.08634>; Ultralytics <https://docs.ultralytics.com/tasks/pose/>,
<https://www.ultralytics.com/license> (Enterprise wymagana m.in. dla „internal business tools”, SaaS i produktów
komercyjnych, jeśli kod nie jest otwarty); 4D-Humans <https://github.com/shubham-goel/4D-Humans>,
<https://arxiv.org/abs/2305.20091>; WHAM <https://github.com/yohanshin/WHAM>, <https://arxiv.org/abs/2312.07531>
(Dod. F); TRAM <https://github.com/yufu-wang/tram>, <https://arxiv.org/abs/2403.17346>; GVHMR
<https://github.com/zju3dv/GVHMR>, <https://arxiv.org/abs/2409.06662>, licencja
<https://raw.githubusercontent.com/zju3dv/GVHMR/main/LICENSE> („educational, research and non-profit purposes only … prohibited
for commercial use”); Sapiens <https://github.com/facebookresearch/sapiens>, <https://arxiv.org/abs/2408.12569>;
NLF <https://github.com/isarandi/nlf>, <https://arxiv.org/abs/2407.07532> (§1, §4, „models for research only”);
SAM 3D Body <https://github.com/facebookresearch/sam-3d-body>, <https://arxiv.org/abs/2602.15989>; PromptHMR
<https://github.com/yufu-wang/PromptHMR>; MotionBERT <https://github.com/Walter0807/MotionBERT>. Licencje
kodu sprawdziłem w plikach LICENSE na GitHubie (MIT: WHAM, TRAM, 4D-Humans, NLF; niekomercyjna: GVHMR, PromptHMR;
CC BY-NC: Sapiens). **Wagi mogą mieć osobne warunki** (zbiory treningowe, SMPL) — dla żadnych poza NLF tego nie
sprawdzałem (S).

### 3.2 Czego MediaPipe naprawdę dostarcza

- `pose_world_landmarks`: „real-world 3D coordinates in meters with the origin at the center between hips”
  (pose.md). Karta modelu mówi jednak, że **Z nie jest metryczne, tylko „up to scale”**, pochodzi z syntetycznych
  danych GHUM dopasowanych do 2D, a „aplikacje wymagające metrycznie dokładnej głębi” oraz osoby dalej niż
  ok. 4 m i bez widocznej głowy są poza zakresem
  <https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf>. Strona dokumentacji
  Tasks API **nie definiuje** współrzędnych świata, tylko podaje, że są (D-doc).
- Wejście modelu to kadr „wyśrodkowany w biodrach w **pionowej** pozie ciała”, z rozrzutem obrotu (−10, 10)° (karta
  modelu); detektor przewiduje kąt nachylenia linii barki–biodra, więc ROI jest obracany do pionu (pose.md).
  Wniosek (S): obrót w płaszczyźnie obrazu jest normalizowany z założenia, ale **obrót poza płaszczyznę** (belly do
  kamery, head-down od tyłu) i niejednoznaczność 180° (głowa-góra czy głowa-dół) nie są zbadane.
- Jakość mierzona na jodze, tańcu i HIIT, jedna osoba 2–4 m od kamery (pose.md), nie na lotach.

### 3.3 Wielu ludzi, szybkie obroty

- **Wielu ludzi:** 4D-Humans (PHALP), PromptHMR i RTMPose/YOLO obsługują; MediaPipe: parametr `num_poses`
  (domyślnie 1), choć karta modelu mówi „tracks only one person”. W tunelu zwykle leci jeden (Solo) lub 2–4
  (D2W/D4W) flyerów w jednym kadrze — zmienia to wymagania na śledzenie tożsamości (S).
- **Szybki ruch / rozmycie:** NLF działa klatka po klatce i „każdą osobę niezależnie” (§4); HMR 2.0 podobnie
  (§6); WHAM wprost pisze o ograniczonej generalizacji na ruchy spoza AMASS i o założeniu pełnej sylwetki w
  kadrze (§5, Dod. G). Przy 50 kl./s (minimum FAI) obrót 360° w ok. 1,5 s to ok. 75 klatek — gęstość nie jest
  problemem, rozmycie i rolling shutter tak (S).

### 3.4 Ciało poziome i odwrócone — co faktycznie wiadomo

- **Brak bezpośredniego pomiaru.** Nie znalazłem pracy o pozie z wideo w tunelu lub skoku spadochronowym (jedno
  wyszukiwanie, S). HMR 2.0 deklaruje odporność na „extreme poses” i na LSP-Extended (pozy nietypowe) ma PCK@0,05
  = 0,53 wobec 0,32 CLIFF (§5.2), ale nie testuje ciał odwróconych (D-praca).
- **Trampolina (2026):** modele wytrenowane na „zbiorach zdominowanych przez codzienne pozy w pionie” zawodzą na
  ekstremalnych pozach i widokach: ViTPose z COCO ma AP 55,8 (wariant S) / 65,6 (B) na 292 rzeczywistych obrazach; po
  fine-tuningu na 2520 obrazach syntetycznych (mocap Vicon 200 kl./s → SMPL → render Blender) AP rośnie do 73,1 / 75,6,
  a błąd 3D MPJPE spada o 19,6% (12,5 mm); przy progu 15 px tylko ok. 31% stawów da się wytriangulować z trzech
  kamer z modelem bazowym, po strojeniu 51%. Autorzy zaznaczają, że pokrycie akrobacji z **częstą inwersją ciała i szybkimi
  obrotami** pozostaje ograniczone (zdanie ze streszczenia, Q) <https://arxiv.org/abs/2604.01322>.
- **Skoki do wody (2023):** estymatory zbudowane głównie na pozach stojących „nie nadają się” do ruchu z obrotem w
  płaszczyźnie strzałkowej <https://bms.sport-iat.de/bms/Record/4085119> (D-doc, abstrakt).
- **AthletePose3D (CVPRW 2025):** 12 ruchów (bieg, rzuty, 6 skoków łyżwiarskich), ok. 1,3 mln klatek, 60–120 kl./s,
  Qualisys; modele trenowane na zbiorach klasycznych „źle radzą sobie” z ruchem sportowym — MPJPE MotionAGFormer
  237,4 mm i TCPFormer 213,6 mm (tylko Human3.6M) spada do 67,2 i 65,8 mm po treningu na AthletePose3D (Tab. 4);
  brak analizy rozmycia i ciał odwróconych <https://arxiv.org/abs/2503.07499>,
  <https://openaccess.thecvf.com/content/CVPR2025W/CVSPORTS/html/Yeung_AthletePose3D_A_Benchmark_Dataset_for_3D_Human_Pose_Estimation_and_CVPRW_2025_paper.html>.
- **Wniosek (S):** poziom odniesienia na pozach pionowych to 56–81 mm MPJPE (3DPW: HMR 2.0 70,0 / 81,3; WHAM 57,8;
  GVHMR 55,6; TRAM 59,3); dla lotu zakładam błąd co najmniej dwukrotnie większy oraz **ryzyko pomylenia lewej i prawej strony przy ciele
  odwróconym**. Przepis z trampoliny — syntetyczne dane z własnego awatara i mocapu —
  jest do powtórzenia u nas, bo aplikacja renderuje własne pozy (sekcja 6.2).

### 3.5 Próba na własnym materiale (2026-10-31)

Nie z literatury, tylko z naszych klatek: trzy filmy hero ze strony (`server/www/static/www/video/hero-*.mp4`,
720×1280, 30 fps, ok. 0,9 Mb/s — **mocno skompresowane do www**, więc wynik jest dolnym oszacowaniem).
Dwa detektory na CPU (bez GPU), co 10–15 klatka, skrypty w scratchpadzie sesji (`posecheck/probe*.py`),
nie w repo. Miara: średnia „widoczność”/pewność punktów tułowia i kończyn najlepszej osoby w klatce
(0–1); do tego ocena wzrokowa arkuszy kontaktowych.

| materiał | MediaPipe Pose (heavy), cała klatka | MediaPipe po wycięciu zbliżenia | RTMPose (rtmlib `balanced`, YOLOX + RTMPose) |
|---|---|---|---|
| `hero-indywidualne`, część w komorze (klatki 150+) | 0,48 | 0,45 | **0,66**, 9/22 klatek > 0,7 |
| `hero-zawody`, część w komorze (klatki 150+) | 0,44 | 0,43 | **0,58**, 0/20 klatek > 0,7 |
| poza komorą (ławka, ściana głową w dół, dziecko trzymane poziomo, dziecko na podłodze) | 0,72–0,98 | — | 0,79 |

Co widać na arkuszach (**S**, ocena wzrokowa):

- **Poza komorą ciało poziome i odwrócone jest czytane dobrze** przez oba modele: flyer na ławce
  treningowej, ćwiczenie głową w dół przy ścianie (po obróceniu klatki o 270°), dziecko trzymane poziomo
  i leżące na brzuchu — szkielet leży na ciele.
- **W komorze przez szybę MediaPipe przegrywa**: szkielet obok ciała albo strzępy, obrót klatki pomaga
  tylko czasem, zbliżenie nic nie daje (0,48 → 0,45) — wąskim gardłem jest model, nie rozdzielczość.
- **RTMPose (detektor osoby + estymator top-down) w komorze trafia**: belly przez szybę 0,70–0,71 z
  poprawnym szkieletem, flyer i instruktor osobno; head-down z zawodów 0,63 z nogami i tułowiem na
  miejscu. Słabość: **detektor osób (YOLOX, uczony na ludziach stojących) gubi część flyerów głową w
  dół** — w klatce z dwoma odwróconymi zawodnikami znajduje jednego. Obejście znane z literatury:
  uruchomić detekcję na 4 obrotach klatki i wziąć najlepszą (tak działał próbnik MediaPipe).
- Odbicia w szybie i ludzie za szybą dają fałszywe osoby (n=3–5 w klatce) — trzeba wybierać flyera
  po położeniu (wewnątrz obrysu komory), nie po pewności.

**Druga próba, materiał od właściciela (2026-10-31):** tutorial RealFly „How to back fly (up and down)”
(<https://youtu.be/W_gkJxJ_eFM>, 48 s, 1080p/25 kl./s, kamery **w komorze**: z góry i spod siatki, bez szyby; opis
w filmie = trzy reguły: głowa i klatka prosto, rozłóż nogi i ręce → w górę, rozluźnij → w dół). RTMPose co 5. klatkę:
239 klatek, średnia pewność 0,63, w locie 0,66–0,81, szkielet na ciele także w widoku z góry na flyera na plecach.
Surowa miara z 2D — rozstaw kostek i nadgarstków w jednostkach długości tułowia — **pokazuje opis z filmu w
liczbach**: przy planszy „spread your legs and arms to go up” (ok. 17–19 s) rozstaw nóg 0,5 → 2,4, rąk 0,5 → 4,3;
dwie sekundy później (w dół) znów 0,5/0,5. Zastrzeżenia (S): normalizacja tułowiem jest niestabilna, gdy kamera
patrzy wzdłuż ciała (wartości > 3 i `inf` na planszy końcowej) — właściwy krok to dopasowanie rigu, nie proporcje
2D; kadr spoza komory (rozmowa przy biurku) trzeba odfiltrować po obrysie komory.

Wniosek z próby: **2D w komorze jest osiągalne z mocniejszym modelem już na CPU**; pytanie otwarte to
3D (głębia, obrót ciała do strugi) i tor — to rozstrzygną testy metod wideo (WHAM/GVHMR/TRAM) na
nieskompresowanym nagraniu z telefonu zza szyby i z drzwi. Do porównania potrzebny jest **1–2 min
surowego nagrania** jednego flyera w znanych pozycjach (neutral belly, back, sit, head-down) plus
ręcznie ułożona Pozycja-wzorzec z biblioteki jako odniesienie.

### 3.6 Pętla zamknięta na renderze playera i decyzja D2 (2026-10-31, wieczór)

**Próba.** Cztery Pozycje z katalogu (Neutral Belly/Back/Head Up/Head Down), każda zaburzona o znane kąty
(kolano L −25°, ramię P w bok +20°), wyrenderowane w playerze z awatarem (`scripts/pose-shots.mjs`, widoki
przód/bok/swobodny), RTMPose na PNG, dopasowanie rigu (`tools/pose-from-video/fit.mjs`) od tej samej Pozycji
i od sąsiedniej. Narzędzie: `tools/pose-from-video/loop-check.mjs`. Kryterium z planu: mediana |Δ| ≤ 15°,
maks ≤ 30° na kątach kończyn widocznych w COCO o pewności ≥ 0,5.

| awatar | mediana \|Δ\| | 90. percentyl | ręce > 30° | nogi > 30° |
|---|---|---|---|---|
| czarny | 9° | 33° | 22 ze 104 | 9 ze 123 |
| czerwony | 9° | 31° | 16 ze 102 | 8 ze 121 |

Mediana mieści się w progu. Maksimum nie mieści się w progu przy rękach: w pierwszym biegu „Ramiona w przód” przekraczały
30° w co trzecim przypadku, łokcie i „Ramiona w bok” rzadziej. Nogi są dobre, przekraczają 30° w około 7 % przypadków.

**Skąd błąd (sprawdzone).**
- Optymalizator nie jest wąskim gardłem. Na idealnych punktach (rzut prawdziwego rigu) dopasowanie oddaje kąty
  z błędem 0–2°, a z perspektywą do 15°.
- Retarget też nie: kości modelu GLB po `applyPoseToBones` mają kierunki zgodne z rigiem co do stopnia.
- Kontrast nie: czerwony awatar daje te same liczby co czarny.
- Prawdziwa Pozycja tłumaczy punkty RTMPose gorzej (15–80 px) niż dopasowana (4–18 px). Ręka skrócona
  perspektywą albo leżąca przy kasku przenosi 20–40 px błędu punktu na kilkadziesiąt stopni kąta. To
  niejednoznaczność głębi z jednego ujęcia.
- Widok wzdłuż ciała (przód przy belly) zasłania nogi, a RTMPose dorysowuje stojące nogi z niską pewnością
  (0,00–0,19).

**Co nie pomogło (dwie niezależne próby, Opus i Fable).**
- Kamera perspektywiczna: najlepsza ogniskowa to zawsze ta najdłuższa, czyli słaba perspektywa.
- Jedna Pozycja dopasowana do 2–3 widoków naraz: ręce gorzej, bo widoki są wzajemnie niespójne.
- Stałe przesunięcia punktów COCO względem stawów rigu (bark, łokieć, nadgarstek, twarz), kalibrowane na czarnym
  awatarze i sprawdzone na czerwonym: ręce > 30° spadają z 16 % do 14 %, nogi rosną z 6 % do 8 %. Odrzucone.

**Decyzja D2: zostaje 2D, bez modelu 3D.** W szkicu działa bramka pewności 0,5: staw poniżej progu zostaje
z katalogu i trafia do `meta.unseen`. Ręce z jednego ujęcia to podpowiedź do przejrzenia, nie wartość do
przyjęcia w ciemno; nogi są wiarygodne. Model 3D (SAM 3D Body) wraca do rozważenia dopiero wtedy, gdy przegląd
właściciela w studiu pokaże, że poprawianie rąk zabiera więcej czasu niż ustawienie ich od zera.

### 3.7 Przegląd usprawnień po pierwszych filmach (2026-11-10)

**Dane.** Pętla zamknięta z 31.10 (2 awatary × 4 Pozycje × 3 widoki × 2 wzorce = 48 dopasowań, 576 kątów
kończyn z prawdą) i dwa prawdziwe filmy: RealFly `W_gkJxJ_eFM` oraz rolka z Instagrama `DfPGcMFtRTM` (lot na
brzuchu, 18,5 s, pobrana 05.11 bez logowania). Skrypty próbne `e1`–`e6` leżą w `tools/pose-from-video/work/`,
poza repo.

| pytanie | wynik |
|---|---|
| Czy pewność przewiduje błąd kąta? | Słabo. Korelacja rang 0,18. Bramka 0,5 obniża udział błędów > 30° z 15 % do 12 %. Najsłabszy punkt kończyny ≥ 0,7 daje 9 %, ale zostaje 57 % kątów. |
| Mediana z trzech widoków (osobne dopasowania) | Błędy > 30°: 15 % → 6 %, ręce 20 % → 11 %, nogi 9 % → 0 %; mediana 11° → 6°. Rozrzut między widokami ≤ 25°: 3 % błędów, > 40°: 13 %. |
| Głowa „góra-dół” | Stały błąd, nie szum: mediana −20° na awatarze (9 z 24 ponad 30°), −52° na rolce. Pewność 0,53 przechodzi bramkę. Pętla z 31.10 głowy nie mierzyła. |
| Model z czubkiem głowy, szyją i stopami (Halpe26, `BodyWithFeet` w rtmlib) | Na 8 klatkach czubek głowy i szyja mają pewność 0,57–1,0 i leżą na kasku. Stopy: 0,75–0,93 w RealFly, 0,4–0,7 z boku na rolce, zmyślone przy nogach zasłoniętych ciałem. Czas jak COCO-17. |
| Prawdziwy film, klatka po klatce | W stałej pozycji kąty skaczą o 10–27° co 0,1 s. W RealFly 18–29 s „Ramiona w przód L” idą +44° → −68° → +47°: przeskok na rozwiązanie lustrzane w głąb. W szkicu Toru krok > 20° między sąsiednimi waypointami: 39 z 384 (rolka), 155 z 960 (RealFly). |
| Uśrednienie lewej i prawej strony | Tam, gdzie prawda jest symetryczna: błędy > 30° 14 % → 10 %, mediana 11° → 8°. |
| Etykieta zgadnięta z filmu (najtańsze dopasowanie z 23 Pozycji) | Rodzina „back” trafiona w 5 z 6 klatek RealFly; na rolce (belly) 0 z 4, bo szkielet belly i back z boku to odbicia w głąb. |
| Czas | Dopasowanie 0,12 s na klatkę, wykrywanie 1,0–1,6 s (4 obroty). |

**Co nie przewiduje błędu.** Niepewność liczona z geometrii (kowariancja Gaussa–Newtona z wolną kamerą):
korelacja 0,04. Skrót perspektywiczny kości: 0,08. Bliższa i dalsza kończyna: bez różnicy.

**Proponowana kolejność (do decyzji właściciela).**
1. Dopasowanie w czasie: start od poprzedniej klatki, kara za skok, jedna decyzja o lustrze na odcinek.
2. Halpe26 zamiast COCO-17: głowa z czubka i szyi, stopy do kostek; głowa w pętli zamkniętej.
3. Zaufanie ze zgodności klatek i widoków zamiast pewności detektora; mediana liczona po widokach.
4. Jedno polecenie od linku do szkicu; etykiety proponowane z arkusza klatek.
5. Studio: szkielet na filmie, ujęcie awatara jak w filmie, Tor z analizy bez importu przez serwer.

### 3.8 Punkty 1 i 2 z przeglądu: dopasowanie w czasie i Halpe26 (2026-11-10)

**Co się zmieniło w narzędziu.** `detect.py` używa modelu Halpe26 (17 punktów COCO oraz czubek głowy, szyja,
palce i pięty). `fit.mjs` dostał `fitSequence`: odcinek z jedną etykietą jest dopasowywany jako ciąg klatek.
Pewność stawu liczy się ze zgodności wyniku śledzonego z wynikiem klatki liczonej osobno. Bramka w szkicu Toru
działa raz na odcinek.

**Nowy test z prawdą.** `loop-check.mjs --orbit 24` renderuje tę samą znaną Pozycję z kamerą obracaną dookoła
(24 ujęcia co 15°) i czyta je jak film próbkowany co 0,1 s. To odpowiada flyerowi, który powoli się obraca
w stałej pozycji. Dane: 2 awatary × 4 Pozycje × 2 wzorce, ok. 190 klatek na wzorzec.

| miara (obrót, kąty kończyn i głowa „góra-dół”) | każda klatka osobno | w czasie |
|---|---|---|
| ręce: błąd ponad 30° w pojedynczej klatce | 17 % | 6 % |
| nogi: błąd ponad 30° w pojedynczej klatce | 6 % | 3 % |
| mediana błędu, ręce / nogi | 12° / 8° | 7° / 6° |
| skok ponad 20° między sąsiednimi klatkami | 23 % | 2 % |
| mediana po całym obrocie: błąd ponad 30°, ręce | 2 % | 0 % |
| czas dopasowania na klatkę | 0,09 s | 0,16 s |

Mediana po wielu klatkach była dobra już wcześniej. Zysk dotyczy pojedynczej klatki, czyli Toru i późniejszego
porównania ucznia z wzorcem. Tabela wyżej pochodzi z pierwszych renderów obrotu (skrypt próbny `e10`). Powtórka
gotowym `loop-check.mjs --orbit 24` na nowych renderach (376 klatek, kończyny i głowa razem): błędy ponad 30°
11 % → 4 %, skoki 21 % → 2 %, mediana błędu 10° → 7°. Według Pozycji: belly 16 % → 10 %, back 19 % → 8 %,
sit 7 % → 0 %, head-down 5 % → 1 %.

**Prawdziwe filmy, przed i po.**

| | rolka `DfPGcMFtRTM` przed | po | RealFly `W_gkJxJ_eFM` przed | po |
|---|---|---|---|---|
| skok ponad 20° między sąsiednimi klatkami | 29 % | 5 % | 10 % | 1 % |
| mediana zmiany kąta między klatkami | 9,6° | 2,1° | 4,0° | 1,7° |
| Tor: krok ponad 20° między waypointami | 39 z 384 | 10 z 384 | 155 z 960 | 16 z 960 |
| największy krok w Torze | 63° | 52° | 116° | 67° |

**Jak działa `fitSequence`.** Każda klatka liczy się najpierw osobno. Mediana tych wyników to konsensus odcinka.
Klatka najbliższa konsensusowi jest dopasowywana od niego, a od niej dopasowanie idzie w obie strony: klatka
startuje od kątów sąsiada i płaci `DRIFT / Δt · Σ((δ − δ_sąsiada) / zakres)²`. Kamera startuje z kamery sąsiada
i z kamery własnego dopasowania osobnego (cięcie w filmie), zostaje tańszy wynik. `DRIFT = 0,003` znaczy, że
staw może zmienić się o ok. 15° na 0,1 s za cenę jednego zaszumionego punktu.

**Siła kary.** Test obrotu ma stałą pozę, więc sztywniejsza kara zawsze wypada w nim lepiej (0,001: skoki 5 %;
0,003: 2 %; 0,01: 1 %). Prawdziwy flyer się rusza, a prawdy dla ruchu nie mam, dlatego została najmniejsza
wartość, która usuwa większość skoków. Do zmiany przez `draft.mjs --drift`.

**Reszta rośnie i to jest poprawne.** Dopasowanie w czasie ma większą resztę w pikselach (obrót: 9,9 → 15,0 px,
rolka: 7,9 → 11,5 px), a mniejszy błąd kątów. Klatka liczona osobno dopasowuje się do szumu detektora, bo zmiana
kąta w głąb kadru prawie nic nie kosztuje. Sama prawdziwa poza leży od punktów detektora o 6,7 cm (mediana na
renderach). Dlatego stara pewność (pewność detektora × mała reszta) karała lepsze dopasowanie i bramka wycinała
ze szkicu większość stawów.

**Nowa pewność.** Pewność detektora dla punktów, które staw rusza, razy `max(0, 1 − różnica / 50°)`, gdzie
różnica to odległość kątów śledzonych od kątów tej samej klatki liczonej osobno. Sprawdzone na oknach po 5
klatek z obrotu (912 kątów, mediana po oknie):

| pewność | udział błędów ponad 30° |
|---|---|
| ≥ 0,7 | 0 % z 271 |
| 0,5–0,7 | 4 % z 367 |
| 0,35–0,5 | 11 % z 158 |
| 0,2–0,35 | 14 % z 77 |
| < 0,2 | 30 % z 37 |

Próg 0,5 zostaje i przepuszcza 70 % kątów. Zmiana mniejsza niż 3° wobec katalogu nie trafia do szkicu: po
śledzeniu zostaje 1–2° na kątach, których klatka liczona osobno w ogóle nie ruszała (na rolce 8 z 15 wierszy). Sama lokalna reszta przewiduje błąd słabo (korelacja rang 0,13–0,16).
Najmocniejszy pojedynczy sygnał to rozrzut wyników osobnych w oknie (0,38): poniżej 25° 0 % błędów z 406,
powyżej 60° 27 % ze 121.

**Głowa.** Błąd „Głowa: góra-dół” nie brał się z modelu detektora, tylko z założenia, gdzie na głowie leżą nos
i uszy. Na renderach ze znaną pozą zmierzyłem, gdzie detektor stawia punkty w układzie stawu `head`
(24 klatki, najmniejsze kwadraty, rozrzut 5–7 cm, oba awatary zgodne):

| punkt | zakładane [x, y, z] cm | zmierzone |
|---|---|---|
| nos | 0, 11,8, 11,8 | 0, 2, 10,5 |
| uszy | ±11,8, 11,8, 0 | ±8, 6,5, 3 |
| czubek głowy (Halpe) | 0, 23,6, 0 | 0, 19, 8 |
| szyja (Halpe), w układzie stawu `neck` | 0, 0, 0 | 0, 4,5, 0 |

Nos był założony 10 cm za wysoko, więc dopasowanie pochylało głowę w dół. Po poprawce: mediana błędu ze znakiem
−20° → −5°, błędy ponad 30°: 9 z 24 → 0 z 24. Te same poprawione punkty na starych danych COCO-17 dają −2°
i 1 z 24, czyli poprawka nie zależy od Halpe26. Na rolce głowa wychodzi 53° zamiast 18° (katalog 70°),
w RealFly 36–52° (katalog −25°). Sprawdzenie niezależne od dopasowania: w ujęciach z boku kąt między osią tułowia
a odcinkiem szyja–czubek głowy to −17° w RealFly i −11…−24° na rolce (w stronę pleców), co przy tej geometrii
daje głowę odchyloną o 35–50°. **Ograniczenie:** punkty zmierzone na awatarze w kasku, nie na człowieku. Jeśli
u ludzi czubek głowy wypada bez przesunięcia w przód, wynik będzie zawyżony o ok. 20°.

**Halpe26.** Sam model daje mało: na obrocie 26 punktów wobec pierwszych 17 to ręce 17 % wobec 18 %, nogi 6 %
wobec 8 % (klatki osobno). Dodaje kąty kostek, których wcześniej narzędzie nie ruszało. Stopy są mniej dokładne
niż reszta ciała: mediana odchyłki palców 11 cm, pięt 9 cm, reszty punktów 6,7 cm. Przy stopach zasłoniętych
ciałem (belly z przodu) detektor zgaduje z pewnością 0,11–0,23 i myli się o 0,3–1,25 m. Dlatego punkty poniżej
0,3 są pomijane. W pętli na pojedynczych widokach daje to nogi 9 % → 2 % błędów ponad 30°.

**Czego to nie rozwiązuje.**
- Na cięciu w filmie śledzenie potrafi przez 1–2 klatki wziąć odbicie lewa–prawa (RealFly 22,2–22,4 s). Pewność
  tych klatek wynosi 0, ale przy próbkowaniu co 0,2 s mediana z 2–3 klatek tego nie odfiltruje.
- Dwie klatki rolki (5,1 i 5,3 s) to błąd samego detektora (reszta 50–100 px). Śledzenie wraca po jednej klatce.
- Belly i back w obrocie zostają najsłabsze (ręce widziane wzdłuż osi ciała): 8–10 % błędów ponad 30° po
  śledzeniu, sit i head-down 0–1 %.
- Prawda dla ruchu (zmiana pozy w czasie) nie jest zmierzona.

### 3.9 Tor lotu z filmu: położenie, kurs i pochylenie (2026-11-10, noc)

Właściciel: „to, co jest na filmie, ma być potem pokazane identycznie w tunelu: ten sam lot, ten sam układ
ciała”. Do tej pory Tor ze szkicu niósł same pozycje w osi komory. Surowiec już był: dopasowanie każdej klatki
zwraca kamerę (obrót, skala w px na metr, położenie bioder w kadrze). `path.mjs` zamienia ją na położenie
w komorze, kurs i pochylenie ciała; wybór metody i założenia są w README narzędzia („Tor lotu z filmu”).

**Dwie poprawki dopasowania, bez których tor nie wychodził.**

1. *Kurs odwracał się w lustrze.* Przy pozycji symetrycznej przypisanie lewa/prawa i jego zamiana rysują ten
   sam obraz, gdy flyer mierzy prosto w kamerę. Śledzenie wybierało tam tańsze o włos i od tej klatki ciało
   kręciło się w drugą stronę (na sztucznym locie: błąd kursu do 178° w 30 z 61 klatek). Teraz przypisanie
   jest jedno na odcinek (to, które wybrała większość klatek liczonych osobno), a zmiana w trakcie wymaga
   kosztu niższego o 20 %.
2. *Głębia była przesadzona 1,4–1,8 raza.* Słaba perspektywa nie wie, że bliższe części ciała są większe, więc
   flyer zwrócony do kamery wychodził „bliżej”. Śledzone dopasowanie dostało człon perspektywy z ogniskową
   `odległość kamery × mediana skali`. Błąd głębi spadł z 0,16 m (maks. 0,46) do 0,05 m (maks. 0,16); przy źle
   założonej odległości (3 m albo 7 m zamiast 4,2 m) zostaje poniżej 0,24 m.

**Pomiar 1: sztuczny lot** (rig po okręgu 0,7 m z pełnym obrotem i falą wysokości, kamera z perspektywą 4,2 m od
osi, szum 3 px, 61 klatek):

| Pozycja | położenie: mediana / maks | w bok | w górę | głębia | kurs: mediana / maks |
|---|---|---|---|---|---|
| belly-neutral | 0,07 / 0,17 m | 0,04 m | 0,01 m | 0,05 m | 0,7° / 3,2° |
| back-neutral | 0,05 / 0,16 m | 0,04 m | 0,00 m | 0,03 m | 1,0° / 3,6° |
| head-down-neutral | 0,05 / 0,10 m | 0,04 m | 0,01 m | 0,02 m | 2,0° / 5,8° |
| sit-neutral | 0,07 / 0,19 m | 0,04 m | 0,01 m | 0,06 m | 1,1° / 5,0° |

Kamera 1 m poniżej lotu (patrzy w górę o 13°): w górę 0,10 m, głębia 0,12 m, kurs bez zmian. Pochylenie
kamery zdejmuje poziomowanie; jej wysokości nie znamy.

**Pomiar 2: prawdziwy detektor**, rendery z obrotem z 3.8 czytane jako flyer obracający się w miejscu o 15° na
klatkę (150° na sekundę, dużo szybciej niż w locie):

| Pozycja | kurs: mediana | klatki z błędem > 30° | pochylenie: mediana / maks |
|---|---|---|---|
| belly-neutral | 6° | 1 z 23 | 14° / 38° |
| back-neutral | 7° | 3 z 24 | 5° / 17° |
| sit-neutral | 2° | 0 z 24 | 2° / 5° |
| head-down-neutral | 3° | 0 z 24 | 5° / 9° |

Pojedyncze klatki odstające wycina punkt Toru: bierze obrót klatki najbliższej wszystkim pozostałym z pół
sekundy, nie średnią. Kąty Pozycji po obu poprawkach nie pogorszyły się (ta sama pętla co w 3.8: mediany
o 0–2° niższe, udziały błędów > 30° i skoków między klatkami w granicach 2 pp).

**Pomiar 3: rolka ze stałą kamerą** (`DeuJJsXMQuy`, 14 s, cała komora w kadrze, dynamiczny lot głową w dół;
jedna etykieta „Neutral Head Down” na całość). Detektor jest pewny w 81 ze 142 klatek. Skala dopasowania
(85–119 px na metr) zgadza się z szerokością komory w kadrze (ok. 486 px na 4,27 m), więc metry są metrami.
Tor: krążenie do 1,5–1,7 m od osi, wysokość od 1,0 m do 5,6 m, kurs w pierwszych dwóch sekundach rośnie
płynnie o ok. 190° na sekundę. Na dole przelotu awatar kładzie się płasko, na górze stoi głową w dół, choć
etykieta jest jedna: robi to pochylenie ciała w punktach. W zestawieniu 12 chwil „film obok awatara” miejsce
w komorze i ułożenie wyglądają zgodnie; to ocena na oko, nie pomiar.

**Pomiar 4: rolka z bliska** (`DfPGcMFtRTM`, lot na brzuchu, kamera z szerokim kątem tuż przy flyerze, dwa
odcinki „Neutral Belly”). W 9 z 12 chwil „film obok awatara” kierunek i ułożenie zgadzają się (także nogi
i ręce w ujęciach z boku). W 3 awatar jest tyłem zamiast przodem do kamery: flyer leci tam prosto na kamerę,
obrys ciała w obie strony jest prawie ten sam, a perspektywa założona dla 4,2 m jest słabsza niż prawdziwa
przy kamerze z 1,5–2 m. Dwa szybkie pomysły sprawdzone bez skutku:

- *Pewność twarzy jako dowód „przodem do kamery”.* Na tej rolce odwrócone klatki mają twarz pewną (nos 0,88,
  oczy 0,93), ale na renderach awatara w kasku detektor daje nos i oczy z pewnością 0,6–1,0 także od tyłu
  (cały obrót z 3.8), a na rolce z kaskiem pełnym medianę 0,72 bez względu na kierunek. Pewność nie mówi,
  z której strony widać głowę.
- *Odległość kamery dobrana po koszcie dopasowania* (1,2 / 1,8 / 2,5 / 4,2 / 8 m i bez perspektywy, odcinek
  0,5–9 s): suma kosztu jest płaska (0,90–1,37, najniższa bez perspektywy), a klatek z twarzą od kamery jest
  12–18 z 67 przy każdej odległości. Reszta dopasowania (11–12 px) zagłusza różnicę, którą daje perspektywa.

Zostaje do sprawdzenia ciągłość w dłuższym oknie (odwrócenie trwa tu 0,5–1 s) i druga kamera.

Pochylenie w punktach narasta płynnie: do 10° odpada jako szum dopasowania (na renderach z 3.8 mediana 2–5°
w pozycjach pionowych, 14° na brzuchu), od 30° liczy się w całości.

**Granice.** Sufit lotu studia to 4,5 m: 9 z 28 punktów tej rolki stoi na nim, bo prawdziwa komora jest wyższa.
Kamera musi stać i nie przybliżać. Głębia zależy od założonej odległości kamery. Luki w wykrywaniu (tu 43 %
klatek) Tor przechodzi interpolacją. Z jednej kamery obrys ciała jest ten sam dla dwóch obrotów (lustro
względem płaszczyzny obrazu); rozstrzygają etykiety lewa/prawa z detektora, więc gdy myli je przez cały
odcinek, awatar jest obrócony lustrzanie. Tego na rolce nie zmierzono.

### 3.10 Ruch ciała w Torze: skąd sztywność i co ją zdejmuje (2026-11-10/11)

Właściciel po obejrzeniu Toru w studiu: „ciało jest bardzo sztywne, a na filmie jest gibkie: ruszają się ręce,
przesuwa się głowa”. Trzy pomiary.

**1. Gdzie ginie ruch** (rolka z bliska `DfPGcMFtRTM`): w dopasowaniach klatek prawa ręka chodzi o 46–60°,
biodra i kolana o 29–81°, a w Torze o 0°: bramka pewności (mediana odcinka < 0,5) wycinała cały staw na cały
odcinek, mediana z pół sekundy spłaszczała resztę.

**2. Prawda z ruchem** (`work/e23_truth.mjs`, `render-truth.mjs`): awatar na brzuchu leci po znanym Torze
i rusza barkami, łokciami, biodrami, kolanami, głową i kręgosłupem (amplitudy 8–30°, okresy 1,5–4 s),
61 klatek z playera, detektor pewny w 98 %.

- Kąt po kącie dopasowanie oddaje ok. jedną czwartą amplitudy (zgodność przebiegu r = 0,26), a położenia
  rąk i nóg w układzie ciała wychodzą dalej od prawdy (29 i 26 cm) niż ciało, które nie rusza się wcale
  (21 i 16 cm), przy reszcie w obrazie 4 cm. Jedna kamera nie widzi głębi: obraz się zgadza, 3D nie.
  Luźniejsze dopasowanie (słabszy wzorzec, słabsze śledzenie) pogarsza to do 40–60 cm.
- Wniosek: celem Toru jest zgodność z filmem widzianym kamerą filmu, a głębię kończyn może poprawić tylko
  nowy dowód (punkty 3D, druga kamera), nie strojenie.

**3. Miara zgodności z filmem** (`work/e26_film_error.mjs`): awatar z Toru rzutowany z powrotem założoną
kamerą na wykryte punkty klatki, RMS w cm przy flyerze. Działa na każdym filmie, bez prawdy.

| | render z ruchem | rolka z bliska | rolka z całą komorą |
|---|---|---|---|
| same dopasowania klatek (sufit) | 4 cm | 6 cm | 6 cm |
| Tor wcześniej (co 0,5 s, mediana, bramka, próg pochylenia) | 12 cm, ręce 15 | 28 cm, ręce 37 | 58 cm, tułów 51 |
| Tor teraz (co 0,1 s, kąty ważone pewnością, całe pochylenie, granica tylko na szybie) | 5 cm, ręce 5 | 13 cm, ręce 17 | 11 cm, ręce 15 |

Co ile kosztowało: próg pochylenia ciała 4 cm (render), punkty co 0,5 s zamiast 0,2 s 3 cm (render), a na
prawdziwych rolkach punkty co 0,2 s zamiast 0,1 s 4–7 cm (lot jest szybszy, a dopasowania sąsiednich klatek
mniej zgodne); przycinanie do granicy lotu studia 30 cm na rolce z wysoką komorą; położenie z mediany trzech
klatek zamiast z najbliższej 7 cm na tej samej rolce.

Zostaje: ręce 15–17 cm na rolkach (wygładzanie niezgodnych klatek i ciążenie ku wzorcowi), odwrócenia
przód–tył z 3.9 i głębia kończyn. Kandydat na nowy dowód: `Wholebody3d` z rtmlib (RTMW3D-x, punkty z głębią,
plik 369 MB z Hugging Face) — niepobrany, czeka na zgodę właściciela; przed użyciem sprawdzić na renderach
z prawdą, czy głębia punktów zgadza się dla ciała poziomego i odwróconego.

### 3.11 Model 3D (RTMW3D-x): głębia kończyn nie, kierunek głowy tak (2026-11-10, noc)

Właściciel zgodził się na pobranie `rtmw3d-x_8xb64_cocktail14-384x288-b0a0eab7_20240626.onnx` (369 MB,
`huggingface.co/Soykaf/RTMW3D-x`, SHA-256 `4a289c0e…85ebcd`). Pytanie z 3.10: czy punkty z głębią poprawią
głębię rąk i nóg oraz odwrócenia przód–tył z 3.9.

**Licencja.** Karta na Hugging Face podaje Apache-2.0, kod w MMPose (`projects/rtmpose3d`) też. Konfiguracja
treningu (`cocktail14`) wymienia jednak m.in. H3WB na Human3.6M, zbiorze udostępnianym tylko do badań, oraz
UBody i InterHand2.6M (ich warunków nie sprawdzałem). Model pracuje tu lokalnie i nie trafia do aplikacji; przed
usługą dla klientów trzeba to sprawdzić osobno (nie znalazłem oświadczenia OpenMMLab o licencji samych wag).

**Błąd w rtmlib 0.0.16.** `RTMPose3d.postprocess` dzieli kosz głębi przez 192 (połowa wysokości wejścia), a model
ma oś głębi 288 (`input_size=(288, 384, 288)`, wyjście 576 koszy przy podziale 2), więc środek to 144. Skutek:
biodra wychodzą 0,54 m „przed” sobą, a głębia jest ściśnięta do 0,75. `detect.py` czyta surowe kosze.

**Pomiar 1: rendery z prawdą** (obrót kamery wokół czterech stałych Pozycji po 24 klatki z 3.8 i lot z ruchem
ciała z 3.10, 61 klatek; kamera prawdy z prawdziwej pozy, związana w czasie). Błąd głębi punktu względem bioder:

| | dzisiejsze dopasowanie 2D | model 3D (najpewniejszy z 4 obrotów obrazu) | zgodność przebiegu r, skala |
|---|---|---|---|
| brzuch | 24 cm | 50 cm | 0,27, 0,11 |
| plecy | 38 cm | 48 cm | 0,48, 0,20 |
| siad | 6 cm | 40 cm | 0,16, 0,08 |
| głowa w dół | 10 cm | 28 cm | 0,18, 0,12 |
| lot z ruchem | 21 cm | 43 cm | 0,23, 0,11 |

Model nie odróżnia, która strona ciała jest bliżej (z boku lewy i prawy bark dostają tę samą głębię), a jego
rozkłady głębi są płaskie (szczyt 0,06–0,19 przy 0,6–0,9 dla położenia w obrazie). **Głębi rąk i nóg z niego nie
bierzemy.**

**Pomiar 2: który koniec ciała jest bliżej.** Punkty na osi ciała (lewa i prawa uśrednione) zgadzają się
z prawdą w 31–75 % klatek i są odwrócone w 0–10 %: za słabo, żeby im ufać zawsze. Sama głowa (średnia głębi
nosa, oczu i uszu względem bioder, mediana z trzech klatek) przy odczycie co najmniej 0,35 m: 10 z 10 na
renderach (brzuch 3, plecy 3, lot z ruchem 4), a przy 0,30 m na locie z ruchem już tylko 4 z 10.

**Pomiar 3: prawdziwa rolka z bliska** (`DfPGcMFtRTM`). W 37 dopasowanych klatkach zbliżenia flyer leci głową do
kamery (widać twarz). Dzisiejsze dopasowanie kładzie go głową od kamery w 15 z nich, bo to odwrócone rozwiązanie
jest w obrazie tańsze (koszt 0,004 wobec 0,011). Model 3D stawia głowę 0,35–0,60 m przed biodrami w 41 z 42
wykrytych klatek zbliżenia (mediana 0,52 m); jedna jest słaba (−0,27 m) i ginie w medianie z sąsiadami.

**Co weszło do narzędzia.**

- `detect.py`: każda klatka dostaje `z` (głębia 17 punktów COCO, metry do kamery od bioder). Model czyta
  ramkę flyera w czterech obrotach obrazu, liczy się najpewniejszy. Koszt: 1,2 → 2,0 s na klatkę.
- `fit.mjs`: gdy głowa jest co najmniej 0,35 m przed biodrami albo za nimi, dopasowanie leżące odwrotnie płaci
  stałą cenę (0,05 w jednostkach kosztu). To wybór między rozwiązaniami rysującymi ten sam obraz, nie nowy
  człon dopasowania: kątów nie zmienia.
- `fit.mjs`, śledzenie: obrót ciała o ponad 60° między sąsiednimi klatkami kosztuje 0,015. Bez tego klatka,
  której odwrócony bliźniak był tańszy o włos, leżała odwrotnie przez 0,1–0,2 s.

**Wynik.**

| | przed | po |
|---|---|---|
| rolka z bliska: klatki zbliżenia z awatarem tyłem do kamery | 15 z 37 | 0 z 37 |
| rolka z bliska: zgodność Toru z filmem (miara z 3.10) | 13 cm, ręce 17 | 11 cm, ręce 9 |
| rolka z całą komorą (`DeuJJsXMQuy`): zgodność Toru z filmem | 11 cm, ręce 15 | 8 cm, ręce 9 |
| rendery z prawdą: błąd głębi, klatki odwrócone | jak w tabeli wyżej | bez zmian; plecy 38 → 33 cm, odwrócone 14 → 9 % |

Na rolce z całą komorą model jest pytany tylko w 5 z 81 klatek (flyer mały, głowa rzadko wyraźnie przed
biodrami); poprawę daje tam cena za nagły obrót (6 klatek leży inaczej niż przedtem). Na oko w tym kadrze nie
widać, w którą stronę zwrócony jest awatar, więc tu zostaje sama miara.

**Odrzucone po drodze.** Cała oś ciała z progiem 0,1 m: plecy 14 → 0 % odwróconych, ale siad 0 → 11 %, a lot
z ruchem 21 → 38 cm błędu głębi (model myli się na naszym awatarze częściej niż dopasowanie). Stąd sama głowa
i wysoki próg: na renderach model jest pytany w 0–3 klatkach na zestaw i niczego nie psuje.

**Granice.** Wszystkie mocne odczyty na obu rolkach mówią „głowa bliżej”; przypadku „głowa dalej” na prawdziwym
filmie nie sprawdziłem (na renderach oba znaki występują i są trafne). Gdy model nie jest pewny, odwrócenie
nadal może się zdarzyć i trzyma je tylko ciągłość. Głębia kończyn zostaje taka jak w 3.10: jedna kamera jej
nie widzi, a ten model też nie. Skrypty pomiaru: `work/e27`–`e37` (poza repo).

### 3.12 Dziury w wykrywaniu, inne filmy i co zostało (2026-11-10/11, noc)

Właściciel po obejrzeniu rolek w studiu: „nad tym filmem możesz jeszcze popracować”, „może powinno być więcej
waypointów, to też powinno być dostosowane”, a o tutorialu RealFly: „tu jesteś niedokładny” i „jak się zmieni
kamera na filmie, to twoja też się powinna zmieniać”.

**Rolka z całą komorą (`DeuJJsXMQuy`): skąd przeskoki.** Punktów nie brakowało (jeden co 0,1 s), brakowało
klatek: detektor był pewny w 81 ze 142, w 42 widział flyera słabo (wynik 0,3–0,5), a w 19 go zgubił (flyer pod
sufitem na tle świateł, wynik ok. 0,2). W dziurach punkt Toru kopiował najbliższą klatkę: 26 kroków w miejscu,
a potem skok w jednym kroku, największy 3,3 m w 0,1 s.

Zmiany w `draft.mjs` i `path.mjs`:

- punkt Toru stoi tylko tam, gdzie jest klatka (w obrębie połowy kroku); przez dziurę player leci sam;
- Tor bierze klatki od wyniku 0,3 (szkice Pozycji zostają przy 0,5);
- klatka leżąca ponad 0,8 m od mediany sąsiednich (±0,25 s) odpada. Na tej rolce to 7 klatek, wszystkie słabe:
  szkielet z nogą „dociągniętą” do siatki daje skalę 2–3 razy za dużą i przesuwa flyera o 1,3–2,7 m.

| rolka z całą komorą | przed | po |
|---|---|---|
| kroki w miejscu | 26 | 0 |
| największa prędkość między punktami | 33 m/s | 11 m/s |
| dziury w Torze (bez punktów) | 0 (zapchane kopiami) | 14, najdłuższa 4,3–5,0 s |
| zgodność z filmem na pewnych klatkach (miara z 3.10) | 8 cm | 10 cm |

Rolka z bliska po tych samych zmianach: 11 → 9 cm, w zbliżeniach nadal bez awatara tyłem (1 klatka z 56).
Miara musi liczyć kamerę z tych samych klatek co szkic; liczona z samych pewnych dała pozorne 22 i 34 cm.

**Co zostało na tej rolce.** Kurs skacze o ponad 60° między sąsiednimi punktami 13 razy w 14 s. To pomyłki
przód–tył przy ciele pionowym; głowa nie jest tam wyraźnie przed biodrami, więc model 3D nie jest pytany,
a cena za nagły obrót (3.11) nie wystarcza. Pomysł: wybór między dopasowaniem a jego lustrzanym bliźniakiem dla
całego odcinka naraz (najkrótsza droga obrotów), nie klatka po klatce. Flyer pod sufitem pozostaje niewykryty;
pomysł: drugie przejście modelu pozy po ramce przewidzianej z sąsiednich klatek, bez detektora osób.

**Inne filmy z dysku.** `DfYEnqbBTEo` to skoki z samolotu, `DffMMkzhbhw` ma dwóch flyerów naraz (narzędzie
bierze największą pewnie widzianą osobę, więc tożsamość by się mieszała), `DfgpdmFvSm8` to ciemna sylwetka pod
światło. Tutorial RealFly (`W_gkJxJ_eFM`, 1080p, czerwony kombinezon) ma flyera dużego i wyraźnego, ale film
jest montowany z kilku kamer (cięcia i przenikania co 2–9 s). Policzone trzy ujęcia z kamery bocznej:
14,4–17,2 s (back-neutral), 18,8–22,1 s (back-up), 34,5–38,7 s (back-down): 129 klatek, wszystkie pewne,
reszta dopasowania 3,6 cm, Tor płynny (kurs skacze najwyżej o 7°).

**RealFly: ocena właściciela „niedokładny”.** Na zrzucie z 36,5 s flyer leży ukosem (głowa nisko, nogi wysoko,
na oko 25–30°), a awatar prawie poziomo. Niesprawdzona hipoteza: `flightPath` uznaje pochylenie wspólne
wszystkim klatkom za pochylenie kamery i je zdejmuje, a tu flyer trzyma ten sam kurs przez całe ujęcie, więc
jego prawdziwe pochylenie znika razem z nim. Do sprawdzenia: poziomować tylko wtedy, gdy kurs zmienia się na
tyle, żeby dało się odróżnić kamerę od ciała. Druga rzecz to montaż: Tor ma jedną założoną kamerę, a film
przeskakuje między kamerami; w przerwach między ujęciami awatar leci po prostej, gdy film pokazuje inne ujęcie.

**Wymaganie właściciela (do zrobienia).** Gdy na filmie zmienia się kamera, widok awatara w studiu ma się
zmieniać razem z nią: każde ujęcie ma mieć własną kamerę i własną perspektywę. Dziś jest jedna założona kamera
na cały film (`FILM_CAMERA`), a cięcia są poza zakresem narzędzia.

### 3.13 Kamera filmu z pionów komory i co dalej z wiernością ciała (2026-11-11)

Prośba właściciela: lot w studiu ma odzwierciedlać film „jak najdokładniej” (wysokość, położenie, głowa, ręce,
wygięcie pleców), film da się przyciąć do odcinka, oba grają obok siebie, a kamera 3D zmienia się razem z kamerą
filmu. Do tego: przedyskutować z drugim modelem (Opus), czego do tego brakuje, i poszukać narzędzi.

**Poziomowanie zdejmowało prawdziwy skos (hipoteza z 3.12 potwierdzona).** Na trzech ujęciach RealFly
`flightPath` zdejmował 13,5° pochylenia widocznego w kadrze. W ujęciu 34,5–38,7 s dopasowanie widziało 14,7°
skosu, a szkic miał 1,2°. Przechył kamery w tych ujęciach to 0° (niżej), więc cały ten skos jest flyera.

**Na RealFly kamera się rusza.** To, co w 3.12 wyglądało na przenikania (8,9–10,7 s, 11,7–13,5 s), jest jedną
szerokokątną kamerą, która podnosi się z widoku z boku do patrzenia w górę tunelu i wraca. W ujęciach
„back up” i „back down” idzie za flyerem: 9° → 35° i 34° → 9°. Flyer zostaje wtedy w środku kadru, więc Tor
trzymał go na stałej wysokości.

**Pomiar: punkt zbiegu pionów komory.** Odcinki z LSD (OpenCV), punkt zbiegu przez RANSAC ważony długością:

| film | zgodna część długości linii | odczyt |
|---|---|---|
| RealFly, kamera podnosząca się | 0,38–0,70 | 3° → 71° → 3°, płynnie, przechył 0…−6° |
| rolka z całą komorą (telefon, stoi) | 0,73 | 11° stale, skok między klatkami 0,1° |
| rolka z bliska | 0,23–0,34, czasem ponad 0,5 | skoki o dziesiątki stopni: to nie są piony komory |

Sam udział zgodnych linii nie odróżnia dobrego odczytu od złego (na rolce z bliska 22 klatki z udziałem ponad
0,5 skaczą o 9° w medianie). Odróżnia go zgodność z sąsiednią klatką i to, że kamera nie leży na boku; stąd
bramki w `path.mjs` (`SURE`) i próg połowy klatek ujęcia.

**Ogniskowa z obrotu kamery.** Homografia tła między sąsiednimi klatkami (ORB, RANSAC) i wzór ze sklejania
panoram (`focalsFromHomography`). Każde z dwóch oszacowań z osobna skacze dwukrotnie (350–1050 px przy
szerokości 960), ich średnia geometryczna trzyma się w granicach 530–575 px. RealFly: 81° w poziomie, czyli
kamera ok. 2,75 m od flyera, tuż za szybą komory o promieniu 2,13 m. Założone dotąd 4,2 m dawało ogniskową
o połowę za długą. Gdy kamera stoi, ogniskowej tak nie policzymy i zostaje założona odległość.

**Cięcia.** Siatka 4 × 4 histogramów barwy i nasycenia, różnica klatka do klatki. Na RealFly twarde cięcia
wypadły tam, gdzie ręcznie policzone ujęcia (14,3 / 17,3 / 18,7 / 22,2 / 31,6 / 34,4 / 38,7 s). Bez nowej
zależności (PySceneDetect robi to samo na OpenCV).

**Wynik na RealFly po zmianach.** Wysokość lotu 1,41–3,10 m (było 1,34–1,84), skos ciała zostaje (pitch −107°
zamiast −95° w „back neutral”). Na zrzutach „film obok awatara” awatar widziany jest z tej samej perspektywy
co flyer: wlot tunelu nad głową, zbieżne piony, ten sam skos. Rolka z całą komorą: zakres wysokości bez zmian
(0,80–6,01 m), pochylenie ciała z pomiaru kamery zamiast z poziomowania (mediana 110° wobec 122°).

**Dyskusja z Opusem (dwie rundy): co jest dźwignią dla głowy, rąk i pleców.**

- Dalsze strojenie dopasowania do 26 punktów tego nie da: punktów kręgosłupa nie ma, a miara zgodności
  z filmem (3.10) jest okrężna, bo dopasowanie minimalizuje dokładnie tę odległość.
- Kandydat pierwszy: SAM 3D Body z modelem ciała MHR. Licencja SAM pozwala na użytek komercyjny
  <https://raw.githubusercontent.com/facebookresearch/sam-3d-body/main/LICENSE>, MHR jest na Apache-2.0
  <https://github.com/facebookresearch/MHR>. Autorzy podają na własnym zbiorze trudnych póz: ciało odwrócone
  78,2 aPCK wobec 46,1 (CameraHMR), leżenie 71,4 wobec 51,3, widok z tyłu lub z boku 76,3 wobec 59,7–61,9
  <https://arxiv.org/html/2602.15989>. Na lotach w tunelu nikt go nie mierzył. Najprostsze podłączenie: jego
  punkty 3D (także łańcuch od miednicy do szyi) jako cele w `fit.mjs`, bez przeliczania obrotów stawów.
- Gdzie uruchomić: fal `sam-3/3d-body`, ok. 0,02 USD za klatkę
  <https://fal.ai/models/fal-ai/sam-3/3d-body/llms.txt>. Test na renderach z prawdą (ok. 170 klatek) to
  ok. 3,4 USD; z klatkami RealFly i rolki poniżej 6 USD. Klatki cudzych filmów wychodzą wtedy z komputera,
  więc tylko za zgodą właściciela.
- Próg decyzji: błąd rąk i nóg co najwyżej 0,7 dzisiejszego, pomyłek przód–tył nie więcej niż dziś.
- Zastrzeżenie: rendery to nasz awatar, nie człowiek. Prawdziwy wzorzec na człowieku dałby jeden lot
  właściciela nagrany dwoma telefonami naraz (dwie kamery dają głębię kończyn do porównania).
- WHAM, TRAM i GVHMR blokuje licencja SMPL (zakaz wytwarzania artefaktów do celów komercyjnych), nie tylko
  brak kontaktu stóp. Bez SMPL jest SAM-Body4D (MIT) <https://github.com/gaomingqi/sam-body4d>, ale wymaga
  10–53 GB pamięci karty; dopiero po udanym teście na pojedynczych klatkach.
- Usługa Move: nadal bez słowa o pozycjach innych niż pionowe <https://developers.move.ai/docs/pricing/>.
- Miara niezależna od dopasowania: sylwetka (render awatara wobec maski flyera). Przy stojącej kamerze maskę
  da odejmowanie tła z OpenCV, przy ruchomej mały model `u2net_human_seg` (Apache-2.0)
  <https://github.com/xuebinqin/U-2-Net>; oba najpierw do sprawdzenia na renderach (maska z kanału alfa).
- Człowiek w pętli (awatar nałożony na klatkę filmu, poprawka klatek kluczowych) jako uzupełnienie, nie zamiast.
- Skille i serwery MCP do wideo: przejrzane (rejestr skills.sh, wyszukiwanie), nic ponad wycinanie klatek
  i wykrywanie scen przez ffmpeg, które robimy sami na OpenCV.

**Fal.ai odpada (właściciel 11.11), lokalna instalacja zatrzymana.** SAM 3D Body na tym komputerze to kod
z GitHuba i 2–3 GB wag z otwartej kopii na Hugging Face (oficjalne repo `facebook/sam-3d-body-*` wymaga konta
i ręcznej zgody). Kontrola bezpieczeństwa trybu auto zatrzymała instalację obcego kodu; wraca tylko na wyraźne
„tak” właściciela. Na razie: nakładka „Nałóż film” (film w połowie przezroczysty na awatarze widzianym przez
kamerę filmu). Na RealFly z kamery filmu awatar pokrywa flyera prawie wszędzie: ręce, nogi i głowa leżą na
flyerze, tułów awatara wystaje o kilka centymetrów pod biodra flyera (głębszy „dish” niż na filmie). Rozjazd jest
więc głównie w głębi, której z tej kamery nie widać, czyli z innych ujęć studia.

**Czego ta zmiana nie naprawia.** Głowy, rąk i wygięcia pleców w głębi: to czeka na model ciała z obrazu. Kamery, która
obraca się w bok albo chodzi. Zniekształcenia szerokiego kąta. Wysokość nad kamerą to odległość razy sinus
pochylenia, więc błąd ogniskowej albo skali sylwetki o 10 % daje 10 % błędu wysokości; wysokość samej kamery
jest założona.

### 3.14 SAM 3D Body lokalnie: głębia kończyn trzy razy dokładniejsza (2026-11-11)

**Instalacja (zgoda właściciela 11.11: „instaluj SAM 3D Body lokalnie”).** Kod Meta z GitHuba (przypięty commit),
wagi `sam-3d-body-dinov3` z publicznej kopii na Hugging Face. Oficjalne repo wymaga zgody Meta, ale jego API
pokazuje publicznie wskaźniki LFS plików; wskaźnik zawiera sumę sha256, a kopie `jetjodh/…` i `mingjiexie/…` mają
wskaźniki bit w bit takie jak Meta. Po pobraniu suma bajtów zgadza się z tą z wskaźnika. Bez GPU: torch na CPU,
kilka wywołań `.cuda()` w kodzie Meta podmienione w naszym skrypcie (kod Meta bez zmian). Ramka osoby z naszego
detektora, kąt widzenia ze studia albo z `camera.py`, tylko ciało (bez dopracowania dłoni). Laptop i7-1185G7:
model wczytuje się w 11 s, klatka 18–21 s. Szczegóły uruchomienia: README, „Głębia z modelu ciała”.

**Pomiar na renderach z prawdą (157 klatek, `work/e28_depth_truth.mjs`, ta sama prawda i miary co w 3.11).**
Błąd głębi stawów awatara w cm (RMS 23 punktów, od środka bioder):

| zestaw | dziś (dopasowanie 2D w czasie) | sam SAM | dopasowanie z głębią SAM |
|---|---|---|---|
| orbita, brzuch | 24 (ręce 21, nogi 24, stopy 34) | 8 | 8 (ręce 9, nogi 8, stopy 12) |
| orbita, plecy | 38; przód–tył odwrócony w 4 % klatek, oś w 14 % | 9 | 8; bez odwróceń |
| orbita, siad | 6 | 8 | 7 |
| orbita, głową w dół | 10 | 7 | 7 |
| lot z ruchem (`dyn`) | 21; oś odwrócona w 6 % | 13 | 13 (nogi 11 wobec 21, stopy 17 wobec 31); oś w 2 % |

Lewa i prawa strona nie zamieniła się ani razu. RTMW3D-x na tych samych klatkach: 28–50 cm. Próg z 3.13 (co
najwyżej 0,7 dzisiejszego błędu, nie więcej pomyłek przód–tył) spełniony wszędzie poza siadem, który już dziś
był dobry (7 wobec 6 cm, w granicach rozrzutu kamery prawdy).

**Podłączenie: głębia jako cel w dopasowaniu, nie zamiast niego.** `fit.mjs` dostał opcję `depth` (Halpe26, metry
do kamery od środka bioder) i człon kosztu: średni kwadrat różnicy głębi stawów awatara i SAM, w tych samych
jednostkach co błąd w obrazie (m²), z wagą 0,3. Człon wchodzi też do wyboru kamery startowej, więc rozstrzyga przód
i tył mocniej niż sama głowa z RTMW3D (3.11). Wagi od 0,1 do 3 dawały na sprawdzonych orbitach 7–10 cm; przy 1
siad szedł za błędem SAM do 8 cm, przy 0,3 do 7. Kąty stawów nadal liczy nasze dopasowanie na naszym szkielecie, więc nie trzeba
przeliczać obrotów MHR na nasze stawy. Klatki bez pomiaru liczą się jak dotąd.

**Na prawdziwym filmie (RealFly, te same 129 klatek co w 3.13; SAM na co trzeciej, 43 klatki w 15 min).**
Dzisiejsze dopasowanie rozjeżdżało się z SAM w głębi o 14 cm (ręce 21, nogi 9, stopy 13), po zmianie o 5 cm
(ręce 8). Błąd w obrazie prawie bez zmian (mediana 18,1 → 18,5 px), głowa po tej samej stronie bioder co u SAM
w obu wersjach (`work/e47_film_depth.mjs`). Na zrzutach z przodu i z boku studia (`work/axis4/sheet.jpg`) ułożenie
ciała zostaje, w głębi przesuwają się ręce. Wygięcie pleców się nie zmienia: dopasowanie ma 26 punktów i żadnego
na kręgosłupie. SAM liczy cały szkielet MHR, także kręgosłup, więc to kolejna dźwignia, jeśli plecy mają iść za
filmem.

**Zastrzeżenia.** Rendery to nasz awatar na ciemnym tle, nie człowiek w kombinezonie, a na filmie nie ma prawdy,
jest tylko zgodność z SAM. Rozstrzygnie lot właściciela nagrany dwoma telefonami. Czas: pół godziny na minutę
filmu przy co trzeciej klatce (5 na sekundę); pomocnik studia SAM nie uruchamia.

### 3.15 Plecy z kręgosłupa SAM (2026-11-11, wieczór)

**Prośba właściciela:** „rób plecy z kręgosłupa SAM”.

**Wspólna miara zamiast przeliczania stawów.** Nasz kręgosłup to trzy równe odcinki (`spineA → spineB → spineC
→ szyja`), MHR ma miednicę, cztery kręgi i szyję: stawy 1, 34, 35, 36, 37 i 110 ze 127. Nazw stawów w modelu
nie ma; łańcuch wyznaczony od korzenia do stawu najbliższego punktowi „neck” (`work/e48_mhr_spine.py`).
Z obu szkieletów liczymy jedną liczbę, **wygięcie pleców**: kąt między dolną a górną trzecią odcinka miednica–szyja
(trzecie po długości), ze znakiem wokół osi bioder (`spineBend` w `fit.mjs`). U nas to suma łuku środka i góry
pleców; łuk dołu (miednica) się w niej nie mieści.

**Kalibracja na renderach z prawdą (79 klatek, co druga; `work/e49_spine_truth.mjs`).** Wygięcie MHR = −26,7° +
1,12 × nasze, r 0,85: MHR ma naturalne krzywizny kręgosłupa. Po przeliczeniu prostą SAM myli się o 6,9° (RMS),
a całe pozycje odstają: siad −9,7°, głową w dół +5,7°, brzuch +4,7°, plecy −2,5°, lot z ruchem +0,7° (±6,1°
z klatki na klatkę). Osiem innych wyborów odcinków MHR (`work/e51_spine_variants.mjs`) dało 6,7–7,7° i ten sam
układ odchyleń, więc to ocena SAM, nie definicja. Poprawka na pozycję przy pięciu pozycjach byłaby dopasowaniem
do testu, więc jej nie ma.

**Dopasowanie.** Człon kosztu: (wygięcie awatara − wygięcie z SAM po prostej)², waga 0,003 (na rad², wobec m²
obrazu). Trzy kręgi nadal szukane jako jeden łuk. Błąd wygięcia pleców w stopniach (RMS po klatkach dopasowania):

| zestaw | przed SAM | głębia SAM (3.14) | głębia i kręgosłup SAM |
|---|---|---|---|
| orbita, brzuch | 12,8 | 8,5 | 5,6 |
| orbita, plecy | 4,0 | 9,9 | 5,6 |
| orbita, siad | 4,1 | 4,5 | 5,7 |
| orbita, głową w dół | 5,7 | 4,5 | 2,7 |
| lot z ruchem | 10,1 | 10,8 | 6,9 |
| średnio | 8,6 | 8,8 | 5,8 |

Wagi 0,001 / 0,003 / 0,01 / 0,05 / 0,2 dały średnio 6,4 / 5,8 / 6,2 / 6,7 / 7,0°. Błąd głębi stawów bez zmian
(7–13 cm). Kręgosłup naprawia też to, co sama głębia popsuła na plecach (9,9 → 5,6°). W siadzie, gdzie SAM
wygięcie zawyża, jest gorzej niż przed SAM (4 → 6°).

**RealFly (te same 129 klatek, SAM z kręgosłupem na 43; `work/e52_film_bend.mjs`).** Dzisiejsze dopasowanie
wyginało plecy średnio o −23° (głęboki „dish”: w nakładce tułów awatara wystawał pod biodra flyera, 3.13), sama
głębia SAM o −16°. SAM widzi plecy prawie proste (+2°), katalog ma −2…−7°. Z kręgosłupem SAM: −7°, różnica od
SAM 25° → 9,5°, błąd w obrazie bez zmian (18,5 px). Na zrzutach (`work/axis4/plecy.jpg`) tułów od bioder do
barków jest prosty zamiast złamanego w „V”, jak na filmie przy planszy „keep your head and chest straight”.

**Zastrzeżenia.** Prawdziwe wygięcia na renderach sięgały tylko −5…29°, flyer wygina się mocniej. SAM liczony
na co trzeciej klatce filmu; resztę niesie śledzenie w czasie. Łuk dołu pleców (miednica) zostaje z dopasowania 2D.

### 3.16 Przewroty na rolce z całą komorą: SAM i dwa filtry (2026-11-11, wieczór)

**Prośba właściciela:** „puść SAM na rolce DeuJJsXMQuy”. SAM na wszystkich 123 klatkach dopasowania (pewność od
0,3), 40 min. Ogniskowej tej rolki `camera.py` nie zmierzył, więc SAM bierze swoją.

**Dwie miary.** `work/e42_turn_jumps.mjs`: obroty ciała ponad 60° między sąsiednimi punktami Toru (3.12).
`work/e55_turns_vs_sam.mjs`: obrót tułowia (oś bioder i miednica–szyja) między sąsiednimi klatkami w dopasowaniu
i u SAM; obrót ponad 60°, którego SAM nie robi (poniżej 30°), to przewrót samego dopasowania. Sam SAM obrócił
tułów ponad 60° między klatkami 4 razy, w tym raz tam i z powrotem w jednej klatce (9,9 s).

**Pierwsze podejście (sama głębia i plecy SAM, waga głębi 0,3): więcej obrotów, nie mniej.** Obrotów w Torze 15
zamiast 12, przewrotów samego dopasowania 12 zamiast 13, choć tułów odwrócony wobec SAM tylko w 10 klatkach zamiast
28, a różnica głębi od SAM 8 cm zamiast 43. Przyczyny:
- **Detektor.** W 6 klatkach (np. 2,3, 2,4 i 5,9 s, pewność 0,30–0,37) wziął zły obrót obrazu i narysował flyera
  lecącego głową w dół jako stojącego, z kostkami w siatce, 250 px pod biodrami. Dopasowanie szło za tym szkieletem
  i wracało po 0,1–0,2 s. SAM widział w tych klatkach ciało głową w dół. Filtr `upsideDown` w `draft.mjs`: klatkę,
  w której linia bioder do barków z detektora leży ponad 90° od kręgosłupa SAM w obrazie, pomija się (tylko gdy
  kręgosłup SAM leży wyraźnie w poprzek obrazu, nie wzdłuż widoku).
- **Waga głębi.** Przy 0,3 dopasowanie jeszcze przez klatkę czy dwie trzymało ułożenie odwrotne do SAM (opór
  śledzenia przed obrotem). Przy 1 już nie; przy 3 obraz traci (5,9 px). Na renderach z prawdą waga 1 daje ten sam
  błąd głębi (7–12 cm), a plecy 6,6° zamiast 5,8° (wciąż mniej niż 8,6° przed SAM). Waga pleców 0,01 nic nie dała.
- **Pojedyncza zła klatka SAM.** Filtr `samLoners`: klatka, w której tułów SAM leży ponad 90° od obu sąsiednich
  klatek SAM, gdy te zgadzają się ze sobą (do 45°), nie daje głębi ani pleców.

**Wynik na rolce (waga głębi 1, oba filtry):**

| | przed SAM | z SAM |
|---|---|---|
| przewroty samego dopasowania | 13 | 0 |
| obroty ponad 60° w Torze | 12 | 7 |
| tułów odwrócony wobec SAM | 28 ze 123 klatek | 4 ze 117 (w tym zła klatka SAM) |
| głowa po drugiej stronie bioder niż u SAM | 14 | 0 |
| różnica głębi od SAM | 43 cm | 6 cm |
| błąd w obrazie (mediana) | 5,5 px | 5,1 px |

Wszystkie 6 obrotów ponad 60° między klatkami, które zostały, robi też SAM: to ruch flyera. Nagranie przed i po
w połowie prędkości: `work/axis5/przewroty.webm`. RealFly z tymi wagami: plecy −6° (SAM +2°, przed SAM −23°),
różnica głębi od SAM 3 cm, obraz 19,2 px (przed SAM 18,1), bez przewrotów przed i po.

### 3.17 Wygładzenie Toru z filmu (2026-11-11, noc)

**Prośba właściciela:** „jest dużo lepiej, trzeba tylko popracować nad wygładzeniem całości, żeby już nie było
przeskoków”.

**Miara: Tor tak, jak go gra player.** `work/e58_jumps.mjs` i `e59_smooth.mjs` próbkują `sampleClip` 60 razy na
sekundę: przyspieszenie, tempo obrotu ciała, najszybszy staw; na locie z ruchem (`dyn`) także błąd wobec
prawdziwego Toru. `e60_turns_kept.mjs`: czy Tor obraca się tyle co SAM w odcinkach 0,3 s (żeby wygładzenie nie
zjadło prawdziwego ruchu). `e61_place_off.mjs`: o ile piksele w kamerze filmu Tor odchodzi od flyera.

**Trzy źródła przeskoków.**
1. **Player.** Każdy punkt szkicu ma własne kąty, więc player brał każdy odcinek 0,1 s za zmianę Pozycji: obrót
   składał z kursu i obrotu „z pozycji na pozycję”, liczonego z przodu ciała. U ciała głową w dół przód stoi
   prawie pionowo i jego kurs skacze; obie części kręciły się wtedy przeciwnie i awatar robił prawie pełny obrót
   między punktami odległymi o 33° (4052°/s na rolce). Do tego wygładzanie na krańcach odcinka zatrzymywało stawy
   i obrót w każdym punkcie, 10 razy na sekundę. Teraz (`sampleClip`): gdy oba punkty mają tę samą Pozycję
   z katalogu, a różnią się kątami, ciało obraca się najkrótszą drogą między zapisanymi orientacjami, a stawy idą
   równo. Odcinki zmieniające Pozycję (beczka belly–back) i punkty bez własnych kątów grają jak dotąd.
2. **Odległość od kamery.** Liczona z wielkości sylwetki, drżała: na rolce przyspieszenie 25 m/s² w medianie, na
   locie z ruchem 26 wobec prawdziwych 1,4. Wygładzenie całego położenia (σ 0,4 s) uspokajało, ale awatar odchodził
   od flyera na filmie o 39 px (do 104). Teraz `waypointAt` wygładza osobno: odległość wzdłuż promienia od kamery
   filmu σ 0,4 s, kierunek od kamery σ 0,07 s, tylko w obrębie ujęcia. Klatki bez zmierzonej kamery dostają
   założoną (`from` w `assumed`).
3. **Obrót z szerokiego okna.** Szersze okno obrotu zjadało prawdziwe szybkie obroty (SAM widzi na rolce 61 obrotów
   ponad 60° w 0,3 s; przy σ 0,5 s Tor robił z nich 37 %), a uśrednianie wokół „środkowej” klatki rozjeżdżało się
   przy kręceniu. Obrót słucha klatek z ±0,15 s, σ 0,1 s. Szersze okno stawów (0,1 s) dawało nowe skoki w starym
   playerze i 0,4° więcej błędu wobec prawdy; zostaje 0,07 s.

**Wynik:**

| | przed | po |
|---|---|---|
| rolka: przyspieszenie, mediana / maks. | 25 / 499 m/s² | 11 / 312 m/s² |
| rolka: tempo obrotu, 99 % / maks. | 1171 / 4052°/s | 838 / 885°/s |
| rolka: najszybszy staw, maks. | 497°/s | 344°/s |
| rolka: obroty SAM ponad 60° zachowane | 110 % | 110 % |
| rolka: awatar od flyera w obrazie, mediana / 90 % | 0 / 1 px | 3 / 10 px |
| lot z ruchem: przyspieszenie (prawda 1,4) | 26,2 m/s² | 2,4 m/s² |
| lot z ruchem: błąd tempa obrotu / obrotu / stawów | 51°/s / 15,2° / 12,9° | 43°/s / 15,0° / 12,9° |
| RealFly: przyspieszenie maks. | 182 m/s² | 23 m/s² |

**Co trafi na produkcję.** Zmiana w `src/anim/clip.js` gra inaczej tylko odcinki, w których dwa sąsiednie punkty
mają tę samą Pozycję i różne kąty (`tune`). W lokalnej kopii bazy żaden ręczny Tor takich nie ma; Tor, w którym
ktoś nastroił kąty na kolejnych punktach tej samej Pozycji, przejdzie między nimi równo zamiast z hamowaniem.

### 3.18 SAM 3D Body na każdej klatce wobec co trzeciej (2026-11-14)

**Pytanie (plan aplikacji „Wideo”, Task 6).** Czy SAM na każdej klatce z detekcji daje wyraźnie lepszy szkic niż SAM na co trzeciej,
czy wystarczy `SAM_EVERY = 3` (trzy razy mniej czasu)? Reguła z planu: `SAM_EVERY = 1` tylko gdy „co klatkę” obniża
medianę błędu głębi albo kątów o co najmniej 10 % albo usuwa przewrót dopasowania, którego „co trzecia” nie usuwa.

**Jak mierzone.** Wszystko przez dzisiejszy kod (`fit.mjs`: waga głębi 1, waga pleców 0,003; `draft.mjs` z filtrami `upsideDown`
i `samLoners`). Do dopasowania idzie głębia **i kręgosłup** SAM, tak jak w `draft.mjs`. Klatki bez SAM dopasowuje śledzenie w czasie
(`fitSequence`), a mierzone są wszystkie dopasowane klatki, także te bez SAM. „Co 3” to klatki z SAM o numerze `i % 3 == 0`
(na filmach: co trzecia z listy klatek z detekcji, od pierwszej).

1. **Rendery z prawdą** (te same zestawy, prawda i kamera prawdy co 3.14–3.16: 4 orbity po 24 klatki, 15° na klatkę, i lot z ruchem `dyn`, 155 klatek).
   Błąd głębi stawów (23 punkty od środka bioder) i błąd kątów stawów dopasowania wobec kątów prawdziwej pozy (`TUNABLE`; „widoczne” = 7 kątów,
   które widać z punktów 2D, jak w `loop-check.mjs`). SAM policzony od nowa na wszystkich 157 renderach (sam kręgosłup miał dotąd tylko co drugi).
2. **Film `W_gkJxJ_eFM` 7–38 s** (cały zakres, bez podzakresu): 152 klatki, detekcja co 5 klatek (5 na s), segmenty `7-17:back-neutral,18-29:back-up,30-38:back-down`.
3. **Rolka `DeuJJsXMQuy`** (cała, 0–14,1 s, 123 klatki od pewności 0,3, 10 na s, komora cała): SAM z 3.16 (każda klatka), nie liczony drugi raz.
   Bez ogniskowej z `camera.py` (jak w 3.16).
   Przewroty liczone wobec SAM z każdej klatki jako sędziego, dla obu wariantów (`e55`: obrót tułowia dopasowania ponad 60° między sąsiednimi klatkami,
   którego SAM nie robi, poniżej 30°; `e54`: tułów dopasowania odwrócony wobec SAM o ponad 90°; `e42`: skoki kierunku i obroty ponad 60° w Torze).

**Wynik 1: rendery z prawdą** (`work/t6/truth-result.txt`; „co 2” dla porównania):

| SAM | klatek | mediana błędu głębi (cm) | RMS głębi (cm) | mediana błędu kąta, wszystkie (°) | mediana błędu kąta, widoczne (°) | klatki z głębią odwróconą |
|---|---|---|---|---|---|---|
| każda klatka | 155 | 5,2 | 9,7 | 1,9 | 9,2 | 0 |
| co 2 | 155 | 5,1 | 14,0 | 1,7 | 7,7 | 1 |
| co 3 | 155 | 5,2 | 15,7 | 1,5 | 7,3 | 0 |

Mediana głębi bez zmiany (0 %), mediany kątów **gorsze** przy każdej klatce (nie lepsze o 10 %). Odwróconej głębi i klatek „wrongWay” nie ma w żadnym wariancie
(poza jedną klatką przy „co 2”). Jedyna różnica to ogon: RMS głębi spada o 38 % (15,7 → 9,7 cm), bo przy „co 3” kilka pojedynczych klatek
orbit odjeżdża daleko (RMS 27 cm na orbicie z plecami, 14 cm na brzuchu), a przy każdej klatce nie. Orbita „co 3” to SAM co 45° obrotu kamery, więc to mocny test;
reguła planu liczy jednak mediany, nie RMS.

**Wynik 2: filmy** (liczby przewrotów wobec SAM z każdej klatki; „inne przesunięcie” = klatki `1::3` i `2::3` zamiast `0::3`):

| film | SAM | klatek SAM | obrót > 60° tylko w dopasowaniu | tułów odwrócony wobec SAM (> 90°) | skoki kierunku > 60° w Torze | czas SAM (19 s/klatkę) |
|---|---|---|---|---|---|---|
| W_gkJxJ_eFM 7–38 s | każda klatka | 152 | 1 (34,0 s) | 2 klatki (34,0–34,2 s) | 2 | 48 min |
| | co 3 | 51 | 1 (22,6 s) | 0 | 2 | 16 min |
| | co 3, przesunięcie 1 / 2 | 51 / 51 | 0 / 0 | 0 / 0 | – | 16 min |
| DeuJJsXMQuy 0–14,1 s | każda klatka | 123 | **1** | **1** | 6 | 39 min |
| | co 3 | 41 | **10** | **8** | 16 | 13 min |
| | co 3, przesunięcie 1 / 2 | 41 / 41 | **17 / 13** | **14 / 9** | – | 13 min |

Na `W_gkJxJ_eFM` (flyer leci spokojnie, jeden kierunek) każda klatka niczego nie usuwa: po jednym przewrocie w obu wariantach, w innych miejscach;
na dwóch innych przesunięciach „co 3” nie ma ich wcale. Na `DeuJJsXMQuy` (rolka z koziołkami, 10 klatek na s, obroty tułowia do 140° na 0,1 s)
„co 3” zostawia 10–17 przewrotów samego dopasowania, a każda klatka tylko 1 (dalej 8 obrotów ponad 60° robi też SAM, to ruch flyera).
Przewroty „co 3” siedzą tam, gdzie klatka bez SAM leży między dwiema klatkami SAM obróconymi o ponad 100°: śledzenie nie ma głębi, która rozstrzyga przód i tył.

**Decyzja: `SAM_EVERY = 1`.** Reguła planu jest spełniona drugim warunkiem (usuwa przewroty, których „co trzecia” nie usuwa) na rolce `DeuJJsXMQuy`
(10 → 1 przewrotów, 8 → 1 klatek z tułowiem odwróconym; przy innych przesunięciach 17 i 13 → 1). Pierwszy warunek (mediana o 10 %) nie jest spełniony ani na renderach, ani na `W_gkJxJ_eFM`.
Koszt: trzy razy dłużej (ok. 19 s na klatkę, 10 klatek na s: ok. 3 min na sekundę filmu przy detekcji 10/s, 1 h 40 min na 31 s lotu; przy detekcji 5/s dwa razy mniej). Dla spokojnych filmów
(takich jak `W_gkJxJ_eFM`) „co trzecia” wystarcza, więc `job.every = 3` zostaje opcją zlecenia (aplikacja mówi wtedy wprost, że przewroty są możliwe przy szybkich obrotach).

**Czego nie zmierzono.**
- Jednej rolki z koziołkami (`DeuJJsXMQuy`) i jednego spokojnego filmu (`W_gkJxJ_eFM`): wniosek o tym, kiedy „co 3” nie wystarcza (obroty ponad 60° na 0,1–0,2 s), opiera się na jednej rolce. Nie sprawdzono pośrednich gęstości (co 2) na filmach, ani automatycznego wyboru gęstości z tempa obrotu.
- Pasek zgodności i ocena oka właściciela („awatar pokrywa flyera”): tylko liczby przewrotów, bez oglądania nakładki.
- Odtworzenie 3.16 na `DeuJJsXMQuy` z każdą klatką dało dziś 1 przewrót samego dopasowania i 114 punktów Toru, w 3.16 było 0 i 113: kod `fit.mjs` / `draft.mjs` poszedł dalej. Porównanie „co 1” wobec „co 3” jest zrobione dzisiejszym kodem po obu stronach.
- Detekcja na rolce to 10 na s, na `W_gkJxJ_eFM` 5 na s: „co 3” to więc 3,3 i 1,7 klatki SAM na sekundę; czas filmu w sekundach nie jest porównywalny między nimi.
- Rendery z prawdą: awatar na ciemnym tle, nie człowiek w kombinezonie (zastrzeżenie z 3.14).

**Polecenia** (z `tools/pose-from-video`, wszystko w `work/t6/`; skrypt `work/t6/run-sam.sh` robi punkty 1–2 z wznawianiem):

    # SAM co klatkę: rendery (sam1/ zasiany co drugim z work/sam3d/out2), potem film
    cp work/sam3d/out2/*.json work/t6/sam1/
    body3d/venv/bin/python work/e43_sam3d_local.py --out work/t6/sam1 --every 1
    body3d/venv/bin/python body3d.py work/W_gkJxJ_eFM.mp4 --keypoints work/W_gkJxJ_eFM.keypoints.json \
        --camera work/W_gkJxJ_eFM.camera.json --ranges 7-38 --every 1 --out work/t6/W_gkJxJ_eFM.body3d.json
    # rendery z prawdą: dopasowanie z SAM co 1 / 2 / 3 i błędy (1,5 min)
    node work/t6/measure-truth.mjs > work/t6/truth-result.txt
    # filmy: katalogi work/t6/film/<film>-<n> z kopią keypoints i body3d.json bez klatek poza „co n”, potem
    node draft.mjs work/t6/film/Deu-3/DeuJJsXMQuy.keypoints.json --poses work/catalog.json \
        --segments 0-14.1:head-down-neutral --out-dir work/t6/film/Deu-3
    node draft.mjs work/t6/film/W-3/W_gkJxJ_eFM.keypoints.json --poses work/catalog.json \
        --segments 7-17:back-neutral,18-29:back-up,30-38:back-down --out-dir work/t6/film/W-3
    # przewroty, sędzią SAM z każdej klatki
    node work/e55_turns_vs_sam.mjs work/t6/film/Deu-1/DeuJJsXMQuy.body3d.json work/t6/film/Deu-3/DeuJJsXMQuy.fits.json
    node work/e54_facing.mjs       work/t6/film/Deu-1/DeuJJsXMQuy.body3d.json work/t6/film/Deu-3/DeuJJsXMQuy.fits.json
    node work/e42_turn_jumps.mjs   work/t6/film/Deu-3/DeuJJsXMQuy.clips.json

Czas pomiaru: SAM na 79 renderach i 152 klatkach filmu 1 h 16 min (19–20 s na klatkę), reszta to minuty.

## 4. SMPL → nasze stawy i orientacja ciała

### 4.1 Co daje SMPL

- `smplx` (D-kod): `SMPL.NUM_JOINTS = 23` stawów poza korzeniem; `global_orient` kształtu B×3 i `body_pose`
  B×(J·3), oba w **osiowo-kątowej** postaci (przetwarzane przez `batch_rodrigues`); SMPL-X ma 21 stawów ciała +
  15 na dłoń + szczęka i oczy; rodzice z `kintree_table` w pliku modelu
  <https://raw.githubusercontent.com/vchoutas/smplx/main/smplx/body_models.py>,
  <https://raw.githubusercontent.com/vchoutas/smplx/main/smplx/lbs.py>.
- Nazwy ciała (22 pierwsze z `JOINT_NAMES`): pelvis, left/right_hip, spine1, left/right_knee, spine2,
  left/right_ankle, spine3, left/right_foot, neck, left/right_collar, head, left/right_shoulder, left/right_elbow,
  left/right_wrist <https://raw.githubusercontent.com/vchoutas/smplx/main/smplx/joint_names.py>; w SMPL dochodzą
  dwa stawy dłoni (S: indeksy 22 i 23).
- Rotacje stawów to rotacje **względem rodzica w osiach pozy spoczynkowej** (`batch_rigid_transform` składa
  `rot_mats` z przesunięciami `joints − joints[parents]`, bez osi lokalnych kości) (D-kod, lbs.py; interpretacja S). To upraszcza
  adapter względem Mixamo, gdzie osie kości są różne.
- **Gdzie siedzi orientacja ciała:** `global_orient` (3 liczby) to obrót korzenia (miednicy); reszta to
  `body_pose`. U nas odpowiada to `body` + `heading` (cała sylwetka obraca się wokół miednicy, `pelvis` jest
  korzeniem rigu) — podział jest więc naturalny. Modele w układzie kamery (HMR 2.0, NLF) zwracają ten obrót w
  układzie kamery; do tunelu trzeba go przetransformować kalibracją (sekcja 5).

### 4.2 Mapa SMPL → nasze grupy

Tabela nazw jest w `docs/szkielet-i-zakresy.md` sekcja 3. Dodatkowo (D-kod z `joints.js`, reszta S):

| Nasza grupa | Stopnie swobody u nas | SMPL | Uwagi do adaptera |
| --- | --- | --- | --- |
| `shoulder` | 3 (twist → abduct → forward, Y-Z-Y) | `*_shoulder` 3 DoF | rozkład „proper Euler” Y-Z-Y; osobliwość przy `abduct` ≈ 0 (ręka wzdłuż ciała), poza pozycjami lotu — tak zaprojektowano |
| `elbow` | 1 (`bend`) | `*_elbow` 3 DoF | reszta (skręt, odchylenie) → zapis jako *reszta* do flagi, bo skręt przedramienia bywa w `wrist.twist` |
| `wrist` | 3, `neutral` z = −50° | `*_wrist` 3 DoF | uwzględnić `neutral` i przesunięcie zera `bend` (−40°) |
| `hip` | 3 (`extend` X → `spread` Z → `rotate` Y) | `*_hip` 3 DoF | rozkład X-Z-Y (Tait-Bryan), osobliwość przy `spread` ≈ ±90°; `extend` dodatni = nogi do tyłu |
| `knee` | 1 (`bend`) | `*_knee` 3 DoF | j.w. |
| `ankle` | 2 (`point`, `roll`) | `*_ankle` 3 DoF; `*_foot` to palce | palec (`foot`) u nas jest tylko końcówką |
| `spineLower/Mid/Upper` | 3×3 (`arch`, `sideBend`, `twist`) | `spine1/2/3` 3 DoF | kolejność X-Z-Y; trzy kręgi 1:1 |
| `head` | 3, rozkładane 50/50 na `neck` i `head` | `neck` + `head` | suma obrotów szyi i głowy (przybliżenie małych kątów) |
| `clavicle` | 2 (`lift`, `forward`) | `*_collar` 3 DoF | skręt obojczyka odrzucić |
| `pelvis` (lokalne `tuck/hike/spin`) | 3 | brak (korzeń = `global_orient`) | **uproszczenie szkicu:** lokalne = 0, całość w `body`; alternatywa: obrót tułowia (`spine1`) jako `body`, a miednicę jako lokalną |

### 4.3 Procedura jednej klatki (S, wynika z kodu)

1. Rodrigues → macierze rotacji względem rodzica; **poza zerowa**: odjąć obrót z T-pozy SMPL do „na baczność”
   (zmierzony raz z modelu — dokładnie to, co `retarget.js` robi dla Mixamo w drugą stronę).
2. Zamienić osie SMPL na nasze. W kanonicznym układzie SMPL (Y w górę, +Z do przodu — wg kodu eksportu NVIDIA
   Kimodo, Q) oś X wychodzi w lewo postaci, jak u nas; **nie znalazłem oficjalnego opisu**, więc sprawdzić na
   jednej wygenerowanej pozie.
3. Dla każdej grupy rozłożyć rotację na kąty według listy `rot` z `joints.js` (kolejność Eulera i znaki z
   tablicy); policzyć błąd odtworzenia; wartość poza `tunable.js` → flaga w szkicu, nie obcięcie.
4. Orientacja: `R_świat_korzenia = R_kamera→świat · R_kamera_korzenia`; rozłożyć jako `Ry(heading) · Rx(pitch) ·
   Rz(roll)` z `yaw = 0`. **Osobliwość:** dla `pitch` = ±90° (belly/back — najczęstsze pozycje) `Rx(90)·Rz(r) =
   Ry(−r)·Rx(90)`, czyli `roll` i `heading` są tym samym obrotem wokół pionu (wyprowadzenie ręczne, S) — cały obrót
   wokół pionu przypisać do `heading`, `roll` = 0. To zgodne z FAI C-1 (flat turn = obrót wokół osi
   przód–tył ciała ustawionej pionowo).
5. Klasyfikacja `orientation` z `pitch` (belly ≈ +90, back ≈ −90, head-up ≈ 0, head-down ≈ 180, side — gdy tułów
   poziomy i klatka do ściany); progi do ustalenia na filmach (S).
6. Do szkicu dołączyć **pewność per grupa stawów** (MediaPipe `visibility`, wynik RTMPose; ręce zasłonięte ciałem →
   niska) i wygładzać w przestrzeni rotacji (slerp / One-Euro), nie na kątach Eulera (S).

### 4.4 Licencja SMPL — ważne dla produktu komercyjnego

- Licencja modelu SMPL: wolno do „non-commercial scientific research”, edukacji i niekomercyjnych projektów
  artystycznych; „any other use, in particular any use for commercial purposes, is prohibited”, w tym
  „incorporation in a commercial product”, użycie w usłudze komercyjnej, „production of other artefacts for
  commercial purposes” i trenowanie metod do użytku komercyjnego; nie wolno udostępniać oprogramowania osobom
  trzecim; licencje komercyjne: smpl@max-planck-innovation.de albo Meshcapade
  <https://smpl.is.tue.mpg.de/modellicense.html>. Meshcapade ma „exclusive license to use and sub-license” SMPL i
  odsyła o ceny do sprzedaży <https://meshcapade.com/smpl/>. Pakiet `smplx` ma własną licencję niekomercyjną i
  kontakt ps-licensing@tue.mpg.de <https://github.com/vchoutas/smplx>.
- **Konsekwencja (S, nie porada prawna):** pipeline na SMPL wewnątrz usługi made4.pl (płatnej, komercyjnej)
  najpewniej wymaga licencji komercyjnej; nie jest jasne, czy samo wyjście w postaci kątów stawów jest „artefaktem”
  — trzeba zapytać licencjodawcę.
- **Drogi bez SMPL:** (a) 2D z RTMPose (Apache-2.0) + własne podniesienie do 3D (MotionBERT, Apache-2.0) lub własna
  kinematyka odwrotna na naszym rigu; (b) **SAM 3D Body + MHR**: MHR ma 45 parametrów kształtu i **204 parametry
  pozy („joint angles and scalings”)** na Apache-2.0 <https://github.com/facebookresearch/MHR>; licencja SAM
  przyznaje „non-exclusive, worldwide, royalty-free” prawo użycia, a tekst — wg streszczenia, które czytałem —
  nie wspomina o ograniczeniu komercyjnym, ale zabrania użycia w celach wojskowych/ITAR i inżynierii wstecznej, a wagi wymagają zgłoszenia dostępu
  <https://raw.githubusercontent.com/facebookresearch/sam-3d-body/main/LICENSE>; (c) model ciała Anny (NAVER LABS)
  na Apache-2.0 (Q: <https://arxiv.org/abs/2511.03589>). Konwersja MHR ↔ SMPL w repo MHR wymaga plików SMPL
  <https://github.com/facebookresearch/MHR/tree/main/tools/mhr_smpl_conversion>.

## 5. Tor w tunelu (współrzędne świata)

### 5.1 Co daje statyczna kamera

TRAM ma flagę `--static_camera`, GVHMR `-s` (pomija odometrię wizualną). U nas kamera stoi, więc wystarczy
**jedna kalibracja** (macierz kamery, zniekształcenia, położenie względem komory), a nie SLAM na każdym filmie
(S). TRAM sam przyznaje, że SLAM zależy od znanej ogniskowej (§4.4); skalę bierze z głębi metrycznej ZoeDepth
dopasowanej do tła (§3.3) — w tunelu tło to hala za szybą (S).

### 5.2 Kalibracja z geometrii komory

- Znane (D-kod `dimensions.js`, w realnym tunelu do **zmierzenia raz**): średnica 4,267 m (FAI wymaga min. 4,25 m),
  słupki między panelami (u nas 12, cięciwa panelu 1,10 m), drzwi 0,9 × 2,0 m, Ringi na wysokości 2 m (zewn.
  17 cm, otwór 5 cm), dwie pionowe Sidelines i Centreline (FAI 4.2.2–4.2.4). Pionowe linie i okrąg Ringu są dobrymi
  punktami do `solvePnP` (OpenCV; strony dokumentacji nie udało mi się pobrać — 403, nieweryfikowane), a
  zniekształcenia szerokiego kąta usuwa jednorazowa kalibracja kamery (S).
- **Pozycja = promień + głębia.** Piksel miednicy daje promień z kamery; przecięcie z walcem komory (R = 2,13 m)
  zawęża głębię do odcinka ≤ 4,27 m; o położeniu na tym odcinku decyduje **widoczny rozmiar ciała**. Przy kamerze
  3,9 m od osi błąd 5% w rozmiarze to ok. 0,20 m w głębi, 10% — 0,39 m; błąd boczny to ok. 6 mm/px (S, rachunek z
  sekcji 2). Rozmiar ciała zniekształca skrót perspektywiczny (leżący flyer zwrócony do kamery) — używać
  rozstawu barków/biodra z modelu ciała i wzrostu zawodnika (S).
- **Głębia monokularna (opcjonalnie, kontrola):** Depth Anything V2 — główne modele to głębia **względna**,
  metryczne są osobnymi, dostrojonymi wersjami Small i Base; Small na Apache-2.0, pozostałe CC BY-NC 4.0
  <https://github.com/DepthAnything/Depth-Anything-V2>; Depth Anything 3 (listopad 2025) to rekonstrukcja z wielu
  widoków, licencji nie potwierdziłem <https://arxiv.org/abs/2511.10647>; Apple Depth Pro daje głębię metryczną
  bez znanych parametrów kamery i szacuje ogniskową (ok. 0,3 s na mapę 2,25 Mpx na GPU), warunki licencji
  „LICENSE terms” nie sprawdzone <https://github.com/apple/ml-depth-pro>. Ocena (S): dla jednej postaci w znanej
  geometrii to przerost; użyteczne jako sanity check tła.

### 5.3 Dlaczego nie WHAM / TRAM / GVHMR „z pudełka”

- WHAM składa położenie z sumy prędkości, a „contact-aware refiner” poprawia ją przez prawdopodobieństwo kontaktu
  **stóp** z podłożem; GVHMR prognozuje „stationary probabilities for the hands, toes, and heels” i po
  przetwarzaniu zatrzymuje te stawy w miejscu; translacja to suma prędkości (Eq. 1), więc błąd może się kumulować
  (wniosek S) <https://arxiv.org/abs/2312.07531>,
  <https://arxiv.org/abs/2409.06662>. We flycie nie ma kontaktu, więc ten prior jest nieadekwatny (S) —
  wniosek sprawdzić empirycznie. Podobnie kolejne prace 2025–2026: WATCH (wrzesień 2025; zależy od ekstrynsyków
  kamery, Q <https://arxiv.org/abs/2509.04600>), DuoMo (marzec 2026; dyfuzja kamera → świat, siatka bez modelu
  ciała, kod nieznany) <https://arxiv.org/abs/2603.03265>, OnlineHMR (marzec 2026, Q
  <https://arxiv.org/abs/2603.17355>), „World-Coordinate Human Motion Retargeting via SAM 3D Body” (grudzień 2025;
  trajektoria z modelu kontaktu stopa–podłoże, retargeting do robota, bez linku do kodu)
  <https://arxiv.org/abs/2512.21573>. Żadna z nich nie jest kandydatem bez testu na locie.

## 6. Figury i manewry

### 6.1 Reguły na własnych danych (najmocniejsza opcja, S)

- **FAI definiuje figury geometrycznie.** Annex B: „six basic orientations” (wymienione A-1…A-5: A-1 belly-down: tułów poziomo, brzuchem w dół; A-2
  back-down; A-3 sideways: klatka do ściany; A-4 head-up: tułów pionowo głową w górę, „stopy poniżej kolan, kolana
  poniżej bioder, biodra poniżej barków”; A-5 head-down), pięć osi obrotu (pionowa i pozioma osie wiatru; osie ciała
  głowa–ogon, przód–tył, lewo–prawo) i obroty: **flat turn** (wokół osi przód–tył ustawionej pionowo), **pirouette**
  (oś głowa–ogon pionowo), **barrel roll** (głowa–ogon poziomo), **cartwheel**, **loop** (oś lewo–prawo poziomo).
  Annex A opisuje Snake’i przez orientację przy przekraczaniu Start Sideline i przez przecięcia Sidelines/Centreline;
  naruszeniem jest m.in. gdy „hand does not pass the line” <https://www.dfv.aero/downloads/XwWxSR-2026_ISC_CR_Dynamic.pdf>.
- Z naszych danych to są funkcje: **klasa orientacji** z kąta osi tułowia względem pionu (z `body`), **prędkość
  kątowa rozłożona na osie ciała** (klasyfikacja obrotu), **zakręt** (znak krzywizny toru: carving), **przecięcia
  płaszczyzn Sideline/Centreline** (kąty linii są w `COMPETITION`), **orbity wokół Ringu** (Vertical).
  Dopasowanie do wzorców: generatory `carve`/`verticalOrbit`/`line`/`turn` (`patterns.js`) jako szablony,
  odległość np. DTW na (pozycja, orientacja); wynik — kod z `katalog-figur.md` + ocena 0–1 do przeglądu.
- Ograniczenie: reguły zakładają dobrą orientację i tor; błąd `pitch` rzędu 15–20° nie psuje klasy orientacji, ale
  sądzenie, czy Snake był „inface” czy „outface”, zależy od odczytu lewo/prawo, czyli od najsłabszego punktu (S).

### 6.2 Sieci szkieletowe

ST-GCN uczy się relacji przestrzenno-czasowych z sekwencji szkieletów (Kinetics, NTU-RGBD)
<https://arxiv.org/abs/1801.07455>; PoseC3D używa stosu map cieplnych 3D zamiast grafu, jest odporniejszy na szum
pozy i obsługuje wielu ludzi bez dodatkowych kosztów <https://arxiv.org/abs/2104.13586>; MMAction2 (Apache-2.0)
zawiera ST-GCN, 2s-AGCN, PoseC3D, STGCN++, CTR-GCN, MSG3D <https://github.com/open-mmlab/mmaction2>. FineGym to
najbliższy zbiór: hierarchia zdarzenie → zestaw → element (np. „salto forward tucked”), czas w milisekundach, adnotacje
CC BY-NC 4.0 <https://sdolivia.github.io/FineGym/>. Dla tunelu brak etykietowanych lotów; **etykiety możemy
wytworzyć sami** (S): katalog planuje ok. 60 Figur (część już w bazie), a ich Tory można generować z jitterem, a awatara wyrenderować i
wykryć 2D — ten sam przepis syntetyczny co w pracy o trampolinie (sekcja 3.4). Trampolina, skoki do wody, łyżwiarstwo i
gimnastyka potwierdzają, że estymatory trzeba douczać na danych syntetycznych lub z mocapu; żadna z tych prac nie
bada ciała poziomego w strumieniu powietrza (S).

### 6.3 LLM jako klasyfikator

Sensowny tylko jako **wybór z zamkniętej listy** (kody katalogu + opcja „nieznana”) na podstawie klatek
kluczowych **i** cech policzonych geometrycznie (tekst: orientacja w czasie, liczba obrotów, przecięcia linii).
Nie ufać mu w liczeniu obrotów ani w kierunku (sekcja 8). Wynik jako sugestia z uzasadnieniem do akceptacji.

## 7. Komercyjne usługi „wideo → mocap”

| Usługa | Wejście | Wyjście | Cena (oficjalna strona) | API | Pozycje nie-pionowe |
| --- | --- | --- | --- | --- | --- |
| **Move One / Move API** | aplikacja iPhone (jedna kamera); API: wideo | FBX, USDC, USDZ, Blender, MP4; szkieletu nie podano | Starter 18 USD/mies. (60 kredytów), Standard 48 (180), Plus 225 (240), Advanced 490 (700), + VAT; Gen 1 = 1 kredyt/s/osobę, Gen 2 = 2; wideo ≤ 60 s (płatni), ≤ 30 s (darmowi) | Single Camera: 0,012 USD/s (s1), 0,024 USD/s (s2); mnożniki: 1440p 1,15×, 4K 1,25×, kl./s: 1+(fps−30)·0,0133; min. 0,10 USD za zadanie | nie opisano |
| **Rokoko Vision** | jedno wideo | FBX (Starter), BVH (Basic); szkielet Mixamo wśród obsługiwanych | Starter 0 USD, 30 s/mies.; Basic 10 USD/mies. (rocznie) lub 12 (miesięcznie), 600 s/mies. | nie podano | „potrzebuje pełnego widoku wykonawcy”; pozycji nie-pionowych nie opisano; jeden wykonawca |
| **DeepMotion Animate 3D** | MP4/MOV/AVI | FBX, BVH, MP4, GLB (tylko własne postacie) | darmowe 60 s/mies. tylko niekomercyjnie; 1 kredyt = 1 s; twarz/ręce +0,5; licencja komercyjna tylko w planie płatnym (cen planów nie odczytałem) | „contact us” | wielu ludzi tak; resztę nie opisano |
| **Autodesk Flow Studio** (ex Wonder Studio) | wideo | eksport mocap (FBX wg wyszukiwarki, Q) | Free 0 (300 kredytów, 1 wykonawca, 720p ze znakiem wodnym); Lite 10 USD ($7 rocznie); Standard 45 ($30); Pro 95 ($64); Enterprise — kontakt | w źródle brak | nie opisano |
| **Plask** | wideo | FBX, GLB, BVH | Free 15 s dziennie; Standard 18 USD/mies. (rocznie), 10 min/mies.; Pro 50 USD, 1 h/mies. | link do dokumentacji API | nie opisano |
| **Cascadeur** (Video Mocap) | wideo, narzędzie lokalne, pobierane osobno | rig postaci w Cascadeur | Free: tylko .casc, niekomercyjnie; Indie 19 USD/mies. (96 rocznie) przy przychodzie < 100 tys. USD; Pro 49 USD (396 rocznie) | — | nie opisano |
| **Meshcapade (MoCapade)** | wideo | GLB, FBX, SMPL | „As of April 18th, the Meshcapade online platforms have been shut down”, firma jest częścią Epic Games | — | **nie polegać** |
| Kinetix | — | emotki do gier (SDK) | — | SDK/API | poza zakresem (Q) |

Źródła: Move <https://docs.move.ai/knowledge/move-one-pricing>, <https://developers.move.ai/docs/pricing/>,
<https://docs.move.ai/knowledge/which-file-formats-are-available-for-exporting>; Rokoko
<https://www.rokoko.com/products/vision>; DeepMotion <https://www.deepmotion.com/pricing-animate3d>; Flow Studio
<https://blogs.autodesk.com/media-and-entertainment/2026/09/28/autodesk-flow-studio-pricing-and-subscription-guide/>
(strona porównania zwróciła 403: <https://www.autodesk.com/products/flow-studio/compare>); Plask
<https://plask.ai/en-US/pricing>; Cascadeur <https://cascadeur.com/plans>, <https://cascadeur.com/help/category/285>;
Meshcapade <https://meshcapade.com/> (rok wyłączenia nie podany); Kinetix <https://docs.kinetix.tech>.

Wnioski (S): (1) przykładowy koszt minuty z API Move: 60 s × 0,024 USD × 1,27 (50 kl./s) ≈ 1,8 USD (strona API nie nazywa „Move One”, więc mapowanie s1/s2 na Gen 1/Gen 2 jest niepotwierdzone); (2) żadna
usługa nie obiecuje lotu poziomego ani odwróconego — test na własnym filmie jest obowiązkowy; (3) wynik
(FBX/BVH) trzeba przeliczyć na nasze kąty, a **to jest ten sam brakujący kierunek co dla SMPL** (rozkład rotacji
kości na `rot` z `joints.js`), więc usługa oszczędza model, nie adapter; (4) pozycja w tunelu z takich usług to
ruch korzenia we własnej skali, bez zakotwiczenia w komorze.

## 8. Multimodalne LLM jako łącznik

| | Claude (Anthropic API) | Gemini | OpenAI |
| --- | --- | --- | --- |
| Wejście | **obrazy** (opis wizji nie wspomina wideo) | **natywne wideo**: File API, inline < 100 MB, YouTube (publiczne) | obrazy (strona nie opisuje wideo) |
| Limity | do 600 obrazów/żądanie (100 dla modeli z oknem 200k), 20/wiadomość w claude.ai; maks. 8000×8000 px; powyżej 20 obrazów obowiązuje ostrzejszy limit wymiaru; 128 MB/żądanie | do 3 h wideo (niska rozdzielczość), 1 h (wysoka); do 10 filmów/żądanie (Gemini 2.5+) | do 1500 obrazów, 512 MB/żądanie |
| Koszt tokenów | `⌈w/28⌉·⌈h/28⌉`; 1920×1080: 1560 tokenów (standard) lub 2691 (wysoka rozdzielczość, modele 4.7+) | domyślnie 1 kl./s, ok. 100 tokenów/s (niska rozdz.) lub ok. 300 (wysoka); opcje `fps`, `start_offset`/`end_offset`, znaczniki `MM:SS` | wg modelu: łaty 32×32 ×1,2 lub kafle 512 px |
| Ograniczenia z dokumentacji | „approximate” lokalizacja i przestrzeń; „might hallucinate … rotated” obrazy; liczenie przybliżone | — | „struggles with … precise spatial localization”; „may misinterpret rotated or upside-down text and images” |

Źródła: <https://platform.claude.com/docs/en/build-with-claude/vision>,
<https://ai.google.dev/gemini-api/docs/video-understanding>, <https://developers.openai.com/api/docs/guides/images-vision> (D-doc).

- **Rachunek (S, z liczb powyżej):** 60 klatek 1080p do Claude ≈ 94 tys. tokenów (standard) lub ok. 161 tys.
  (wysoka rozdzielczość) — przy cenach z dokumentacji ($1 i $4 za mln tokenów wejściowych) rzędu 0,1–0,65 USD za
  zestaw. Przy 2 kl./s wystarcza na 30 s lotu. Gemini domyślnie próbkuje 1 kl./s — obrót 360° w 1,5 s dostaje 1–2
  próbki, więc trzeba podnieść `fps` do kilku.
- **Czy zwrócą kąty stawów?** Dowody są słabe i **starsze niż obecne modele (S)**. ChatPose (CVPR 2024) porównuje
  bazowe warianty LLaVA i GPT-4 z modelami specjalistycznymi: MPJPE 322–461 mm (3DPW, H3.6M) wobec 91,0 / 50,0
  mm dla HMR 2.0 i 163,6 / 126,0 dla samego ChatPose (Tab. 3) — „accuracy … below recent specialized regressors”
  <https://arxiv.org/abs/2311.18836>. LLaVA-Pose: modele ogólne „perform inadequately” na zadaniach o pozie i
  akcji; po dostrojeniu wynik w ocenie LLM-sędziego rośnie z 52,1 do 69,4, bez modelowania czasu
  <https://arxiv.org/abs/2506.21317>. **Nie znalazłem benchmarku aktualnych modeli Claude/Gemini/GPT na kątach stawów.**
- **Wniosek (S):** LLM jako (1) klasyfikator orientacji na klatkach kluczowych i (2) wybierak figury z katalogu — tak;
  jako źródło liczb do `joints` — nie. Po stronie Claude’a potok i tak wymaga własnego wyboru klatek (brak wideo).

## 9. Architektury dla tej aplikacji

Legenda kolumn: **Stawy** (`joints`), **Orient.** (`body`+`heading`), **Tor** (`at`, `t`), **Figury**. ✔ = wypełnia
(szkic), ◐ = częściowo, ✘ = nie. Nakłady i dokładność to S.

| | Stawy | Orient. | Tor | Figury | Nakład (dni jednej osoby, bez UI przeglądu) | Dokładność na locie (S) | Ryzyko |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **A. Lokalny**: ffmpeg → 2D (RTMPose) + 3D (HMR/NLF lub SAM 3D Body+MHR) → kalibracja komory → adapter → JSON klipu/pozy | ✔ | ✔ | ✔ | ◐ (reguły z 6.1) | spike 2–3, adapter 8–12, kalibracja 3–5, reguły figur 5–8 | stawy ±20–30° na kończynach, orientacja klasy dobra, `pitch` ±15°, tor ±0,2–0,4 m | licencja SMPL; poza rozkładem (3.4) |
| **B. Komercyjny mocap**: Move/Rokoko → FBX → *odwrotny retarget* (nowy) | ✔ | ◐ (z korzenia) | ◐ (własna skala) | ✘ | 5–8 | nieznana dla lotu; testować na 3 filmach za kilka USD | zamknięte modele, koszty/limity, brak gwarancji pozycji nie-pionowych |
| **C. Tylko LLM**: klatki kluczowe → klasa orientacji + wybór kodu z katalogu | ✘ | ◐ (klasa) | ✘ | ◐ (sugestia) | 2–4 | orientacja: dobra (S); figura: słaba przy kierunku/liczeniu obrotów | halucynacje; brak liczb |
| **D. A + C + reguły**: geometria liczy, reguły proponują, LLM weryfikuje wybór z katalogu | ✔ | ✔ | ✔ | ✔ (sugestia z oceną) | A + 3–5 | jak A, figury lepiej niż C | złożoność, trzeba UI do przeglądu |

Wspólny rdzeń (A i B): **rotacja kości/stawu → nasze kąty** (sekcja 4.3) — ok. 70% adaptera jest wspólne, więc
zmiana źródła modelu jest tania, gdy rdzeń istnieje.

**Jak wstawić wynik do aplikacji (S, wynika z kodu):** dla każdego klucza czasowego znaleźć najbliższą pozycję
katalogu (`orientation` + odległość w przestrzeni kątów), zapisać waypoint `{t, at, poseId, heading, tune:{body, joints}}`
z samą *różnicą* względem tej pozycji — tak jak instruktor opisuje poprawki („łokcie wyżej”) i tak, jak działa
`tune` w `clip.js`; waypointy rzadko (rząd 0,2–0,5 s, gęściej przy obrotach: 12 na obrót); Pozycje nowe jako
niepublikowane przez `import_poses`, tor przez `import_clips`; flagi pewności i „poza zakresem” w osobnym polu
metadanych (nie w `joints`, bo `checkOverrides` odrzuca nieznane klucze; czy walidacja serwera przepuści dodatkowe
pola, nie sprawdzałem). Niepublikowany klip nie może się
opublikować, dopóki jego Pozycje są niepublikowane (`models.py`: „Najpierw opublikuj Pozycje tego Toru”).

## 10. Niepewności, luki i pierwszy krok

**Pierwszy krok (S): spike 1–2 dni, zanim powstanie adapter.** 5–8 krótkich filmów (belly, back, head-up,
head-down, carving, pirouette; jedna osoba; telefon przy szybie i, jeśli się da, film z kamery sędziowskiej), z
każdego 20–30 klatek kluczowych ręcznie oznaczonych (klasa orientacji + 2D barki/biodra/łokcie/kolana). Uruchomić
RTMPose (rtmlib) i MediaPipe, potem jeden model 3D (HMR 2.0 lub NLF do pomiaru; SAM 3D Body, gdy licencja ma być
czysta). Mierzyć: PCK@0,2 dla 2D osobno na każdej orientacji, odsetek klatek z odwróconą lewą/prawą stroną, błąd
klasy orientacji. Kryterium przejścia (do ustalenia z właścicielem): np. ≥ 80% PCK 2D na belly/back i ≥ 90%
poprawnych klas orientacji; jeśli head-down nie przejdzie — rozważyć douczenie na syntetyku z własnego awatara
(przepis z trampoliny, sekcja 3.4).

**Luki i niepewności:**
- Brak jakiegokolwiek pomiaru modeli z sekcji 3 na ciele poziomym/odwróconym i w kombinezonie z kaskiem (sekcja 3.4).
- Licencje wag (nie tylko kodu) sprawdziłem tylko dla NLF i SAM 3D Body; dla HMR 2.0, WHAM, TRAM wagi
  zależą od zbiorów treningowych i SMPL — do wyjaśnienia przed użyciem komercyjnym. SMPL: wymaga zapytania do
  licencjodawcy (sekcja 4.4).
- Anny, WATCH, OnlineHMR, HTD-Refine (arXiv 2605.26879) tylko z wyszukiwarki; DuoMo i SAM 3D Body to prace z 2026,
  stan kodu DuoMo nieznany.
- Strony dokumentacji OpenCV (`solvePnP`) i porównania Flow Studio zwróciły 403; Meshcapade nie podaje roku
  wyłączenia platform.
- Układ osi SMPL (Y w górę, +Z do przodu, +X w lewo) przyjęty z kodu cudzego eksportera; sprawdzić na modelu.
- Nagrania FAI robi organizator (4.2.7); prawa do nich i zgody zawodników lub klientów (RODO) to osobna sprawa, `docs/pomysly.md` S6.
- Ceny z Autodesk, Move i Plask mogą się zmieniać (Autodesk: strona z cenami pokazywała puste pola, liczby z bloga
  firmowego); ceny planów DeepMotion nie odczytane.
- Z kodu z tej notatki na własnych klatkach sprawdzone tylko MediaPipe i RTMPose (sekcja 3.5), reszta nie; liczby pikseli i błędów toru to rachunek na stałych z `dimensions.js`.

## 11. Propozycja: co budować i czego potrzeba (2026-10-31, do decyzji właściciela)

Nie decyzja — propozycja po researchu (sekcje 1–10) i próbie (3.5). Zasada: najpierw zmierzyć, potem budować;
każdy krok kończy się obrazem (szkielet na klatce, awatar obok filmu), nie testem.

**Ustalenia właściciela (2026-10-31, po lekturze):**
1. **Analizujemy tylko to, co w komorze** — klatki z ławki, drzwi i poczekalni odpadają (filtr: flyer wewnątrz obrysu
   komory, poza nią nic nie liczymy).
2. **Wynik zawsze do edycji** — szkic, nigdy publikacja automatyczna.
3. **Właściciel podpowiada, jakie pozycje są na filmie** (np. „0:12–0:20 neutral belly, 0:20–0:31 back”) **i dokłada
   materiały opisowe** (IBA/FAI, `docs/katalog-figur.md`). To zmienia zadanie: nie „rozpoznaj pozę z niczego”, tylko
   **„mając znaną pozycję katalogu i jej opis, dopasuj ją do tego, co widać”**.

**Co z tego wynika — trasa A′ (prostsza niż A, S):**
- **Figury nie wymagają rozpoznawania** (krok 5 znika) — etykiety właściciela dają klasę i orientację; z filmu
  zostaje tylko *kiedy* (granice segmentów, obroty) i *jak* (różnice wobec wzorca).
- **Na start bez modelu 3D i bez SMPL**: etykieta wybiera Pozycję z katalogu (`body` + `joints` znane), RTMPose daje
  2D punkty w komorze, a *dopasowanie* to minimalizacja błędu rzutu: nasz rig (`src/scene/rig.js`) z kilkoma suwakami
  z `tunable.js` + słaba perspektywa kamery (skala, obrót, przesunięcie) → kąty, które najlepiej kładą rzut szkieletu
  na wykryte punkty. Prior = pozycja katalogu (zostajemy blisko niej), ograniczenie = zakresy `tunable.js`. Wynik to
  wprost `tune` waypointu względem `poseId` — format już istnieje. Licencje czyste (rtmlib Apache-2.0, reszta nasza).
- Niejednoznaczność głębi (sekcja 5) łagodzą: prior katalogu, dwa ujęcia (szyba + drzwi) tej samej figury, oraz
  etykieta orientacji (`pitch` nie jest szukany, jest dany).
- Model 3D (SAM 3D Body / HMR do pomiaru) wraca dopiero, gdy dopasowanie 2D nie trzyma kątów poza płaszczyzną
  (odwiedzenie ramion, skręty) — wtedy jako drugi krok, nie pierwszy.
- Miara pozostaje ta sama, pętla zamknięta: Pozycja z biblioteki → render awatara → RTMPose → dopasowanie → kąty ≈ wejście.

Kroki w tabeli niżej czytać z tą poprawką: krok 2 (3D) jest warunkowy, krok 5 (figury) ograniczony do granic
segmentów; wejściem do kroku 0 jest film **plus lista „czas → pozycja”** od właściciela.

**Wybór potoku: D w kolejności „najpierw A”** — lokalny Python w `tools/pose-from-video/` (jak `tools/blender-scenery`
i `tools/avatars`), wynik jako niepublikowane Pozycje i Tor przez `import_poses` / `import_clips`, przegląd w
studiu istniejącymi suwakami (bez nowego UI na start). Komercyjny mocap (B) tylko jako porównanie na 2–3 filmach,
LLM (C) tylko do wyboru z katalogu i opisu różnic per staw (S6 w `pomysly.md`).

| krok | co | miara przejścia | nakład (S) |
|---|---|---|---|
| 0 | **Materiał**: 1–2 min surowego nagrania jednej osoby (telefon przy szybie i od drzwi; jeśli się da, kamera sędziowska): neutral belly, back, head-up, head-down, carving, pirueta | — | 1 wizyta w tunelu |
| 1 | **2D + orientacja**: rtmlib (YOLOX + RTMPose, Apache-2.0, CPU — działa już na tym laptopie), detekcja na 4 obrotach klatki, wybór flyera po obrysie komory, klasa orientacji z osi barki–biodra | PCK ≥ 80% na belly/back, orientacja ≥ 90% (sekcja 10) | 2–3 dni |
| 2 | **3D**: na tych samych klatkach SAM 3D Body + MHR (licencja czysta) vs HMR 2.0 (SMPL, **tylko pomiar**, nie produkt) | który trzyma kąty łokci/kolan w granicach `tunable.js` | 2–3 dni |
| 3 | **Adapter** rotacje → `joints.js` + `body` (wspólny rdzeń, odwrotność `retarget.js`), **pętla zamknięta**: Pozycja z biblioteki → render awatara w playerze → potok → kąty; błąd = różnica wobec wejścia, bez ręcznego etykietowania | mediana błędu per staw, np. ≤ 15° | 8–12 dni |
| 4 | **Tor**: kalibracja komory (średnica, panele szyby, Ring) + pozycja flyera → `at`, `t`; waypointy rzadkie (12 na obrót) | odchyłka od znanego toru (carving po okręgu) | 3–5 dni |
| 5 | **Figury**: reguły na `body` + torze wg FAI Annex A/B; Claude (klatki kluczowe, wyjście strukturalne) wybiera kod z zamkniętej listy katalogu i opisuje różnice per staw | zgodność z instruktorem na 20 lotach | 3–5 dni |

Razem rząd 4–6 tygodni jednej osoby, z czego kroki 0–2 (≈ tydzień) rozstrzygają, czy reszta ma sens.

**Czego potrzeba (i czego nie):**
- Biblioteki: `rtmlib` + `onnxruntime` + `opencv-python-headless` (sprawdzone w 3.5); ffmpeg (brak w systemie — albo
  instalacja, albo `cv2.VideoCapture`, które wystarczyło w próbie); do kroku 2 `torch` + wagi SAM 3D Body/MHR;
  GPU dopiero w kroku 2 (chmura na godziny, nie zakup).
- Skille z skills.sh: **nic gotowego** do pozy z wideo — najbliższe (`kinemotioninc/kinemotion@mediapipe-pose-detection`,
  `liuchiawei/agent-skills@mediapipe-usage`) to szkice z repozytoriów o 1–2 gwiazdkach; nie instalować. Skille do
  „analizy wideo” (`starchild`, `postplus`, `ffmpeg-analyse-video`) to klatki + transkrypcja + opis przez LLM, bez geometrii.
- Higgsfield `video_analysis`: opis scen, nie punkty — bez użytku dla kątów; co najwyżej do opisowego katalogowania klipów.
- Claude API: obrazy (klatki kluczowe) + `output_config.format` do wyboru kodu z listy i listy różnic; Gemini ma
  natywne wideo, ale 1 kl./s (sekcja 8). Żaden LLM nie liczy kątów — geometria zostaje lokalnie.
- Licencje: SMPL i pochodne (GVHMR, PromptHMR, wagi NLF) poza produktem; Ultralytics nie (AGPL) — rtmlib ma YOLOX Apache-2.0.
- RODO: zgoda nagrywanych; przetwarzanie lokalne (twarze nie wychodzą do API bez zgody) — kolejny argument za potokiem lokalnym.

**Do decyzji właściciela:** (1) czy nagra materiał z kroku 0; (2) czy krok 1–2 (tydzień) robić teraz, czy po
etapie 6 (strona); (3) czy akceptuje, że wynik to zawsze szkic z polem pewności, który publikuje człowiek.

## 12. Źródła

Adresy zewnętrzne stoją inline przy każdym twierdzeniu; poniżej tylko indeks tematyczny.

- Repo (D-kod): `src/poses/joints.js`, `schema.js`, `tunable.js`; `src/anim/clip.js`, `orientation.js`, `patterns.js`;
  `src/scene/dimensions.js`, `retarget.js`; `server/library/models.py`, `management/commands/import_clips.py`;
  `docs/szkielet-i-zakresy.md`, `docs/katalog-figur.md`, `docs/pomysly.md`.
- Regulamin: FAI Indoor Dynamic Flying 2026 <https://www.dfv.aero/downloads/XwWxSR-2026_ISC_CR_Dynamic.pdf>.
- Modele 3D: sekcja 3.1 (MediaPipe, RTMPose, Ultralytics, 4D-Humans, WHAM, TRAM, GVHMR, Sapiens, NLF, SAM 3D Body,
  PromptHMR, MotionBERT); prace 2025–2026: sekcja 5.3.
- SMPL, MHR, Anny, `smplx`, Meshcapade: sekcja 4.1 i 4.4. Głębia: sekcja 5.2.
- Sport i rozpoznawanie akcji: sekcje 3.4 i 6 (AthletePose3D, trampolina, skoki do wody, ST-GCN, PoseC3D, MMAction2, FineGym).
- Usługi komercyjne: sekcja 7. Multimodalne LLM: sekcja 8.
