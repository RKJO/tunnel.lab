import { LEVELS, usedBy, madeOf } from '../data/relations.js';

// [1, 2–4, 5+] — „w 1 Torze / w 2 Torach", „‹ 1 Pozycja / 3 Pozycje / 5 Pozycji" (jak `stepsWord`).
const plural = (n, [one, few, many]) =>
  n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;

const DOWN = {
  tracks: ['Pozycja', 'Pozycje', 'Pozycji'],
  figures: ['Tor', 'Tory', 'Torów'],
  sequences: ['Figura', 'Figury', 'Figur'],
};
const UP = {
  poses: ['Torze', 'Torach', 'Torach'],
  tracks: ['Figurze', 'Figurach', 'Figurach'],
  figures: ['Sekwencji', 'Sekwencjach', 'Sekwencjach'],
};
const UNUSED = { poses: 'nieużyta', tracks: 'nieużyty', figures: 'nieużyta' };
const LEVEL_NAME = { poses: 'Pozycja', tracks: 'Tor', figures: 'Figura', sequences: 'Sekwencja' };
const WITH = { poses: 'Z tą Pozycją', tracks: 'Z tym Torem', figures: 'Z tą Figurą', sequences: 'Z tą Sekwencją' };

/**
 * Linki pod wierszem biblioteki (pasek-boczny, R2): w dół „‹ n …" (z czego to jest),
 * w górę „w n … ›" (kto tego używa). Klik ustawia filtr na ten rekord i przełącza
 * zakładkę w stronę linku — nie zmienia edytora (R4).
 */
export function RelLinks({ graph, level, id, onGo }) {
  const at = LEVELS.indexOf(level);
  const down = DOWN[level] ? madeOf(graph, level, id) : 0;
  const up = UP[level] ? usedBy(graph, level, id) : 0;
  return (
    <div className="rel">
      {down > 0 && (
        <button type="button" onClick={() => onGo(level, id, LEVELS[at - 1])} title="Pokaż, z czego to jest">
          ‹ {down} {plural(down, DOWN[level])}
        </button>
      )}
      {UP[level] &&
        (up > 0 ? (
          <button type="button" onClick={() => onGo(level, id, LEVELS[at + 1])} title="Pokaż, co tego używa">
            w {up} {plural(up, UP[level])} ›
          </button>
        ) : (
          <span className="rel__none">{UNUSED[level]}</span>
        ))}
    </div>
  );
}

// W dół: „3 Pozycje w tym Torze” — ta sama odmiana co `DOWN` wyżej (W3).
const DOWN_WHERE = { tracks: 'w tym Torze', figures: 'w tej Figurze', sequences: 'w tej Sekwencji' };

/**
 * Liczby powiązań w wierszu (pasek v2, W2–W3): w dół „‹” (z czego to jest), w górę „›” (kto tego
 * używa). Nazwa dostępna niesie słowa v1 — „w 4 Torach” — więc e2e i czytnik ich nie tracą; na
 * ekranie tłumaczy je nagłówek kolumn (`ColHead`). Zero to nie link, tylko obrazek z tymi słowami
 * (w górę żółty „nieużyty”) — nazwy na generycznym `span` ARIA nie pozwala.
 */
export function RelCounts({ graph, level, id, onGo }) {
  const at = LEVELS.indexOf(level);
  const down = DOWN[level] ? madeOf(graph, level, id) : null;
  const up = UP[level] ? usedBy(graph, level, id) : null;
  return (
    <>
      {down !== null &&
        (down > 0 ? (
          <button
            type="button"
            className="row__n"
            onClick={() => onGo(level, id, LEVELS[at - 1])}
            aria-label={`${down} ${plural(down, DOWN[level])} ${DOWN_WHERE[level]}`}
            title="Pokaż, z czego to jest"
          >
            {down}
          </button>
        ) : (
          <span className="row__n" role="img" aria-label={`0 ${plural(0, DOWN[level])} ${DOWN_WHERE[level]}`}>
            0
          </span>
        ))}
      {up !== null &&
        (up > 0 ? (
          <button
            type="button"
            className="row__n"
            onClick={() => onGo(level, id, LEVELS[at + 1])}
            aria-label={`w ${up} ${plural(up, UP[level])}`}
            title="Pokaż, co tego używa"
          >
            {up}
          </button>
        ) : (
          <span className="row__n row__n--zero" role="img" aria-label={UNUSED[level]} title={UNUSED[level]}>
            0
          </span>
        ))}
    </>
  );
}

const COLS = { poses: ['Tory›'], tracks: ['‹Poz', 'Fig›'], figures: ['‹Tory', 'Sekw›'], sequences: ['‹Fig'] };

/** Nagłówek kolumn nad listą (W2). Tylko wizualny — liczby mają własne nazwy dostępne. */
export function ColHead({ level, actions = 1 }) {
  return (
    <div className="colhead" aria-hidden="true">
      <span className="colhead__first">{LEVEL_NAME[level]}</span>
      {COLS[level].map((c) => (
        <span key={c} className="colhead__n">
          {c}
        </span>
      ))}
      {Array.from({ length: actions }, (_, i) => (
        <span key={i} className="colhead__a" />
      ))}
    </div>
  );
}

/** Nagłówek biblioteki: liczba rekordów albo „Z tą Pozycją · n" z „pokaż wszystkie" (R3). */
export function LibraryHead({ total, shown, source = null, onClear }) {
  return (
    <div className="libhead">
      <p className="panel__label">{source ? `${WITH[source]} · ${shown}` : `Biblioteka · ${total}`}</p>
      {source && (
        <button type="button" className="linkbtn libhead__clear" onClick={onClear}>
          pokaż wszystkie
        </button>
      )}
    </div>
  );
}

/** Filtr powiązań nad zakładkami (R3): poziom, nazwa, ×. */
export function FilterChip({ level, name, onClear }) {
  return (
    <div className="filterchip" role="status">
      <span className="filterchip__level">{LEVEL_NAME[level]}</span>
      <span className="filterchip__name">{name}</span>
      <button
        type="button"
        className="filterchip__x"
        onClick={onClear}
        aria-label="Zdejmij filtr powiązań"
        title="Zdejmij filtr powiązań"
      >
        &times;
      </button>
    </div>
  );
}
