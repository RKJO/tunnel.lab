/**
 * Kolumna atlasu chmury = azymut kierunku oś → chmura (0 = północ, dalej przez wschód), jak przy wypale
 * (`tools/blender-scenery/cumulus.py`). Układ świata: X wschód, Z południe, początek na osi zrzutu.
 */
export const azimuthCol = (x, z, cols) => ((Math.round((Math.atan2(x, -z) / (2 * Math.PI)) * cols) % cols) + cols) % cols;

/**
 * Bufory instancji z `field-*.json` (`[archetyp, x, y, z, skala]`, od najdalszej):
 * `cloud` = środek w świecie + bok kadru w metrach, `cell` = archetyp + kolumna azymutu.
 */
export function cloudInstances({ atlas, archetypes, instances }) {
  const cloud = new Float32Array(instances.length * 4);
  const cell = new Float32Array(instances.length * 2);
  instances.forEach(([a, x, y, z, s], i) => {
    cloud.set([x, y, z, archetypes[a].frame * s], i * 4);
    cell.set([a, azimuthCol(x, z, atlas.cols)], i * 2);
  });
  return { cloud, cell };
}
