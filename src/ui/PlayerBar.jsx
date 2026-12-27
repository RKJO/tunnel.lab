import { clipDuration } from '../anim/clip.js';
import { TrackTimeline } from './TrackTimeline.jsx';
import { AnimationSection } from './AnimationSection.jsx';
import { SequenceTimeline } from './SequenceBar.jsx';
import { changesLabel } from './PoseTuner.jsx';
import { rangesLabel } from './waypointPick.js';

/**
 * Player pod sceną, jak w edytorze wideo: nawigacja po waypointach (◀ + − ▶), oś czasu,
 * odtwarzanie i tempo; w widoku Sekwencji — oś całości z podziałem na kroki.
 *
 * Osobno od kolumny edycji (`EditColumn`) i zawsze widoczny: zwinięcie kolumny ani zmiana
 * zakładki nie mają zabierać kontroli nad czasem, a na telefonie, gdzie kolumny nie ma wcale,
 * to jedyne sterowanie poza listwą widoku. Wiersz nawigacji działa też przy jednym waypoincie
 * ("+" jest wtedy jedynym aktywnym przyciskiem); oś czasu i odtwarzanie mają sens dopiero od
 * dwóch, więc chowają się przy `clipDuration(clip) <= 0`.
 */
export function PlayerBar({
  // Widok Sekwencji (A2, P1): oś całości zamiast osi jednego Toru.
  sequenceBar = null,
  // „Tylko podgląd" (telefon): sama nawigacja i odtwarzanie, bez dodawania i usuwania waypointów.
  viewOnly = false,
  player,
  // Plan z góry (`DirectionPlan`): czy widać i przełącznik.
  direction,
  onDirectionToggle,
  clip,
  dt = 0,
  clockStart = 0,
  selectedWaypoint,
  // Zaznaczone naraz (`waypointPick.js`); zwykle sam wybrany.
  picked = [selectedWaypoint],
  changed,
  onSelect,
  onAdd,
  onRemove,
  // Oś z sylwetkami i przeciąganiem klatek (`TrackTimeline`): `poseOf`, `onRetime` i początek/koniec gestu.
  film,
}) {
  if (sequenceBar) {
    const { baked, steps, sel, figureOf } = sequenceBar;
    return (
      <div className="playerbar">
        {!baked || steps.length === 0 ? (
          <p className="panel__note">Pusta Sekwencja — dodaj Figurę z biblioteki w panelu („+”).</p>
        ) : (
          <>
            <SequenceTimeline
              baked={baked}
              steps={steps}
              sel={sel}
              figureOf={figureOf}
              player={player}
              onSelect={sequenceBar.onSelect}
            />
            <AnimationSection start={0} player={player} direction={direction} onDirectionToggle={onDirectionToggle} />
          </>
        )}
      </div>
    );
  }

  const duration = clipDuration(clip);
  return (
    <div className="playerbar">
      {/*
        Który waypoint układasz — przy osi czasu, poza zakładkami kolumny edycji: to jest
        prawda przez cały czas i dotyczy wszystkiego, co robisz, a nie samego strojenia
        ciała, gdzie ta linia siedziała wcześniej (właściciel). Razem z licznikiem zmian,
        bo to ta sama odpowiedź na „co właściwie ruszam".
      */}
      <p className="playerbar__now">
        {!viewOnly && picked.length > 1 ? (
          `Układasz waypointy ${rangesLabel(picked)} (${picked.length} z ${clip.waypoints.length})`
        ) : (
          <>
            {viewOnly ? 'Waypoint' : 'Układasz waypoint'} {selectedWaypoint + 1} z {clip.waypoints.length}
            {!viewOnly && changed > 0 ? ` · ${changesLabel(changed)}` : ''}
          </>
        )}
      </p>

      <TrackTimeline
        clip={clip}
        dt={dt}
        selectedWaypoint={selectedWaypoint}
        picked={viewOnly ? undefined : picked}
        onSelect={onSelect}
        player={player}
        onAdd={viewOnly ? undefined : onAdd}
        onRemove={viewOnly ? undefined : onRemove}
        {...(!viewOnly && film)}
      />
      {/* „Od początku" = start zegara FIGURY, nie aktywnego flyera: przy P#2 z dt 0,8
          skok do 0,8 s puszczałby P#1 od połowy toru. */}
      {duration > 0 ? (
        <AnimationSection start={clockStart} player={player} direction={direction} onDirectionToggle={onDirectionToggle} />
      ) : viewOnly ? null : (
        <p className="panel__note">
          Jeden waypoint — postać stoi w miejscu. Dodaj kolejny (+ powyżej),
          żeby zacząć planować tor (wzorce są w zakładce &bdquo;Tor&rdquo;).
        </p>
      )}
    </div>
  );
}
