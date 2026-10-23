#!/usr/bin/env bash
# Film MP4 → sekwencja klatek WebP do hero (site/hero/scroll-hero.js).
#
#   tools/hero/frames.sh film.mp4 site/hero/frames/desktop [klatek=120] [szerokość=1280]
#   tools/hero/frames.sh film-9x16.mp4 site/hero/frames/mobile 120 720
#
# Klatki rozkładają się równo na całej długości filmu; 0001.webp to poster.
# Bez systemowego ffmpeg: FFMPEG=/ścieżka/do/ffmpeg tools/hero/frames.sh …
set -euo pipefail

in=$1
out=$2
n=${3:-120}
w=${4:-1280}
FFMPEG=${FFMPEG:-ffmpeg}

# Długość filmu z nagłówka ffmpeg — bez ffprobe, którego statyczne binarki nie mają.
# `ffmpeg -i` bez pliku wyjściowego kończy się kodem 1 — stąd `|| true`, inaczej
# pipefail ubija podstawienie bez słowa.
dur=$( ("$FFMPEG" -i "$in" 2>&1 || true) | sed -n 's/.*Duration: \([0-9:.]*\),.*/\1/p' | head -1)
[ -n "$dur" ] || { echo "Nie odczytam długości: $in" >&2; exit 1; }
fps=$(LC_ALL=C awk -F: -v n="$n" '{printf "%.4f", n / ($1 * 3600 + $2 * 60 + $3)}' <<<"$dur")

mkdir -p "$out"
rm -f "$out"/[0-9][0-9][0-9][0-9].webp
"$FFMPEG" -v error -y -i "$in" \
  -vf "fps=$fps,scale=$w:-2" -frames:v "$n" \
  -c:v libwebp -quality 78 -compression_level 6 "$out/%04d.webp"

echo "$(ls "$out" | wc -l) klatek, $(du -sh "$out" | cut -f1) w $out (film $dur, $fps kl./s)"
