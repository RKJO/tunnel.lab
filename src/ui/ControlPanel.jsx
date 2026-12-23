// src/ui/ControlPanel.jsx
import { useMemo, useRef, useState } from 'react';
import { CHAMBER } from '../scene/dimensions.js';
import { LEVELS, buildGraph, related, aliveFilter, visibleRows } from '../data/relations.js';
import { groupByKind } from '../data/poseKinds.js';
import { RelCounts, LibraryHead, FilterChip } from './Relations.jsx';
import { PoseLibrary } from './PoseLibrary.jsx';
import { SavedFormations } from './SavedFormations.jsx';
import { SavedSequences } from './SavedSequences.jsx';
import { PoolGenerator } from './PoolGenerator.jsx';
import { NewMenu } from './NewMenu.jsx';
import { PANEL_TABS, tabOf } from './usePanelState.js';
import { csrf } from '../data/repo.js';
import { confirmDelete } from './confirmDelete.js';
import { conflictMessage } from './conflicts.js';
import { useUndoDelete } from './useUndoDelete.js';

/** Kropka „niezapisane zmiany" przy zakładce (Z6) — `role="img"`, żeby czytnik przeczytał etykietę. */
const Dot = () => <span className="panel__dot" role="img" aria-label="niezapisane zmiany" />;

// Laboratorium: zakładka na każdy poziom. Publiczny player zostaje przy wspólnej „Pozycje i Tory” (`PANEL_TABS`).
const LAB_TABS = [['poses', 'Pozycje'], ['tracks', 'Tory'], ...PANEL_TABS.slice(1)];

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
 * (docs/superpowers/specs/2026-09-24-pasek-boczny-design.md): Pozycje → Tory →
 * Figury → Sekwencje. Samo przeglądanie: szukajka, filtry, listy, „+ Nowy Tor z…", generator rund,
 * a w nagłówku „Nowy" — początek Pozycji, Toru, Figury albo Sekwencji.
 * Edycja i zapis mieszkają w kolumnie po prawej (`EditColumn`): karty Pozycji, Toru i Figury na górze
 * kroków, Sekwencja w widoku Sekwencji.
 *
 * Zakładki są cztery, po jednej na poziom (`tab`). W publicznym playerze (`viewer`) trzy: Pozycje i Tory
 * dzielą jedną — lista Pozycji z Torami pod nimi (`PoseLibrary`, `tabOf`).
 * Wszystko jest zamontowane naraz (`hidden`, Z2), a zwinięcie to klasa CSS (L2): wpisana nazwa
 * w szukajce przeżywa i przełączenie zakładki, i zwinięcie.
 * Na telefonie (≤720 px) panel to szuflada spod hamburgera, jak wcześniej — tam
 * `open` przełącza klasę, a zwijania do paska nie ma (CSS).
 *
 * `viewOnly` („tylko podgląd", patrz `Stage`): telefon nie ma kolumny edycji, więc zapisu też nie —
 * karta „Nowa sekwencja" chowa się w CSS (`.panel--view`).
 */
export function ControlPanel({
  open,
  viewOnly = false,
  // Publiczny player (plan strony, D12): jak `viewOnly`, a do tego bez akcji na rekordach.
  viewer = false,
  // Superuser (rola „admin” z `/api/me/`): kosz także przy cudzych Torach, Figurach i Sekwencjach.
  admin = false,
  // Temat z linku w publicznym playerze: sama zakładka „Pozycje i Tory”, bez Figur i Sekwencji.
  onlyTracks = false,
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
    disciplines = [],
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
  const lists = { poses, tracks, figures: formations, sequences };
  const graph = useMemo(() => buildGraph({ tracks, formations, sequences }), [tracks, formations, sequences]);
  // Filtr powiązań (R3, R5): stan sesji — nie historia, nie localStorage; na usunięty rekord sam znika.
  const filter = aliveFilter(rawFilter, lists);
  const relFor = (level) => {
    // Panel v3: filtr z Pozycji („Tory tej Pozycji ›”) zawęża wspólną listę do niej samej — `related`
    // dla tego samego poziomu daje `null` (wszystkie), a jej Tory i tak stoją pod nią.
    const own = viewer && filter?.level === 'poses' && level === 'poses';
    const visible = !filter ? null : own ? new Set([filter.id]) : related(graph, filter, level);
    return {
      visible,
      source: filter?.level === level ? filter.id : null,
      counts: (id) => <RelCounts graph={graph} level={level} id={id} onGo={go} />,
      // `narrowed`: „5/25 · Belly” — ile zostało po chipie i szukajce (krytyka 2026-09-28).
      head: (total, shown, narrowed = null) => (
        <LibraryHead
          total={total}
          shown={shown}
          source={visible ? filter.level : null}
          narrowed={narrowed}
          onClear={() => setFilter(null)}
        />
      ),
    };
  };
  // Poziomy danych na zakładce: wspólna niesie Pozycje i Tory (J1, J8).
  const levelsOf = (id) => (viewer && id === 'tracks' ? ['poses', 'tracks'] : [id]);
  const tabs = !viewer ? LAB_TABS : onlyTracks ? PANEL_TABS.slice(0, 1) : PANEL_TABS;
  const top = !viewer ? tab : onlyTracks ? 'tracks' : tabOf(tab);
  const rel = Object.fromEntries(LEVELS.map((id) => [id, relFor(id)]));
  const counts = Object.fromEntries(LEVELS.map((id) => [id, visibleRows(lists[id], rel[id].visible).length]));
  const filterSource = filter && lists[filter.level].find((r) => r.id === filter.id);
  // Chip kategorii (F1, F6): stan panelu, jak filtr powiązań. Kategoria, której już nikt nie ma, gaśnie sama.
  const [rawKind, setKind] = useState(null);
  const kindGroups = groupByKind(poses, kinds);
  const kind = kindGroups.some((g) => g.slug === rawKind) ? rawKind : null;
  const panelFor = (id) => ({
    role: 'tabpanel',
    id: `panel-${id}`,
    'aria-labelledby': `panel-tab-${id}`,
    className: 'panel__tabpanel',
    hidden: top !== id,
  });

  // Fokus po zwinięciu/rozwinięciu (M8, final review): klik chowa WŁASNY przycisk
  // razem z całą szyną/nagłówkiem (CSS), a fokus na znikającym elemencie uciekał do
  // <body> — użytkownik klawiatury tracił orientację. rAF, nie efekt: w tym samym
  // takcie co `onCollapsedChange` DOM jeszcze pokazuje starą klasę `panel--collapsed`
  // (React commituje po zakończeniu handlera), więc `.focus()` wprost by nic nie trafił.
  const expandBtnRef = useRef(null);
  const collapseBtnRef = useRef(null);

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
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`panel__railtab ${top === id ? 'panel__railtab--on' : ''}`}
            onClick={() => {
              onTabChange(id);
              onCollapsedChange(false);
            }}
          >
            {label}
            {levelsOf(id).some((l) => dirty[l]) && <Dot />}
          </button>
        ))}
      </nav>

      <div className="panel__full">
        <header className="panel__head">
          <div>
            <p className="panel__eyebrow">tunnel.lab</p>
            <h1 className="panel__title">
              Chamber <span className="panel__dims">&#8960; {(CHAMBER.radius * 2).toFixed(2).replace('.', ',')} m</span>
            </h1>
          </div>
          {!viewOnly && <NewMenu onPick={onNew} />}
          {/* Wylogowanie instruktora: POST, jak chce `LogoutView`; potem strona logowania. */}
          {!viewer && (
            <form className="panel__logout" method="post" action="/logout/">
              <input type="hidden" name="csrfmiddlewaretoken" value={csrf()} />
              <button type="submit" className="btn btn--sm">
                Wyloguj
              </button>
            </form>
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
          {tabs.map(([id, label]) => {
            const levels = levelsOf(id);
            const filtered = levels.some((l) => rel[l].visible);
            const isDirty = levels.some((l) => dirty[l]);
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`panel-tab-${id}`}
                aria-selected={top === id}
                aria-controls={`panel-${id}`}
                className={`panel__tab ${top === id ? 'panel__tab--on' : ''} ${filtered ? 'panel__tab--filtered' : ''}`}
                onClick={() => onTabChange(id)}
              >
                <span>{label}</span>
                <span className="panel__tabcount">
                  {/* J8: „n · m" dla oka, pełne zdanie dla czytnika (nazwa na generycznym span jest zakazana). */}
                  <span aria-hidden={levels.length > 1 || undefined}>{levels.map((l) => counts[l]).join(' · ')}</span>
                  {levels.length > 1 && <span className="sr-only">{`${counts.poses} Pozycji, ${counts.tracks} Torów`}</span>}
                  {isDirty && <Dot />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="panel__body">
          {(viewer ? [null] : ['poses', 'tracks']).map((level) => (
          <section key={level} {...panelFor(level ?? 'tracks')}>
            <PoseLibrary
              level={level}
              onShowTracks={(id) => go('poses', id, 'tracks')}
              poses={poses}
              tracks={tracks}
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
              rel={rel[level ?? 'poses']}
              tracksVisible={rel.tracks.visible}
              poseId={poseId}
              onPick={onPoseChange}
              // Publiczny player (D12): bez usuwania, kopiowania i tworzenia. Zalogowany na telefonie ma je jak dotąd.
              onDelete={viewer ? undefined : remove('poses')}
              // Telefon („tylko podgląd") niczego nie przestawia — bez przycisku „Kolejność".
              onReorder={viewOnly ? undefined : onPoseReorder}
              loadedTrackId={loadedTrackId}
              onLoad={onTrackLoad}
              onTrackDelete={viewer ? undefined : remove('tracks')}
              admin={admin}
              onToFigure={viewer ? undefined : onToFigure}
              newTrackIn={filter?.level === 'poses' ? { id: filter.id, name: NAME.poses(filterSource) } : { id: pose.id, name: pose.name ?? pose.id }}
              onNewTrackIn={viewer ? undefined : onNewTrackIn}
              trackIds={trackIds}
              colors={colors}
            />
          </section>
          ))}

          <section {...panelFor('figures')}>
            <SavedFormations
              formations={formations}
              disciplines={disciplines}
              loadedFormationId={loadedFormationId}
              onLoad={onFormationLoad}
              onDelete={viewer ? undefined : remove('figures')}
              onCopy={viewer ? undefined : onFormationCopy}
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
            {!viewer && <PoolGenerator {...sequenceProps.generator} formations={formations} />}
            <SavedSequences
              {...sequenceProps.saved}
              sequences={sequences}
              onDelete={viewer ? undefined : remove('sequences')}
              onCopy={viewer ? undefined : sequenceProps.saved.onCopy}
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
