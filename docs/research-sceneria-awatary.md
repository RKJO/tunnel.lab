# Research: sceneria i awatary

Przygotowanie do wspólnej sesji z właścicielem — `docs/plan.md`, część 1,
punkt 3 („Otoczenie i scenerie”) i punkt 5 („Awatary”). Stan na 2026-10-02.
**Nic tu nie jest decyzją** — to opcje z rekomendacją i lista pytań (sekcja 4).
Ceny i licencje pochodzą z publicznych stron usług z tego dnia; nie czytałem
pełnych regulaminów i to nie jest porada prawna (sekcja 5).

## 0. Najkrócej

1. **Ready Player Me nie istnieje** — platforma zamknięta 31.01.2026 (po
   przejęciu przez Netflix). Odpada.
2. **Kontrakt z naszym silnikiem to rig Mixamo (`mixamorig:*`)**, układ Y-up/+Z
   i Armature bez obrotu. Dowolna ścieżka (AI, CC0, Blender) kończy się na
   tym samym: model z takim rigiem + kontrola `scripts/glb-rig-check.mjs`.
3. **Podmiana `.glb` NIE jest „bez zmian w kodzie” w ogólnym przypadku**
   (próba, sekcja 3): z trzech modeli Mixamo, które sprawdziłem, tylko nasz
   X Bot przechodzi. Dwa z repo three.js mają obrócony Armature (poza wychodzi
   obrócona o 90°), a każdy inny model ma inne proporcje (stopy w siatce).
   Pierwsze da się naprawić w pipeline (Blender: Apply All Transforms) albo
   3 liniami w `Flyer.jsx`; drugie wymaga przestrojenia `SEG`.
4. **Rekomendacja awatarów:** dwie linie. *Realistyczna* = baza CC0
   (MPFB2/MakeHuman albo Quaternius) + własny kombinezon i tekstura Made4 →
   auto-rig Mixamo — IP w pełni własne. *Fun* = generowanie w Meshy lub Tripo
   (plan Pro ~20 USD/mies., jeden miesiąc starczy na bibliotekę), rig przez
   Tripo `spec: mixamo` albo Mixamo.
5. **Waga:** `meshopt` zmniejsza X Bota z 2,93 do 0,73 MB (zmierzone),
   `useGLTF` z drei dekoduje go bez żadnej konfiguracji. Draco (1,16 MB)
   ciągnie dekoder z CDN Google. Cel: ≤ 1,5 MB i 10–20 tys. trójkątów na
   postać.
6. **Sceneria nieba:** drei `<Sky>` + własne sprite'y chmur + mgła; 0 MB nieba,
   tanio na telefonie. HDRI Poly Haven (CC0) tylko do odbić i ewentualnie
   tła; modele samolotu i spadochronu nie istnieją w żadnej bibliotece CC0,
   którą sprawdziłem — spadochron robimy proceduralnie, samolot generujemy
   lub modelujemy (prosty).
7. **Tunel ↔ skok w jednej scenie:** prop `scenery`, ten sam Tor i ci sami
   flyerzy; zmienia się tylko zestaw otoczenia, a w skoku „świat” przesuwa
   się w pionie z prędkością swobodnego spadania. Zestaw nieba ładowany
   leniwie.
8. Do zrobienia niezależnie od modeli, bez ryzyka: `Scenery` + niebo +
   chmury + przełącznik (~2 dni, patrz 2.7).

---

## 1. Awatary

### 1.1 Czego wymaga nasz silnik (kontrakt)

`retarget.js` przenosi **tylko obroty**; `Flyer.jsx` normalizuje wysokość do
`FLYER_HEIGHT` = 1,8 m (od `HeadTop_End` do `LeftToeBase`). Stąd wymagania —
wszystkie sprawdza `scripts/glb-rig-check.mjs`:

| Wymaganie | Dlaczego | Skutek naruszenia |
| --- | --- | --- |
| 25 kości o nazwach `mixamorig:*` (20 stawów + `LeftHandMiddle1`, `RightHandMiddle1`, `LeftToeBase`, `RightToeBase`, `HeadTop_End`) w skinie | `JOINT_BONES`, `TIP_JOINT_BONES`, uchwyty (`handles.js`), `Flyer.jsx` | brak kości = stały staw w T-pozie, brak uchwytu; `retarget` loguje błąd |
| Rodzic każdej kości = kość rodzica ze stawu, **bez kości pośrednich** (twist) | `applyPoseToBones` liczy lokalny obrót jako `parentWant⁻¹·want` | pośrednia kość ze swoim obrotem spoczynkowym przekręca kończynę |
| Rodzic `Hips` ma **obrót świata = 0**, skala uniformowa (Mixamo: Armature 0,01 — OK) | poza liczona w układzie rodzica bioder, nie świata | cała poza obrócona (próba: 90°) |
| +Y w górę, twarz +Z, lewa strona postaci = +X | `joints.js` | poza odbita/odwrócona przód-tył |
| Skala węzłów kości = 1 | `worldPos`/`worldQuat` ignorują skalę | zniekształcone kierunki |
| Palce: min. `…HandMiddle1` | kierunek dłoni, uchwyty | „Skeleton LOD” bez palców w Mixamo odpada |
| T-poza albo A-poza, proste kończyny | poza zerowa liczona z modelu — obie działają | — |
| Proporcje zbliżone do `SEG` (±5%) | patrz 1.5 | stopy w siatce / ręce w szybie |

### 1.2 Porównanie opcji

| | Licencja (komercyjnie + publikacja) | Koszt | Jakość / styl | Rig i kości | GLB | Własny wygląd | Ryzyko dostępności |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Meshy.ai** | Free: CC BY 4.0 (z atrybucją). Pro i wyżej: assety są własnością użytkownika, o ile prompt nie narusza cudzych praw (ToS) | Pro ~20 USD/mies., 1000 kredytów/mies. (nie kumulują się). Image→3D z teksturą 2K = 30 kr., rig = 5, remesh = 5 → ~40 kr. ≈ 25 postaci/mies. | dobra do stylizowanych i „fun”; siatka gęsta — wymaga remesha | auto-rig tylko humanoid; wejście: GLB, ≤ 300 tys. ścianek, twarz w +Z. Nazwy kości „Mixamo-podobne”, ale spine/clavicle niestandardowe (źródło zewn., do sprawdzenia skryptem) | GLB/FBX/OBJ | pełny: tekst lub obraz własny | usługa komercyjna; ceny i ToS się zmieniają. API + MCP (Claude Code) — da się automatyzować warianty |
| **Tripo3D** | Free: modele publiczne i **tylko niekomercyjne**. Pro i wyżej: prywatne + użycie komercyjne | Pro ~20 USD/mies. przy płatności rocznej, 3000 kr. | porównywalna; „Smart Low Poly”, tekstury do 8K | API rig: `spec: "mixamo"` daje **nazwy kości Mixamo**; biped; GLB/FBX (dokumentacja, nieprzetestowane) | GLB/FBX | pełny | j.w. |
| **Adobe Mixamo** (auto-rigger) | rigger i animacje „royalty-free” do projektów osobistych, komercyjnych i non-profit; **nie wolno redystrybuować surowych plików** postaci/animacji poza projektem (wg odpowiedzi Adobe na forum — sprawdzić tekst licencji) | 0 (Adobe ID, bez subskrypcji CC) | rig jest „starej daty”, wagi przeciętne w barkach | **dokładnie nasz kontrakt** (`mixamorig:*`, standardowy szkielet z palcami ~65 kości); tylko bipedy; wgrywasz FBX/OBJ/DAE w T/A-pozie, tylko ręcznie w przeglądarce (brak API) | przez FBX → Blender → GLB | własny mesh: tak | produkt legacy, bez znaczących aktualizacji od lat, bez SLA — Adobe może go wygasić |
| **Mixamo — gotowe postacie** (X Bot, Michelle…) | j.w.; to assety Adobe, nie nasze | 0 | manekin / generyczne | Mixamo | tak | nie | j.w.; **dziś serwujemy `xbot.glb` publicznie** — gra na granicy zakazu redystrybucji |
| **Ready Player Me** | — | — | — | — | — | — | **zamknięte 31.01.2026** (Netflix kupił 19.12.2025; API i kreator offline). Stare, wyeksportowane GLB działają, nowych nie będzie |
| **CC0: Quaternius** (Universal Base Characters) | CC0 (komercyjnie, bez atrybucji) | 0 (datki dobrowolne) | stylizowane low-poly, 6 modeli (3 proporcje × 2), 20 fryzur | „Humanoid rig” (u modelu testowego: Rigify `DEF-*`, nie Mixamo) — wymaga przemianowania kości; GLB/FBX | tak | tekstura i kombinezon własne, bryła cudza (CC0 — bez ograniczeń) | statyczne pliki, brak ryzyka usługi |
| **CC0: MPFB2 / MakeHuman** (Blender) | wynik w CC0, także do gier zamkniętych (GPL dotyczy tylko kodu dodatku) | 0 | **realistyczne** ciała z suwakami proporcji, ubrania, rigi (w tym Rigify), eksport glTF | wymaga przejścia przez Mixamo albo przemianowania | tak | wysoki: wiek, budowa, ubrania; wynik CC0 | dodatek open source; zależność od wersji Blendera |
| **CC0/CC-BY: Poly Pizza, Kenney, Sketchfab** | per model: CC0 / CC-BY (atrybucja) / często NC — **sprawdzać każdy** | 0 | bardzo różna | różna | zwykle | skórka tak | pliki statyczne |
| **Własny model w Blenderze → Mixamo → glTF** | pełna własność | czas (modelarz) | dowolna | Mixamo (kontrakt) | tak | pełny | zależy od Mixamo |

Nie badałem: Rodin/Hyper3D, Hunyuan3D, TRELLIS (otwarte, własny GPU), VRoid
(styl anime, VRM).

**AI a prawo — jedna uwaga.** Meshy i Tripo oddają prawa na planach płatnych,
ale to, czy wynik generatora jest chroniony prawem autorskim (i czy ktoś
inny nie wygeneruje bliźniaczej postaci), jest niepewne. „Własne projekty”
bezpieczniej gwarantuje baza CC0 + własna tekstura/kombinezon. Prompty bez
cudzych postaci i marek; wygenerowane tekstury obejrzeć pod kątem
„zahalucynowanych” logo.

### 1.3 Rekomendacja

- **Kontrakt = rig Mixamo.** Wszystko inne się do niego dopasowuje, a skrypt
  (sekcja 3) mówi, co jeszcze trzeba poprawić.
- **Linia realistyczna („stylizowana-realistyczna”):** baza CC0 (MPFB2, jeśli
  zależy na realiźmie i różnych budowach; Quaternius, jeśli styl ma być
  uproszczony) → własny kombinezon tunelowy, kask, gogle, tekstura z logo
  Made4 → Mixamo. To jedyna ścieżka, w której nic nie zależy od ToS usługi
  AI.
- **Linia „fun”:** Meshy/Tripo (plan Pro na 1 miesiąc). Rig: Tripo
  `spec: mixamo` albo Mixamo. Humanoidalne proporcje — auto-rig nie obsłuży
  zwierząt ani postaci bez wyraźnych kończyn.
- **Własny model od zera w Blenderze** tylko dla postaci „flagowych”
  (zlecenie), nie jako domyślna ścieżka.
- **`xbot.glb`:** zostaje jako manekin do czasu pierwszej własnej postaci, ale
  zamienić **przed pierwszą publikacją** bloga/filmów (licencja Adobe,
  sekcja 4, pyt. 6).

### 1.4 Pipeline (linia realistyczna; dla „fun” kroki 1–3 zastępuje generator)

1. **Brief proporcji.** Cel zbliżony do `SEG` (1.5): nogi ≈ 0,89 m od bioder
   do kostek przy 1,8 m, rozstaw barków ≈ 0,2 m, głowa ≈ 0,19–0,21 m.
2. **Baza w Blenderze** (MPFB2 / Quaternius). T-poza lub A-poza, proste
   kończyny, bez dużych włosów/szat (Mixamo ostrzega przed nimi). Kombinezon
   jako część siatki; **1 materiał, tekstura 1024²**. Kask i gogle: dziś
   rysuje je kod (`Flyer.jsx`, kula na kości głowy) — decyzja 4.7.
3. **Eksport FBX do Mixamo:** bez rigu, wybrany obiekt, Apply Transform,
   ≤ ~100 tys. trójkątów.
4. **Mixamo → Auto-Rigger:** markery (nadgarstki, łokcie, kolana, pachwina,
   broda), **szkielet z palcami** (Standard), pobranie „FBX Binary, T-pose,
   With Skin”, bez animacji. Uwaga: po wielokrotnym wgrywaniu zdarza się
   prefiks `mixamorig1:` — skrypt to wykrywa.
5. **Blender (sprzątanie):** import FBX, **Ctrl+A → All Transforms** na
   Armature i siatce (zdejmuje obrót Armature), twarz w −Y Blendera (= +Z w
   glTF), eksport **GLB, +Y Up, Skinning włączony, Animation wyłączona,
   kompresja wyłączona**.
6. **Kontrola:** `node scripts/glb-rig-check.mjs model.glb` — kod 0, tabela
   długości, gotowy blok `SEG`.
7. **Optymalizacja:** `npx @gltf-transform/cli meshopt in.glb out.glb --level
   high`, `resize` tekstur do 1024; opcjonalnie `ktx2`/`webp`. Wynik
   sprawdzić ponownie skryptem.
8. **Wdrożenie:** `public/models/<id>.glb`. `MODEL_URL` w `Flyer.jsx` jest dziś
   stałą — dla wielu postaci prop `model` per flyer i `useGLTF.preload`
   leniwie. Potem `npm run verify` i oględziny w przeglądarce na pozach
   skrajnych (head-down, sit, mocny łuk), bo wagi z auto-riggera bywają
   słabe przy rękach za plecami.

### 1.5 Co przestroić w `segments.js` przy innych proporcjach

Retarget używa tylko obrotów, więc **kąty pozy zostają**. `SEG` wpływa na:
(1) wysokość bioder nad siatką (`hipDrop`+`thigh`+`shin`+`ankleDrop` — tu
siedzą „stopy w siatce”), (2) zasięg nóg i rąk przy szybie (`poseSupport`,
`FLYER_REACH_H`, kontrole `verify`), (3) protezę `FlyerProxy` (pokazywaną
w czasie ładowania) i uchwyty bez modelu, (4) offsety w `joints.js`.
Skala globalna nie ma znaczenia — `Flyer` i tak normalizuje do 1,8 m;
liczą się **proporcje**.

Procedura: uruchomić skrypt → wiersze `PRZESTROIĆ` (próg: > 5% i > 1,2 cm)
+ gotowy blok wartości → wkleić do `SEG` → przeliczyć pochodne
(`spineSeg` = `torso`/3, `clavicleY` = 0,92·`torso` − 2·`spineSeg`,
`clavicleX`) → `FLYER_REACH_H` w `dimensions.js` → `npm run verify`.

Ważne ograniczenie: `SEG` jest jedną stałą globalną, a `joints.js` liczy
drzewo stawów przy imporcie. Dwie strategie:

- **A. Jeden kanoniczny szkielet** — wszystkie postacie realistyczne
  dopasowane do `SEG` (±5%, w Blenderze). Zero zmian kodu. Nie obsłuży postaci
  „chibi” (duża głowa, krótkie nogi).
- **B. `SEG` per postać** — refaktor (profil wybierany w runtime, `joints`/
  `rig`/`verify` per profil). Kąty pozy bez zmian. Warto dopiero wtedy, gdy
  „fun” z innymi proporcjami wejdzie do planu.

Rekomendacja: A teraz, B odłożyć do decyzji 4.2. **Znalezisko przy okazji:**
sam X Bot ma rozjazd względem `SEG` w wartościach, których handoff celowo nie
ruszył (zgadywane): tors −8,4 cm, barki −4,6 cm, przedramię +2,7 cm; plus
normalizacja ×1,013 do 1,8 m daje +1,1 cm w nogach, bo `SEG` zmierzono przed
normalizacją.

### 1.6 Waga pliku

| Plik | Rozmiar | Trójkąty | Uwagi |
| --- | --- | --- | --- |
| `xbot.glb` (repo) | 2,93 MB | 49 tys. | siatka 1,88 MB, **7 animacji 0,71 MB — nieużywane w runtime** (tylko `extract-pose-from-animation.mjs`) |
| `xbot.glb` + `meshopt` | **0,73 MB** | 49 tys. | `gltf-transform meshopt --level high` |
| `xbot.glb` + Draco | 1,16 MB | 49 tys. | dekoder domyślnie z `gstatic.com` — self-host przez `useGLTF.setDecoderPath` |
| Michelle (Mixamo) | 3,28 MB | 28 tys. | 4 tekstury PNG = 0,72 MB |

- **Meshopt zamiast Draco:** dekoder jest wbudowany w drei (`useGLTF` ma go
  domyślnie), brak zewnętrznych żądań, brak zmian w kodzie. Zweryfikowałem
  `GLTFLoader` + `MeshoptDecoder` w Node: te same kości, ta sama poza, ta
  sama bryła (nie testowałem w przeglądarce).
- **Tekstury:** ≤ 1024² (GPU: 1k RGBA ≈ 4 MB po rozpakowaniu). KTX2 (~4×
  mniej VRAM) dopiero przy > 4 różnych postaciach naraz — wymaga
  `KTX2Loader` przez `extendLoader` w `useGLTF` i transcodera wasm
  hostowanego u nas.
- **Cele:** ≤ 1,5 MB i 10–20 tys. trójkątów na postać (cztery flyery = jedno
  pobranie, bo `useGLTF` cache'uje, a `Flyer` klonuje). Dla porównania X Bot
  to 49 tys. × 4 flyerów ≈ 200 tys. trójkątów skinowanych.
- Skrypt raportuje trójkąty, tekstury i rodzaj kompresji (pole [5]).

---

## 2. Sceneria

### 2.1 Niebo

| Opcja | Licencja | Waga | Telefon | Nakład | Uwagi |
| --- | --- | --- | --- | --- | --- |
| drei `<Sky>` (procedural, Preetham) | MIT (kod) | 0 | tani (jeden shader na boxie) | 0,5 d | `distance` domyślnie 1000, a `camera.far` w `App.jsx` to **100** — ustawić `distance≈90` albo podnieść `far`. Wygląd „CG”, ale czysty; `sunPosition` zgrać z `directionalLight`. Źródło IBL: `<Environment frames={1} resolution={256}><Sky/></Environment>` (jednorazowy bake) |
| HDRI Poly Haven jako `Environment` (+ tło) | **CC0** | 1k `.hdr` 1,2–1,7 MB; 2k 4,4–7 MB | 1k OK; 2k+ ciężkie | 1 d | świetne do oświetlenia i odbić. Kandydaci: `kloppenheim_06_puresky` (1k 1,17 MB, częściowe zachmurzenie), `cloud_layers`, `furry_clouds`. Presety drei ładują HDRI z zewnętrznego CDN — hostować u siebie (`files=`). Poly Haven nie ma widoku „z góry / z chmurami w dole” |
| Panorama LDR jako tło (z HDRI → 2k WebP) + `Sky` jako IBL | CC0 (pochodna) | 0,2–0,5 MB | tani | 1 d | rozdzielone: tło małe, światło z `Sky` |
| Własny gradient/shader | własne | 0 | najtańszy | 0,5 d | styl „fun/flat” |

**Ziemia pod nogami** (kadr belly-to-earth): Poly Haven nie ma zdjęć
lotniczych w tej skali. Opcje: shader „patchwork pól” + mgła atmosferyczna
(generyczne, bez IP), tekstura satelitarna (domena publiczna, np. NASA),
albo rozmyta dolna półkula HDRI. Decyzja stylistyczna (4.10–4.12).

### 2.2 Chmury

| Opcja | Licencja | Waga | Telefon | Nakład | Uwagi |
| --- | --- | --- | --- | --- | --- |
| drei `Clouds`/`Cloud` (w repo drei 9.122) | MIT | domyślna tekstura z `rawcdn.githack.com` — hostować (`texture=`), kilkadziesiąt KB | `InstancedMesh` billboardów, `limit` domyślnie 200, materiał Lambert, przezroczyste → koszt to overdraw; budżet na telefon ~30–60 instancji, DPR ≤ 1,5 | 0,5–1 d | miękkie, „bajkowe”; dobry prototyp |
| Własne sprite'y (2–3 tekstury 256–512 px, recykling w pionie) | własne / CC0 | 0,1–0,3 MB | j.w. | 1–1,5 d | **zalecane do freefall** — pełna kontrola prędkości „lecą w górę” i zawijania |
| 2–3 duże warstwy z noise'em + `fog` (parallax) | własne | ~0,1 MB | najtańsze | 0,5 d | daje „spadam przez chmury” i głębię |
| Wolumetryczne (raymarching) | zależnie | — | ciężkie — **tylko desktop** (i eksport wideo, pkt 4 planu) | 3–5 d | tylko jeśli właściciel zechce wersję „premium” |
| Chmury wypieczone w HDRI | CC0 | 0 | 0 | 0 | brak ruchu i paralaksy |

Rekomendacja: sprite'y + warstwa + mgła; drei `Clouds` jako szybki prototyp.

### 2.3 Samolot i spadochron

W Poly Haven jest 521 modeli CC0 i **ani jednego samolotu ani spadochronu**
(sprawdziłem przez API). Opcje:

| Element | Opcja | Licencja / koszt | Nakład | Uwagi |
| --- | --- | --- | --- | --- |
| Samolot (wysokoskrzydłowy turboprop skydive) | generowanie Meshy/Tripo z własnego opisu/obrazu | plan Pro, ~35 kr. (30 + remesh 5), statyczny, **bez rigu** — najłatwiejszy przypadek dla AI | 0,5 d + 0,5 d sprzątania | bez znaków, malowań i nazw producentów (np. „Cessna Caravan” to znak towarowy — „generic high-wing turboprop”) |
| | gotowce CC0/CC-BY (Poly Pizza „Small Airplane” — CC-BY; BlendSwap) | atrybucja albo CC0, sprawdzać per model | 0,5 d | nie skydive-specyficzne |
| | własny model w Blenderze (stylizowany, 2–5 tys. trójkątów) | własność | 0,5–1 d | pełna kontrola nad drzwiami; do sceny wystarczą bok kadłuba z otwartymi drzwiami, skrzydło z podporą, ogon |
| Spadochron (ram-air) | **proceduralny w r3f** (7–9 komórek jako zakrzywione pudełka, linie jako `Line`) | 0 KB | ~1 d | animacja otwarcia = skala/morph; zalecane |
| | generowanie / gotowiec (Meshy-tag „parachute” deklaruje CC0 — zweryfikować per asset; CGTrader/TurboSquid — licencja royalty-free, nie CC0) | różnie | 0,5 d | |

### 2.4 Otoczenie tunelu (podłoga, tło)

| Opcja | Licencja | Waga | Nakład | Uwagi |
| --- | --- | --- | --- | --- |
| Minimum: ciemne tło + okrągła podłoga + miękki cień pod siatką (dziś plus `ContactShadows`) | własne | 0 | 0,5 d | tanio na telefonie |
| Stylizowana hala z prymitywów (prostokątny/ośmiokątny pokój, podest, miejsca dla widzów, drzwi, balustrada) | własne | ~0 | 1–2 d | zero IP; pasuje do obu linii stylu |
| HDRI wnętrza Poly Haven do odbić na szybie i metalu (`photo_studio_loft_hall` 1k 1,64 MB, `empty_warehouse_01` 1k 1,67 MB) + rozmyte tło | CC0 | 1,6 MB | 1 d | tani realizm refleksów; `Environment ground` daje podłogę z projekcji |
| Fotorealistyczna hala z tekstur CC0 (Poly Haven / ambientCG: beton, metal) | CC0 | ~1 MB/materiał 1k | 2–3 d | kosztowne na telefonie |
| Wierne odwzorowanie konkretnego tunelu (np. FlySpot) | **cudze IP/znaki** | — | — | tylko za pisemną zgodą operatora — **odradzam** |

### 2.5 Przełączanie „tunel ↔ skok” w jednej scenie

- **Jeden `Scene`, prop `scenery` ∈ {`tunnel`, `jump`}.** Wspólne: flyerzy,
  ich Tory, kamera, kontrolki odtwarzania. Zmienia się komponent
  `<Scenery>`: `tunnel` = `Chamber` + otoczenie + tło `#0A0908`; `jump` =
  `Sky` + chmury + (wg fazy) samolot/spadochron. Dziś tło i `Chamber` są
  wpisane na stałe w `Scene.jsx` — to jedyna zmiana strukturalna.
- **Leniwe ładowanie** (`React.lazy` + `Suspense`): widz tunelu nie pobiera
  nieba; preload przy najechaniu na przełącznik.
- **Fizyka widoku.** Powietrze w tunelu płynie w górę, a ciało stoi; w skoku
  ciało spada — względna prędkość jest ta sama, więc **jeden Tor, dwa tła**.
  W `jump` flyer zostaje w układzie komory, a „świat” (chmury, ziemia)
  dostaje pionową prędkość zależną od orientacji pozycji (belly/back ≈
  55 m/s, head-down znacznie więcej — liczby do potwierdzenia przez
  instruktora, pyt. 4.15); ruch poziomy toru czyta się jako przesunięcie
  względem horyzontu.
- **Fazy** (scenariusz skoku): `samolot → wyjście → freefall → otwarcie →
  odlot`. Tor gra w `freefall`; pozostałe to krótkie „okładki” (3–6 s)
  z własną kamerą i animacją (samolot odlatuje w górę kadru; baldachim
  rośnie nad flyerem). Otwarcie wymaga pozy „pod czaszą” w katalogu albo
  uproszczenia do cięcia. Fokus zostaje na freefall — pierwsza wersja:
  samolot na starcie i spadochron na końcu jako prosty „pop”.
- **Szczegóły techniczne:** `shadows` i shadow map wyłączyć w `jump` (nie ma
  na co rzucać); `camera.far` albo `Sky distance`; `CameraRig` w trybie
  `follow`; w odtwarzaczu publicznym `handles`/`showPath` są już
  wyłączane propsami; kolor i kierunek `directionalLight` zgrać z `Sky`.
- **Przejście:** twarde cięcie z krótkim fadem (telefon), crossfade tła/mgły
  na desktopie.

### 2.6 Budżet na telefon (tylko odtwarzanie)

Dodatkowo do dzisiejszego: nieba ≤ 0,5 MB, chmury ≤ 0,3 MB, samolot ≤ 0,3 MB
(meshopt), postać ≤ 1,5 MB. DPR ≤ 1,5 na mobile (dziś `[1, 2]`), drei
`PerformanceMonitor` + `AdaptiveDpr`, cienie off w `jump`, ≤ 60 sprite'ów,
bez `transmission` i wolumetryków, `frameloop="demand"` na pauzie. **Nie
mierzyłem na urządzeniu** — to budżety, nie pomiary; zmierzyć na emulacji
telefonu i prawdziwym sprzęcie przed zatwierdzeniem.

### 2.7 Kolejność prac (szacunki)

1. `Scenery` + `Sky` + sprite'y chmur + mgła + przełącznik: **~2 d**
   (niezależne od awatarów).
2. Spadochron proceduralny + samolot: 1–2 d.
3. Otoczenie tunelu (hala stylizowana albo HDRI wnętrza): 1–2 d.
4. Fazy skoku (okładki, kamera): 2–3 d.

---

## 3. Próba techniczna: `scripts/glb-rig-check.mjs`

Skrypt (bez nowych zależności; używa `three` z `node_modules` i istniejącego
`glb-skeleton.mjs`, który rozszerzyłem o zwracanie `gltf` i `nodes`) dla
dowolnego `.glb`: sprawdza kości (tak jak przeglądarka — po
`sanitizeNodeName`), hierarchię, układ i skalę Armature, **stawia model
prawdziwym `applyPoseToBones` w pozie zerowej i mierzy kierunki kończyn**,
liczy długości segmentów po normalizacji do `FLYER_HEIGHT`, porównuje z `SEG`,
podaje gotowy blok nowych wartości i wagę. Kod wyjścia 1 = podmiana
wymaga zmian poza samym plikiem. Test: `scripts/glb-rig-check.test.mjs`.
Modele testowe pobrałem do katalogu tymczasowego, poza repo.

| Model | Kości | Armature (rodzic Hips) | Poza zerowa | Nogi vs `SEG` (biodra nad siatką) | Wniosek |
| --- | --- | --- | --- | --- | --- |
| `xbot.glb` (repo; SHA-1 identyczny z `Xbot.glb` z three.js) | 25/25 | obrót 0°, skala 0,01 | **0,0°** | +1,1 cm | działa bez zmian |
| `Michelle.glb` (three.js, Mixamo) | 25/25 | **obrót +90° wokół X**, skala 0,01 | **90° błędu** | **+13,4 cm** (stopy w siatce) | nazwy OK; poza obrócona, nogi dłuższe |
| `Soldier.glb` (three.js, Mixamo) | 25/25 | **obrót −90° X**, model patrzy w **−Z**, lewa strona = −X | **90° błędu** | +1,4 cm | j.w. + obrót 180° wokół Y |
| Quaternius „Animated Base Character” (Poly Pizza; Rigify `DEF-*`) | **0/25** | root: skala 100, obrót −90/0/180° | — | +4,4 cm | po przemianowaniu 24 kości (eksperyment) brakuje `HeadTop_End` i układ osi do naprawy |

**Czy podmiana jest „bez zmian w kodzie pozowania”?** Tylko warunkowo:
1. nazwy `mixamorig:*` i brak kości pośrednich — OK dla każdego rigu Mixamo;
2. **obrót rodzica Hips = 0 względem świata** — dwa z trzech modeli Mixamo
   z repo three.js tego nie spełniają (eksport przez Blendera/FBX często
   zostawia ±90° na Armature);
3. **proporcje w ±5% `SEG`** — praktycznie nigdy się nie zdarza (tabela
   wyżej: nawet Michelle ma +13 cm w nogach, dokładnie ten mechanizm, który
   handoff opisał dla X Bota).

**Zweryfikowane eksperymentalnie** (skrypty tymczasowe, nie w repo):
- wbicie obrotu Armature w `Hips` (odpowiednik Ctrl+A w Blenderze) + dla
  Soldiera obrót 180° wokół Y → błąd pozy zerowej **0,00°**;
- na prawdziwej siatce skinowanej (Quaternius po przemianowaniu kości):
  wyzerowanie obrotu rodzica `Hips` względem świata (`p.quaternion =
  p.parent.getWorldQuaternion()⁻¹`) stawia postać pionowo (rozmiar bryły
  0,63 × 1,71 × 0,48 zamiast 0,63 × 0,48 × 1,71), kierunek `Neck→Head` +Y.

**Propozycja zmiany kodu (nie wdrożona — poza zakresem researchu):** w
`Flyer.jsx` przed pierwszym `applyPoseToBones` wyzerować obrót rodzica
`Hips` względem świata (3 linie). Wtedy punkt 2 przestaje być wymaganiem.
Odwrócenie o 180° (Soldier) zostaje w pipeline (Blender) albo osobnej
rotacji grupy modelu. Decyzja: pyt. 4.18.

---

## 4. Pytania i decyzje dla właściciela (na wspólną sesję)

**Awatary**
1. **Styl.** Pokaż 3–5 referencji „stylizowane-realistyczne” (gra, film,
   ilustracja). Czy postać ma mieć twarz, czy wystarczy kask + gogle (mniej
   ryzyka „dziwnej twarzy”, mniejsza waga)?
2. **„Fun”** to ten sam kształt w innym stroju (tanie), czy inne proporcje
   („chibi”, duża głowa)? Drugie wymaga `SEG` per postać (1.5, strategia B).
3. **AI w ogóle?** Meshy/Tripo (Pro ~20 USD, na 1 miesiąc) tak/nie? Prawa do
   wyników AI są niepewne; baza CC0 + własna tekstura daje czystszą własność.
4. **Kto robi Blendera:** Ty, zleceniobiorca, czy generujemy/składamy
   w trybie agentowym? Budżet na subskrypcję i/lub zlecenie.
5. **Marka:** logo Made4 na kombinezonie? Paleta (dziś kask `#EF3B24`)?
6. **`xbot.glb` (Adobe) publicznie.** Zamienić przed pierwszą publikacją
   bloga/filmów (zalecam) czy zostawić do czasu własnej postaci? Do
   sprawdzenia przez Ciebie: tekst licencji Adobe o redystrybucji plików.
7. **Kask i gogle:** dalej proceduralnie w kodzie, czy częścią modelu?
8. **Formacje:** różne postacie w jednej formacji (instruktor + uczeń, różne
   budowy, płeć)? Wpływa na liczbę plików i `SEG`.
9. **Podobizna instruktora** jako awatar (zdjęcie → 3D)? Wizerunek własny —
   tak/nie.

**Sceneria**
10. **Styl nieba:** realistyczne (HDRI/zdjęcia) czy stylizowane (Sky +
    bajkowe chmury)? Ma pasować do postaci z pyt. 1–2.
11. **Kadry w skoku:** z boku (horyzont), z góry (ziemia pod stopami),
    kamera towarzysząca? Wpływa na potrzebę „ziemi”.
12. **Ziemia:** generyczna (zalecam, bez IP) czy konkretny teren/lotnisko?
13. **Samolot:** jaki typ (Caravan / Twin Otter / Skyvan / PAC)? Generyczny
    bez malowań jest OK?
14. **Faza otwarcia i odlotu:** pełna animacja z pozą „pod czaszą” czy
    uproszczone cięcie? Ile ma trwać?
15. **Prędkości tła:** fizycznie zgodne z pozycją (belly ≈ 55 m/s, head-down
    ~80+)? Potwierdź liczby.
16. **Otoczenie tunelu:** generyczna hala (zalecam) czy odwzorowanie
    konkretnego tunelu (wymaga zgody operatora)?
17. **Telefon:** skok (niebo + chmury) ma działać w pierwszej wersji, czy
    zaczynamy od desktopu, a telefon dostaje statyczne tło/wideo?

**Inżynierskie**
18. Czy robimy `retarget`/`Flyer` odpornym na obrót Armature (rekomenduję, 3
    linie), czy zostawiamy bramkę w skrypcie i wymagamy Apply Transforms
    w Blenderze?
19. **Kolejność:** scenerie (pkt 3) przed awatarami (pkt 5)? Rekomenduję
    start scenerii (2.7, krok 1 — niezależny od modeli) i równolegle decyzje
    1–6, potem pierwsza własna postać.

---

## 5. Czego nie zweryfikowałem

- Regulaminy Meshy, Tripo i Adobe przeczytane tylko w wersjach
  „FAQ/pricing”; przed zakupem przeczytać ToS (zwłaszcza: czy prawa do
  assetów zostają po anulowaniu planu).
- Nazwy kości z auto-rigu Meshy i działanie Tripo `spec: mixamo` — z
  dokumentacji i testów zewnętrznych, bez konta/klucza API. Skrypt wykryje
  rozjazd przy pierwszym prawdziwym pliku.
- Quaternius sprawdziłem na jednym modelu z Poly Pizza (nie na pełnym
  pakiecie Universal Base Characters); licencję CC0 pakietu potwierdza strona
  Quaternius, modelu z Poly Pizza — nie sprawdzałem osobno.
- Mixamo: parametry auto-rigera (szkielet z palcami, limity pliku) z
  dokumentacji i zasłyszanych opisów — potwierdzić w interfejsie.
- Wydajność na telefonie: brak pomiarów; kompresja `meshopt` sprawdzona w
  Node (te same kości i poza), nie w przeglądarce.
- Prędkości swobodnego spadania — rzędy wielkości, do potwierdzenia.

## 6. Źródła

Awatary i generatory
- Meshy: <https://docs.meshy.ai/llms.txt>, <https://www.meshy.ai/pl/mcp>,
  <https://www.meshy.ai/pricing>, <https://docs.meshy.ai/api/rigging>,
  <https://docs.meshy.ai/api/pricing>, <https://github.com/meshy-dev/meshy-mcp-server>
- Tripo: <https://studio.tripo3d.ai>, <https://www.tripo3d.ai/pricing>,
  <https://developers.tripo3d.ai/en/models/rig>
- Porównanie auto-riggerów (2026): <https://www.strayspark.studio/blog/ai-auto-rigging-showdown-2026-tripo-meshy-cascadeur-mixamo>
- Mixamo FAQ: <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html>;
  redystrybucja: <https://community.adobe.com/t5/mixamo/redistribute-mixamo-animations-as-part-of/td-p/11554550>
- Ready Player Me: <https://avatarsdk.com/blog/2026/01/15/switch-from-ready-player-me-to-avatar-sdk-fast-familiar-production-ready/>,
  <https://variety.com/2025/digital/news/netflix-acquires-ready-player-me-games-avatar-creation-1236612915/>
- Quaternius: <https://quaternius.com/packs/universalbasecharacters.html>,
  <https://quaternius.com/packs/universalanimationlibrary.html>,
  <https://poly.pizza/m/cwYvO5UauX>
- MPFB2: <https://static.makehumancommunity.org/mpfb/faq/use_in_closed_source.html>,
  <https://www.cgchannel.com/2025/03/check-out-open-source-blender-character-generation-plugin-mpfb-2/>
- Modele testowe: <https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf>

Sceneria
- Poly Haven (CC0): <https://polyhaven.com/license>, API <https://api.polyhaven.com>,
  HDRI: <https://polyhaven.com/a/kloppenheim_06_puresky>,
  <https://polyhaven.com/a/photo_studio_loft_hall>,
  <https://polyhaven.com/a/empty_warehouse_01>
- drei (`Sky`, `Clouds`, `Environment`, `useGLTF`, `PerformanceMonitor`):
  <https://github.com/pmndrs/drei> (w repo: 9.122.0)
- Samolot: <https://poly.pizza/m/7cvx6ex-xfL>, <https://blendswap.com/3d/low-poly-airplane>;
  spadochron: <https://www.meshy.ai/tags/parachute>
- Kompresja: <https://gltf-transform.dev/>
