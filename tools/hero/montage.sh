#!/usr/bin/env bash
# Skleja klipy hero w jeden film (bez dźwięku, 1280 px szer., 24 fps) do pocięcia przez frames.sh.
# Użycie: tools/hero/montage.sh wynik.mp4 klipA.mp4 [klipB.mp4 ...]
# Każdy klip skalowany do 1280×720 (cover), żeby sekwencja klatek miała jeden rozmiar.
# Bez systemowego ffmpeg: FFMPEG=/ścieżka tools/hero/montage.sh …
set -euo pipefail
out=$1; shift
ff=${FFMPEG:-ffmpeg}
tmp=$(mktemp -d)
list="$tmp/list.txt"
i=0
for clip in "$@"; do
  i=$((i + 1))
  "$ff" -v error -y -i "$clip" -vf "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=24" \
    -c:v libx264 -crf 18 -pix_fmt yuv420p -an "$tmp/$i.mp4"
  echo "file '$tmp/$i.mp4'" >> "$list"
done
"$ff" -v error -y -f concat -safe 0 -i "$list" -c copy "$out"
rm -rf "$tmp"
"$ff" -hide_banner -i "$out" 2>&1 | grep -E 'Duration' | sed 's/^ *//'
