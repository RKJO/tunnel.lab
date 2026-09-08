import { VIEWS } from '../scene/CameraRig';
import { POSES } from '../poses';
import { CHAMBER } from '../scene/dimensions';

/**
 * Panel sterowania. Cue'y pozycji są tu celowo widoczne obok modelu — to jest
 * ten sam tekst, którym mówisz na briefingu, i docelowo pochodzi z
 * 04-Knowledge/positions/ w vaulcie.
 */
export function ControlPanel({
  pose,
  onPoseChange,
  view,
  onViewChange,
  showShell,
  onShellToggle,
  useModel,
  onModelToggle,
}) {
  return (
    <aside className="panel">
      <header className="panel__head">
        <p className="panel__eyebrow">tunnel.lab</p>
        <h1 className="panel__title">Chamber</h1>
        <p className="panel__dims">
          Komora {CHAMBER.radius * 2} m &times; {CHAMBER.height} m &middot; skala 1:1
        </p>
      </header>

      <section className="panel__section">
        <h2 className="panel__label">Pozycja</h2>
        <div className="panel__stack">
          {POSES.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`btn ${p.id === pose.id ? 'btn--on' : ''}`}
              onClick={() => onPoseChange(p.id)}
            >
              {p.name}
            </button>
          ))}
        </div>
      </section>

      <section className="panel__section">
        <h2 className="panel__label">Widok</h2>
        <div className="panel__row">
          {Object.entries(VIEWS).map(([key, v]) => (
            <button
              key={key}
              type="button"
              className={`btn btn--sm ${key === view ? 'btn--on' : ''}`}
              onClick={() => onViewChange(key)}
            >
              {v.label}
            </button>
          ))}
        </div>
      </section>

      <section className="panel__section">
        <h2 className="panel__label">Widoczność</h2>
        <div className="panel__stack">
          <button
            type="button"
            className={`btn ${showShell ? 'btn--on' : ''}`}
            onClick={onShellToggle}
          >
            {showShell ? 'Ukryj szybę i konstrukcję' : 'Pokaż szybę i konstrukcję'}
          </button>
          <button
            type="button"
            className={`btn ${useModel ? 'btn--on' : ''}`}
            onClick={onModelToggle}
          >
            {useModel ? 'Model' : 'Schemat'}
          </button>
        </div>
      </section>

      {pose.cues.length > 0 && (
        <section className="panel__section">
          <h2 className="panel__label">Cue&rsquo;y</h2>
          <ul className="cues">
            {pose.cues.map((cue) => (
              <li key={cue}>{cue}</li>
            ))}
          </ul>
        </section>
      )}

      <p className="panel__hint">
        Przeciągnij, żeby obrócić. Scroll albo szczypnięcie — zoom.
      </p>
    </aside>
  );
}
