import { VIEWS } from '../scene/CameraRig.jsx';
import { POSES } from '../poses/index.js';
import { CHAMBER } from '../scene/dimensions.js';
import { PoseTuner } from './PoseTuner.jsx';

/**
 * Panel sterowania. Cue'y pozycji są tu celowo widoczne obok modelu — to jest
 * ten sam tekst, którym mówisz na briefingu, i docelowo pochodzi z
 * 04-Knowledge/positions/ w vaulcie.
 */
export function ControlPanel({
  pose,
  poseId,
  onPoseChange,
  view,
  onViewChange,
  showShell,
  onShellToggle,
  motion,
  onMotionChange,
  overrides,
  onParamChange,
  onResetPose,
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
              className={`btn ${p.id === poseId ? 'btn--on' : ''}`}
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
        <button
          type="button"
          className={`btn ${showShell ? 'btn--on' : ''}`}
          onClick={onShellToggle}
        >
          {showShell ? 'Ukryj szybę i konstrukcję' : 'Pokaż szybę i konstrukcję'}
        </button>
      </section>

      <section className="panel__section">
        <h2 className="panel__label">
          Ruch w wietrze <em className="panel__value">{Math.round(motion * 100)}%</em>
        </h2>
        <input
          type="range"
          min="0"
          max="2"
          step="0.05"
          value={motion}
          onChange={(e) => onMotionChange(parseFloat(e.target.value))}
        />
        <p className="panel__note">Zero zatrzymuje postać — do strojenia kątów.</p>
      </section>

      <PoseTuner
        pose={pose}
        overrides={overrides}
        onChange={onParamChange}
        onReset={onResetPose}
      />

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
