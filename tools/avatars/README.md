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
         [--cam] [--shell black|white] [--front +x|-x|+y|-y] [--visor smoke|tint|milk|mirror]

   Dawca to sam kask z Tripo (`tripo make zdjecie-3-4.png -p texture=false -p pbr=false -p
   geometry_quality=detailed` ze zdjęcia produktu przerobionego i2i na widok 3/4 z nieprzezroczystą szybką;
   `--front` mówi, którą osią patrzy — G35 z tego ujęcia: `+y`). Skrypt decymuje go do 16 tys. trójkątów,
   skaluje do szerokości kasku dawcy-skydivera (`HELMET_W` × `--scale` 0,86 × wzrost celu — rozmiar
   przyjęty przez właściciela) i stawia środkiem bryły tam, gdzie tamten siedział (`HELMET_C` nad stawem
   głowy). Skorupę lekko wygładza (Laplace z zachowaniem objętości), daje gładkie cieniowanie i ucina
   „sople” spod dołu (zdecymowana błona otworu z Tripo — wierzchołki niżej niż 3. percentyl wysokości w
   sektorze azymutu wracają na krawędź). Z `--cam` dokłada kamerę-bryłę jak GoPro na szczyt. Szybka to
   osobna, gładka bryła (właściciel 2026-10-09: ząbkowana krawędź z wyboru ścian łapała rozbłyski):
   siatka kątowa w kształcie zaokrąglonego prostokąta (az ±76°, wysokość −21…25° nad środkiem głowy),
   promień z rzutu na skorupę wygładzony na siatce, 2,5 mm nad skorupą, rant wpuszczony 6 mm w skorupę;
   materiał `visor` wg `--visor` (`smoke` ciemne lustro jak okulary — domyślny, `tint` ciemny dielektryk z
   lakierem = clearcoat w three.js, `milk` szara matowa, `mirror` pierwsze lustro; odbicia dokłada
   `Flyer.jsx`); reszta dostaje jeden matowy lakier `--shell`. U celu ściska głowę z jej kaskiem w poziomie
   do walca szyi (spod kasku widać szyję, nie brodę), szyję nad nasadą ubiera w ciemną kominiarkę i przypina
   kask sztywno do Head. Cele to pliki SPRZED zamiany (archiwum `przed-kaskiem/` poza repo) — plik z kaskiem
   nie nadaje się na wejście drugi raz. Dawcą może też być rigowana postać z własnym kaskiem (pierwsza wersja:
   kask skydivera z wag Head ≥ 0,5, skóra po teksturze, kamera spłaszczana bez `--cam`).
   Sylwetkę bez nowej generacji poprawia `tools/avatars/slim.py` (wierzchołki promieniowo do osi kości wagą:
   talia, uda) — tak skydiverka dostała smuklejszą talię i uda (właściciel 2026-10-09).
   **Skydiverka v3** (właściciel 2026-10-09 po: „wygląda jak chłop”, kontener za duży; u Skydivera
   „poprawnie narysowany”) to Tunelowa z kontenerem Skydivera i uprzężą z taśmy — przed kaskiem:

       blender -b --factory-startup -P tools/avatars/container_swap.py -- przed-kaskiem/flyer-skydiver.glb \
         przed-kaskiem/flyer-tunnel-f.glb przed-kaskiem/flyer-skydiver-f3.glb --harness

   (ściany dawcy dalej niż `--cut` 0,10 wzrostu za kręgosłupem, między pasem a barkami, przeskalowane do celu
   i wpuszczone rantem w plecy; uprząż: szelki, pas piersiowy z klamrą, pętle udowe, czerwona poduszka
   wyczepu — taśma rzucona na skórę celu; wagi z najbliższego wierzchołka celu), potem `helmet_swap.py --cam`.
   **Manekin robot** (właściciel: bardziej robotyczny, mniej ludzki, przejście w nadgarstkach) — bez kasku:

       blender -b --factory-startup -P tools/avatars/mannequin_robot.py -- flyer-mannequin.glb wyjscie.glb \
         [--muscle 1] [--hands 1.25]

   (pierścienie ciemnego metalu na stawach cięte płaszczyzną — prosta krawędź, biały błyszczący plastik,
   garby mięśni wzdłuż kości, większe dłonie wokół nadgarstka). Wejście: manekin z `tripo_to_app.py` (archiwum `przed-kaskiem/flyer-mannequin-v2.glb`; `flyer-mannequin.glb` tam to stary, anatomiczny).
7. **Wpis w `src/scene/avatars.js`**: plik, etykieta i `headScale` (1 przy przeszczepionym kasku; gdy model
   zostaje z własnym, generator 3D pogrubia kask o 7–14% względem obrazu i skala kości `Head` wraca go do
   proporcji ze zdjęcia — stosunek szerokości kasku do rozpiętości ramion ok. 0,127). `SEG` w
   `segments.js` stroi się pod domyślnego flyera z tabeli `glb-rig-check` (sekcja [4]).

Pułapki: `tripo generate` nie ma `--dry-run` (ma go `make`); kilka zadań obrazu naraz Tripo odrzuca —
obrazy po kolei, modele i rigi mogą iść równolegle; nazwy `--name` z podkreślnikiem zapisują się z myślnikiem,
więc rig adresujemy po `task_id`.
