#!/bin/bash
# Łańcuch: finalny render v2, potem benchmark kosztu klatki (Cycles 64/32/16 próbek, Eevee) w 1280×720.
cd "$(dirname "$0")"
B=/snap/bin/blender
run() { name=$1; shift; echo "== $name $(date +%H:%M:%S)"; $B --background --python scene.py -- "$@" 2>&1 | grep -E "RENDER_SECONDS|Traceback|line [0-9]+|Error" | sed "s/^/$name: /"; }
run final --res 1600x900 --samples 64 --out c_podhale_v2.png
run cycles64 --res 1280x720 --samples 64 --out bench_cycles64.png
run cycles32 --res 1280x720 --samples 32 --out bench_cycles32.png
run cycles16 --res 1280x720 --samples 16 --out bench_cycles16.png
run eevee --engine eevee --res 1280x720 --out bench_eevee.png
echo "== DONE $(date +%H:%M:%S)"
