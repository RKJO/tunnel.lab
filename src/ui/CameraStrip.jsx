import { useEffect, useRef, useState } from 'react';
import { VIEWS, JUDGE_VIEWS } from '../scene/CameraRig.jsx';
import { COMPETITION } from '../scene/dimensions.js';

/**
 * Listwa „Kamera" — dawny fold „Widok" z panelu bocznego, wyjęty na pasek
 * toru, żeby przełączanie ujęć było osiągalne ZAWSZE (właściciel, sesja
 * 2026-09-22): także przy zwiniętym pasku i przy schowanym panelu na
 * telefonie.
 *
 * Układ „Wizjer" (wybór właściciela z trzech kierunków, 2026-09-23). Trzy
 * decyzje, każda z konkretnego zarzutu z przeglądu:
 *
 * 1. Preset kamery i przełącznik warstwy PRZESTAJĄ wyglądać tak samo. Ujęcia
 *    to szyna z `role="radio"` — wybór jeden-z-wielu widać z kształtu, nie
 *    tylko z koloru. Warstwy zjeżdżają pod jeden przycisk „Warstwy n/5".
 *    Wcześniej jedna klasa `btn--on` malowała czerwienią i wybraną kamerę,
 *    i każdą włączoną warstwę — a że trzy z pięciu warstw startują włączone,
 *    czerwień znaczyła „normalnie", nie „aktywne".
 * 2. Pięć przełączników w rzędzie nie mieści się na telefonie przy celu
 *    dotykowym 44 px (zmierzone: wychodziły trzy rzędy i 133 px, przy celach
 *    32 px). Zwinięcie do jednego przycisku trzyma listwę w dwóch rzędach.
 * 3. Treść dawnych `title` przeniosła się do stałej linii statusu. Tooltip
 *    nie istnieje na dotyku, a siedziało w nim jedyne wyjaśnienie, czemu
 *    „Śledź" bywa niedostępne — i akurat na przycisku wyjętym z kolejności
 *    tabulacji, więc klawiatura też go nie dosięgała.
 */

const VIEW_KEYS = Object.keys(VIEWS);
const JUDGE_KEYS = Object.keys(JUDGE_VIEWS);

/**
 * Warstwy — dawna treść atrybutów `title` jest teraz podpowiedzią w liście.
 * Kropka niesie kolor tego, co warstwa włącza w scenie: „Linie" zapalają się
 * na niebiesko, zielono i żółto, a przycisk był czerwony, czyli jego kolor
 * nie mówił nic o tym, co się pojawi.
 */
const LAYERS = [
  {
    key: 'lines',
    label: 'Linie',
    dot: COMPETITION.sidelines[0].color,
    hint: 'Sidelines, Centreline i Ringi — odniesienia, względem których reguły FAI definiują figury Dynamic',
  },
  {
    key: 'shell',
    label: 'Szyba',
    dot: 'color-mix(in srgb, var(--suit) 70%, transparent)',
    hint: 'Szyba, pierścienie, słupki i drzwi',
  },
  {
    key: 'handles',
    label: 'Uchwyty',
    dot: 'var(--air)',
    hint: 'Czerwone punkty na końcach kończyn — złap i przeciągnij',
  },
  {
    key: 'path',
    label: 'Tor',
    dot: COMPETITION.sidelines[1].color,
    hint: 'Linia toru, kropki waypointów i pin wysokości',
  },
  {
    key: 'follow',
    label: 'Śledź',
    dot: 'var(--warn)',
    hint: 'Kamera jedzie za flyerem — wymaga ujęcia swobodnego',
  },
];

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
  const [open, setOpen] = useState(false);
  const layersRef = useRef(null);

  const state = { lines: showCompetition, shell: showShell, handles, path: showPath, follow };
  const toggle = {
    lines: onCompetitionToggle,
    shell: onShellToggle,
    handles: onHandlesToggle,
    path: onPathToggle,
    follow: onFollowToggle,
  };
  const activeCount = LAYERS.filter((l) => state[l.key]).length;

  /*
   * Skróty siedzą TUTAJ, a nie w `App`, bo to ta listwa obiecuje je klawiszami
   * przy etykietach. Gdyby obsługa mieszkała gdzie indziej, dopisanie ujęcia
   * zmieniałoby podpowiedź w jednym pliku, a działanie w drugim. Pola tekstowe
   * zostawiamy w spokoju — tam cyfra ma wpisać cyfrę.
   */
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      const n = Number(e.key);
      if (!Number.isInteger(n) || n < 1 || n > 6) return;
      e.preventDefault();
      if (e.shiftKey) {
        LAYERS[n - 1]?.key && toggle[LAYERS[n - 1].key]();
        return;
      }
      const key = n <= VIEW_KEYS.length ? VIEW_KEYS[n - 1] : JUDGE_KEYS[n - VIEW_KEYS.length - 1];
      if (key) onViewChange(key);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Escape zwija warstwy. Zamykania kliknięciem obok NIE ma: lista rozwija się
  // w linii listwy, a nie nad sceną, więc niczego nie zasłania i nie ma powodu,
  // żeby znikała pod ręką przy pracy uchwytami w komorze.
  useEffect(() => {
    if (!open) return undefined;
    const onEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open]);

  const judge = JUDGE_VIEWS[view];
  const label = (judge ?? VIEWS[view])?.label ?? '—';

  /*
   * Status liczony z bieżącego stanu, bez osobnego pola na komunikat: jedyne
   * zdarzenie warte ogłoszenia to zmiana kamery, a tę widać po samym tekście.
   * `aria-live` sprawia, że czytnik ekranu też ją usłyszy.
   *
   * Pusty, gdy ujęcie nie niesie żadnej reguły — akapit zostaje w drzewie
   * (inaczej `aria-live` nie miałoby stałego gospodarza i zmiana nie zostałaby
   * ogłoszona), ale CSS chowa go przez `:empty`. Stała linia „kamera swobodna,
   * obracaj myszą" kosztowałaby na telefonie dwa wiersze za powtórzenie tego,
   * co i tak widać po podświetlonym przycisku. */
  const status = judge
    ? 'kamera sędziego: wysokość Ringu, prostopadle do ocenianej linii (FAI 4.3). Ujęcia sędziowskie muszą stać, więc śledzenie jest wyłączone.'
    : follow
      ? 'kamera jedzie za flyerem.'
      : '';

  /*
   * Cyfra nie stoi już przy etykiecie (właściciel: „numerków chyba nie
   * potrzebuję"). Skrót działa dalej, a mówi o sobie w `title` i przez
   * `aria-keyshortcuts` — tu tooltip jest w porządku, bo niesie przyspieszenie,
   * a nie jedyną drogę do funkcji ani regułę, której nie da się odgadnąć.
   */
  const viewButton = (key, cfg, shortcut) => (
    <button
      key={key}
      type="button"
      role="radio"
      aria-checked={key === view}
      aria-keyshortcuts={String(shortcut)}
      title={`Skrót: ${shortcut}`}
      className="camrail__key"
      onClick={() => onViewChange(key)}
    >
      {cfg.label}
    </button>
  );

  return (
    <div className="trackbar__camera">
      <span className="trackbar__camera-osd">Kamera</span>

      <div className="camrail" role="radiogroup" aria-label="Ujęcia kamery">
        {VIEW_KEYS.map((key, i) => viewButton(key, VIEWS[key], i + 1))}
      </div>

      {/* Ujęcia sędziowskie stoją ZAWSZE. Wcześniej pojawiały się dopiero po
          włączeniu „Linii", czyli najbardziej domenowa funkcja aplikacji była
          odkrywalna przypadkiem — a zgaszenie linii wyrzucało z nich kamerę
          bez słowa. Teraz zależność idzie w drugą stronę: wybór ujęcia sam
          zapala linie (`changeView` w App.jsx). */}
      <div className="camrail camrail--judge" role="radiogroup" aria-label="Ujęcia sędziowskie">
        {JUDGE_KEYS.map((key, i) => viewButton(key, JUDGE_VIEWS[key], VIEW_KEYS.length + i + 1))}
      </div>

      {/* Rozwinięcie idzie W LINII listwy, w lewo od przycisku (właściciel),
          a nie kotarą w dół nad scenę. Warstwy są na prawym końcu, więc lista
          rośnie w stronę wolnego miejsca i nie zasłania komory. */}
      <div className="camlayers" ref={layersRef}>
        {open && (
          <div className="camlayers__list" id="camlayers-list" role="group" aria-label="Warstwy sceny">
            {LAYERS.map((l, i) => (
              <button
                key={l.key}
                type="button"
                className="camlayers__chip"
                aria-pressed={state[l.key]}
                aria-keyshortcuts={`Shift+${i + 1}`}
                title={`${l.hint} · skrót: Shift+${i + 1}`}
                onClick={toggle[l.key]}
              >
                <i className="camlayers__dot" style={{ background: l.dot }} />
                {l.label}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className="camlayers__btn"
          aria-expanded={open}
          aria-controls="camlayers-list"
          onClick={() => setOpen((v) => !v)}
        >
          Warstwy{' '}
          <span className="camlayers__count">
            {activeCount}/{LAYERS.length}
          </span>
        </button>
      </div>

      <p className="trackbar__camera-status" aria-live="polite">
        {status && (
          <>
            <b>{label}</b> — {status}
          </>
        )}
      </p>
    </div>
  );
}
