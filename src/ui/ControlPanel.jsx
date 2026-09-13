import { useEffect, useRef, useState } from 'react';
import { VIEWS, JUDGE_VIEWS } from '../scene/CameraRig.jsx';
import { CHAMBER } from '../scene/dimensions.js';
import { clipDuration, poseIdAt } from '../anim/clip.js';
import { CATEGORIES } from '../poses/schema.js';
import { saveMode } from '../data/saveMode.js';
import { exportPoseSource } from '../poses/store.js';
import { PoseTuner, Row } from './PoseTuner.jsx';

/** Suwak kursu klatki — obrót wokół pionowej osi tunelu, pełny zakres. */
const HEADING_CONTROL = { path: 'heading', label: 'Obrót w tunelu (kurs)', min: -180, max: 180 };

/**
 * Sekcja zwijana.
 *
 * `<details>` zamiast stanu w Reakcie: przeglądarka pamięta otwarcie sama,
 * klawiatura działa bez naszej pomocy, a zwinięta sekcja w ogóle nie renderuje
 * dzieci — przy 27 suwakach to widać.
 */
function Fold({ title, open = false, children }) {
  return (
    <details className="fold" open={open}>
      <summary className="fold__head">{title}</summary>
      {children}
    </details>
  );
}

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
  keyHeading,
  keyHeadingOwn,
  onKeyHeadingChange,
  onOrientationSpread,
  currentPoseName,
  onKeyPoseAssign,
  onKeyPoseClear,
  patterns,
  onPatternInsert,
  patternMode,
  onPatternModeChange,
  patternKeys,
  onPatternKeysChange,
  onKeySpread,
  onKeySpreadForward,
  tunedKeyNumber,
  keyCount,
  trackSize,
  onTrackScale,
  patternPeriod,
  onPatternPeriodChange,
  keyLimit,
  tracks,
  onTrackSave,
  onTrackLoad,
  onTrackDelete,
  loadedTrackId,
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

      <Fold title="Pozycja" open>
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
                  aria-label={`Usuń pozycję ${p.name}`}
                  onClick={() => confirmDelete(`pozycję "${p.name}"`) && onPoseDelete(p.id)}
                >
                  &times;
                </button>
              )}
            </div>
          ))}
        </div>

        <SavePose
          key={[pose.id, pose.custom, pose.name, pose.category].join('|')}
          pose={pose}
          poses={poses}
          onSave={onPoseSave}
        />

      {pose.cues.length > 0 && (
        <div className="panel__section">
          <h3 className="panel__label panel__label--sub">Cue&rsquo;y</h3>
          <ul className="cues">
            {pose.cues.map((cue) => (
              <li key={cue}>{cue}</li>
            ))}
          </ul>
        </div>
      )}
      </Fold>

      <Fold title="Pozycja ciała" open>
      <PoseTuner
        pose={pose}
        changed={changed}
        tunedKeyNumber={tunedKeyNumber}
        keyCount={keyCount}
        symmetric={symmetric}
        onSymmetryToggle={onSymmetryToggle}
        onChange={onParamChange}
        onReset={onResetPose}
        onUndo={onUndo}
        onRedo={onRedo}
        canUndo={canUndo}
        canRedo={canRedo}
      />
      </Fold>

      <Fold title="Tor lotu" open>
      <FlightPathSection
        clip={clip}
        selectedKey={selectedKey}
        onSelect={onKeySelect}
        onMove={onKeyMove}
        onAdd={onKeyAdd}
        onRemove={onKeyRemove}
        onLoopToggle={onLoopToggle}
        keyHeading={keyHeading}
        keyHeadingOwn={keyHeadingOwn}
        onKeyHeadingChange={onKeyHeadingChange}
        onOrientationSpread={onOrientationSpread}
        currentPoseName={currentPoseName}
        onKeyPoseAssign={onKeyPoseAssign}
        onKeyPoseClear={onKeyPoseClear}
        patterns={patterns}
        onPatternInsert={onPatternInsert}
        patternMode={patternMode}
        onPatternModeChange={onPatternModeChange}
        patternKeys={patternKeys}
        onPatternKeysChange={onPatternKeysChange}
        onKeySpread={onKeySpread}
        onKeySpreadForward={onKeySpreadForward}
        trackSize={trackSize}
        onTrackScale={onTrackScale}
        patternPeriod={patternPeriod}
        onPatternPeriodChange={onPatternPeriodChange}
        limit={limit}
        keyLimit={keyLimit}
      />
      </Fold>

      <Fold title="Odtwarzanie" open>
      <SavedTracks
        tracks={tracks}
        loadedTrackId={loadedTrackId}
        onSave={onTrackSave}
        onLoad={onTrackLoad}
        onDelete={onTrackDelete}
      />

      <AnimationSection clip={clip} player={player} />
      </Fold>

      <Fold title="Widok">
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

        <h3 className="panel__label panel__label--sub">Wiatr</h3>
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
      </Fold>

      <p className="panel__hint">
        Czerwone punkty na kończynach ustawiają pozę, żółte na torze przesuwają
        klatkę &mdash; kulka nad klatką zmienia jej wysokość. Poza uchwytami:
        przeciąganie obraca scenę, scroll przybliża.
      </p>
    </aside>
  );
}

/**
 * Kasowanie jest nieodwracalne — historia cofania nie sięga do magazynu.
 * Natywne okno przeglądarki wystarcza; własny modal nie kupiłby tu niczego.
 */
const confirmDelete = (what) => window.confirm(`Usunąć ${what}? Tego nie da się cofnąć.`);

/**
 * Zapisane tory: wczytanie, nazwanie i skasowanie.
 *
 * Bez tego ułożona figura ginęła razem z kartą. Wczytanie wchodzi w historię
 * edycji, więc Ctrl+Z wraca do toru sprzed kliknięcia.
 */
function SavedTracks({ tracks, loadedTrackId, onSave, onLoad, onDelete }) {
  const [name, setName] = useState('');
  // Zapis w toku blokuje przycisk: drugi klik przed odpowiedzią serwera
  // wysyłał drugi POST na ten sam slug.
  const [saving, setSaving] = useState(false);

  /*
   * Serwer robi upsert po nazwie, więc to ona decyduje, czy zapis nadpisze
   * istniejący tor. Bez tego przycisk mówił "Zapisz tor" także wtedy, gdy za
   * chwilę skasuje wczorajszą pracę. Nazwy nie czyścimy po zapisie: zapisany
   * tor jest od tej chwili wczytany, więc kolejne kliknięcie to aktualizacja.
   */
  const mode = name.trim() ? saveMode(name, tracks, loadedTrackId) : 'new';
  const hit = tracks.find((t) => (t.label ?? '').trim() === name.trim());
  const LABEL = {
    new: 'Zapisz nowy tor',
    update: `Aktualizuj \u201E${hit?.label ?? ''}\u201D`,
    overwrite: `Nadpisz \u201E${hit?.label ?? ''}\u201D`,
  };

  // Wczytanie wypełnia pole nazwą toru — inaczej domyślnym zachowaniem był duplikat.
  const load = (t) => {
    onLoad(t);
    setName(t.label);
  };

  // Czekamy na zapis, zanim cokolwiek zmienimy: `onSave` rzuca przy nieudanym
  // zapisie (banner w App.jsx go pokazuje), a czyste pole przy fiasku
  // czytałoby się jak sukces, którego nie było.
  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    if (
      mode === 'overwrite' &&
      !window.confirm(`Nadpisać tor \u201E${hit.label}\u201D? Poprzedniej wersji nie da się odzyskać.`)
    ) {
      return;
    }
    setSaving(true);
    try {
      await onSave(trimmed);
    } catch {
      // Błąd już trafił do bannera przez stan w App.jsx — tu nic więcej
      // nie robimy, tylko zostawiamy wpisaną nazwę do ponowienia.
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="panel__section">
      <h3 className="panel__label panel__label--sub">Zapisane tory</h3>

      {tracks.length > 0 && (
        <div className="panel__stack">
          {tracks.map((t) => (
            <div key={t.id} className="row">
              <button type="button" className="btn row__main" onClick={() => load(t)}>
                {t.label}
                {t.id === loadedTrackId ? ' \u00B7 w edytorze' : ''}
              </button>
              <button
                type="button"
                className="btn btn--icon"
                title="Usuń tor"
                aria-label={`Usuń tor ${t.label}`}
                onClick={() => confirmDelete(`tor "${t.label}"`) && onDelete(t.id)}
              >
                &times;
              </button>
            </div>
          ))}
        </div>
      )}

      <input
        type="text"
        className="input"
        placeholder="np. Carving dwa obroty"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />

      <div className="panel__row">
        <button
          type="button"
          className={`btn btn--sm ${mode === 'overwrite' ? 'btn--warn' : ''}`}
          onClick={save}
          disabled={!name.trim() || saving}
          title={
            mode === 'overwrite'
              ? 'Nazwa należy do innego zapisanego toru — zapis go nadpisze'
              : undefined
          }
        >
          {saving ? 'Zapisywanie…' : LABEL[mode]}
        </button>
      </div>
    </div>
  );
}

/**
 * Nazwanie i zapisanie ułożonej pozycji.
 *
 * Zapis idzie do localStorage (przetrwa odświeżenie), ale to brudnopis.
 * "Eksportuj plik" daje gotową treść do wklejenia w poses/<kategoria>/ —
 * dopiero tam pozycja staje się trwała i wersjonowana.
 */
function SavePose({ pose, poses, onSave }) {
  /*
   * Wybranie pozycji z katalogu wypełnia pole jej nazwą, więc poprawienie
   * istniejącej pozycji jest domyślnym zachowaniem, a nie przypadkiem trafionym
   * przez wpisanie tej samej nazwy. Reset idzie przez `key` na komponencie
   * (id, nazwa, kategoria) — suwaki tych pól nie ruszają, więc wpisany tekst
   * nie jest zjadany, a pierwszy render nie pokazuje nazwy poprzedniej pozycji.
   */
  const [name, setName] = useState(pose.custom ? pose.name : '');
  const [category, setCategory] = useState(pose.category);
  const [exported, setExported] = useState(false);
  // Jak w SavedTracks: zapis w toku blokuje przycisk przed podwójnym POST-em.
  const [saving, setSaving] = useState(false);

  /*
   * Zapis jest upsertem po nazwie (patrz `saveMode`), więc przycisk musi
   * powiedzieć, czy aktualizuje oglądaną pozycję, czy nadpisze inną.
   */
  const loadedId = pose.custom ? pose.id : null;
  const mode = name.trim() ? saveMode(name, poses, loadedId) : 'new';
  const hit = poses.find((p) => (p.name ?? '').trim() === name.trim());
  const LABEL = {
    new: 'Zapisz nową',
    update: 'Aktualizuj',
    overwrite: `Nadpisz \u201E${hit?.name ?? ''}\u201D`,
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    if (
      mode === 'overwrite' &&
      !window.confirm(`Nadpisać pozycję \u201E${hit.name}\u201D? Poprzedniej wersji nie da się odzyskać.`)
    ) {
      return;
    }
    setSaving(true);
    try {
      await onSave(trimmed, category);
    } catch {
      // Baner z kopią awaryjną ustawia `savePose` w App — tu wystarczy nie
      // przepuścić nieobsłużonej obietnicy, tak jak w zapisie toru.
    } finally {
      setSaving(false);
    }
  };

  const exportFile = async () => {
    const text = exportPoseSource(pose);
    try {
      await navigator.clipboard.writeText(text);
      setExported('ok');
    } catch {
      console.log(text);
      setExported('fail');
    }
    setTimeout(() => setExported(false), 1600);
  };

  return (
    <div className="panel__section">
      <h3 className="panel__label panel__label--sub">Zapisz pozycję</h3>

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
        <button
          type="button"
          className={`btn btn--sm ${mode === 'overwrite' ? 'btn--warn' : ''}`}
          onClick={save}
          disabled={!name.trim() || saving}
          title={
            mode === 'overwrite'
              ? 'Nazwa należy do innej zapisanej pozycji — zapis ją nadpisze'
              : undefined
          }
        >
          {saving ? 'Zapisywanie…' : LABEL[mode]}
        </button>
        <button type="button" className="btn btn--sm" onClick={exportFile}>
          {exported === 'ok' ? 'Skopiowane' : exported === 'fail' ? 'Nie skopiowano — w konsoli' : 'Eksportuj plik'}
        </button>
      </div>
    </div>
  );
}

/**
 * Tor lotu: lista klatek i dokładne współrzędne zaznaczonej.
 *
 * Suwaki są od powtarzalności — uchwyt w scenie jest szybszy, ale nie postawi
 * klatki dokładnie na 1,00 m od osi. Zakresy biorą się z `keyLimit` (granicy
 * sylwetki tej klatki), więc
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
  keyHeading,
  keyHeadingOwn,
  onKeyHeadingChange,
  onOrientationSpread,
  currentPoseName,
  onKeyPoseAssign,
  onKeyPoseClear,
  patterns,
  onPatternInsert,
  patternMode,
  onPatternModeChange,
  patternKeys,
  onPatternKeysChange,
  onKeySpread,
  onKeySpreadForward,
  trackSize,
  onTrackScale,
  patternPeriod,
  onPatternPeriodChange,
  limit,
  keyLimit,
}) {
  const key = clip.keys[selectedKey] ?? clip.keys[0];
  // Pozycja OBOWIĄZUJĄCA na klatce: własna albo odziedziczona z wcześniejszej.
  // Przyciski i etykiety mówią o niej, nie o tym, co akurat wpisano w tę jedną klatkę.
  const effective = poseIdAt(clip, selectedKey);
  const set = (axis, value) => onMove(selectedKey, { ...key.at, [axis]: value });

  // Zakresy suwaków biorą się z granicy TEJ pozycji, więc suwakiem nie da się
  // wyjechać poza to, co dopuszcza zacisk — i widać, że przy head-down wolno
  // podlecieć bliżej szyby niż przy back-fly.
  const axes = [
    ['x', 'W bok', -keyLimit.radius, keyLimit.radius],
    ['z', 'Przód / tył', -keyLimit.radius, keyLimit.radius],
    ['y', 'Wysokość', keyLimit.minY, keyLimit.maxY],
  ];

  return (
    <div className="panel__section">

      {/*
        Przelacznik stoi NAD wzorcami, bo rozstrzyga, co zrobi kazdy z ponizszych
        przyciskow. Pod nimi czytaloby sie jak ustawienie tego, co juz kliknieto.
      */}
      <div className="panel__row">
        {[
          ['replace', 'Zastąp tor'],
          ['insert', `Wstaw od klatki ${selectedKey + 1}`],
        ].map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            className={`btn btn--sm ${patternMode === mode ? 'btn--on' : ''}`}
            onClick={() => onPatternModeChange(mode)}
          >
            {label}
          </button>
        ))}
      </div>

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

      <p className="panel__note">
        {patternMode === 'insert'
          ? 'Wzorzec dokłada klatki za zaznaczoną, a dalsza część toru przesuwa się w czasie. Eagle wraca tam, skąd wyszedł, więc tor leci dalej bez szwu; linie kończą się gdzie indziej, więc zostawią przeskok do poprawienia ręcznie.'
          : 'Wzorzec zastępuje cały tor. Żeby dołożyć go do tego, co już masz, przełącz na „Wstaw od klatki”.'}
      </p>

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
      <label className="tuner__row">
        <span className="tuner__name">
          Klatek we wzorcu <em>{patternKeys}</em>
        </span>
        <input
          type="range"
          min="3"
          max="48"
          step="1"
          value={patternKeys}
          onChange={(e) => onPatternKeysChange(parseInt(e.target.value, 10))}
        />
      </label>
      <p className="panel__note">
        Wzorzec wchodzi największy, jaki komora mieści przy tym zwrocie, i od
        tego momentu nie istnieje — dalej rusza się klatki jak własne. Suwak
        skaluje cały tor wokół jego środka. Więcej klatek to dokładniejszy okrąg
        (12 &rarr; 1,7 mm odchyłki, 24 &rarr; 0,11 mm) i więcej miejsc, w których
        da się ułożyć ciało wzdłuż toru.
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

      <p className="panel__label panel__label--sub">Rozłóż orientację na torze</p>
      <div className="panel__row">
        {[
          ['inface', 'Głową do osi'],
          ['outface', 'Głową do ściany'],
          ['tangent', 'Wzdłuż toru'],
        ].map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            className="btn btn--sm"
            onClick={() => onOrientationSpread(mode)}
            title="Wpisuje kąty w klatki — raz. Przesunięcie klatki ich nie przeliczy."
          >
            {label}
          </button>
        ))}
      </div>

      {/*
        Kurs — w którą stronę flyer patrzy w tunelu — należy do klatki toru,
        więc siedzi tu, obok położenia klatki. Ułożenie ciała (belly, back…) jest
        w strojeniu pozycji, w sekcji „Ciało".
      */}
      <p className="panel__label panel__label--sub">
        Kurs klatki {selectedKey + 1} w tunelu
        {keyHeadingOwn ? '' : ' — jak poprzednia'}
      </p>
      <div className="tuner">
        <Row pose={{ heading: keyHeading }} control={HEADING_CONTROL} side={null} onChange={onKeyHeadingChange} />
      </div>

      <p className="panel__label panel__label--sub">
        Pozycja klatki {selectedKey + 1}
        {key.poseId
          ? `: ${key.poseId}`
          : `${effective ? ` — jak poprzednia: ${effective.poseId}` : ' — brak, z panelu'}`}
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
      <div className="panel__row">
        <button
          type="button"
          className="btn btn--sm"
          onClick={onKeySpread}
          disabled={clip.keys.length < 2 || !effective}
          title="Sylwetka z tej klatki trafia na WSZYSTKIE klatki toru, kasując późniejsze zmiany pozycji"
        >
          Wyrównaj cały tor
        </button>
        <button
          type="button"
          className="btn btn--sm"
          onClick={onKeySpreadForward}
          disabled={selectedKey >= clip.keys.length - 1 || !effective}
          title="Sylwetka z tej klatki trafia na resztę toru, kasując późniejsze zmiany pozycji"
        >
          Wyrównaj resztę
        </button>
      </div>
      <p className="panel__note">
        Pozycja obowiązuje OD tej klatki w przód, aż do następnej zmiany &mdash;
        kliknij pozycję w katalogu na górze panelu, a wejdzie na zaznaczoną klatkę
        i poleci od niej dalej. Klatka 1 belly,
        klatka 2 back: postać obróci się między nimi wzdłuż osi ciała, zamiast
        przeskoczyć. Żeby w środku toru wrócić do fazy neutralnej, przypisz
        neutralną jawnie. &bdquo;Wyrównaj&rdquo; działa inaczej niż przypisanie:
        kasuje późniejsze zmiany pozycji. Wszystko cofa Ctrl+Z.
      </p>

      {/*
        Kropka mówi, że klatka jest UŁOŻONA — ma własne strojenie. Bez tego lista
        numerów wygląda identycznie niezależnie od tego, ile pracy w niej siedzi,
        a klatka bez strojenia znaczy "tu ciało wygląda jak poza bazowa", nie
        "tu nic nie zmieniam".
      */}
      <div className="panel__row">
        {clip.keys.map((k, i) => (
          <button
            key={i}
            type="button"
            className={`btn btn--sm ${i === selectedKey ? 'btn--on' : ''}`}
            onClick={() => onSelect(i)}
            title={[
              `Klatka w ${k.t.toFixed(1)} s`,
              k.poseId ?? `jak poprzednia: ${poseIdAt(clip, i)?.poseId ?? 'brak'}`,
              k.tune ? 'ułożona' : 'sylwetka bazowa',
            ].join(' · ')}
          >
            {i + 1}
            {k.tune ? <span aria-hidden="true"> &bull;</span> : null}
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
    </div>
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
    // Przy jednej klatce suwak w ogóle nie jest wyrenderowany — pętla nie ma
    // czego dopisywać, więc nie startuje.
    if (duration <= 0) return undefined;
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
  }, [player, start, duration]);

  return (
    <div className="panel__section">
      <h3 className="panel__label panel__label--sub">Sterowanie</h3>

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
    </div>
  );
}
