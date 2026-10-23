#!/usr/bin/env bash
# Wymaga: pip install edge-tts (albo EDGE_TTS=/ścieżka/edge-tts) i gst-play-1.0. Zatrzymanie: pkill -x gst-play-1.0
# say.sh "tekst" [głos]  — naturalny polski lektor (Edge TTS) + odtworzenie przez gst-play.
S=${SAY_DIR:-/tmp/say}; mkdir -p "$S"; PY=${EDGE_TTS:-edge-tts}
V=${2:-pl-PL-MarekNeural}
OUT=$S/say-$(date +%H%M%S).mp3
$PY --voice "$V" --rate=+5% --text "$1" --write-media "$OUT" >/dev/null 2>&1 || { echo "synteza nie powiodła się"; exit 1; }
echo "plik: $OUT"
gst-play-1.0 --quiet "$OUT" >/dev/null 2>&1
