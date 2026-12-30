import { LEVELS, usedBy, madeOf, recordId } from '../data/relations.js';

/** Ikona „Kopiuj do siebie” (G2, G3): dwa kwadraty, obrys `currentColor`. */
export const CopyIcon = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" />
    <path d="M8.5 1.5h-5a2 2 0 0 0-2 2v5" fill="none" stroke="currentColor" />
  </svg>
);

/** Znak w bibliotece Laboratorium: rekord widać na stronie. Obok przycisku wiersza, nie w nim — nazwa przycisku zostaje nazwą rekordu. */
export const PublicMark = () => (
  <span className="row__public" role="img" aria-label="Widoczne na stronie" title="Widoczne na stronie">
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.2" />
      <path d="M1.8 8h12.4M8 1.8c4 3.6 4 8.8 0 12.4M8 1.8c-4 3.6-4 8.8 0 12.4" />
    </svg>
  </span>
);

/**
 * Ikona usuwania (kosz) przy wierszach bibliotek — nie ×, bo × w panelu znaczy „zdejmij filtr”
 * (krytyka 2026-09-28: jeden znak, dwa znaczenia, w tym jedno nieodwracalne).
 */
export const TrashIcon = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
    <path
      d="M2 3.5h8M4.5 3.5V2h3v1.5M3 3.5l.5 6.5h5l.5-6.5M5 5.5v3M7 5.5v3"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// [1, 2–4, 5+] — „w 1 Sekwencji / w 2 Sekwencjach", „1 Tor / 3 Tory / 5 Torów" (jak `stepsWord`).
export const plural = (n, [one, few, many]) =>
  n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;

export const TORY = ['Tor', 'Tory', 'Torów'];

// Liczby powiązań w wierszach stoją od v3 tylko przy Figurach i Sekwencjach — Pozycje i Tory to
// jedna lista z Torami pod Pozycją (`PoseLibrary`), bez kolumn „‹Poz Fig›”.
const DOWN = {
  figures: TORY,
  sequences: ['Figura', 'Figury', 'Figur'],
};
const UP = {
  figures: ['Sekwencji', 'Sekwencjach', 'Sekwencjach'],
};
const UNUSED = { figures: 'nieużyta' };
// `tracks` odpada (leftover, final review): `RelCounts`/filtr powiązań działają dziś tylko na
// poziomie Figur i Sekwencji (`DOWN`/`UP` niżej) — Tor nie ma już własnego wiersza z licznikami
// od czasu, gdy Tory przeniosły się pod swoją Pozycję (`PoseLibrary`).
const LEVEL_NAME = { poses: 'Pozycja', figures: 'Figura', sequences: 'Sekwencja' };
const WITH = { poses: 'Z tą Pozycją', figures: 'Z tą Figurą', sequences: 'Z tą Sekwencją' };

// W dół: „2 Tory w tej Figurze” — ta sama odmiana co `DOWN` wyżej (W3).
const DOWN_WHERE = { figures: 'w tej Figurze', sequences: 'w tej Sekwencji' };

/**
 * Liczby powiązań w wierszu (pasek v2, W2–W3): w dół „‹” (z czego to jest), w górę „›” (kto tego
 * używa). Nazwa dostępna niesie słowa — „2 Tory w tej Figurze”, „w 3 Sekwencjach” — więc e2e i
 * czytnik ich nie tracą; na ekranie tłumaczy je nagłówek kolumn (`ColHead`). Zero to nie link,
 * tylko obrazek z tymi słowami (w górę żółty „nieużyta”) — nazwy na generycznym `span` ARIA nie pozwala.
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

const COLS = { figures: ['‹Tory', 'Sekw›'], sequences: ['‹Fig'] };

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

/**
 * Nagłówek biblioteki: liczba rekordów albo „Z tą Pozycją · n" z „pokaż wszystkie" (R3). Lista jest
 * zawsze rozwinięta (właściciel 2026-10-26; do 26.10 nagłówek zwijał ją per zakładka) — zwija się
 * cały panel, »/«.
 */
export function LibraryHead({ total, shown, source = null, narrowed = null, onClear }) {
  return (
    <div className="libhead">
      <p className="panel__label">{source ? `${WITH[source]} · ${shown}` : `Biblioteka · ${narrowed ?? total}`}</p>
      {source && (
        <button type="button" className="linkbtn libhead__clear" onClick={onClear}>
          pokaż wszystkie
        </button>
      )}
    </div>
  );
}

/** Puste po filtrach (F5): „Nic nie pasuje.” + link, który czyści filtry tej listy. */
export function NoMatch({ onClear, label }) {
  return (
    <p className="panel__note">
      Nic nie pasuje.{' '}
      <button type="button" className="linkbtn" onClick={onClear}>
        {label}
      </button>
    </p>
  );
}

/** ID rekordu w wierszu (`recordId`). Tylko dla oka: nazwa dostępna wiersza zostaje samą nazwą. */
export const RowId = ({ level, record }) => {
  const id = recordId(level, record);
  return id && <span className="row__meta row__id" aria-hidden="true">{id}</span>;
};

/** Ocena z przeglądu (`review.js`): zatwierdzony albo do poprawy. */
export const ReviewMark = ({ record }) =>
  record.needsFix ? (
    <span className="row__approved row__approved--fix" role="img" aria-label="do poprawy" title="Do poprawy">
      !
    </span>
  ) : record.approved ? (
    <span className="row__approved" role="img" aria-label="zatwierdzony" title="Zatwierdzony">
      ✓
    </span>
  ) : null;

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
