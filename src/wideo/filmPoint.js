/**
 * Punkt kliknięty na filmie, w pikselach filmu. `<video>` rysuje film wpisany w swoje okno z zachowaniem
 * proporcji (`object-fit: contain`), więc po bokach albo nad i pod filmem zostają pasy. `x`, `y` liczone od lewego
 * górnego rogu elementu. Null: klik trafił w pas albo film nie ma jeszcze rozmiaru.
 */
export function filmPoint({ x, y }, { videoWidth, videoHeight, clientWidth, clientHeight }) {
  if (!(videoWidth > 0 && videoHeight > 0 && clientWidth > 0 && clientHeight > 0)) return null;
  const scale = Math.min(clientWidth / videoWidth, clientHeight / videoHeight);
  const px = (x - (clientWidth - videoWidth * scale) / 2) / scale;
  const py = (y - (clientHeight - videoHeight * scale) / 2) / scale;
  if (px < 0 || py < 0 || px > videoWidth || py > videoHeight) return null;
  return { x: Math.round(px), y: Math.round(py) };
}
