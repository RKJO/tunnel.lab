import { useEffect, useRef, useState } from 'react';
import { VIEWS, LAB_VIEWS, JUDGE_VIEWS } from '../scene/CameraRig.jsx';
import { COMPETITION } from '../scene/dimensions.js';
import { HALLS, LIGHT_MAX, LIGHT_MIN } from '../scene/sky.js';
import { AVATARS, VIEWER_TUNNEL_AVATARS, viewerAvatar } from '../scene/avatars.js';

/**
 * Listwa „Kamera" — dawny fold „Widok" z panelu bocznego, wyjęty z niego, żeby
 * przełączanie ujęć było osiągalne ZAWSZE (właściciel, sesja 2026-09-22): także
 * przy zwiniętej kolumnie edycji i przy schowanym panelu na telefonie. Od układu
 * 2026-10-12 stoi nad sceną jako zwykły wiersz środka studia (`Stage`), na
 * telefonie — pod sceną.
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
 *
 * W Laboratorium (sesja 9, `!viewOnly`) te same grupy stoją w jednym menu „Widok”, a na scenie zostaje sam
 * przycisk, eksport i okładka; listwa jak wyżej została na telefonie i w playerze widza.
 */

const VIEW_KEYS = Object.keys(VIEWS);
const JUDGE_KEYS = Object.keys(JUDGE_VIEWS);
const LAB_KEYS = Object.keys(LAB_VIEWS);
// Kolejność skrótów 1…; ujęcia Laboratorium na końcu, żeby 5 i 6 zostały sędziowskie.
const SHORTCUTS = [...VIEW_KEYS, ...JUDGE_KEYS, ...LAB_KEYS];

/**
 * Warstwy — dawna treść atrybutów `title` jest teraz podpowiedzią w liście.
 * Kropka niesie kolor tego, co warstwa włącza w scenie: „Linie" zapalają się
 * na niebiesko, zielono i żółto, a przycisk był czerwony, czyli jego kolor
 * nie mówił nic o tym, co się pojawi.
 */
const LAYERS = [
  {
    key: 'shell',
    label: 'Szyba',
    dot: 'color-mix(in srgb, var(--suit) 70%, transparent)',
    hint: 'Szyba, pierścienie, słupki i drzwi',
  },
  {
    key: 'lines',
    label: 'Linie',
    dot: COMPETITION.sidelines[0].color,
    hint: 'Sidelines, Centreline i Ringi — odniesienia, względem których reguły FAI definiują figury Dynamic',
  },
  {
    key: 'handles',
    label: 'Punkty',
    dot: 'var(--air)',
    hint: 'Czerwone punkty na kończynach rozwiniętej partii (krok Pozycja ciała) — złap i przeciągnij',
  },
  {
    key: 'path',
    label: 'Tor',
    dot: COMPETITION.sidelines[1].color,
    hint: 'Linia toru i kropki waypointów — z góry przesuwasz je po komorze, z przodu i z boku zmieniasz wysokość',
  },
  {
    key: 'follow',
    label: 'Śledź',
    dot: 'var(--warn)',
    hint: 'Kamera jedzie za flyerem — wymaga ujęcia swobodnego',
  },
];

/** Warstwy, które istnieją tylko z komorą — w Niebie wyłączone (D14). */
const CHAMBER_LAYERS = new Set(['shell', 'lines']);

/**
 * Wyciąg z regulaminu dla ujęć sędziowskich (FAI ISC Competition Rules,
 * Indoor Skydiving Dynamic 2-Way i 4-Way, wydanie 2026).
 *
 * Cytat trzymamy w ORYGINALE, bo sędzia rozstrzyga sporne przeloty literą
 * przepisu, a tłumaczenie zawsze coś przesuwa. Polskie zdanie obok jest
 * streszczeniem do szybkiego czytania na odprawie, nie przekładem.
 */
const RULES = {
  sideline: [
    {
      id: '2.5',
      quote:
        'Two (2) vertical lighted lines positioned on the transparent tunnel walls 180° opposite each other to describe a vertical plane that spans across the flight chamber. The Start Sideline is clockwise from the doorway (with respect to top view.)',
      gloss: 'Dwie linie naprzeciw siebie; startowa jest ta zgodnie z ruchem wskazówek zegara od drzwi.',
    },
    {
      id: '4.2.2.1',
      quote: 'For Speed Routines, the Start Sideline must be green and the opposite Sideline blue.',
      gloss: 'Startowa zielona, przeciwna niebieska.',
    },
    {
      id: '6.5.2.3.1',
      quote:
        "The Judges must be positioned with the Judge's eye level with the Ring and the outer rim (but no view beyond the outer rim) of the far Ring visible through the five (5) cm hole of the near Ring. […] The Sideline Judge(s) must be positioned such that the Sideline on the far wall is obscured from view by the Sideline on the near wall.",
      gloss:
        'Oko na wysokości Ringu, a przez otwór bliższego Ringu widać dokładnie obrys dalszego — nie więcej. Bliższa linia ma zasłaniać dalszą.',
    },
  ],
  centreline: [
    {
      id: '2.6',
      quote:
        'A vertical plane that spans across the centre of the flight chamber extending from one (1) vertical line positioned on the transparent tunnel wall 90° offset from the two (2) vertical lighted lines.',
      gloss: 'Płaszczyzna przez środek komory, rozpięta z jednej linii, 90° od sidelines.',
    },
    {
      id: '6.5.2.3.2',
      quote:
        "At least one Judge, positioned at the Centreline with the Judge's eye level with the Ring Plane, will evaluate the Team's correctness in following the performance description of each Compulsory Pattern […] The judge(s) will also evaluate for complete crossings of the Centreline.",
      gloss: 'Sędzia stoi na Centreline, oko na wysokości Ring Plane; ocenia zgodność ze wzorcem i przecięcia.',
    },
    {
      id: '4.2.7.1',
      quote:
        'For Speed Routines, a minimum of two (2) cameras must record video; one camera positioned at one of the Sidelines and the other camera positioned at the Centreline. […] All cameras must be level with the Ring.',
      gloss: 'Kamery: jedna na Sideline, druga na Centreline, obie na wysokości Ringu.',
    },
  ],
};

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
  onExport,
  canExport,
  scenery,
  onSceneryChange,
  // „Tylko podgląd" (`Stage`): scena nie ma uchwytów, więc ich przełącznika też nie ma.
  viewOnly = false,
  // Publiczny player: awatar, logowanie instruktora i „Umów zajęcia” zamiast eksportu.
  viewer = null,
  // Tryb „Okładka”: zapis kadru (`null`, gdy nie ma czego swojego zapisać), włącznik trybu i wynik zapisu.
  onCover = null,
  coverMode = false,
  coverNote = null,
  recordSlotRef,
  coverSaving = false,
  onCoverMode,
  // „Zdjęcie na voucher”: `null` bez prawa do voucherów.
  photo = null,
  onPhoto = null,
}) {
  const [open, setOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [sceneryOpen, setSceneryOpen] = useState(false);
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
  const noChamber = scenery.kind === 'sky';
  const sceneryKey = noChamber ? 'sky' : scenery.hall;
  const sceneryOptions = [
    ...Object.entries(HALLS).map(([key, label]) => ({ key, label, patch: { kind: 'tunnel', hall: key } })),
    { key: 'sky', label: 'Niebo', patch: { kind: 'sky' } },
  ];
  const sceneryLabel = sceneryOptions.find((o) => o.key === sceneryKey)?.label ?? HALLS.wood; // testowe `none` spoza listy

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
      // SELECT: cyfra w liście nieba ma wybierać ustawienie, nie ujęcie.
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      const n = Number(e.shiftKey ? e.code.replace('Digit', '') : e.key); // z Shiftem `key` to „!”, nie „1”
      if (!Number.isInteger(n) || n < 1 || n > SHORTCUTS.length - (viewOnly ? LAB_KEYS.length : 0)) return;
      e.preventDefault();
      if (e.shiftKey) {
        const layer = LAYERS[n - 1]?.key;
        if (layer && !(noChamber && CHAMBER_LAYERS.has(layer))) toggle[layer]();
        return;
      }
      onViewChange(SHORTCUTS[n - 1]);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Escape zwija warstwy. Zamykania kliknięciem obok NIE ma: lista rozwija się
  // w linii listwy, a nie nad sceną, więc niczego nie zasłania i nie ma powodu,
  // żeby znikała pod ręką przy pracy uchwytami w komorze.
  useEffect(() => {
    if (!open && !rulesOpen && !sceneryOpen) return undefined;
    const onEsc = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      setRulesOpen(false);
      setSceneryOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, rulesOpen, sceneryOpen]);

  const judge = JUDGE_VIEWS[view];
  const label = (judge ?? VIEWS[view] ?? LAB_VIEWS[view])?.label ?? '—';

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
    ? 'kamera sędziego, wysokość Ringu. Musi stać, więc śledzenie wyłączone.'
    : follow
      ? 'kamera jedzie za flyerem.'
      : noChamber
        ? 'w scenerii Niebo nie ma komory, więc Szyba, Linie i ujęcia sędziowskie są wyłączone.'
        : '';

  /*
   * Cyfra nie stoi już przy etykiecie (właściciel: „numerków chyba nie
   * potrzebuję"). Skrót działa dalej, a mówi o sobie w `title` i przez
   * `aria-keyshortcuts` — tu tooltip jest w porządku, bo niesie przyspieszenie,
   * a nie jedyną drogę do funkcji ani regułę, której nie da się odgadnąć.
   */
  const viewButton = (key, cfg, shortcut, disabled = false) => (
    <button
      key={key}
      type="button"
      role="radio"
      aria-checked={key === view}
      aria-keyshortcuts={String(shortcut)}
      title={`Skrót: ${shortcut}`}
      className="camrail__key"
      disabled={disabled}
      onClick={() => onViewChange(key)}
    >
      {cfg.label}
    </button>
  );

  const groups = (
    <>
      <span className="camstrip__osd">Kamera</span>

      <div className="camrail" role="radiogroup" aria-label="Ujęcia kamery">
        {VIEW_KEYS.map((key, i) => viewButton(key, VIEWS[key], i + 1))}
        {!viewOnly && LAB_KEYS.map((key) => viewButton(key, LAB_VIEWS[key], SHORTCUTS.indexOf(key) + 1, noChamber || sceneryKey === 'section'))}
      </div>

      {/* Ujęcia sędziowskie stoją ZAWSZE. Wcześniej pojawiały się dopiero po
          włączeniu „Linii", czyli najbardziej domenowa funkcja aplikacji była
          odkrywalna przypadkiem — a zgaszenie linii wyrzucało z nich kamerę
          bez słowa. Teraz zależność idzie w drugą stronę: wybór ujęcia sam
          zapala linie (`changeView` w App.jsx). */}
      {!viewOnly && <span className="camstrip__osd">Sędzia</span>}
      <div className="camrail camrail--judge" role="radiogroup" aria-label="Ujęcia sędziowskie">
        {JUDGE_KEYS.map((key, i) => viewButton(key, JUDGE_VIEWS[key], VIEW_KEYS.length + i + 1, noChamber))}
      </div>

      {/* Sceneria (właściciel 2026-10-08: przyciski listwy mają być listą; 2026-10-09: systemowa
          lista rozwijana jest brzydka): jeden przycisk z bieżącą scenerią, rozwijany W LINII listwy
          jak Warstwy, tylko w prawo — w wolne miejsce przed opisem. Tunel · Przekrój · Niebo
          (blokadę Nieba właściciel cofnął 2026-10-11). Niebo ma jedno wypalone słońce i prawdziwe tempo
          spadania (spec 2026-10-10, decyzja 3); jedyne ustawienie to „Chmury”. Lista zostaje też
          na telefonie — inaczej widz nie przełączyłby się między Tunelem a Niebem. */}
      {!viewOnly && <span className="camstrip__osd">Sceneria</span>}
      <div className="camlayers">
        {viewOnly && (
          <button
            type="button"
            className="camlayers__btn"
            aria-expanded={sceneryOpen}
            aria-controls="camscenery-list"
            onClick={() => setSceneryOpen((v) => !v)}
          >
            Sceneria <span className="camlayers__count">{sceneryLabel}</span>
          </button>
        )}
        {(sceneryOpen || !viewOnly) && (
          <div className="camlayers__list" id="camscenery-list" role="group" aria-label="Sceneria">
            {sceneryOptions.map((o) => (
              <button
                key={o.key}
                type="button"
                className="camlayers__chip"
                aria-pressed={o.key === sceneryKey}
                onClick={() => {
                  onSceneryChange(o.patch);
                  setSceneryOpen(false);
                }}
              >
                {o.label}
              </button>
            ))}
            {noChamber && (
              /* Zachmurzenie Nieba (właściciel 2026-10-11): wyłączone = słoneczny dzień z pojedynczymi chmurami.
                 Przełącznik jak chipy Warstw — lista zostaje otwarta; zapamiętany w `tunnel.scenery` obok hali i światła. */
              <button
                type="button"
                className="camlayers__chip"
                aria-pressed={scenery.clouds}
                title="Wyłączone: słoneczny dzień z pojedynczymi chmurami"
                onClick={() => onSceneryChange({ clouds: !scenery.clouds })}
              >
                Chmury
              </button>
            )}
            {/* Moc światła w Tunelu (właściciel 2026-10-09: czarny flyer za ciemny): mnożnik świateł komory,
                zapamiętany w `tunnel.scenery` jak hala. W liście, nie w linii listwy — przy 1280 px z otwartym
                panelem suwak łamał listwę na dwa rzędy i zabierał scenie wysokość. */}
            {!noChamber && (
              <label className="camlight camhall">
                Światło
                <input
                  type="range"
                  min={Math.round(LIGHT_MIN * 100)}
                  max={Math.round(LIGHT_MAX * 100)}
                  step={5}
                  value={Math.round(scenery.light * 100)}
                  onChange={(e) => onSceneryChange({ light: Number(e.target.value) / 100 })}
                />
                <output>{Math.round(scenery.light * 100)}%</output>
              </label>
            )}
          </div>
        )}
      </div>
      <div className="camstrip__info">
        <p className="camstrip__status" aria-live="polite">
          {status && (
            <>
              <b>{label}</b> — {status}
            </>
          )}
        </p>
        {/* Reguły tylko przy ujęciach sędziowskich: to jedyne miejsce, gdzie
            litera przepisu rozstrzyga spór, a poza nimi byłby to szum. */}
        {judge && (
          <button
            type="button"
            className="camrules__btn"
            aria-expanded={rulesOpen}
            aria-controls="camrules"
            onClick={() => setRulesOpen((v) => !v)}
          >
            Reguły
          </button>
        )}
      </div>

      {/* Rozwinięcie idzie W LINII listwy, w lewo od przycisku (właściciel),
          a nie kotarą w dół nad scenę. Warstwy są na prawym końcu, więc lista
          rośnie w stronę wolnego miejsca i nie zasłania komory. */}
      {!viewOnly && <span className="camstrip__osd">Warstwy</span>}
      <div className="camlayers" ref={layersRef}>
        {(open || !viewOnly) && (
          <div className="camlayers__list" id="camlayers-list" role="group" aria-label="Warstwy sceny">
            {/* Indeks z pełnej listy, nie z przefiltrowanej: od niego liczy się skrót Shift+n. */}
            {LAYERS.map((l, i) => (viewOnly && l.key === 'handles' ? null : (
              <button
                key={l.key}
                type="button"
                className="camlayers__chip"
                aria-pressed={state[l.key]}
                aria-keyshortcuts={`Shift+${i + 1}`}
                disabled={noChamber && CHAMBER_LAYERS.has(l.key)}
                title={
                  noChamber && CHAMBER_LAYERS.has(l.key)
                    ? 'W scenerii Niebo nie ma komory'
                    : `${l.hint} · skrót: Shift+${i + 1}`
                }
                onClick={toggle[l.key]}
              >
                <i className="camlayers__dot" style={{ background: l.dot }} />
                {l.label}
              </button>
            )))}
          </div>
        )}
        {viewOnly && (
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
        )}
      </div>

      {viewer && (
        <div className="camviewer">
          {/* Na niebie zawsze Skydiver — nie ma czego wybierać. */}
          {!noChamber && (
            <select
              className="camlayers__btn"
              aria-label="Awatar"
              value={viewerAvatar(viewer.avatar, scenery)}
              onChange={(e) => viewer.onAvatarChange(e.target.value)}
            >
              {VIEWER_TUNNEL_AVATARS.map((key) => (
                <option key={key} value={key}>
                  {AVATARS[key].label}
                </option>
              ))}
            </select>
          )}
          <a className="camlayers__btn camviewer__login" href={viewer.loginUrl}>
            Zaloguj się
          </a>
          <a className="camlayers__btn camviewer__book" href={viewer.bookingUrl}>
            Umów zajęcia
          </a>
        </div>
      )}

      {judge && rulesOpen && (
        <div className="camrules" id="camrules">
          {RULES[view].map((r) => (
            <p key={r.id} className="camrules__item">
              <span className="camrules__id">{r.id}</span>
              <q className="camrules__quote">{r.quote}</q>
              <span className="camrules__gloss">{r.gloss}</span>
            </p>
          ))}
          <p className="camrules__src">
            FAI ISC Competition Rules — Indoor Skydiving Dynamic 2-Way and 4-Way, wydanie 2026
          </p>
        </div>
      )}
    </>
  );

  if (viewOnly) return <div className="camstrip">{groups}</div>;

  /*
   * Menu „Widok” to natywny `popover`: zamyka się Escape, przyciskiem i kliknięciem obok (także w scenę),
   * a wybór go nie zamyka — kamery i warstwy porównuje się po kolei.
   */
  return (
    <div className="camstrip">
      {/* Otwarty rekord, jego stan i „Zapisz” wstawia tu `EditColumn`. */}
      <div className="recordbar" ref={recordSlotRef} />
      <button type="button" className="camlayers__btn" popovertarget="viewmenu">
        Widok <span className="camlayers__count">{label}</span>
      </button>
      <div className="viewmenu" id="viewmenu" popover="auto" role="dialog" aria-label="Widok">
        {groups}
      </div>
      {/* Eksport wideo (spec 2026-10-02, D11): obok „Widoku”, bo film to kadr tej kamery — na scenie zawsze,
          także przy zwiniętym pasku edycji. */}
      <button
        type="button"
        className="camlayers__btn camexport"
        onClick={onExport}
        disabled={!canExport}
        title={canExport ? 'Render przebiegu do pliku MP4' : 'Potrzebny ruch: drugi waypoint albo krok Sekwencji'}
      >
        Eksport wideo
      </button>
      {/* Okładka rekordu na karty „Zobacz w 3D” (made4.pl): przycisk włącza tryb z ramką 4:5 na scenie,
          zapis i „Anuluj” są na scenie (`Stage`); tu zostaje wynik ostatniego zapisu. */}
      <button
        type="button"
        className="camlayers__btn camexport camcover"
        aria-pressed={coverMode}
        onClick={() => onCoverMode(!coverMode)}
        disabled={!onCover || coverSaving}
        title={onCover ? 'Kadr z tej kamery jako okładka rekordu na stronie' : 'Wczytaj swój zapisany rekord'}
      >
        Okładka
      </button>
      {onPhoto && (
        <button
          type="button"
          className="camlayers__btn camexport camcover"
          aria-pressed={Boolean(photo)}
          onClick={() => onPhoto(photo ? null : 'pion')}
          disabled={photo?.saving}
          title="Zdjęcie z tej kamery do galerii w panelu, w rozdzielczości do druku"
        >
          Zdjęcie na voucher
        </button>
      )}
      {!coverMode && (
        <span className="camcover__state" role="status">
          {coverNote}
        </span>
      )}
    </div>
  );
}
