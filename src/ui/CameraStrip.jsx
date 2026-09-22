import { VIEWS, JUDGE_VIEWS } from '../scene/CameraRig.jsx';

/**
 * Listwa „Kamera" — dawny fold „Widok" z panelu bocznego, wyjęty na pasek
 * toru, żeby przełączanie ujęć było osiągalne ZAWSZE (właściciel, sesja
 * 2026-09-22): także przy zwiniętym pasku i przy schowanym panelu na
 * telefonie. Etykiety mówią CO to jest („Szyba"), a stan mówi `btn--on` —
 * pary „Pokaż/Ukryj" zmieniały szerokość przycisku przy każdym kliknięciu.
 *
 * Przyciski sędziowskie pojawiają się inline za presetami (reflow, nie
 * zarezerwowana dziura — puste miejsce czytałoby się jak bug), a przełączniki
 * warstw są zakotwiczone do prawej (`margin-left:auto` w CSS), więc ich
 * pozycja nie skacze, gdy Linie dokładają dwa ujęcia.
 */
export function CameraStrip({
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
}) {
  return (
    <div className="trackbar__camera">
      <span className="trackbar__camera-name">Kamera</span>

      <div className="trackbar__camera-views" role="group" aria-label="Ujęcia kamery">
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
        {showCompetition &&
          Object.entries(JUDGE_VIEWS).map(([key, v]) => (
            <button
              key={key}
              type="button"
              className={`btn btn--sm ${key === view ? 'btn--on' : ''}`}
              onClick={() => onViewChange(key)}
              title="Kamera na wysokości Ringu, na płaszczyźnie prostopadłej do ocenianej linii — tak jak patrzy sędzia (FAI 4.3)"
            >
              {v.label}
            </button>
          ))}
      </div>

      <div className="trackbar__camera-toggles" role="group" aria-label="Warstwy sceny">
        <button
          type="button"
          className={`btn btn--sm ${showCompetition ? 'btn--on' : ''}`}
          onClick={onCompetitionToggle}
          title="Sidelines, Centreline i Ringi — odniesienia, względem których reguły FAI definiują figury Dynamic"
        >
          Linie
        </button>
        <button
          type="button"
          className={`btn btn--sm ${showShell ? 'btn--on' : ''}`}
          onClick={onShellToggle}
          title="Szyba, pierścienie, słupki i drzwi"
        >
          Szyba
        </button>
        <button
          type="button"
          className={`btn btn--sm ${handles ? 'btn--on' : ''}`}
          onClick={onHandlesToggle}
          title="Czerwone punkty na końcach kończyn — złap i przeciągnij"
        >
          Uchwyty
        </button>
        <button
          type="button"
          className={`btn btn--sm ${showPath ? 'btn--on' : ''}`}
          onClick={onPathToggle}
          title="Linia toru, kropki waypointów i pin wysokości"
        >
          Tor
        </button>
        <button
          type="button"
          className={`btn btn--sm ${follow ? 'btn--on' : ''}`}
          onClick={onFollowToggle}
          disabled={view !== 'free'}
          title="Kamera jedzie za flyerem. Ujęcia sędziowskie muszą stać (FAI 4.3), więc działa tylko w widoku swobodnym."
        >
          Śledź
        </button>
      </div>
    </div>
  );
}
