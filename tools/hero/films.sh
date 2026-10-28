#!/usr/bin/env bash
# Trzy filmy hero made4.pl (indywidualne, dzieci, zawody) i ich plakaty, z oryginalnych nagrań.
# Bez dźwięku, same cięcia, 720×1280, 30 kl./s, H.264 High, bt709. Pierwsza klatka filmu = plakat.
#
#   tools/hero/films.sh [katalog=server/www/static/www]   → video/hero-<nazwa>.mp4, img/hero-<nazwa>.webp
#
# Bez systemowego ffmpeg: FFMPEG=/ścieżka (potrzebny libx264 i libwebp). Nagrania: SRC (domyślnie ~/Pictures/Made4_web,
# katalogi tunnel/ i Sample/). CRF=NN nadpisuje jakość wszystkich filmów; trzymać film ≤ 1,5 MB, CRF ≤ 30.
set -euo pipefail
ff=${FFMPEG:-ffmpeg}
src=${SRC:-$HOME/Pictures/Made4_web}
out=${1:-$(dirname "$0")/../../server/www/static/www}
mkdir -p "$out/video" "$out/img"

T=$src/tunnel
IG=$src/Sample/ScreenRecording_10-15-2026   # nagrania ekranu z Instagrama (1170×2532, pełny zakres jasności)

# film NAZWA CRF UJĘCIE...   UJĘCIE = "plik|start_s|długość_s|kadr_w:kadr_h:x:y[|tempo]"
# Długość w sekundach źródła; tempo < 1 zwalnia ujęcie (0.9 → o 10% dłuższe).
# Filmy z telefonu ffmpeg obraca sam do 2160×3840 (P1036xxx do 1080×1920), kadr liczy się po obrocie.
# Kadr z Instagrama (864×1536 od 156,130) omija pasek stanu (y<105), strzałkę (x<135), ikony z prawej (x>1035)
# i podpis (y>1900).
film() {
  local name=$1 crf=${CRF:-$2}; shift 2
  local args=() chains="" labels="" i=0 file in dur crop speed range
  for shot in "$@"; do
    IFS='|' read -r file in dur crop speed <<<"$shot"
    range=tv; [[ $file == *ScreenRecording* ]] && range=pc
    args+=(-ss "$in" -t "$dur" -i "$file")
    chains+="[$i:v]setpts=(PTS-STARTPTS)/${speed:-1},crop=$crop,scale=720:1280:flags=lanczos:in_range=$range:out_range=tv,fps=30,format=yuv420p,setsar=1[v$i];"
    labels+="[v$i]"
    i=$((i + 1))
  done
  "$ff" -v error -y "${args[@]}" -filter_complex "${chains}${labels}concat=n=$i:v=1:a=0[v]" -map "[v]" -an \
    -c:v libx264 -profile:v high -preset slow -crf "$crf" -pix_fmt yuv420p \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
    -movflags +faststart "$out/video/hero-$name.mp4"
  # WebP trzyma kolor w BT.601: przejście przez RGB, inaczej czerwienie plakatu skaczą przy starcie filmu.
  "$ff" -v error -y -i "$out/video/hero-$name.mp4" -frames:v 1 \
    -vf "scale=in_color_matrix=bt709:in_range=tv,format=rgb24,scale=out_color_matrix=bt601:out_range=tv,format=yuv420p" \
    -c:v libwebp -quality 78 "$out/img/hero-$name.webp"
  echo "hero-$name.mp4 $(stat -c %s "$out/video/hero-$name.mp4") B"
}

# Sala (Rafał pokazuje ułożenie rąk) → korekta rąk kursantki → w tunelu: łapie jej chwyty → trzyma ją z bliska
# → obraca ją, stojąc za nią → łapie po przewrocie i lot się uspokaja.
film indywidualne 27 \
  "$T/IMG_3264.MOV|4.5|2.9|1215:2160:0:1100" \
  "$T/IMG_3270.MOV|0.0|2.9|1350:2400:450:650" \
  "$T/IMG_3276.MOV|14.6|1.5|2160:3840:0:0" \
  "$T/IMG_3276.MOV|4.0|1.5|2160:3840:0:0" \
  "$T/IMG_3276.MOV|23.4|1.5|2160:3840:0:0" \
  "$T/IMG_3276.MOV|29.4|1.8|2160:3840:0:0"

# Rafał trzyma dziecko w pozycji przy drzwiach → odprawa grupy przed lotem.
film dzieci 27 \
  "$T/IMG_3294.MOV|1.0|4.5|1800:3200:0:150" \
  "$T/IMG_3296.MOV|2.5|5.0|1620:2880:200:160"

# Ławka przed rundą (kask „904”) → Rafał idzie z kaskiem przez Flybar → drużyna przy drzwiach → cztery
# momenty rund dynamic z Maćkiem (Rafał czarno-czerwony, Maciek czerwony) z różnych kamer.
film zawody 29 \
  "$T/P1036006.MOV|5.9|1.8|1080:1920:0:0" \
  "$IG 15-09-22_1.MP4|9.62|1.93|720:1280:315:130" \
  "$IG 15-11-22_1.MP4|4.17|1.8|864:1536:156:130|0.9" \
  "$IG 15-09-22_1.MP4|16.65|1.4|864:1536:156:130" \
  "$IG 15-09-22_1.MP4|25.3|1.4|864:1536:156:130" \
  "$IG 15-09-22_1.MP4|45.55|1.45|864:1536:156:130" \
  "$IG 15-09-22_1.MP4|69.7|1.45|864:1536:156:130"
