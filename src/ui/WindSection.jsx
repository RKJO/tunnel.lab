/**
 * Suwaki wiatru w zakładce „Pozycja ciała" — pod grupami `PoseTuner`, bo wiatr działa
 * na ciało, ale jest GLOBALNY: jeden nawiew na całą komorę, nie na pozę
 * (właściciel, sesja 2026-09-22). W kolumnie edycji to zwykła sekcja: trzy suwaki
 * jeden pod drugim, na całą szerokość.
 */
export function WindSection({ wind, onWindChange }) {
  /*
   * Wszystkie trzy suwaki chodzą 0-100% (właściciel 2026-09-23). Nawiew miał
   * wcześniej sufit 200%, czyli jedyny suwak w aplikacji pokazujący liczbę,
   * która nie mieści się w skali, do której się go opisuje.
   */
  const slider = (name, key, value) => (
    <label className="tuner__row">
      <span className="tuner__name">
        {name} <em>{Math.round(value * 100)}%</em>
      </span>
      <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={value}
        onChange={(e) => onWindChange({ [key]: parseFloat(e.target.value) })}
      />
    </label>
  );

  return (
    <section className="panel__section wind" aria-label="Wiatr">
      <h3
        className="panel__label panel__label--sub"
        title="Nawiew to siła strugi (zero = model stoi do strojenia kątów), turbulencja — porywy i trzepot, bezwładność wynosi flyera na zakrętach."
      >
        Wiatr
      </h3>
      <div className="tuner">
        {slider('Nawiew', 'nawiew', wind.nawiew)}
        {slider('Turbulencja', 'turbulencja', wind.turbulencja)}
        {slider('Bezwładność', 'bezwladnosc', wind.bezwladnosc)}
      </div>
      <p className="panel__note">
        Nawiew to siła strugi (zero = model stoi spokojnie do strojenia kątów),
        turbulencja — nerwowość: porywy i trzepot dłoni, stóp i głowy.
        Bezwładność wynosi flyera na zakrętach toru podczas odtwarzania.
      </p>
    </section>
  );
}
