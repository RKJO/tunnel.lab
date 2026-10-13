/**
 * Play/Pauza/Pętla/Od początku/Tempo — ikony playera pod sceną, jak w odtwarzaczu
 * wideo. Dwie grupy bez własnego pudełka (`.transport` to `display: contents`):
 * odtwarzanie staje po LEWEJ stronie osi czasu, pętla i tempo po prawej —
 * rozkłada je siatka `.playerbar` (tokens.css).
 */
export function AnimationSection({ start = 0, player }) {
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
