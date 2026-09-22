/**
 * Suwaki wiatru w zakładce „Pozycja ciała" — POD PoseTunerem, bo wiatr działa
 * na ciało, ale jest GLOBALNY: jeden nawiew na całą komorę, nie na pozę
 * (właściciel, sesja 2026-09-22). Własna klasa zamiast `panel__row`, bo
 * lokator stopki w e2e celuje w pierwszy `.panel__row` zakładki.
 */
export function WindSection({ wind, onWindChange }) {
  const slider = (name, key, max, value) => (
    <label className="tuner__row">
      <span className="tuner__name">
        {name} <em>{Math.round(value * 100)}%</em>
      </span>
      <input
        type="range"
        min="0"
        max={max}
        step="0.05"
        value={value}
        onChange={(e) => onWindChange({ [key]: parseFloat(e.target.value) })}
      />
    </label>
  );

  return (
    <section className="trackbar__wind" aria-label="Wiatr">
      <h3 className="panel__label panel__label--sub">Wiatr</h3>
      <div className="trackbar__wind-sliders">
        {slider('Nawiew', 'nawiew', 2, wind.nawiew)}
        {slider('Turbulencja', 'turbulencja', 1, wind.turbulencja)}
        {slider('Bezwładność', 'bezwladnosc', 1, wind.bezwladnosc)}
      </div>
      <p className="panel__note">
        Nawiew to siła strugi (zero = model stoi spokojnie do strojenia kątów),
        turbulencja — nerwowość: porywy i trzepot dłoni, stóp i głowy.
        Bezwładność wynosi flyera na zakrętach toru podczas odtwarzania.
      </p>
    </section>
  );
}
