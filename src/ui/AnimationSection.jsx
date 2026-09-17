/**
 * Play/Pauza/Pętla/Od początku/Tempo — pasek ikon, na samym dole paska toru,
 * jak w odtwarzaczu wideo. Właściciel doprecyzował układ: odtwarzanie
 * (od początku + play/pauza) na ŚRODKU paska, pętla i tempo bliżej prawej
 * krawędzi — stąd trzy kolumny (`.trackbar__transport`, tokens.css:
 * `grid-template-columns: 1fr auto 1fr`), nie jeden rząd od lewej.
 */
export function AnimationSection({ clip, player }) {
  const start = clip.waypoints[0].t;

  return (
    <div className="trackbar__transport">
      <span aria-hidden="true" />

      <div className="trackbar__transport-center">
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

      <div className="trackbar__transport-end">
        <button
          type="button"
          className={`btn btn--icon ${player.loop ? 'btn--on' : ''}`}
          onClick={() => player.setLoop(!player.loop)}
          title="Zapętl"
          aria-label="Zapętl"
        >
          ↻
        </button>

        <label className="trackbar__speed" title="Tempo odtwarzania">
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
