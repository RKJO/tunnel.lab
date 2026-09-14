/**
 * Play/Pauza/Pętla/Tempo. Suwak czasu i numerowane klatki żyją teraz w
 * `TrackTimeline` — `TrackBar` renderuje ten komponent tylko gdy
 * `clipDuration(clip) > 0`, więc gałąź "jedna klatka" stąd zniknęła jako
 * nieosiągalna (patrz `TrackBar.jsx`).
 */
export function AnimationSection({ clip, player }) {
  const start = clip.keys[0].t;

  return (
    <div className="panel__section">
      <h3 className="panel__label panel__label--sub">Sterowanie</h3>

      <div className="panel__row">
        <button type="button" className="btn btn--sm" onClick={player.toggle}>
          {player.playing ? 'Pauza' : 'Odtwórz'}
        </button>
        <button
          type="button"
          className={`btn btn--sm ${player.loop ? 'btn--on' : ''}`}
          onClick={() => player.setLoop(!player.loop)}
        >
          W kółko
        </button>
        <button type="button" className="btn btn--sm" onClick={() => player.seek(start)}>
          Od początku
        </button>
      </div>

      <label className="tuner__row">
        <span className="tuner__name">
          Tempo <em>{player.speed.toFixed(2)}&times;</em>
        </span>
        <input
          type="range"
          min="0.1"
          max="3"
          step="0.05"
          value={player.speed}
          onChange={(e) => player.setSpeed(parseFloat(e.target.value))}
        />
      </label>
    </div>
  );
}
