import { useEffect, useRef, useState } from 'react';
import { VIEWS, JUDGE_VIEWS } from '../scene/CameraRig.jsx';
import { CHAMBER } from '../scene/dimensions.js';
import { FACINGS, clipDuration } from '../anim/clip.js';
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
  follow,
  onFollowToggle,
  showShell,
  onShellToggle,
  showCompetition,
  onCompetitionToggle,
  handles,
  onHandlesToggle,
  showPath,
  onPathToggle,
  clip,
  selectedKey,
  onKeySelect,
  onKeyMove,
  onKeyAdd,
  onKeyRemove,
  onLoopToggle,
  onClipFacingChange,
  onKeyFacingChange,
  currentPoseName,
  onKeyPoseAssign,
  onKeyPoseClear,
  patterns,
  onPatternInsert,
  trackSize,
  onTrackScale,
  patternPeriod,
  onPatternPeriodChange,
  limit,
  player,
  wind,
  onWindChange,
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
          <button
            type="button"
            className={`btn btn--sm ${showPath ? 'btn--on' : ''}`}
            onClick={onPathToggle}
            title="Linia toru, kropki klatek i pin wysokości"
          >
            {showPath ? 'Ukryj tor' : 'Pokaż tor'}
          </button>
          <button
            type="button"
            className={`btn btn--sm ${follow ? 'btn--on' : ''}`}
            onClick={onFollowToggle}
            disabled={view !== 'free'}
            title="Kamera jedzie za flyerem. Ujęcia sędziowskie muszą stać (FAI 4.3), więc działa tylko w widoku swobodnym."
          >
            Śledź flyera
          </button>
        </div>
      </section>

      <FlightPathSection
        clip={clip}
        selectedKey={selectedKey}
        onSelect={onKeySelect}
        onMove={onKeyMove}
        onAdd={onKeyAdd}
        onRemove={onKeyRemove}
        onLoopToggle={onLoopToggle}
        onClipFacingChange={onClipFacingChange}
        onKeyFacingChange={onKeyFacingChange}
        currentPoseName={currentPoseName}
        onKeyPoseAssign={onKeyPoseAssign}
        onKeyPoseClear={onKeyPoseClear}
        patterns={patterns}
        onPatternInsert={onPatternInsert}
        trackSize={trackSize}
        onTrackScale={onTrackScale}
        patternPeriod={patternPeriod}
        onPatternPeriodChange={onPatternPeriodChange}
        limit={limit}
      />

      <AnimationSection clip={clip} player={player} />

      <section className="panel__section">
        <h2 className="panel__label">Wiatr</h2>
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
          Działają też w locie — bez nich carving wygląda jak jazda po szynie.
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
        Czerwone punkty na kończynach ustawiają pozę, żółte na torze przesuwają
        klatkę &mdash; kulka nad klatką zmienia jej wysokość. Poza uchwytami:
        przeciąganie obraca scenę, scroll przybliża.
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

/**
 * Tor lotu: lista klatek i dokładne współrzędne zaznaczonej.
 *
 * Suwaki są od powtarzalności — uchwyt w scenie jest szybszy, ale nie postawi
 * klatki dokładnie na 1,00 m od osi. Zakresy biorą się z `FLIGHT_LIMIT`, więc
 * suwakiem nie da się wyjechać poza to, co dopuszcza zacisk.
 */
function FlightPathSection({
  clip,
  selectedKey,
  onSelect,
  onMove,
  onAdd,
  onRemove,
  onLoopToggle,
  onClipFacingChange,
  onKeyFacingChange,
  currentPoseName,
  onKeyPoseAssign,
  onKeyPoseClear,
  patterns,
  onPatternInsert,
  trackSize,
  onTrackScale,
  patternPeriod,
  onPatternPeriodChange,
  limit,
}) {
  const key = clip.keys[selectedKey] ?? clip.keys[0];
  const set = (axis, value) => onMove(selectedKey, { ...key.at, [axis]: value });

  // Zakresy suwaków biorą się z granicy TEJ pozycji, więc suwakiem nie da się
  // wyjechać poza to, co dopuszcza zacisk — i widać, że przy head-down wolno
  // podlecieć bliżej szyby niż przy back-fly.
  const axes = [
    ['x', 'W bok', -limit.radius, limit.radius],
    ['z', 'Przód / tył', -limit.radius, limit.radius],
    ['y', 'Wysokość', limit.minY, limit.maxY],
  ];

  return (
    <section className="panel__section">
      <h2 className="panel__label">Tor lotu</h2>

      <div className="panel__row">
        {patterns.map((pattern) => (
          <button
            key={pattern.id}
            type="button"
            className="btn btn--sm"
            onClick={() => onPatternInsert(pattern)}
          >
            {pattern.label}
          </button>
        ))}
      </div>

      <label className="tuner__row">
        <span className="tuner__name">
          Wielkość toru <em>{trackSize.toFixed(2)} m</em>
        </span>
        <input
          type="range"
          min="0.1"
          max={limit.bestRadius}
          step="0.01"
          value={trackSize}
          disabled={trackSize < 1e-6}
          onChange={(e) => onTrackScale(parseFloat(e.target.value))}
        />
      </label>
      <label className="tuner__row">
        <span className="tuner__name">
          Czas wzorca <em>{patternPeriod.toFixed(1)} s</em>
        </span>
        <input
          type="range"
          min="1.5"
          max="12"
          step="0.5"
          value={patternPeriod}
          onChange={(e) => onPatternPeriodChange(parseFloat(e.target.value))}
        />
      </label>
      <p className="panel__note">
        Wzorzec wchodzi największy, jaki komora mieści przy tym zwrocie, i od
        tego momentu nie istnieje — dalej rusza się klatki jak własne. Suwak
        skaluje cały tor wokół jego środka.
      </p>

      <div className="panel__row">
        <button
          type="button"
          className={`btn btn--sm ${clip.closed ? 'btn--on' : ''}`}
          onClick={onLoopToggle}
          disabled={!clip.closed && clip.keys.length < 3}
          title="Tor wraca z ostatniej klatki na pierwszą"
        >
          Pętla
        </button>
      </div>

      <p className="panel__label panel__label--sub">Zwrot całego toru</p>
      <div className="panel__row">
        {Object.entries(FACINGS).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            className={`btn btn--sm ${clip.facing === mode ? 'btn--on' : ''}`}
            onClick={() => onClipFacingChange(mode)}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="panel__label panel__label--sub">
        Zwrot klatki {selectedKey + 1}
        {key.facing ? '' : ' — z toru'}
      </p>
      <div className="panel__row">
        <button
          type="button"
          className={`btn btn--sm ${key.facing ? '' : 'btn--on'}`}
          onClick={() => onKeyFacingChange(null)}
        >
          Jak tor
        </button>
        {Object.entries(FACINGS).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            className={`btn btn--sm ${key.facing === mode ? 'btn--on' : ''}`}
            onClick={() => onKeyFacingChange(mode)}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="panel__label panel__label--sub">
        Pozycja klatki {selectedKey + 1}
        {key.poseId ? `: ${key.poseId}` : ' — z panelu'}
      </p>
      <div className="panel__row">
        <button type="button" className="btn btn--sm" onClick={onKeyPoseAssign}>
          Przypisz &bdquo;{currentPoseName}&rdquo;
        </button>
        <button
          type="button"
          className="btn btn--sm"
          onClick={onKeyPoseClear}
          disabled={!key.poseId}
        >
          Wyczyść
        </button>
      </div>
      <p className="panel__note">
        Klatka 1 belly, klatka 2 back &mdash; postać obróci się między nimi
        wzdłuż osi ciała, zamiast przeskoczyć.
      </p>

      <div className="panel__row">
        {clip.keys.map((k, i) => (
          <button
            key={i}
            type="button"
            className={`btn btn--sm ${i === selectedKey ? 'btn--on' : ''}`}
            onClick={() => onSelect(i)}
            title={`Klatka w ${k.t.toFixed(1)} s`}
          >
            {i + 1}
          </button>
        ))}
      </div>

      <div className="panel__row">
        <button type="button" className="btn btn--sm" onClick={onAdd}>
          Dodaj klatkę
        </button>
        <button
          type="button"
          className="btn btn--sm"
          onClick={onRemove}
          disabled={clip.keys.length < 2}
        >
          Usuń klatkę
        </button>
      </div>

      {axes.map(([axis, label, min, max]) => (
        <label key={axis} className="tuner__row">
          <span className="tuner__name">
            {label} <em>{key.at[axis].toFixed(2)} m</em>
          </span>
          <input
            type="range"
            min={min}
            max={max}
            step="0.01"
            value={key.at[axis]}
            onChange={(e) => set(axis, parseFloat(e.target.value))}
          />
        </label>
      ))}

      <p className="panel__note">
        Jedna klatka = postać stoi w miejscu. Od dwóch w górę rysuje się tor.
        Złap żółtą kropkę, żeby przesunąć klatkę po poziomie, kulkę nad nią —
        żeby zmienić wysokość.
      </p>
    </section>
  );
}

/**
 * Odtwarzanie toru.
 *
 * Suwak czasu jest NIESTEROWANY: pozycję dopisuje mu pętla `requestAnimationFrame`
 * prosto do DOM-u. Przez stan Reacta znaczyłoby to re-render panelu — a w nim
 * 27 suwaków pozy — sześćdziesiąt razy na sekundę.
 */
function AnimationSection({ clip, player }) {
  const scrub = useRef();
  const duration = clipDuration(clip);
  const start = clip.keys[0].t;

  useEffect(() => {
    let id;
    const tick = () => {
      // Nie nadpisujemy suwaka, który użytkownik właśnie trzyma.
      if (scrub.current && document.activeElement !== scrub.current) {
        scrub.current.value = player.time.current - start;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [player, start]);

  return (
    <section className="panel__section">
      <h2 className="panel__label">Animacja</h2>

      {duration <= 0 ? (
        <p className="panel__note">
          Jedna klatka — nie ma czego odtwarzać. Wstaw wzorzec albo dodaj klatkę.
        </p>
      ) : (
        <>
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
              Czas <em>{duration.toFixed(1)} s</em>
            </span>
            <input
              ref={scrub}
              type="range"
              min="0"
              max={duration}
              step="0.01"
              defaultValue="0"
              onChange={(e) => player.seek(start + parseFloat(e.target.value))}
            />
          </label>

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

        </>
      )}
    </section>
  );
}
