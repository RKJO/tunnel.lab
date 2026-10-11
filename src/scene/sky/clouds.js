/**
 * Kolumna atlasu chmury = azymut kierunku oś → chmura (0 = północ, dalej przez wschód), jak przy wypale
 * (`tools/blender-scenery/cumulus.py`). Układ świata: X wschód, Z południe, początek na osi zrzutu.
 */
export const azimuthCol = (x, z, cols) => ((Math.round((Math.atan2(x, -z) / (2 * Math.PI)) * cols) % cols) + cols) % cols;

/**
 * Bufory instancji z `field.json` (`[archetyp, x, y, z, skala, bliska?]`, od najdalszej):
 * `cloud` = środek w świecie + bok kadru w metrach, `cell` = tekstura, kolumna azymutu, liczba kolumn.
 * Chmura z własnym paskiem widoków (`near`, tylko gdy `useNear`) bierze jego teksturę — numerowaną po
 * archetypach — i jego kadr; pasek ma jedną kolumnę, wypaloną z prawdziwego azymutu.
 */
export function cloudInstances({ atlas, archetypes, near = [], instances }, useNear) {
  const cloud = new Float32Array(instances.length * 4);
  const cell = new Float32Array(instances.length * 3);
  instances.forEach(([a, x, y, z, s, k], i) => {
    const strip = useNear ? near[k] : undefined;
    if (strip) {
      cloud.set([...strip.at, strip.frame * s], i * 4);
      cell.set([archetypes.length + k, 0, 1], i * 3);
    } else {
      cloud.set([x, y, z, archetypes[a].frame * s], i * 4);
      cell.set([a, azimuthCol(x, z, atlas.cols), atlas.cols], i * 3);
    }
  });
  return { cloud, cell };
}
