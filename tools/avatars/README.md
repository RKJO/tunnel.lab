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
