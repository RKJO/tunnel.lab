/**
 * Play/Pauza/Pętla/Od początku/Tempo — pasek ikon, jak w odtwarzaczu wideo.
 * Właściciel poprosił wprost o ten wygląd zamiast opisanych słownie
 * przycisków. Suwak czasu i numerowane klatki żyją w `TrackTimeline`, tuż
 * pod tym paskiem — razem tworzą "player" na samym dole `TrackBar.jsx`.
 * `TrackBar` renderuje ten komponent tylko gdy `clipDuration(clip) > 0`.
 */
export function AnimationSection({ clip, player }) {
  const start = clip.keys[0].t;

  return (
    <div className="trackbar__transport">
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
      <button
        type="button"
        className={`btn btn--icon ${player.loop ? 'btn--on' : ''}`}
        onClick={() => player.setLoop(!player.loop)}
        title="W kółko"
        aria-label="W kółko"
      >
        🔁
      </button>

      <label className="trackbar__speed" title="Tempo odtwarzania">
        <span aria-hidden="true">🐢</span>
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
  );
}
