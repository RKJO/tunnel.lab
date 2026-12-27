/**
 * Play/Pauza/Pętla/Kierunek/Od początku/Tempo — ikony playera pod sceną, jak w odtwarzaczu
 * wideo. Dwie grupy bez własnego pudełka (`.transport` to `display: contents`):
 * odtwarzanie staje po LEWEJ stronie osi czasu, pętla i tempo po prawej —
 * rozkłada je siatka `.playerbar` (tokens.css).
 */
export function AnimationSection({ start = 0, player, direction, onDirectionToggle }) {
  return (
    <div className="transport">
      <div className="transport__play">
        <button
          type="button"
          className="btn btn--icon"
          onClick={() => player.seek(start)}
          title="Od początku"
          aria-label="Od początku"
        >
          ⏮
        </button>
        <button
          type="button"
          className="btn btn--icon"
          onClick={player.toggle}
          title={player.playing ? 'Pauza' : 'Odtwórz'}
          aria-label={player.playing ? 'Pauza' : 'Odtwórz'}
        >
          {player.playing ? '⏸' : '▶'}
        </button>
      </div>

      <div className="transport__end">
        <button
          type="button"
          className={`btn btn--icon ${player.loop ? 'btn--on' : ''}`}
          onClick={() => player.setLoop(!player.loop)}
          title="Zapętl"
          aria-label="Zapętl"
        >
          ↻
        </button>
        <button
          type="button"
          className={`btn btn--icon ${direction ? 'btn--on' : ''}`}
          onClick={onDirectionToggle}
          title="Kierunek: plan z góry. Biały grot: dokąd flyer leci. Strzałka: gdzie ma klatkę, zielona do środka, pomarańczowa do szyby"
          aria-label="Kierunek"
          aria-pressed={direction}
        >
          <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="8" cy="8" r="6.6" />
            <path d="M5.6 10.4 10.4 5.6M7 5.6h3.4V9" />
          </svg>
        </button>

        <label className="transport__speed" title="Tempo odtwarzania">
          <input
            type="range"
            min="0.1"
            max="3"
            step="0.05"
            value={player.speed}
            onChange={(e) => player.setSpeed(parseFloat(e.target.value))}
            aria-label="Tempo"
          />
          <em>{player.speed.toFixed(2)}&times;</em>
        </label>
      </div>
    </div>
  );
}
