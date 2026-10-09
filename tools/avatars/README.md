# tools/avatars — awatary (MakeHuman / MPFB2 → rig Mixamo → GLB)

Runda 1 (2026-10-08): `mock.py` buduje w Blenderze 5.2 ciało z MPFB2 (CC0) z rigiem `mixamo` (52 kości
`mixamorig:*` + dodany `HeadTop_End`), kombinezon jako strefy materiałów, lamówkę i zamek jako rurki, kask,
buty, dla skydivera kontener z uprzężą; renderuje arkusz ujęć i opcjonalnie eksportuje GLB.
Strona z makietami: https://claude.ai/artifact/KDWN16VGRgguKSYpMypG43 · brief: `docs/awatary-brief.md`.

Wymagania: Blender 5.2 (snap) z rozszerzeniem MPFB v2.0.17 — instalacja z zipa (platforma rozszerzeń nie
synchronizuje się bez „online access” w preferencjach):

```bash
curl -sSL -o /tmp/mpfb.zip 'https://extensions.blender.org/download/sha256:4f0a879d64a39bf646fbf5f53601ac678855da329d650617dca5737548239a87/add-on-mpfb-v2.0.17.zip?repository=%2Fapi%2Fv1%2Fextensions%2F&blender_version_min=4.2.0'
blender -b --command extension install-file -r user_default -e /tmp/mpfb.zip
```

Użycie (ok. 55 s na wygląd przy 900×1200 / 48 próbek, CPU):

```bash
cd /tmp   # nie z katalogu z pobranymi plikami
blender -b --python tools/avatars/mock.py -- --variant tunnel --palette white --out /tmp/av --views front34,side,back \
  --glb /tmp/av/flyer-mpfb.glb          # tunnel|skydiver|fun × white|black|fun; --preview = Workbench
node scripts/glb-rig-check.mjs /tmp/av/flyer-mpfb.glb   # kontrakt silnika (2026-10-08: ZGODNY, poza zerowa 0,0°)
```

Pułapka: w zsh `for s in "a b"; do set -- $s` NIE rozbija słów (partia renderów padła po 5 s na wariant) —
pętle po parach uruchamiać przez `bash -c` albo `${=s}`.
