/**
 * Światło obrysowe filmu „jak z kamery”: dwa światła zza flyera, zawsze po drugiej stronie niż kamera. Rysują jasną
 * krawędź na kasku, barkach i nogach, więc czarny kombinezon odcina się od ciemnej hali.
 *
 * W materiale flyera, a nie jako światło sceny: three.js nie umie oświetlić wybranych obiektów, a światło sceny
 * zapalało szybę i dyfuzor. Hala w filmie zostaje taka jak w podglądzie. Liczy je ten sam BRDF co zwykłe światła.
 */
const DIRECTIONS = ['-0.9, 0.45, -0.8', '0.9, 0.45, -0.8']; // układ kamery: w bok, w górę, w głąb kadru
const COLOR = '8.0, 8.8, 10.0';

function addRim(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <lights_fragment_begin>',
    `#include <lights_fragment_begin>
    ${DIRECTIONS.map(
      (d) => `directLight.color = vec3(${COLOR});
    directLight.direction = normalize(vec3(${d}));
    directLight.visible = true;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);`
    ).join('\n')}`
  );
}

/** Zapala obrys na materiałach modelu; zwraca funkcję, która go gasi. Materiały są wspólne dla flyerów z tym samym awatarem. */
export function lightRim(model) {
  const materials = new Set();
  model.traverse((o) => o.isMesh && [o.material].flat().forEach((m) => materials.add(m)));
  const set = (on) =>
    materials.forEach((m) => {
      if (on) m.onBeforeCompile = addRim;
      else delete m.onBeforeCompile;
      m.needsUpdate = true;
    });
  set(true);
  return () => set(false);
}
