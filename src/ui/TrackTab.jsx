/**
 * Zakładka „Tor": co robi CAŁA trasa — wzorzec, jego wielkość i czas, pętla.
 *
 * Układ czyta się z góry na dół w kolejności decyzji (właściciel):
 *
 *   1. WZORZEC — przy górnej krawędzi, bo od niego wszystko się zaczyna
 *   2. SUWAKI  — wielkość, czas i gęstość wzorca, w jednej linii
 *   3. TRYB    — „Zastąp tor" / „Wstaw od waypointu", wyśrodkowany na dole
 *
 * Tryb stoi na dole, choć rozstrzyga, co zrobi każdy przycisk wzorca wyżej.
 * Wcześniej stał nad nimi właśnie z tego powodu, ale wtedy pierwszą rzeczą
 * w zakładce było ustawienie, a nie sama figura. Zostaje ZAWSZE widoczny
 * w tym samym miejscu, więc nie trzeba go szukać przed kliknięciem.
 *
 * Logika przeniesiona dosłownie z `FlightPathSection.jsx` (zniknął przy tej
 * przebudowie): warunki `disabled`, zakresy suwaków i teksty notatek przyszły
 * z tamtego pliku bez zmian — przeszły QA i cztery naprawy błędów, a ta zmiana
 * dotyczy układu, nie zachowania.
 */
export function TrackTab({
  clip,
  selectedWaypoint,
  patterns,
  onPatternInsert,
  patternMode,
  onPatternModeChange,
  patternWaypoints,
  onPatternWaypointsChange,
  trackSize,
  onTrackScale,
  patternPeriod,
  onPatternPeriodChange,
  onLoopToggle,
  limit,
}) {
  return (
    <>
      <div className="panel__row">
        {patterns.map((pattern) => (
          <button
            key={pattern.id}
            type="button"
            className="btn btn--sm"
            onClick={() => onPatternInsert(pattern)}
          >
            {pattern.label}
          </button>
        ))}
        <button
          type="button"
          className={`btn btn--sm ${clip.closed ? 'btn--on' : ''}`}
          onClick={onLoopToggle}
          disabled={!clip.closed && clip.waypoints.length < 3}
          title="Tor wraca z ostatniego waypointu na pierwszy"
        >
          Pętla
        </button>
      </div>

      {/* Trzy suwaki obok siebie: to jeden zestaw pokręteł tego samego wzorca. */}
      <div className="track-tab__sliders">
        <label className="tuner__row">
          <span className="tuner__name">
            Wielkość toru <em>{trackSize.toFixed(2)} m</em>
          </span>
          <input
            type="range"
            min="0.1"
            max={limit.bestRadius}
            step="0.01"
            value={trackSize}
            disabled={trackSize < 1e-6}
            onChange={(e) => onTrackScale(parseFloat(e.target.value))}
          />
        </label>
        <label className="tuner__row">
          <span className="tuner__name">
            Czas wzorca <em>{patternPeriod.toFixed(1)} s</em>
          </span>
          <input
            type="range"
            min="1.5"
            max="12"
            step="0.5"
            value={patternPeriod}
            onChange={(e) => onPatternPeriodChange(parseFloat(e.target.value))}
          />
        </label>
        <label className="tuner__row">
          <span className="tuner__name">
            Waypointów we wzorcu <em>{patternWaypoints}</em>
          </span>
          <input
            type="range"
            min="3"
            max="48"
            step="1"
            value={patternWaypoints}
            onChange={(e) => onPatternWaypointsChange(parseInt(e.target.value, 10))}
          />
        </label>
      </div>

      <p className="panel__note">
        Wzorzec wchodzi największy, jaki komora mieści przy tym zwrocie, i od
        tego momentu nie istnieje — dalej rusza się waypointy jak własne. Suwak
        skaluje cały tor wokół jego środka. Więcej waypointów to dokładniejszy okrąg
        (12 &rarr; 1,7 mm odchyłki, 24 &rarr; 0,11 mm) i więcej miejsc, w których
        da się ułożyć ciało wzdłuż toru.
      </p>

      <div className="track-tab__mode">
        <div className="panel__row">
          {[
            ['replace', 'Zastąp tor'],
            ['insert', `Wstaw od waypointu ${selectedWaypoint + 1}`],
          ].map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              className={`btn btn--sm ${patternMode === mode ? 'btn--on' : ''}`}
              onClick={() => onPatternModeChange(mode)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="panel__note">
          {patternMode === 'insert'
            ? 'Wzorzec dokłada waypointy za zaznaczonym, a dalsza część toru przesuwa się w czasie. Eagle wraca tam, skąd wyszedł, więc tor leci dalej bez szwu; linie kończą się gdzie indziej, więc zostawią przeskok do poprawienia ręcznie.'
            : 'Wzorzec zastępuje cały tor. Żeby dołożyć go do tego, co już masz, przełącz na „Wstaw od waypointu”.'}
        </p>
      </div>
    </>
  );
}
