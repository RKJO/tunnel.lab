# tools/avatars — awatary (MakeHuman / MPFB2 → rig Mixamo → GLB)

`mock.py` buduje w Blenderze 5.2 postać flyera: ciało z MPFB2 (CC0; `--gender m|f`) z rigiem `mixamo`
z MPFB (52 kości `mixamorig:*` + dodany `HeadTop_End`), kombinezon jako strefy materiałów na siatce ciała
(baza / wzmocnienia / rękawice / buty / stójka), lamówkę i zamek jako rurki po szwach, kask dopasowany do
głowy (`--helmet g3|round|open`: full face z dużym wizjerem, okrągły z mniejszym, otwarty z goglami), buty
z siatki stopy, dla `--variant skydiver` luźniejszy kombinezon, kontener z klapą i uchwytem BOC oraz uprząż
z płaskich taśm (pas piersiowy z klamrą, poduszka wyczepienia, rączka zapasowego, pasy udowe). Renderuje
arkusz ujęć (studio jak w pakiecie referencyjnym) i z `--glb` eksportuje pełny zestaw do aplikacji.

Runda 1 (2026-10-08, makiety): https://claude.ai/artifact/KDWN16VGRgguKSYpMypG43 · brief: `docs/awatary-brief.md`.
Runda 2 (2026-10-09, wersja w aplikacji): https://claude.ai/artifact/3KMieCudaZbnjaf2jVXj6E — kask g3, czarny wzorzec,
kolory per flyer, cztery modele.

## Wymagania

Blender 5.2 (snap) z rozszerzeniem MPFB v2.0.17 — instalacja z zipa (platforma rozszerzeń nie
synchronizuje się bez „online access” w preferencjach):

```bash
curl -sSL -o /tmp/mpfb.zip 'https://extensions.blender.org/download/sha256:4f0a879d64a39bf646fbf5f53601ac678855da329d650617dca5737548239a87/add-on-mpfb-v2.0.17.zip?repository=%2Fapi%2Fv1%2Fextensions%2F&blender_version_min=4.2.0'
blender -b --command extension install-file -r user_default -e /tmp/mpfb.zip
```

## Pliki produkcyjne (`public/models/`)

Cztery zestawy, każdy ok. 2,3–2,5 MB i 60–65 tys. trójkątów (ciało 27 tys., kask ok. 20 tys., reszta
rurki i buty), bez tekstur — kolory to materiały, aplikacja przebarwia `suit-base` i `suit-accent` per flyer:

```bash
cd /tmp   # nie z katalogu z pobranymi plikami
for spec in "tunnel m" "tunnel f" "skydiver m" "skydiver f"; do set -- $spec   # w zsh: bash -c '…' albo ${=spec}
  blender -b --python tools/avatars/mock.py -- --variant $1 --gender $2 --palette black --helmet g3 \
    --out /tmp/av --views '' --glb public/models/flyer-$1-$2.glb
done
node scripts/glb-rig-check.mjs public/models/flyer-tunnel-m.glb   # 25/25 kości, poza zerowa 0,0°, propozycja SEG
```

Eksport: krzywe → siatki; kask, wizjer i zawiasy dostają wagę 1,0 na `mixamorig:Head`, kontener na
`Spine2`, reszta (lamówka, zamek, buty, taśmy, klamry) wagi od najbliższego wierzchołka ciała (KDTree);
wszystko jako osobne siatki skinowane do tego samego rigu. Przy `--glb` rurki i sfery kasku są rzadsze
(`TUBE_RES`, `HELMET_RES`), subsurf kasku wyłączony, butów na poziomie 1.

## Rendery

```bash
blender -b --python tools/avatars/mock.py -- --variant tunnel --palette black --helmet g3 --gender f \
  --out /tmp/av --views front34,side,back --samples 64 --res 900x1200      # ok. 55 s na ujęcie, CPU
blender -b --python tools/avatars/mock.py -- --variant tunnel --palette black --helmet g3 \
  --out /tmp/av --views head34,headside --res 800x900                      # zbliżenia kasku (85 mm)
```

`--preview` = Workbench (kilka sekund, bez świateł Cycles) do sprawdzania geometrii. Palety: `white`
(referencja M87: biel, czarna Cordura, pomarańczowa lamówka), `black` (czerń + czerwień Made4), `fun`.

Pułapki (2026-10-09): w Principled 4.x nawet `Sheen Weight` 0,12 rozjaśnia czerń do szarości, a domyślne
4 % odbić dielektryka przy chropowatości 0,8 dokłada resztę — tkaniny mają `sheen=0`, `spec` 0,15–0,2;
tonowanie Filmic (AgX dodatkowo podnosił czernie). `fit_helmet` szuka środka i promienia skorupy tak, by
każdy wierzchołek głowy miał ≥ 1,2 cm luzu (do wizjera ≥ 0,8 cm) — bez tego twarz wystawała przed szczękę.
W zsh `for s in "a b"; do set -- $s` NIE rozbija słów — pętle po parach przez `bash -c` albo `${=s}`.
