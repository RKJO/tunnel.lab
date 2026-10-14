import { useState } from 'react';

/**
 * Wiatr w nagłówku paska edycji, obok przełącznika flyera (właściciel 14.10: „wyciągnijmy go na bok,
 * żeby można go było wyłączać i włączać"). Wcześniej był ostatnią kolumną suwaków „Pozycji ciała" —
 * ale jest GLOBALNY: jeden nawiew na całą komorę, nie na pozę (właściciel, 2026-09-22), więc stoi tam,
 * gdzie widać go z każdej zakładki, także przy zwiniętym pasku i w widoku Sekwencji. Nie na listwie
 * kamery: przy 1280 px z rozwiniętą biblioteką łamał ją na dwa rzędy i zabierał scenie 40 px.
 *
 * Przycisk mówi stan („wył." albo nawiew w %) i rozwija W LINII nagłówka włącznik i oba suwaki — jak
 * Sceneria na listwie kamery. Ruszenie suwaka włącza wiatr: ustawia się go po to, żeby wiać.
 * Suwaki chodzą 0–100% (właściciel 2026-09-23); ile to nawiewu, mówi `NAWIEW_MAX` w `windIdle.js`.
 * Turbulencji nie ma (właściciel 14.10: „nic nie daje"). Bezwładność działa tylko przy odtwarzaniu.
 */
export function WindSection({ wind, onWindChange }) {
  const [open, setOpen] = useState(false);

  const slider = (name, key, hint) => (
    <label className="wind__slider" title={hint}>
      {name}
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(wind[key] * 100)}
        onChange={(e) => onWindChange({ on: true, [key]: Number(e.target.value) / 100 })}
      />
      <output>{Math.round(wind[key] * 100)}%</output>
    </label>
  );

  return (
    <div className="wind" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button
        type="button"
        className="btn btn--sm"
        aria-expanded={open}
        aria-controls="wind-controls"
        onClick={() => setOpen((v) => !v)}
      >
        Wiatr <span className="wind__state">{wind.on ? `${Math.round(wind.nawiew * 100)}%` : 'wył.'}</span>
      </button>
      {open && (
        <div className="wind__controls" id="wind-controls" role="group" aria-label="Wiatr">
          <button
            type="button"
            className={`btn btn--sm ${wind.on ? 'btn--on' : ''}`}
            aria-pressed={wind.on}
            onClick={() => onWindChange({ on: !wind.on })}
          >
            Włączony
          </button>
          {slider('Nawiew', 'nawiew', 'Siła strugi: bujanie, mikrokorekty ciała i dryf po komorze')}
          {slider('Bezwładność', 'bezwladnosc', 'Przy odtwarzaniu wynosi flyera na zewnątrz zakrętów toru')}
        </div>
      )}
    </div>
  );
}
