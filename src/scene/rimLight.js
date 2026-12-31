/**
 * Światło obrysowe filmu „jak z kamery”: dwa światła zza flyera, zawsze po drugiej stronie niż kamera. Rysują jasną
 * krawędź na kasku, barkach i nogach, więc czarny kombinezon odcina się od ciemnej hali.
 *
 * W materiale flyera, a nie jako światło sceny: three.js nie umie oświetlić wybranych obiektów, a światło sceny
 * zapalało szybę i dyfuzor. Hala w filmie zostaje taka jak w podglądzie. Liczy je ten sam BRDF co zwykłe światła.
 */
const DIRECTIONS = ['-0.9, 0.45, -0.8', '0.9, 0.45, -0.8']; // układ kamery: w bok, w górę, w głąb kadru
const COLOR = [8, 8.8, 10];
/** Siła obrysu: pełna w filmie „jak z kamery”, słaba na co dzień w Tunelu, żadna w Niebie (tło jest jasne). */
export const RIM = { film: 1, tunnel: 0.09, off: 0 };

const addRim = (level) => (shader) => {
  const color = COLOR.map((c) => (c * level).toFixed(3)).join(', ');
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <lights_fragment_begin>',
    `#include <lights_fragment_begin>
    ${DIRECTIONS.map(
      (d) => `directLight.color = vec3(${color});
    directLight.direction = normalize(vec3(${d}));
    directLight.visible = true;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);`
    ).join('\n')}`
  );
};

/**
 * Ustawia siłę obrysu na materiałach modelu. Materiały są wspólne dla flyerów z tym samym awatarem i wszyscy proszą
 * o tę samą siłę, więc nic nie gaśnie przy odmontowaniu: usunięcie jednego flyera zgasiłoby obrys pozostałym.
 */
export function lightRim(model, level) {
  model.traverse((o) => {
    const m = o.material;
    if (!m || (m.userData.rim ?? 0) === level) return;
    m.userData.rim = level;
    if (level) m.onBeforeCompile = addRim(level);
    else delete m.onBeforeCompile;
    // three.js rozróżnia programy po treści `onBeforeCompile`, a ta jest dla każdej siły taka sama.
    m.customProgramCacheKey = () => `rim${level}`;
    m.needsUpdate = true;
  });
}
