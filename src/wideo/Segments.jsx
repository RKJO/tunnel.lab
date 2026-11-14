const tenth = (s) => Math.round(s * 10) / 10;
const whole = (segment) => Number.isFinite(segment.from) && Number.isFinite(segment.to) && segment.to - segment.from >= 0.1;

const seconds = (s) => s.toLocaleString('pl-PL', { maximumFractionDigits: 1 });

/**
 * Ustawienia zlecenia, dwa bloki pasa pod filmem. Odcinki do analizy: „Początek” i „Koniec” biorą bieżącą chwilę
 * filmu, liczby da się poprawić ręcznie, Pozycja z katalogu mówi, od czego liczyć szkic (to samo, co
 * `--segments 0.5-9:belly-neutral` w draft.mjs). Flyer: klik na zatrzymanym filmie wskazuje, kogo śledzić
 * (`FlyerPick`); bez niego pomocnik bierze największą pewnie widzianą osobę. Wszystko idzie z „Zrób szkic”.
 */
export function Segments({ video, poses, current }) {
  const { segments, setSegments, analysis, busy, focus, picking } = video;
  // Wskazanie, z którym pomocnik liczył ostatnio, a nowe czeka na „Zrób szkic”.
  const sent = JSON.stringify(video.job?.focus ?? null) === JSON.stringify(focus);
  const outside = focus && !segments.some((s) => focus.t >= s.from && focus.t <= s.to);
  const now = () => tenth(video.time.current);
  const edit = (i, patch) => setSegments((list) => list.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const number = (e) => (e.target.value === '' ? '' : Number(e.target.value));
  const label = poses.some((p) => p.id === current) ? current : poses[0]?.id;
  return (
    <>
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
      </section>
      <section className="wapp__block wapp__block--flyer wideo__col">
        <h4 className="tuner__colname">Flyer</h4>
        <div className="wideo__actions">
          <button
            type="button"
            className={`btn btn--sm ${picking ? 'btn--on' : ''}`}
            aria-pressed={picking}
            onClick={() => {
              // Wskazuje się na stojącej klatce: jej chwila idzie do pomocnika razem z punktem.
              if (!picking) video.element.current?.pause();
              video.setPicking(!picking);
            }}
          >
            Wskaż flyera
          </button>
          <button type="button" className="btn btn--sm btn--ghost" disabled={!focus} onClick={() => video.setFocus(null)}>
            Wyczyść
          </button>
        </div>
        <p className="panel__note" role="status">
          {picking
            ? 'Kliknij flyera na filmie. Esc anuluje.'
            : focus
              ? `Flyer wskazany w ${seconds(focus.t)} s filmu (${focus.x}, ${focus.y} px). ${sent ? 'Szkic liczy się z nim.' : '„Zrób szkic” policzy szkic z nim.'}`
              : 'Bez wskazania liczy się największa pewnie widziana osoba. Gdy w kadrze jest instruktor albo widz, zatrzymaj film w odcinku i wskaż flyera.'}
        </p>
        {outside && <p className="panel__note panel__note--warn">Wskazana chwila leży poza odcinkami: flyer zostanie dobrany z najbliższej policzonej klatki.</p>}
        {video.frames && <p className="panel__note">Biała sylwetka na filmie to osoba, którą szkic śledzi.</p>}
        <label className="wapp__check">
          <input type="checkbox" checked={video.every === 3} onChange={(e) => video.setEvery(e.target.checked ? 3 : null)} />
          Szybciej: SAM co trzecią klatkę
        </label>
        {video.every === 3 && <p className="panel__note">Trzy razy krócej. Przy szybkich obrotach flyera szkic może się przewracać.</p>}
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
    </>
  );
}
