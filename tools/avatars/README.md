# Awatary z Tripo

Postać flyera powstaje w [Tripo](https://developers.tripo3d.ai) przez `tripo-cli` (`npm i -g tripo-cli`,
klucz API: `tripo login --paste`, trafia do `~/.tripo/config.json`). Kredyty API to osobny produkt niż
subskrypcja Tripo Studio. Cennik: https://developers.tripo3d.ai/en/pricing (2026-10: obraz 15 kr.,
model z teksturą i geometrią HD 60, rig 25; 100 kr. = 1 USD).

## Potok

1. **T-poza ze zdjęcia** (model obrazu `banana_pro`, czyli Gemini 3 Pro — przyjmuje nazwę backendu):

       tripo generate image-to-image wycinek.png --model banana_pro -p t_pose=true \
         --prompt "Full-body front view of the same flyer ... T-pose ... plain light grey studio background"

   Poprawki wyglądu (kask, logo, wizjer) to kolejny `image-to-image` na wyniku; zdjęcia referencyjne idą
   przez `tripo files upload` i `-p 'inputs=["file_…","file_…"]'` (w prompcie `image[1]`, `image[2]`).
2. **Widok z tyłu** (i profil, gdy z boku coś wystaje — kamera na kasku, kontener) tym samym poleceniem
   z obrazu przodu.
3. **Model 3D z widoków** (nazwy plików `front/back/right` mówią, który to widok):

       tripo make front.png back.png -p texture_quality=detailed -p geometry_quality=detailed \
         -p texture_version=v3.5-20260815 -p delight=true

   Manekin bez tekstury: `-p texture=false -p pbr=false -p geometry_quality=detailed` (obraz: i2i z
   anatomicznego manekina na „stylized smooth test-dummy, seam lines at joints, egg-shaped head, no helmet” —
   właściciel 2026-10-09: nie człowiek, bliżej X Bota). Kobiety: i2i z mężczyzny w T-pozie („slim woman,
   same pose/outfit”), a kobiecą sylwetkę trzeba nazwać wprost („fuller bust, narrow waist, wider rounded
   hips, shoulders narrower than hips”) — bez tego wychodzi chłopięca.
4. **Rig Mixamo** — koniecznie `rig-v1.0`; domyślny `rig-v2.0` mimo `--spec mixamo` daje kości `tripo::*`:

       tripo anim rig <task_id> --rig-type biped --spec mixamo --out-format glb -p model=v1.0-20240301

5. **Plik dla silnika**:

       blender -b --factory-startup -P tools/avatars/tripo_to_app.py -- rig.glb public/models/flyer-x.glb 40000
       node scripts/glb-rig-check.mjs public/models/flyer-x.glb

   Skrypt obraca postać przodem do +Z, usuwa kość `Root`, prostuje kostki i palce stóp, dokłada końcówki
   (`HeadTop_End`, `*HandMiddle1`), decymuje do 40 tys. trójkątów, matowi kombinezon i eksportuje GLB.
6. **Jeden kask dla wszystkich** (właściciel 2026-10-09: Cookie G35, matowy czarny, lustrzana szybka,
   skydiverzy z kamerą; manekin bez kasku):

       blender -b --factory-startup -P tools/avatars/helmet_swap.py -- g35.glb cel.glb wyjscie.glb \
         [--cam] [--shell black|white] [--front +x|-x|+y|-y]

   Dawca to sam kask z Tripo (`tripo make zdjecie-3-4.png -p texture=false -p pbr=false -p
   geometry_quality=detailed` ze zdjęcia produktu przerobionego i2i na widok 3/4 z nieprzezroczystą szybką;
   `--front` mówi, którą osią patrzy — G35 z tego ujęcia: `+y`). Skrypt decymuje go do 16 tys. trójkątów,
   skaluje do szerokości kasku dawcy-skydivera (`HELMET_W` × `--scale` 0,86 × wzrost celu — rozmiar
   przyjęty przez właściciela) i stawia środkiem bryły tam, gdzie tamten siedział (`HELMET_C` nad stawem
   głowy). Z `--cam` dokłada kamerę-bryłę jak GoPro na szczyt. Szybkę wyznacza okienkiem kątowym wokół
   środka głowy (±78°, od szczęki do brwi) i daje jej materiał `visor` (przydymione lustro; odbicia dokłada
   `Flyer.jsx`); reszta dostaje jeden matowy lakier `--shell` (cały czarny albo cały biały, bez pasów).
   U celu kurczy jego głowę z kaskiem do środka nowego kasku (szyja zostaje ciągła) i przypina kask
   sztywno do Head. Cele to pliki SPRZED zamiany (archiwum `przed-kaskiem/` poza repo) — plik z kaskiem nie
   nadaje się na wejście drugi raz. Dawcą może też być rigowana postać z własnym kaskiem (pierwsza wersja:
   kask skydivera z wag Head ≥ 0,5, skóra po teksturze, kamera spłaszczana bez `--cam`).
   Sylwetkę bez nowej generacji poprawia `tools/avatars/slim.py` (wierzchołki promieniowo do osi kości wagą:
   talia, uda) — tak skydiverka dostała smuklejszą talię i uda (właściciel 2026-10-09).
   Szyję i osadzenie kasku poprawia `node tools/avatars/neck.mjs we.glb wy.glb k góra niżej` wprost w GLB, bez
   eksportu z Blendera (reszta pliku bajt w bajt); zawsze na pliku sprzed poprawki — drugi przebieg dokłada drugi raz. 2026-10-27, wzorem Skydivera, któremu kask leży najlepiej:
   Czarny `1.0 2.0 0.007` (szyja 0,046 → 0,039 wzrostu, kask schodzi na kołnierz), Czerwony `1.0 2.0 0`,
   Tunelowa `0.6 2.0 0`. Po zmianie Czarnego trzeba przerenderować jego film na made4.pl: `site-anim/README.md`.
7. **Wpis w `src/scene/avatars.js`**: plik, etykieta i `headScale` (1 przy przeszczepionym kasku; gdy model
   zostaje z własnym, generator 3D pogrubia kask o 7–14% względem obrazu i skala kości `Head` wraca go do
   proporcji ze zdjęcia — stosunek szerokości kasku do rozpiętości ramion ok. 0,127). `SEG` w
   `segments.js` stroi się pod domyślnego flyera z tabeli `glb-rig-check` (sekcja [4]).

Pułapki: `tripo generate` nie ma `--dry-run` (ma go `make`); kilka zadań obrazu naraz Tripo odrzuca —
obrazy po kolei, modele i rigi mogą iść równolegle; nazwy `--name` z podkreślnikiem zapisują się z myślnikiem,
więc rig adresujemy po `task_id`.

## Remaster z surowych modeli (Czarny i Czerwony, 2026-11-10)

Surowe rigi z Tripo mają ok. 2 mln trójkątów i tekstury 4096, a `tripo_to_app.py` decymuje je bez wypalania,
więc fałdy, szwy, sznurówki i palce ginęły. Remaster bierze te same surowe pliki (archiwum poza repo:
`~/workspace/priv/awatary-src/2026-10-09-tripo-fpo/modele/`, kask `kask-g35/g35-tripo-hd.glb`) i nie zużywa
kredytów. Zastępuje kroki 5–6 potoku dla tych dwóch postaci.

1. **Kask** (raz, wspólny):

       blender -b --factory-startup -P tools/avatars/helmet_radial.py -- g35-tripo-hd.glb KATALOG
       blender -b --factory-startup -P tools/avatars/helmet_build.py -- KATALOG        # -> KATALOG/helmet.blend

   `helmet_radial.py` ustawia kask przodem do −Y i zapisuje mapę promieni zewnętrznej powłoki;
   `helmet_build.py` spawa łaty surowej bryły, dzieli ją na skorupę i wnętrze po kierunku normalnej, decymuje
   (10 tys. + 2,4 tys. trójkątów), wypala mapę normalnych na jeden płat UV (rzut azymutalny od czubka) i dokłada
   szybkę jako osobną gładką siatkę o obrysie z `visor_outline.py` (materiał `visor`, jak chce `Flyer.jsx`).
2. **Postać**:

       blender -b --factory-startup -P tools/avatars/flyer_remaster.py -- a4_rig.glb KATALOG/helmet.blend \
           flyer-tunnel-black.glb --shoes-from b3_rig.glb --no-red-above 0.775 --elbow-ratio 1.12
       blender -b --factory-startup -P tools/avatars/flyer_remaster.py -- b3_rig.glb KATALOG/helmet.blend \
           flyer-tunnel-red.glb --crotch 0.9 --collar 0.852,0.870

   Skrypt poprawia sylwetkę na surowej siatce i kościach razem (pochylenie nóg, głębokość talii, miednicy i
   klatki, brzuch, ramiona, głowa nad barkami), usuwa wygenerowaną głowę, kask i szyję, wstawia czystą szyję ze
   ściągaczem kołnierza, z `--shoes-from` przeszczepia buty z drugiego rigu i dociąga nogawki, wypala kolor i
   mapę normalnych 2048 na zdecymowaną siatkę z nowymi UV, poprawia kolor tam, gdzie decyduje położenie w 3D
   (białe buty, resztki logo, panel w kroku), naprawia szkielet jak `tripo_to_app.py`, z `--elbow-ratio`
   przesuwa łokieć razem z wagami i przypina kask do kości `Head`.
   Kołnierz (2026-11-13, „przerwa na połączeniu szyi z barkami”) leży na krawędzi, wzdłuż której ucięto
   kombinezon: w każdym kierunku na najdalszym otwartym brzegu, 1 cm za nim pod materiałem, dolne pierścienie
   z wagami barków pod spodem, górne z wagami szyi. Mięsień czworoboczny dalej niż 2 cm od kołnierza zostaje.
   Wagi `Head` na szyi zaczynają się tuż pod jej stawem (niżej skóra fałduje się w kreskę przy odchylonej głowie).
3. **Kontrola**: `node scripts/glb-rig-check.mjs plik.glb` oraz
   `blender -b --factory-startup -P tools/avatars/proportions.py -- plik.glb` (proporcje ciała obok wartości
   podręcznikowych). Po zmianie proporcji ręki dostroić `SEG.upperArm`/`forearm` w `src/scene/segments.js`.

4. **Poprawki wyglądu (2026-12-30)**: `python3 tools/avatars/retouch.py wejscie.glb wyjscie.glb black|red` (numpy,
   Pillow): kask 8° do przodu i 4,5 cm za kark, kości rąk na środku rękawa, węższa szyja, rękawice, buty,
   materiały.
   Wejście to wynik punktu 2, nie plik z `public/models/`; ten sprzed poprawek:
   `git show ac4f8a3:public/models/flyer-tunnel-black.glb`. Manekin: `mannequin.py`, wejście z tego samego commita.
5. **Drugi kask** (Sky): `python3 tools/avatars/helmet_sky.py public/models/helmet-sky.glb` (numpy). Kształt to trzy profile
   w centymetrach na początku pliku, a szybka, dolny pas, zawias i szczeliny to pola pod nimi. Miejsce na głowie liczy `Flyer.jsx`.

**Sam nowy kask** na awatarze z kaskiem z `helmet_swap.py` (Skydiver), bez ruszania ciała:

    blender -b --factory-startup -P tools/avatars/helmet_refit.py -- public/models/flyer-skydiver.glb \
        KATALOG/helmet.blend flyer-skydiver.glb --cam

Stary kask (materiały `visor` i `helmet-black`, razem z kamerą) wypada; nowy ma 22,5 cm przy 1,8 m jak u Czarnego
i Czerwonego, stoi nad starym i ma dolną krawędź na tej samej wysokości. `--cam` dokłada kamerę jak GoPro.

Pułapki: surowa bryła to setki niezespawanych łat (bez spawania decymacja rozrywa szwy, `smart_project` daje
tysiące wysepek); ścianki równoległe do promienia mają zdegenerowane UV i dostają materiał bez mapy normalnych;
importer glTF zostawia wszystko zaznaczone (przed `mesh.delete` najpierw odznaczyć); wypalanie `POSITION` sumuje
próbki (`samples = 1`); atrybuty koloru wierzchołków trzeba usunąć przed eksportem, inaczej plik rośnie o 0,5 MB.
Szyja i kołnierz wysokiej siatki służą tylko do wypalania: kopia niskiej siatki dostaje je też, więc są jawnie
usuwane (inaczej dwie szyje w jednym miejscu migoczą plamami); wypalona szyja łapie wargę kołnierza 1 mm od skóry,
więc jej teksele dostają kolor skóry wprost. Materiały GLB są dwustronne: dziury pokazują wnętrze, nie tło.
Tunelowej remaster nie bierze: pod kucykiem Tripo pomalowało kombinezon na skórę i różowo, a kark leży w jednej
linii z plecami, więc szyja i kołnierz przebijają plecy (próba 2026-11-13; kobieca sylwetka idzie osobno).
