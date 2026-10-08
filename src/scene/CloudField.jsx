import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { clockBounds } from './clock.js';
import {
  CLOUD_CENTER_Y,
  CLOUD_COLUMN,
  CLOUD_VARIANTS,
  LITE_CLOUDS,
  carryLoops,
  cloudLayout,
  edgeFade,
  fallAt,
  fallTable,
  leadSpeed,
  wrapY,
} from './sky.js';
import { useCloudTextures } from './skyTextures.js';

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/**
 * Chmury przelatujące w górę obok flyera (spec 2026-10-07). Flyer zostaje w układzie komory,
 * a świat jedzie w górę z prędkością spadania lidera × Tempo.
 *
 * Przesunięcie to FUNKCJA CZASU PLAYERA (D8), nie suma delt klatek: pauza stoi, przewijanie
 * wstecz cofa, a eksport (stały krok `advance`) daje ten sam film za każdym razem. Pętla
 * dokłada drogę okrążenia (`carryLoops`) — chmury nie cofają się co okrążenie.
 * Bez Toru (czas trwania 0) — zegar ścienny, ta sama konwencja co drgania wiatru w `Scene.jsx`:
 * statyczna Pozycja w Niebie też ma lecieć.
 */
export function CloudField({ preset, tempo, flyers, player, lite }) {
  const count = Math.round(preset.clouds.count * (lite ? LITE_CLOUDS : 1));
  const layout = useMemo(() => cloudLayout(count), [count]);
  const byVariant = useMemo(
    () => Array.from({ length: CLOUD_VARIANTS }, (_, v) => layout.filter((c) => c.variant === v)),
    [layout]
  );
  const textures = useCloudTextures(CLOUD_VARIANTS);
  const meshes = useRef([]);

  const { start, duration } = clockBounds(flyers);
  const lead = flyers[0];
  // ponytail: tablica liczy się przy każdej zmianie `flyers` (App nie memoizuje `sceneFlyers`) —
  // ~600 próbek na minutę Toru, poniżej milisekundy; klucz po clip/pose/dt, gdyby zaczęło ważyć.
  const table = useMemo(
    () => (lead && duration > 0 ? fallTable(leadSpeed(lead), start, start + duration) : null),
    [lead, start, duration]
  );
  const idle = useMemo(() => (lead ? leadSpeed(lead)(start) : 0), [lead, start]);
  const lap = useRef({ base: 0, prevT: start });

  useFrame((state) => {
    let metres;
    if (table) {
      const t = player.time.current;
      const { playing, loop } = player.flags.current;
      const l = lap.current;
      l.base = carryLoops(l.base, l.prevT, t, {
        duration,
        total: table.d[table.d.length - 1],
        looping: playing && loop,
        exporting: player.exporting.current,
      });
      l.prevT = t;
      metres = l.base + fallAt(table, t);
    } else {
      metres = state.clock.elapsedTime * idle;
    }
    const offset = metres * tempo;
    byVariant.forEach((list, v) => {
      const mesh = meshes.current[v];
      if (!mesh) return;
      list.forEach((c, k) => {
        const y = wrapY(c.y0 + offset, CLOUD_COLUMN);
        const s = c.size * edgeFade(y, CLOUD_COLUMN);
        _m.compose(_p.set(c.x, CLOUD_CENTER_Y + y, c.z), state.camera.quaternion, _s.set(s, s, s));
        mesh.setMatrixAt(k, _m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  });

  return byVariant.map((list, v) => (
    <instancedMesh
      key={`${v}-${list.length}`}
      ref={(m) => {
        meshes.current[v] = m;
      }}
      args={[undefined, undefined, list.length]}
      // Instancje rozsiane na 120 m — domyślna sfera ograniczająca z geometrii 1×1 by je ucinała.
      frustumCulled={false}
    >
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={textures[v]}
        color={preset.clouds.tint}
        opacity={preset.clouds.opacity}
        transparent
        depthWrite={false}
      />
    </instancedMesh>
  ));
}
