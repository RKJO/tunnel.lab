const tenth = (s) => Math.round(s * 10) / 10;
const whole = (segment) => Number.isFinite(segment.from) && Number.isFinite(segment.to) && segment.to - segment.from >= 0.1;

/**
 * Odcinki do analizy: „Początek” i „Koniec” biorą bieżącą chwilę filmu, liczby da się poprawić ręcznie,
 * Pozycja z katalogu mówi, od czego liczyć szkic. To samo, co `--segments 0.5-9:belly-neutral` w draft.mjs.
 */
export function Segments({ video, poses, current }) {
  const { segments, setSegments, analysis, busy } = video;
  const now = () => tenth(video.time.current);
  const edit = (i, patch) => setSegments((list) => list.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const number = (e) => (e.target.value === '' ? '' : Number(e.target.value));
  const label = poses.some((p) => p.id === current) ? current : poses[0]?.id;
  return (
    <section className="wapp__block wideo__col">
      <h4 className="tuner__colname">Odcinki do analizy</h4>
      <p className="panel__note">
        Ustaw film tam, gdzie zaczyna się lot w jednej pozycji, i kliknij „Początek”. Na końcu tego lotu kliknij „Koniec”.
      </p>
      <div className="wideo__actions">
        <button type="button" className="btn btn--sm" onClick={() => setSegments((list) => [...list, { from: now(), to: now(), label }])}>
          Początek odcinka
        </button>
        <button type="button" className="btn btn--sm" disabled={!segments.length} onClick={() => edit(segments.length - 1, { to: now() })}>
          Koniec odcinka
        </button>
      </div>
      {segments.map((s, i) => (
        <div className="segrow" key={i}>
          <input
            type="number"
            className="input input--sm input--num"
            min="0"
            step="0.1"
            value={s.from}
            onChange={(e) => edit(i, { from: number(e) })}
            aria-label={`Odcinek ${i + 1}: początek w sekundach`}
          />
          <span aria-hidden="true">–</span>
          <input
            type="number"
            className="input input--sm input--num"
            min="0"
            step="0.1"
            value={s.to}
            onChange={(e) => edit(i, { to: number(e) })}
            aria-label={`Odcinek ${i + 1}: koniec w sekundach`}
            aria-invalid={!whole(s)}
          />
          <select className="input input--sm" value={s.label} onChange={(e) => edit(i, { label: e.target.value })} aria-label={`Odcinek ${i + 1}: Pozycja`}>
            {poses.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn--sm" onClick={() => setSegments((list) => list.filter((_, k) => k !== i))} aria-label={`Usuń odcinek ${i + 1}`}>
            ×
          </button>
        </div>
      ))}
      <div className="wideo__actions">
        <button type="button" className="btn btn--sm btn--primary" disabled={busy || !segments.length || !segments.every(whole)} onClick={video.makeDraft}>
          Zrób szkic
        </button>
      </div>
      {analysis?.draft && (
        <div className="wideo__actions" role="group" aria-label="Szkic jako">
          <span className="panel__note">Szkic jako</span>
          {[
            ['pose', 'Pozycje', 'Jedna Pozycja na odcinek (mediana klatek)'],
            ['track', 'Tor', 'Lot z filmu: położenie w komorze, kurs i ruch ciała co 0,1 s'],
          ].map(([as, name, hint]) => (
            <button
              key={as}
              type="button"
              className={`btn btn--sm ${analysis.as === as ? 'btn--on' : ''}`}
              aria-pressed={analysis.as === as}
              title={hint}
              onClick={() => video.showDraft(analysis.draft, as)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
