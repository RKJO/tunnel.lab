import { poseIdAt } from '../anim/clip.js';
import { Row } from './PoseTuner.jsx';

/** Suwak kursu klatki — obrót wokół pionowej osi tunelu, pełny zakres. */
const HEADING_CONTROL = { path: 'heading', label: 'Obrót w tunelu (kurs)', min: -180, max: 180 };

/**
 * Tor lotu: lista klatek i dokładne współrzędne zaznaczonej.
 *
 * Suwaki są od powtarzalności — uchwyt w scenie jest szybszy, ale nie postawi
 * klatki dokładnie na 1,00 m od osi. Zakresy biorą się z `keyLimit` (granicy
 * sylwetki tej klatki), więc
 * suwakiem nie da się wyjechać poza to, co dopuszcza zacisk.
 *
 * Treść jest pogrupowana w zagnieżdżone `.panel__section`-y (zamiast płaskiej
 * listy elementów) — w pasku toru (`TrackBar.jsx`) ta sekcja renderuje się w
 * dwóch kolumnach CSS, a etykieta rozdzielona od swojego rzędu przycisków
 * (osobny element DOM) mogłaby wtedy wylądować na dole jednej kolumny, a jej
 * przyciski na górze następnej — właściciel trafił dokładnie na to po
 * pierwszym spojrzeniu ("gdzie są przyciski orientacji"). Grupa = jedna
 * niepodzielna jednostka kolumnowa (`break-inside: avoid`, tokens.css).
 */
export function FlightPathSection({
  clip,
  selectedKey,
  onMove,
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
        Cała konfiguracja klatki (wzorce, orientacja, pozycja — w tym
        wysokość) zwinięta razem, w jednej sekcji — właściciel poprosił
        wprost, żeby nie były rozdzielone na osobne zwijane kawałki.
      */}
      <details className="fold panel__section">
        <summary className="fold__head">Konfiguracja toru i pozycji klatki</summary>

      {/*
        Stały podział lewo/prawo, nie CSS columns (masonry) — właściciel chce
        konfigurator ZAWSZE po lewej, pozycję klatki ZAWSZE po prawej, nie
        gdziekolwiek się akurat zmieści.
      */}
      <div className="trackbar__config-split">
      <div className="trackbar__config-col">

      {/*
        Przelacznik stoi NAD wzorcami, bo rozstrzyga, co zrobi kazdy z ponizszych
        przyciskow. Pod nimi czytaloby sie jak ustawienie tego, co juz kliknieto.
      */}
      <div className="panel__section">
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
      </div>

      <div className="panel__section">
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
      </div>

      <div className="panel__section">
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
      </div>

      {/*
        Kurs — w którą stronę flyer patrzy w tunelu — należy do klatki toru,
        więc siedzi tu, obok położenia klatki. Ułożenie ciała (belly, back…) jest
        w strojeniu pozycji, w sekcji „Ciało".
      */}
      <div className="panel__section">
        <p className="panel__label panel__label--sub">
          Kurs klatki {selectedKey + 1} w tunelu
          {keyHeadingOwn ? '' : ' — jak poprzednia'}
        </p>
        <div className="tuner">
          <Row pose={{ heading: keyHeading }} control={HEADING_CONTROL} side={null} onChange={onKeyHeadingChange} />
        </div>
      </div>

      <div className="panel__section">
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
      </div>

      </div>
      <div className="trackbar__config-col">

      <div className="panel__section">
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
      </div>

      <div className="panel__section">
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

      </div>
      </div>
      </details>
    </div>
  );
}
