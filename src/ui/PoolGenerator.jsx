import { useState } from 'react';
import { CODES, DRAW, drawRounds, speedRoutine, composeRoutine, routineName } from '../anim/pool.js';
import { FIGURE_GROUP_LABELS } from '../anim/formation.js';

// Speed Routine D2W/D4W. Pule z samym 1 flyerem (Solo) generator pomija — poza etapem B (D1).
const SPEED_COUNTS = [2, 4];

/**
 * Generator rund (spec 2026-10-02, D12): Pula → trójka Snake / Vertical / Mixer (wybór ręczny
 * albo losowanie zawodów) → „Ułóż Sekwencję”. Reguły są w `anim/pool.js`; tu tylko formularz.
 * Stan lokalny, niepamiętany (D14) — panel jest zamontowany cały czas (`hidden`), więc przeżywa
 * przełączanie zakładek. Pula/trójka spoza wczytanych danych spada na pierwszą pozycję w renderze.
 */
export function PoolGenerator({ pools: allPools, formations, onCompose }) {
  const pools = allPools.filter((p) => p.counts.some((c) => SPEED_COUNTS.includes(c)));
  const [open, setOpen] = useState(false);
  const [poolSlug, setPoolSlug] = useState(null);
  const [rawCount, setCount] = useState(2);
  const [n, setN] = useState(5);
  const [rounds, setRounds] = useState([]);
  const [rawTrio, setTrio] = useState(null);

  const head = (
    <button type="button" className="panel__label sectionhead" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
      Generator rund
    </button>
  );
  const pool = pools.find((p) => p.slug === poolSlug) ?? pools[0] ?? null;
  if (!pool) {
    return (
      <section className="panel__section" aria-label="Generator rund">
        {head}
        <div className="panel__sectionbody" hidden={!open}>
          <p className="panel__note">Brak pul do losowania — sprawdź połączenie z serwerem.</p>
        </div>
      </section>
    );
  }

  const counts = pool.counts.filter((c) => SPEED_COUNTS.includes(c));
  const count = counts.includes(rawCount) ? rawCount : counts[0];
  const trio =
    rawTrio && DRAW.every((g) => pool.groups[g].includes(rawTrio[g]))
      ? rawTrio
      : Object.fromEntries(DRAW.map((g) => [g, pool.groups[g][0]]));
  const entries = speedRoutine(trio);
  const { steps, missing } = composeRoutine(entries, count, formations);
  const total = new Set(entries.map((e) => e.code)).size;

  const pickPool = (slug) => {
    setPoolSlug(slug);
    setRounds([]); // rundy innej Puli nie pasują do jej list
    setTrio(null);
  };
  const draw = () => {
    const next = drawRounds(pool.groups, n);
    setRounds(next);
    setTrio(next[0]); // D12: „Losuj” od razu ustawia rundę 1
  };

  return (
    <section className="panel__section" aria-label="Generator rund">
      {head}
      <div className="panel__sectionbody" hidden={!open}>
        <div className="toolbar">
          <select className="input input--sm" aria-label="Pula" value={pool.slug} onChange={(e) => pickPool(e.target.value)}>
            {pools.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
          <div className="seg" role="group" aria-label="Liczba flyerów">
            <span className="seg__lbl" aria-hidden="true">way</span>
            {counts.map((c) => (
              <button
                key={c}
                type="button"
                className={`seg__btn ${count === c ? 'seg__btn--on' : ''}`}
                aria-pressed={count === c}
                aria-label={`${c}-way`}
                onClick={() => setCount(c)}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div className="panel__stack">
          {DRAW.map((g) => (
            <select
              key={g}
              className="input"
              aria-label={FIGURE_GROUP_LABELS[g]}
              value={trio[g]}
              onChange={(e) => setTrio({ ...trio, [g]: e.target.value })}
            >
              {pool.groups[g].map((code) => (
                <option key={code} value={code}>
                  {code} · {CODES[code]?.name ?? ''}
                </option>
              ))}
            </select>
          ))}
        </div>
        <p className="panel__note">
          W bibliotece {total - missing.length} z {total} Figur {count}-way
          {missing.length
            ? ` — brakuje: ${missing.join(', ')}. Sekwencja ułoży się z tym, co jest; brakujące kroki pokażą „?”.`
            : '.'}
        </p>
        <div className="panel__row">
          <button
            type="button"
            className="btn btn--sm btn--primary"
            onClick={() => onCompose({ count, steps, name: routineName(trio, count) })}
          >
            Ułóż Sekwencję
          </button>
        </div>

        <h3 className="panel__label panel__label--sub">Losowanie zawodów</h3>
        <div className="panel__row">
          <input
            type="number"
            className="input input--sm"
            aria-label="Liczba rund"
            min={1}
            max={50}
            value={n}
            onChange={(e) => setN(Math.max(1, Math.min(50, Math.round(Number(e.target.value)) || 1)))}
          />
          <button type="button" className="btn btn--sm" onClick={draw}>
            🎲 Losuj
          </button>
        </div>
        {rounds.length > 0 && (
          <ol className="seq__steps" aria-label="Wylosowane rundy">
            {rounds.map((r, i) => {
              const on = DRAW.every((g) => r[g] === trio[g]);
              return (
                <li key={i}>
                  <button
                    type="button"
                    className={`btn seq__step ${on ? 'btn--on' : ''}`}
                    aria-current={on ? 'true' : undefined}
                    onClick={() => setTrio(r)}
                  >
                    <span className="seq__num">{i + 1}</span>{' '}
                    <span className="seq__code">{DRAW.map((g) => r[g]).join(' · ')}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
