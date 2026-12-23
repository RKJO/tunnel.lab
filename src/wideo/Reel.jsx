import { useEffect, useRef, useState } from 'react';
import { exportFileName } from '../scene/videoExport.js';
import { CAPTION_MAX, REEL, renderReel } from './reel.js';

const VIEW = { line: 'z linią tam, gdzie stoi teraz', side: 'film i awatar obok siebie', over: 'awatar nałożony na film' };

/**
 * Okno „Rolka 9:16”: podpis, nagrywanie, podgląd i zapis pliku. Okno jest modalne, więc w trakcie nagrywania nic
 * nie zmieni widoku. `take` ≠ null = trwa nagrywanie: `WideoApp` stawia wtedy płótno w rozmiarze rolki i oddaje
 * krokowanie sceny; samo nagranie rusza w efekcie, czyli po tym commicie (jak `ExportDialog` w studiu).
 */
export function Reel({ video, player, three, mode, cut, take, onTake, onClose }) {
  const [made, setMade] = useState({});
  const dialog = useRef(null);
  const { track, film, element } = video;
  const { time, exporting, seek } = player;
  useEffect(() => dialog.current.showModal(), []);
  useEffect(() => {
    if (!take) return undefined;
    const ctrl = new AbortController();
    exporting.current = true; // od razu, nie dopiero od pierwszej klatki: od teraz scena nie zmienia szkicu
    renderReel({
      three: three.current,
      player: { time, exporting, seek },
      track,
      url: film.url,
      mode,
      cut,
      caption: take.caption,
      signal: ctrl.signal,
      onProgress: (k, n) => setMade({ k, n }),
    })
      .then((blob) => setMade(blob ? { url: URL.createObjectURL(blob), file: exportFileName('rolka', 'pion') } : {}))
      .catch((e) => setMade({ error: e.message }))
      .finally(() => {
        exporting.current = false;
        onTake(null);
      });
    return () => ctrl.abort();
  }, [take, onTake, three, time, exporting, seek, track, film, mode, cut]);
  useEffect(() => (made.url ? () => URL.revokeObjectURL(made.url) : undefined), [made.url]);

  const start = (e) => {
    e.preventDefault();
    element.current.pause();
    setMade({ k: 0 });
    onTake({ caption: new FormData(e.currentTarget).get('caption').trim() });
  };
  return (
    <dialog ref={dialog} className="wapp__reel" aria-labelledby="reel-title" onClose={onClose}>
      <form onSubmit={start}>
        <h2 id="reel-title">Rolka 9:16</h2>
        <p className="panel__note">
          Cały szkic, {VIEW[mode]}. {REEL.width}×{REEL.height}, bez dźwięku. Plik powstaje na tym komputerze i nigdzie nie jest wysyłany.
        </p>
        <label className="panel__note">
          Podpis
          <input type="text" className="input input--sm" name="caption" maxLength={CAPTION_MAX} defaultValue={video.analysis.spans[0]?.base.name} disabled={Boolean(take)} />
        </label>
        {take && <progress className="wq__prog" aria-label="Nagrywanie rolki" max={made.n ?? 1} value={made.k ?? 0} />}
        {made.error && (
          <p className="panel__note panel__note--warn" role="alert">
            Nie udało się nagrać rolki: {made.error}
          </p>
        )}
        {made.url && <video src={made.url} controls muted loop autoPlay playsInline aria-label="Podgląd rolki" />}
        <p className="panel__note">Twarze i logo FlySpot z filmu zostają na rolce. Sprawdź to przed publikacją.</p>
        <div className="wapp__reelbtns">
          <button type="button" className="btn" onClick={() => dialog.current.close()}>
            {take ? 'Przerwij' : 'Zamknij'}
          </button>
          <button type="submit" className={`btn ${made.url ? '' : 'btn--primary'}`} disabled={Boolean(take)}>
            {made.url ? 'Nagraj jeszcze raz' : 'Nagraj'}
          </button>
          {made.url && (
            <a className="btn btn--primary" href={made.url} download={made.file}>
              Zapisz MP4
            </a>
          )}
        </div>
      </form>
    </dialog>
  );
}
