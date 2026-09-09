import { useState } from 'react';
import { VIEWS, JUDGE_VIEWS } from '../scene/CameraRig.jsx';
import { TRAVEL_AXES } from '../scene/travel.js';
import { CHAMBER } from '../scene/dimensions.js';
import { CATEGORIES, exportPoseSource } from '../poses/store.js';
import { PoseTuner } from './PoseTuner.jsx';

/**
 * Panel sterowania. Cue'y pozycji są tu celowo widoczne obok modelu — to jest
 * ten sam tekst, którym mówisz na briefingu, i docelowo pochodzi z
 * 04-Knowledge/positions/ w vaulcie.
 */
export function ControlPanel({
  pose,
  poses,
  poseId,
  onPoseChange,
  onPoseDelete,
  onPoseSave,
  view,
  onViewChange,
  showShell,
  onShellToggle,
  showCompetition,
  onCompetitionToggle,
  handles,
  onHandlesToggle,
  wind,
  onWindChange,
  travelAxis,
  onTravelAxisChange,
  travelAmplitude,
  onTravelAmplitudeChange,
  travelPeriod,
  onTravelPeriodChange,
  changed,
  symmetric,
  onSymmetryToggle,
  onParamChange,
  onResetPose,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}) {
  return (
    <aside className="panel">
      <header className="panel__head">
        <p className="panel__eyebrow">tunnel.lab</p>
        <h1 className="panel__title">Chamber</h1>
        <p className="panel__dims">
          Komora &#8960; {(CHAMBER.radius * 2).toFixed(2)} m &middot; średnica 1:1, rysowana do{' '}
          {CHAMBER.height} m
        </p>
      </header>

      <section className="panel__section">
        <h2 className="panel__label">Pozycja</h2>
        <div className="panel__stack">
          {poses.map((p) => (
            <div key={p.id} className="row">
              <button
                type="button"
                className={`btn row__main ${p.id === poseId ? 'btn--on' : ''}`}
                onClick={() => onPoseChange(p.id)}
              >
                {p.name}
              </button>
              {p.custom && (
                <button
                  type="button"
                  className="btn btn--icon"
                  title="Usuń pozycję"
                  onClick={() => onPoseDelete(p.id)}
                >
                  &times;
                </button>
              )}
            </div>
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

        {/* Linie to stan sceny, nie akcja — stąd checkbox, a nie przycisk */}
        <label
          className="check"
          title="Sidelines, Centreline i Ringi — odniesienia, względem których reguły FAI definiują figury Dynamic"
        >
          <input type="checkbox" checked={showCompetition} onChange={onCompetitionToggle} />
          <span>Pokaż linie</span>
        </label>

        {/* Ujęcia sędziowskie mają sens tylko wtedy, gdy widać linie */}
        {showCompetition && (
          <div className="panel__row">
            {Object.entries(JUDGE_VIEWS).map(([key, v]) => (
              <button
                key={key}
                type="button"
                className={`btn btn--sm ${key === view ? 'btn--on' : ''}`}
                onClick={() => onViewChange(key)}
                title="Kamera na wysokości Ringu, wzdłuż linii — tak jak patrzy sędzia (FAI 4.3)"
              >
                {v.label}
              </button>
            ))}
          </div>
        )}

        <div className="panel__row">
          <button
            type="button"
            className={`btn btn--sm ${showShell ? 'btn--on' : ''}`}
            onClick={onShellToggle}
            title="Szyba, pierścienie, słupki i drzwi"
          >
            {showShell ? 'Ukryj szybę' : 'Pokaż szybę'}
          </button>
          <button
            type="button"
            className={`btn btn--sm ${handles ? 'btn--on' : ''}`}
            onClick={onHandlesToggle}
            title="Czerwone punkty na końcach kończyn — złap i przeciągnij"
          >
            {handles ? 'Ukryj uchwyty' : 'Pokaż uchwyty'}
          </button>
        </div>
      </section>

      <section className="panel__section">
        <h2 className="panel__label">Przemieszczanie</h2>
        <div className="panel__row">
          {Object.entries(TRAVEL_AXES).map(([key, a]) => (
            <button
              key={key}
              type="button"
              className={`btn btn--sm ${key === travelAxis ? 'btn--on' : ''}`}
              onClick={() => onTravelAxisChange(key)}
            >
              {a.label}
            </button>
          ))}
        </div>

        {travelAxis !== 'none' && (
          <>
            <label className="tuner__row">
              <span className="tuner__name">
                Zasięg <em>{travelAmplitude.toFixed(1)} m</em>
              </span>
              <input
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                value={travelAmplitude}
                onChange={(e) => onTravelAmplitudeChange(parseFloat(e.target.value))}
              />
            </label>
            <label className="tuner__row">
              <span className="tuner__name">
                Czas przelotu <em>{travelPeriod.toFixed(1)} s</em>
              </span>
              <input
                type="range"
                min="1.5"
                max="10"
                step="0.5"
                value={travelPeriod}
                onChange={(e) => onTravelPeriodChange(parseFloat(e.target.value))}
              />
            </label>
          </>
        )}

        <label className="tuner__row">
          <span className="tuner__name">
            Drgania w wietrze <em>{Math.round(wind * 100)}%</em>
          </span>
          <input
            type="range"
            min="0"
            max="2"
            step="0.05"
            value={wind}
            onChange={(e) => onWindChange(parseFloat(e.target.value))}
          />
        </label>
        <p className="panel__note">
          Drgania to mikrokorekty ciała, nie przelot. Zero = model stoi spokojnie.
        </p>
      </section>

      <PoseTuner
        pose={pose}
        changed={changed}
        symmetric={symmetric}
        onSymmetryToggle={onSymmetryToggle}
        onChange={onParamChange}
        onReset={onResetPose}
        onUndo={onUndo}
        onRedo={onRedo}
        canUndo={canUndo}
        canRedo={canRedo}
      />

      <SavePose pose={pose} onSave={onPoseSave} />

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
        Złap czerwony punkt na końcu kończyny i przeciągnij, żeby ją ustawić.
        Poza uchwytami: przeciąganie obraca scenę, scroll przybliża.
      </p>
    </aside>
  );
}

/**
 * Nazwanie i zapisanie ułożonej pozycji.
 *
 * Zapis idzie do localStorage (przetrwa odświeżenie), ale to brudnopis.
 * "Eksportuj plik" daje gotową treść do wklejenia w poses/<kategoria>/ —
 * dopiero tam pozycja staje się trwała i wersjonowana.
 */
function SavePose({ pose, onSave }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('belly');
  const [exported, setExported] = useState(false);

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onSave(trimmed, category);
    setName('');
  };

  const exportFile = async () => {
    const text = exportPoseSource(pose);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      console.log(text);
    }
    setExported(true);
    setTimeout(() => setExported(false), 1600);
  };

  return (
    <section className="panel__section">
      <h2 className="panel__label">Zapisz pozycję</h2>

      <input
        type="text"
        className="input"
        placeholder="np. Sit fly, Back fly, Forward"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />

      <div className="panel__row">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            className={`btn btn--sm ${c === category ? 'btn--on' : ''}`}
            onClick={() => setCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="panel__row">
        <button type="button" className="btn btn--sm" onClick={save} disabled={!name.trim()}>
          Zapisz
        </button>
        <button type="button" className="btn btn--sm" onClick={exportFile}>
          {exported ? 'Skopiowane' : 'Eksportuj plik'}
        </button>
      </div>
    </section>
  );
}
