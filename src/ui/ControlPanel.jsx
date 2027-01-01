// src/ui/ControlPanel.jsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { CHAMBER } from '../scene/dimensions.js';
import { LEVELS, buildGraph, related, aliveFilter, visibleRows } from '../data/relations.js';
import { NotesPanel } from './NotesPanel.jsx';
import { REVIEW, reviewed } from '../data/review.js';
import { missingRows } from '../data/catalogue.js';
import { read, write } from '../data/store.js';
import { groupByKind } from '../data/poseKinds.js';
import { SECTIONS, sectionIndex } from '../data/sections.js';
import { RelCounts, LibraryHead, FilterChip } from './Relations.jsx';
import { PoseLibrary } from './PoseLibrary.jsx';
import { SavedFormations } from './SavedFormations.jsx';
import { SavedSequences } from './SavedSequences.jsx';
import { PoolGenerator } from './PoolGenerator.jsx';
import { ViewerIcon } from './ViewerIcon.jsx';
import { NewMenu } from './NewMenu.jsx';
import { csrf } from '../data/repo.js';
import { confirmDelete } from './confirmDelete.js';
import { conflictMessage } from './conflicts.js';
import { useUndoDelete } from './useUndoDelete.js';
import { tabOf } from './usePanelState.js';

const TODO_KEY = 'tunnel.todo';
const SECTION_KEY = 'tunnel.section';
const NO_TODO = { poses: [], tracks: [], figures: [], sequences: [] };

/** Kropka „niezapisane zmiany" przy zakładce (Z6) — `role="img"`, żeby czytnik przeczytał etykietę. */
const Dot = () => <span className="panel__dot" role="img" aria-label="niezapisane zmiany" />;

// Trzy zakładki (docs/biblioteka/README.md): Pozycje i Tory to jedno drzewo (`tabOf`).
const TABS = [['tracks', 'Pozycje i Tory'], ['figures', 'Figury'], ['sequences', 'Sekwencje']];

// Nazwa rekordu w filtrze (R3), po poziomie.
const NAME = {
  poses: (r) => r.name,
  tracks: (r) => r.label,
  figures: (r) => (r.code ? `${r.code} · ${r.label}` : r.label),
  sequences: (r) => r.label,
};

// Usuwanie per poziom: słowo do modala i odmowa z grafu (ten sam kształt, co 409 z serwera).
const DELETE = {
  poses: { word: 'pozycję', conflict: 'pose-delete', body: (ids) => ({ clips: ids }) },
  tracks: { word: 'tor', conflict: 'track-delete', body: (ids) => ({ formations: ids }) },
  figures: { word: 'Figurę', conflict: 'figure-delete', body: (ids) => ({ sequences: ids }) },
  sequences: { word: 'Sekwencję' },
};

/** Sąsiedni wiersz listy — dostaje fokus, gdy usuwany wiersz znika (inaczej fokus spada na <body>). */
function neighbour(el) {
  const rows = [...(el?.closest('.panel__stack')?.querySelectorAll('.row__main') ?? [])];
  const i = rows.indexOf(el?.closest('.row')?.querySelector('.row__main'));
  return i < 0 ? null : (rows[i + 1] ?? rows[i - 1] ?? null);
}

/**
 * Panel boczny = biblioteka czterech poziomów w kolejności budowania
 * (docs/biblioteka/README.md): Pozycje i Tory → Figury → Sekwencje. Samo przeglądanie: szukajka, filtry, listy, „+ Nowy Tor z…", generator rund,
 * a w nagłówku „Nowy" — początek Pozycji, Toru, Figury albo Sekwencji.
 * Edycja i zapis mieszkają w kolumnie po prawej (`EditColumn`): karty Pozycji, Toru i Figury na górze
 * kroków, Sekwencja w widoku Sekwencji.
 *
 * Zakładki są trzy; `tab` to nadal poziom (cztery wartości). Publiczny player panelu nie ma (`ViewerShell`).
 * Wszystko jest zamontowane naraz (`hidden`, Z2), a zwinięcie to klasa CSS (L2): wpisana nazwa
 * w szukajce przeżywa i przełączenie zakładki, i zwinięcie.
 * Na telefonie (≤720 px) panel to arkusz nad paskiem ikon (`ViewerShell`): `open` przełącza klasę, a zwija go
 * `onClose` — strzałka, pociągnięcie nagłówka w dół albo wybór lotu. Schowany zostaje w drzewie (`visibility`),
 * więc lista wraca w tym samym miejscu.
 *
 * `viewOnly` („tylko podgląd", patrz `Stage`): telefon nie ma kolumny edycji, więc zapisu też nie —
 * karta „Nowa sekwencja" chowa się w CSS (`.panel--view`).
 */
export function ControlPanel({
  open,
  onClose,
  viewOnly = false,
  // Superuser (rola „admin” z `/api/me/`): kosz także przy cudzych Torach, Figurach i Sekwencjach.
  admin = false,
  // Ekran z kaflami; null, gdy ktoś ma tylko Lab i nie ma dokąd wracać.
  startUrl = null,
  // Uwagi do otwartego rekordu (`NotesPanel`); na telefonie stoją przy ocenie, w `ViewerShell`.
  notes = null,
  tab,
  onTabChange,
  collapsed,
  onCollapsedChange,
  dirty = {},
  onBlocked,
  // „Nowy” w nagłówku (Pozycja, Tor, Figura, Sekwencja) — telefon (`viewOnly`) niczego nie edytuje, więc menu nie ma.
  onNew,
  // Filtr powiązań (R3, R5) i przejście „pokaż w bibliotece" stoją w `App`: woła je też kolumna edycji
  // („Tory tej Pozycji ›" w karcie Pozycji).
  filter: rawFilter,
  onFilterChange: setFilter,
  onGo: go,
  poseProps: { pose, poses: allPoses, kinds, poseId, onPoseChange, onPoseDelete, onPoseReorder },
  trackProps: {
    tracks: allTracks,
    onTrackLoad,
    onTrackDelete,
    loadedTrackId,
    trackIds = [],
    onNewTrackIn,
    onToFigure,
  },
  formationProps: {
    onFormationCopy,
    addToSequence = null,
    formations: allFormations,
    loadedFormationId,
    onFormationLoad,
    onFormationDelete,
    colors = [],
  },
  sequenceProps,
}) {
  // Usunięcie z „Cofnij” (uwaga właściciela 2026-09-28): rekord w trakcie usuwania znika z list
  // panelu od razu, a z serwera dopiero po chwili (`useUndoDelete`).
  const undo = useUndoDelete();
  const hide = (level, list) => (undo.pending?.level === level ? list.filter((r) => r.id !== undo.pending.id) : list);
  const poses = hide('poses', allPoses);
  const tracks = hide('tracks', allTracks);
  const formations = hide('figures', allFormations);
  const sequences = hide('sequences', sequenceProps.saved.sequences);
  const all = { poses, tracks, figures: formations, sequences };
  const graph = useMemo(() => buildGraph({ tracks, formations, sequences }), [tracks, formations, sequences]);
  // Filtr powiązań (R3, R5): stan sesji — nie historia, nie localStorage; na usunięty rekord sam znika.
  const filter = aliveFilter(rawFilter, all);
  // Plan biblioteki dociąga się osobno: publiczny player go nie potrzebuje, a studio działa bez niego.
  const [catalogue, setCatalogue] = useState([]);
  useEffect(() => {
    import('../data/catalogue.json').then((m) => setCatalogue(m.default)).catch((err) => console.error('Plan biblioteki nie wczytał się:', err));
  }, []);
  /*
   * Dział (`sections.js`): jeden wybór nad wszystkimi zakładkami, pamiętany w przeglądarce. Listy dostają sam swój dział, więc
   * drzewo zwija się jak bez filtra. Filtr powiązań ma pierwszeństwo: „Tory tej Pozycji” pokazuje wszystkie, także z innych działów.
   */
  const section = useMemo(() => sectionIndex({ poses, tracks, figures: formations }, catalogue), [poses, tracks, formations, catalogue]);
  const [rawSection, setSection] = useState(() => read(SECTION_KEY, null));
  const chosen = SECTIONS.some(([slug]) => slug === rawSection) ? rawSection : null;
  const inSection = (level, list) => (chosen && !filter ? list.filter((r) => section(level, r) === chosen) : list);
  const lists = Object.fromEntries(LEVELS.map((id) => [id, inSection(id, all[id])]));
  // Filtr przeglądu: jak kategoria, stan panelu. Zawęża wszystkie zakładki, na wierzch filtra powiązań.
  const [review, setReview] = useState(null);
  const relFor = (level) => {
    const linked = filter ? related(graph, filter, level) : null;
    const inReview = review && new Set(reviewed(lists[level], review).map((r) => r.id));
    const visible = linked && inReview ? new Set([...linked].filter((id) => inReview.has(id))) : (linked ?? inReview);
    return {
      visible,
      source: filter?.level === level ? filter.id : null,
      counts: (id) => <RelCounts graph={graph} level={level} id={id} onGo={go} />,
      // `narrowed`: „5/25 · Belly” — ile zostało po chipie i szukajce (krytyka 2026-09-28).
      head: (total, shown, narrowed = null) => (
        <LibraryHead
          total={total}
          shown={shown}
          source={linked ? filter.level : null}
          narrowed={narrowed ?? (inReview && !linked ? `${shown}/${total}` : null)}
          onClear={() => setFilter(null)}
        />
      ),
    };
  };
  const rel = Object.fromEntries(LEVELS.map((id) => [id, relFor(id)]));
  const counts = Object.fromEntries(LEVELS.map((id) => [id, visibleRows(lists[id], rel[id].visible).length]));
  const shownTab = tabOf(tab);
  const tabCount = { ...counts, tracks: `${counts.poses} / ${counts.tracks}` };
  const tabDirty = { ...dirty, tracks: dirty.poses || dirty.tracks };
  const reviewCount = (state) => (shownTab === 'tracks' ? ['poses', 'tracks'] : [shownTab]).reduce((n, id) => n + reviewed(lists[id], state).length, 0);
  const tabFiltered = (id) => rel[id].visible || (id === 'tracks' && rel.poses.visible);
  const [showTodo, setShowTodo] = useState(() => read(TODO_KEY, true) !== false);
  const gaps = useMemo(
    () => missingRows(catalogue, { poses: allPoses, tracks: allTracks, figures: allFormations, sequences: sequenceProps.saved.sequences }),
    [catalogue, allPoses, allTracks, allFormations, sequenceProps.saved.sequences]
  );
  const missing = Object.fromEntries(LEVELS.map((id) => [id, inSection(id, gaps[id])]));
  // Filtr powiązań i przegląd pytają o rekordy, a wiersz planu z niczym nie jest powiązany i nie ma oceny.
  const todo = showTodo && !filter && !review ? missing : NO_TODO;
  const todoCount = { tracks: missing.poses.length + missing.tracks.length, figures: missing.figures.length, sequences: missing.sequences.length };
  const filterSource = filter && lists[filter.level].find((r) => r.id === filter.id);
  // Chip kategorii (F1, F6): stan panelu, jak filtr powiązań. Kategoria, której już nikt nie ma, gaśnie sama.
  const [rawKind, setKind] = useState(null);
  const kindGroups = groupByKind(lists.poses, kinds);
  const kind = kindGroups.some((g) => g.slug === rawKind) ? rawKind : null;
  const panelFor = (id) => ({
    role: 'tabpanel',
    id: `panel-${id}`,
    'aria-labelledby': `panel-tab-${id}`,
    className: 'panel__tabpanel',
    hidden: shownTab !== id,
  });

  // Fokus po zwinięciu/rozwinięciu (M8, final review): klik chowa WŁASNY przycisk
  // razem z całą szyną/nagłówkiem (CSS), a fokus na znikającym elemencie uciekał do
  // <body> — użytkownik klawiatury tracił orientację. rAF, nie efekt: w tym samym
  // takcie co `onCollapsedChange` DOM jeszcze pokazuje starą klasę `panel--collapsed`
  // (React commituje po zakończeniu handlera), więc `.focus()` wprost by nic nie trafił.
  const expandBtnRef = useRef(null);
  const collapseBtnRef = useRef(null);
  // Telefon: gdzie zaczęło się pociągnięcie nagłówka arkusza.
  const dragFrom = useRef(null);

  /*
   * × w każdej bibliotece: najpierw graf — rekord, którego ktoś używa, dostaje odmowę od razu, bez
   * modala i bez 409 dopiero po czasie „Cofnij”; potem modal (`confirmDelete`); potem schowanie
   * z „Cofnij”. ponytail: graf nie zna lokalnych wersji kroków Sekwencji — Pozycję użytą tylko
   * tam zatrzyma dopiero 409 serwera (wiersz wraca z bannerem), dołożyć, gdy zacznie przeszkadzać.
   */
  const run = { poses: onPoseDelete, tracks: onTrackDelete, figures: onFormationDelete, sequences: sequenceProps.saved.onDelete };
  const remove = (level) => async (id) => {
    const d = DELETE[level];
    const users = [...(graph.up[level]?.get(id) ?? [])];
    if (d.conflict && users.length) {
      onBlocked(conflictMessage(d.conflict, d.body(users), { tracks, formations, sequences }));
      return;
    }
    const what = `${d.word} „${NAME[level](lists[level].find((r) => r.id === id))}”`;
    if (!(await confirmDelete(what))) return;
    // Modal oddał fokus na ×, który zaraz zniknie razem z wierszem.
    const next = neighbour(document.activeElement);
    undo.schedule({ level, id, what }, () => run[level](id));
    requestAnimationFrame(() => next?.focus());
  };

  return (
    <aside
      id="panel"
      className={`panel ${open ? 'panel--open' : ''} ${collapsed ? 'panel--collapsed' : ''} ${viewOnly ? 'panel--view' : ''}`}
    >
      <nav className="panel__rail" aria-label="Panel zwinięty">
        <button
          ref={expandBtnRef}
          type="button"
          className="btn btn--icon"
          onClick={() => {
            onCollapsedChange(false);
            requestAnimationFrame(() => collapseBtnRef.current?.focus());
          }}
          aria-label="Rozwiń panel"
          title="Rozwiń panel"
        >
          &raquo;
        </button>
        {startUrl && (
          <a className="panel__railtab" href={startUrl}>
            Start
          </a>
        )}
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`panel__railtab ${shownTab === id ? 'panel__railtab--on' : ''}`}
            onClick={() => {
              onTabChange(id);
              onCollapsedChange(false);
            }}
          >
            {label}
            {tabDirty[id] && <Dot />}
          </button>
        ))}
      </nav>

      <div className="panel__full">
        <header
          className="panel__head"
          onPointerDown={(e) => {
            if (!viewOnly || e.target.closest('button')) return;
            dragFrom.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId); // palec kończy ruch już poza nagłówkiem
          }}
          onPointerUp={(e) => {
            if (dragFrom.current !== null && e.clientY - dragFrom.current > 40) onClose();
            dragFrom.current = null;
          }}
          onPointerCancel={() => (dragFrom.current = null)}
        >
          <div>
            <p className="panel__eyebrow">tunnel.lab</p>
            <h1 className="panel__title">
              {viewOnly ? 'Biblioteka' : <>Chamber <span className="panel__dims">&#8960; {(CHAMBER.radius * 2).toFixed(2).replace('.', ',')} m</span></>}
            </h1>
          </div>
          {!viewOnly && <NewMenu onPick={onNew} />}
          {startUrl && !viewOnly && (
            <a className="btn btn--sm panel__start" href={startUrl}>
              Start
            </a>
          )}
          {/* Wylogowanie instruktora: POST, jak chce `LogoutView`; potem strona logowania. */}
          <form className="panel__logout" method="post" action="/logout/">
            <input type="hidden" name="csrfmiddlewaretoken" value={csrf()} />
            <button type="submit" className="btn btn--sm">
              Wyloguj
            </button>
          </form>
          {viewOnly && (
            <button type="button" className="btn btn--icon panel__close" onClick={onClose} aria-label="Zwiń Bibliotekę">
              <ViewerIcon name="down" />
            </button>
          )}
          <button
            ref={collapseBtnRef}
            type="button"
            className="btn btn--icon panel__collapse"
            onClick={() => {
              onCollapsedChange(true);
              requestAnimationFrame(() => expandBtnRef.current?.focus());
            }}
            aria-label="Zwiń panel"
            title="Zwiń panel"
          >
            &laquo;
          </button>
        </header>

        {filter && (
          <FilterChip level={filter.level} name={NAME[filter.level](filterSource)} onClear={() => setFilter(null)} />
        )}

        <div className="panel__tabs" role="tablist" aria-label="Poziom">
          {TABS.map(([id, label]) => {
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`panel-tab-${id}`}
                aria-selected={shownTab === id}
                aria-controls={`panel-${id}`}
                className={`panel__tab ${shownTab === id ? 'panel__tab--on' : ''} ${tabFiltered(id) ? 'panel__tab--filtered' : ''}`}
                onClick={() => onTabChange(id)}
              >
                <span>{label}</span>
                <span className="panel__tabcount">
                  <span>{tabCount[id]}</span>
                  {tabDirty[id] && <Dot />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="chips panel__review" role="group" aria-label="Dział">
          {[[null, 'Wszystko'], ...SECTIONS].map(([slug, label]) => (
            <button
              key={label}
              type="button"
              className={`chip ${chosen === slug ? 'chip--on' : ''}`}
              aria-pressed={chosen === slug}
              onClick={() => {
                write(SECTION_KEY, slug);
                setSection(slug);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="chips panel__review" role="group" aria-label="Przegląd">
          {REVIEW.map(([state, label]) => (
            <button
              key={state}
              type="button"
              className={`chip ${review === state ? 'chip--on' : ''}`}
              aria-pressed={review === state}
              onClick={() => setReview(review === state ? null : state)}
            >
              {label} {reviewCount(state)}
            </button>
          ))}
        </div>

        {notes && (
          <details className="panel__notes" open>
            <summary>Uwagi do otwartego ({notes.notes.filter((n) => !n.done).length})</summary>
            <NotesPanel {...notes} />
          </details>
        )}

        <div className="panel__body">
          {todoCount[shownTab] > 0 && !review && (
            <button
              type="button"
              className={`chip todo__toggle ${showTodo ? 'chip--on' : ''}`}
              aria-pressed={showTodo}
              onClick={() => {
                write(TODO_KEY, !showTodo);
                setShowTodo(!showTodo);
              }}
            >
              Do zrobienia · {todoCount[shownTab]}
            </button>
          )}
          <section {...panelFor('tracks')}>
            <PoseLibrary
              todo={todo}
              onShowTracks={(id) => go('poses', id, 'tracks')}
              poses={lists.poses}
              allPoses={poses}
              tracks={lists.tracks}
              graph={graph}
              kinds={kinds}
              kind={kind}
              onClearKind={() => setKind(null)}
              chips={
                /* D5: chipy raz, nad jedną listą — Pozycje po kategorii, Tory idą za swoją Pozycją.
                   Stoją w zwijanej treści biblioteki (`PoseLibrary`) — filtrują tylko jej wiersze. */
                <div className="chips" role="group" aria-label="Kategoria">
                  {kindGroups.map((g) => (
                    <button
                      key={g.slug}
                      type="button"
                      className={`chip ${kind === g.slug ? 'chip--on' : ''}`}
                      aria-pressed={kind === g.slug}
                      onClick={() => setKind(kind === g.slug ? null : g.slug)}
                    >
                      {g.name}
                    </button>
                  ))}
                </div>
              }
              rel={rel.poses}
              trackRel={rel.tracks}
              poseId={poseId}
              onPick={onPoseChange}
              onDelete={remove('poses')}
              // Telefon („tylko podgląd") niczego nie przestawia, a w jednym dziale widać tylko część kategorii — bez „Kolejność".
              onReorder={viewOnly || chosen ? undefined : onPoseReorder}
              loadedTrackId={loadedTrackId}
              onLoad={onTrackLoad}
              onTrackDelete={remove('tracks')}
              admin={admin}
              onToFigure={onToFigure}
              newTrackIn={filter?.level === 'poses' ? { id: filter.id, name: NAME.poses(filterSource) } : { id: pose.id, name: pose.name ?? pose.id }}
              onNewTrackIn={onNewTrackIn}
              trackIds={trackIds}
              colors={colors}
            />
          </section>

          <section {...panelFor('figures')}>
            <SavedFormations
              todo={todo.figures}
              formations={lists.figures}
              section={section}
              loadedFormationId={loadedFormationId}
              onLoad={onFormationLoad}
              onDelete={remove('figures')}
              onCopy={onFormationCopy}
              addToSequence={addToSequence}
              admin={admin}
              rel={rel.figures}
            />
          </section>

          <section {...panelFor('sequences')}>
            {/* Otwartą Sekwencję edytuje kolumna edycji; bez niej biblioteka podpowiada, od czego zacząć. */}
            {!sequenceProps.editor.sequence && (
              <div className="panel__section card">
                <p className="panel__note">
                  Żadna Sekwencja nie jest otwarta. Wczytaj zapisaną z listy „Sekwencje”, zacznij nową albo ułóż Speed
                  Routine w „Generatorze rund” niżej.
                </p>
                <div className="panel__row">
                  <button type="button" className="btn btn--sm" onClick={sequenceProps.editor.onNew}>
                    Nowa sekwencja
                  </button>
                </div>
              </div>
            )}
            <PoolGenerator {...sequenceProps.generator} formations={formations} />
            <SavedSequences
              todo={todo.sequences}
              {...sequenceProps.saved}
              sequences={lists.sequences}
              section={section}
              onDelete={remove('sequences')}
              admin={admin}
              rel={rel.sequences}
            />
          </section>

          <p className="panel__hint">
            Czerwone punkty (warstwa Punkty) ustawiają pozę, ale tylko dla partii rozwiniętej w kroku Pozycja
            ciała &mdash; Tors, Głowa i ramiona albo Biodra i nogi. Kropkę waypointu w widoku Góra przesuwasz po
            komorze, w widokach Przód i Bok zmieniasz jego wysokość, w pozostałych klik tylko go zaznacza. Poza
            uchwytami: przeciąganie obraca scenę, scroll przybliża.
          </p>
        </div>

        {/* Region zawsze w drzewie — czytnik ogłasza dopiero zmianę treści w istniejącym `status`. */}
        <div className="undo" role="status">
          {undo.pending && (
            <>
              <span className="undo__text" title={`Usunięto ${undo.pending.what}`}>
                Usunięto {undo.pending.what}
              </span>
              <button type="button" className="btn btn--sm undo__btn" onClick={undo.undo}>
                Cofnij
              </button>
              <button type="button" className="btn btn--icon undo__now" onClick={undo.flush} aria-label="Usuń teraz" title="Usuń teraz, bez czekania">
                &times;
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
