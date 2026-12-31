/**
 * Zakładka „Szyk" kolumny edycji (spec 2026-09-24-pasek-boczny, B1): liczba flyerów,
 * miejsce w szyku i opóźnienie aktywnego flyera, „Za liderem". Przeniesione 1:1
 * z panelu bocznego — edycja mieszka w kolumnie, panel zostaje od zapisu i biblioteki.
 * Etykiety i role grup są te same co w panelu, więc lokatory e2e dalej je znajdują.
 *
 * `leaderDelta` przychodzi z `EditColumn` (zawsze zamontowana), nie żyje tutaj: ta
 * zakładka montuje się tylko przy `tab === 'szyk'`, więc lokalny stan resetowałby
 * się przy każdym powrocie do zakładki (fix round 1, kontroler).
 */
import { useProgress } from '@react-three/drei';
import { AVATARS, HELMETS } from '../scene/avatars.js';

export function SzykTab({
  formationCounts,
  formationCount,
  onFormationCountChange,
  activeFlyer,
  flyerOffset,
  onFlyerOffsetChange,
  flyerDt,
  onFlyerDtChange,
  onFollowLeader,
  offLeader = [],
  locked = false,
  leaderDelta,
  onLeaderDeltaChange,
  avatar,
  onAvatarChange,
  helmet,
  onHelmetChange,
}) {
  // Model wybranego awatara dociąga się w tle (2–3 MB); w tym czasie na scenie
  // stoi poprzedni (Scene.jsx). Pasek ładowania three.js mówi, że coś jeszcze idzie.
  const loading = useProgress((s) => s.active);
  return (
    <>
      <div className="panel__section">
        {locked && (
          <p className="panel__note panel__note--lock">
            Otwarty jest krok Sekwencji. Liczba flyerów, rozstaw i opóźnienia należą do Figury — zmienisz je po
            powrocie do Sekwencji.
          </p>
        )}
        <h3 className="panel__label panel__label--sub">Liczba flyerów</h3>
        <div className="panel__row" role="group" aria-label="Liczba flyerów">
          {formationCounts.map((n) => (
            <button
              key={n}
              type="button"
              className={`btn btn--sm ${n === formationCount ? 'btn--on' : ''}`}
              disabled={locked}
              onClick={() => onFormationCountChange(n)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      {/* Wygląd aktywnego flyera — tak jak „Miejsce w szyku” niżej: dotyczy P#n wybranego
          przełącznikiem flyera. Nie blokowany w kroku Sekwencji: to wygląd, nie Figura. */}
      <div className="panel__section">
        <h3 className="panel__label panel__label--sub">Awatar · P#{activeFlyer + 1}</h3>
        <div className="panel__row" role="group" aria-label="Awatar" aria-busy={loading}>
          {Object.entries(AVATARS).map(([key, a]) => (
            <button
              key={key}
              type="button"
              className={`btn btn--sm ${key === avatar ? 'btn--on' : ''}`}
              aria-pressed={key === avatar}
              onClick={() => onAvatarChange(key)}
            >
              {a.label}
            </button>
          ))}
          <span className="avatar-loading" role="status" aria-live="polite">
            {loading && (
              <>
                <span className="avatar-loading__dot" aria-hidden="true" />
                Wczytuję model…
              </>
            )}
          </span>
        </div>
      </div>

      {AVATARS[avatar]?.helmets && (
        <div className="panel__section">
          <h3 className="panel__label panel__label--sub">Kask · wszyscy</h3>
          <div className="panel__row" role="group" aria-label="Kask">
            {Object.entries(HELMETS).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`btn btn--sm ${key === helmet ? 'btn--on' : ''}`}
                aria-pressed={key === helmet}
                onClick={() => onHelmetChange(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {formationCount > 1 ? (
        <>
          <div className="panel__section">
            <h3 className="panel__label panel__label--sub">Miejsce w szyku · P#{activeFlyer + 1}</h3>
            <label className="tuner__row">
              <span className="tuner__name">Bok (x)</span>
              <input
                type="number"
                step="0.05"
                className="input"
                value={flyerOffset.x}
                disabled={locked}
                onChange={(e) => onFlyerOffsetChange({ ...flyerOffset, x: parseFloat(e.target.value) || 0 })}
              />
            </label>
            <label className="tuner__row">
              <span className="tuner__name">Głąb (z)</span>
              <input
                type="number"
                step="0.05"
                className="input"
                value={flyerOffset.z}
                disabled={locked}
                onChange={(e) => onFlyerOffsetChange({ ...flyerOffset, z: parseFloat(e.target.value) || 0 })}
              />
            </label>
            <label className="tuner__row">
              <span className="tuner__name">Opóźnienie (s)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                className="input"
                value={flyerDt}
                disabled={locked}
                onChange={(e) => onFlyerDtChange(parseFloat(e.target.value) || 0)}
              />
            </label>
          </div>

          <div className="panel__section">
            <div className="panel__row leader">
              <button
                type="button"
                className="btn btn--sm btn--fit"
                disabled={locked}
                onClick={() => onFollowLeader(leaderDelta)}
                title="Wszyscy na Torze lidera, w jego miejscu w szyku, z opóźnieniami 0, Δ, 2Δ…"
              >
                Za liderem
              </button>
              <label className="leader__delta">
                co
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  className="input input--num"
                  aria-label="Odstęp między flyerami (s)"
                  value={leaderDelta}
                  onChange={(e) => onLeaderDeltaChange(Math.max(0, parseFloat(e.target.value) || 0))}
                />
                s
              </label>
            </div>
            {offLeader.map((i) => (
              <p key={i} className="panel__note panel__note--warn">
                P#{i + 1} nie leci torem lidera — ten sam Tor co P#1, ale inne opóźnienie i inne miejsce w szyku.
                „Za liderem” wyrówna miejsce.
              </p>
            ))}
          </div>
        </>
      ) : (
        <p className="panel__note">Jeden flyer. Miejsce w szyku i opóźnienia pojawią się przy 2 i 4.</p>
      )}
    </>
  );
}

/**
 * Przełącznik flyera nad zakładkami kolumny edycji (B2): widoczny przy >1 flyerze,
 * niezależnie od zakładki i od zwinięcia panelu bocznego. Semantyka jak dawniej
 * w panelu: podświetlony aktywny flyer, „Wszyscy naraz" to osobny przełącznik.
 */
export function FlyerSwitch({ count, activeFlyer, allFlyers, colors, onSelect, onAllToggle }) {
  if (count < 2) return null;
  return (
    <div className="flyerswitch" role="group" aria-label="Flyer">
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          className={`btn btn--sm ${i === activeFlyer ? 'btn--on' : ''}`}
          aria-pressed={i === activeFlyer}
          onClick={() => onSelect(i)}
        >
          <span className="flyerswitch__dot" style={{ background: colors[i % colors.length] }} aria-hidden="true" />
          P#{i + 1}
        </button>
      ))}
      <button
        type="button"
        className={`btn btn--sm ${allFlyers ? 'btn--on' : ''}`}
        aria-pressed={allFlyers}
        onClick={onAllToggle}
        title="Katalog, suwaki i chwytanie w scenie ustawiają tę samą pozę na wszystkich flyerach naraz"
      >
        Wszyscy naraz
      </button>
    </div>
  );
}
