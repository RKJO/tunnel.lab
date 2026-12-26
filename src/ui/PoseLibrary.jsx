import { Fragment, useState } from 'react';
import { usedBy, visibleRows } from '../data/relations.js';
import { OTHER, groupByKind, kindOf, posesWithTracks } from '../data/poseKinds.js';
import { NoMatch, PublicMark, TORY, TrashIcon, plural } from './Relations.jsx';
import { Silhouette } from './Silhouette.jsx';

/** Kłódka zamiast × przy Pozycji zablokowanej w adminie — obrys `currentColor`, jak `CopyIcon`. */
const LockIcon = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
    <rect x="2.5" y="5.5" width="7" height="5" rx="1" fill="none" stroke="currentColor" />
    <path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" fill="none" stroke="currentColor" />
  </svg>
);

const NAMES = {
  both: { what: 'Pozycji i Torów', search: 'Szukaj Pozycji lub Toru', note: 'Klik w Pozycję ustawia ją na zaznaczonym waypoincie, w Tor — wczytuje go. Kłódka: Pozycja zablokowana przez admina.' },
  poses: { what: 'Pozycji', search: 'Szukaj Pozycji', note: 'Klik w Pozycję ustawia ją na zaznaczonym waypoincie. Liczba w rogu: Tory tej Pozycji. Kłódka: Pozycja zablokowana przez admina.' },
  tracks: { what: 'Torów', search: 'Szukaj Toru', note: 'Klik w Tor wczytuje go.' },
};
// Półka szkiców wśród kategorii; `~` jak w `OTHER`: admin nie nazwie tak kategorii.
const DRAFTS = '~szkice';
// Tyle sylwetek mieści się przy nazwie Toru; reszta to „+n”.
const STRIP = 3;

/** Ręczna okładka, a gdy jej nie ma albo się nie wczyta — sylwetka z kątów. */
const Thumb = ({ pose }) => {
  const [broken, setBroken] = useState(null);
  if (!pose.cover || pose.cover === broken) return <Silhouette pose={pose} />;
  return <img className="silhouette silhouette--cover" src={pose.cover} alt="" loading="lazy" onError={() => setBroken(pose.cover)} />;
};

/**
 * Biblioteka wspólnej zakładki (panel v3, uwagi 3–4): Pozycje są statyczne, Tory nadają im
 * dynamikę — jedna lista Pozycji (szukajka, chipy, grupy kategorii jak v2), a pod Pozycją jej Tory,
 * wcięte (`posesWithTracks`). Pozycja w edytorze (`poseId`) ma Tory zawsze rozwinięte; każda inna
 * z Torami ma licznik, który je rozwija i zwija. Filtr powiązań i trafienie szukajki w nazwę Toru
 * rozwijają Tory same. Klik w Pozycję ustawia ją na zaznaczonym waypoincie, klik w Tor wczytuje go
 * do aktywnego flyera (historia edycji: Ctrl+Z wraca do toru sprzed kliknięcia).
 *
 * To układ publicznego playera (`level` puste). Laboratorium ma dwa osobne poziomy: `poses` to kafle
 * z sylwetkami, a licznik na kaflu prowadzi do Torów tej Pozycji (`onShowTracks`); `tracks` to Tory
 * z sylwetkami swoich Pozycji, w grupach po kategorii pierwszej z nich.
 */
export function PoseLibrary({
  level = null,
  onShowTracks,
  poses,
  tracks,
  graph,
  kinds,
  kind = null,
  onClearKind,
  rel,
  tracksVisible = null,
  poseId,
  onPick,
  onDelete,
  // Ręczna kolejność Pozycji w kategorii (`slugs` w nowej kolejności); brak = bez przycisku (telefon).
  onReorder,
  loadedTrackId,
  onLoad,
  onTrackDelete,
  admin = false,
  onToFigure,
  newTrackIn,
  onNewTrackIn,
  trackIds = [],
  colors = [],
  chips = null,
}) {
  const [query, setQuery] = useState('');
  // Kategoria, której Pozycje właśnie układasz (tryb „Kolejność"): ◀ ▶ na kaflach.
  const [ordering, setOrdering] = useState(null);
  // Pozycje rozwinięte licznikiem — stan panelu, jak chip i szukajka (F6).
  const [open, setOpen] = useState(() => new Set());
  const flip = (id, on) =>
    setOpen((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const q = query.trim().toLowerCase();
  const inFilter = visibleRows(level === 'tracks' ? tracks : poses, rel.visible);
  const tiles = level === 'poses';
  const names = NAMES[level ?? 'both'];
  // Kafle szukają tylko po nazwie Pozycji, więc Torów nie dostają; ich liczbę daje graf.
  const poseRows = posesWithTracks({ poses, tracks: tiles ? [] : tracks, graph, kinds, kind, q, visible: { poses: rel.visible, tracks: tracksVisible } });
  // Tory: chip przepuszcza Tor z choć jedną Pozycją tej kategorii, stoi on pod kategorią pierwszej z nich.
  const byId = new Map(poses.map((p) => [p.id, p]));
  const posesOf = (t) => [...(graph.down.tracks.get(t.id) ?? [])].flatMap((id) => byId.get(id) ?? []);
  const trackRows = visibleRows(tracks, rel.visible).filter(
    (t) => t.label.toLowerCase().includes(q) && (!kind || posesOf(t).some((p) => kindOf(p, kinds) === kind))
  );
  // Szkic z filmu stoi na osobnej półce, nad Torami, bez względu na swoje Pozycje.
  const trackKind = (t) => (t.draft ? DRAFTS : posesOf(t)[0] ? kindOf(posesOf(t)[0], kinds) : OTHER);
  const all = level === 'tracks' ? tracks : poses;
  const rows = level === 'tracks' ? trackRows : poseRows;
  // Nagłówek mówi o chipie i szukajce: „Biblioteka · 5/25 · Belly”, nie „· 25” nad pięcioma wierszami.
  const kindName = kind && groupByKind(poses, kinds).find((g) => g.slug === kind)?.name;
  const narrowed = q || kind ? [`${rows.length}/${all.length}`, kindName, q && `„${query.trim()}”`].filter(Boolean).join(' · ') : null;
  const rowOf = new Map(poseRows.map((r) => [r.pose.id, r]));
  // Układać wolno tylko kategorię w całości: przy szukajce, chipie albo filtrze powiązań widać jej
  // część, a ułożenie podzbioru przestawiłoby ukryte Pozycje względem widocznych.
  const wholeKind = new Map(groupByKind(poses, kinds).map((g) => [g.slug, g.rows.length]));
  const move = (ids, i, step) => {
    const next = [...ids];
    [next[i], next[i + step]] = [next[i + step], next[i]];
    onReorder(next);
  };
  // Przy formacji: numery flyerów, którzy mają ten Tor w edytorze (Z3) — kropki w ich kolorach.
  const holders = (id) => (trackIds.length > 1 ? trackIds.flatMap((x, i) => (x === id ? [i] : [])) : []);

  const trackRow = (t, p) => {
    const who = holders(t.id);
    const strip = level ? posesOf(t) : [];
    return (
      <div key={t.id} className={`row ${t.id === loadedTrackId ? 'row--on' : ''}`}>
        {/* Grupa, w której wczytujesz Tor, zostaje rozwinięta — także gdy rozwinęła ją szukajka albo filtr, które potem zdejmiesz. */}
        <button
          type="button"
          className="btn row__main"
          title={t.label}
          onClick={() => {
            if (p) flip(p.id, true);
            onLoad(t);
          }}
        >
          {strip.length > 0 && (
            <span className="row__strip" aria-hidden="true">
              {strip.slice(0, STRIP).map((x) => <Silhouette key={x.id} pose={x} />)}
              {strip.length > STRIP && `+${strip.length - STRIP}`}
            </span>
          )}
          <span className="row__name">{t.label}</span>
          {t.id === loadedTrackId && <span className="sr-only"> · w edytorze</span>}
          {/* aria-hidden: nazwa dostępna wiersza zostaje „X” / „X · w edytorze” dla czytnika i dla
              e2e, które klika po niej (np. sequence.spec.js T3: ten sam Tor dla P#1 i P#2). */}
          {who.length > 0 && (
            <span className="row__dots" aria-hidden="true" title={who.map((i) => `P#${i + 1}`).join(', ')}>
              {who.map((i) => (
                <span key={i} className="row__dot" style={{ background: colors[i % colors.length] }} />
              ))}
            </span>
          )}
        </button>
        {level && t.published && <PublicMark />}
        {onToFigure && (
          <button
            type="button"
            className="btn btn--icon row__act"
            onClick={() => onToFigure(t)}
            aria-label={`Figura z Toru „${t.label}”`}
            title="→ Figura: nowa Figura 1-way z tego Toru"
          >
            →
          </button>
        )}
        {(t.mine !== false || admin) && onTrackDelete ? (
          <button
            type="button"
            className="btn btn--icon row__act row__act--del"
            title="Usuń tor"
            aria-label={`Usuń tor ${t.label}`}
            onClick={() => onTrackDelete(t.id)}
          >
            <TrashIcon />
          </button>
        ) : (
          <span className="row__slot" />
        )}
      </div>
    );
  };

  return (
    <section className="panel__section" aria-label={`Biblioteka ${names.what}`}>
      {rel.head(all.length, inFilter.length, narrowed)}
      <div className="panel__sectionbody">
      {/* J9: zawsze — z Pozycją z filtra powiązań albo z Pozycją zaznaczonego waypointu. */}
      {onNewTrackIn && !tiles && (
        <button type="button" className="btn btn--sm" onClick={() => onNewTrackIn(newTrackIn.id)}>
          + Nowy Tor z „{newTrackIn.name}”
        </button>
      )}
      <input
        type="search"
        className="input"
        placeholder={names.search}
        aria-label={names.search}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {/* Chipy kategorii POD nagłówkiem, w zwijanej treści (uwaga właściciela 2026-09-28): nad nim
          znikały razem z biblioteką, nagłówek podskakiwał o ich wysokość i następny klik trafiał
          w chip — ten zapalał się na biało jako włączony filtr. */}
      {chips}
      <div className="panel__stack">
        {level === 'tracks' &&
          [{ slug: DRAFTS, name: 'Szkice z filmu' }, ...kinds, { slug: OTHER, name: 'Inne' }]
            .map((k) => ({ ...k, rows: trackRows.filter((t) => trackKind(t) === k.slug) }))
            .filter((g) => g.rows.length > 0)
            .map((g) => (
              <div key={g.slug} className="libgroup" role="group" aria-label={g.name}>
                <p className="libgroup__h">{g.name} · {g.rows.length}</p>
                {g.rows.map((t) => trackRow(t))}
              </div>
            ))}
        {level !== 'tracks' && groupByKind(
          poseRows.map((r) => r.pose),
          kinds
        ).map((g) => {
          const canOrder = onReorder && g.rows.length > 1 && g.rows.length === wholeKind.get(g.slug);
          const moving = canOrder && ordering === g.slug;
          const ids = g.rows.map((r) => r.id);
          return (
          <div key={g.slug} className={`libgroup ${tiles ? 'libgroup--tiles' : ''}`} role="group" aria-label={g.name}>
            <p className="libgroup__h">
              <span>
                {g.name} · {g.rows.length}
              </span>
              {canOrder && (
                <button
                  type="button"
                  className={`libgroup__order ${moving ? 'libgroup__order--on' : ''}`}
                  aria-pressed={moving}
                  title="Ustaw kolejność Pozycji w tej kategorii — zostaje zapisana"
                  onClick={() => setOrdering(moving ? null : g.slug)}
                >
                  Kolejność
                </button>
              )}
            </p>
            {g.rows.map((p, i) => {
              const { tracks: own, hit } = rowOf.get(p.id);
              const n = tiles ? usedBy(graph, 'poses', p.id) : own.length;
              const always = !tiles && (p.id === poseId || hit || tracksVisible !== null);
              const shown = !tiles && n > 0 && (always || open.has(p.id));
              const words = `${n} ${plural(n, TORY)} Pozycji ${p.name}`;
              return (
                <Fragment key={p.id}>
                  <div className={`row ${p.id === poseId ? 'row--on' : ''} ${rel.source === p.id ? 'row--source' : ''}`}>
                    {/* W7: nazwa dostępna to sama nazwa, bez „ · w edytorze” (jak v1); `btn--on` czyta e2e. */}
                    <button
                      type="button"
                      className={`btn row__main ${p.id === poseId ? 'btn--on' : ''}`}
                      title={p.name}
                      onClick={() => {
                        // I1 (final review): zostaw grupę poprzedniej Pozycji z edytora rozwiniętą — bez
                        // tego jej Tory znikały nad klikniętym wierszem i cała lista skakała pod kursorem
                        // (do ~450 px), więc drugi klik trafiał w zupełnie inną Pozycję.
                        flip(poseId, true);
                        onPick(p.id);
                      }}
                    >
                      {tiles && <Thumb pose={p} />}
                      <span className="row__name">{p.name}</span>
                    </button>
                    {tiles && p.published && <PublicMark />}
                    {moving && (
                      <span className="row__move">
                        <button
                          type="button"
                          className="btn btn--icon row__act"
                          aria-label={`Przesuń ${p.name} wcześniej`}
                          title="Wcześniej"
                          disabled={i === 0}
                          onClick={() => move(ids, i, -1)}
                        >
                          ◀
                        </button>
                        <button
                          type="button"
                          className="btn btn--icon row__act"
                          aria-label={`Przesuń ${p.name} dalej`}
                          title="Dalej"
                          disabled={i === ids.length - 1}
                          onClick={() => move(ids, i, 1)}
                        >
                          ▶
                        </button>
                      </span>
                    )}
                    {n === 0 ? (
                      <span className="row__n" />
                    ) : always ? (
                      <span className="row__n" role="img" aria-label={words}>
                        {n}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="row__n"
                        aria-expanded={tiles ? undefined : shown}
                        aria-label={words}
                        title={shown ? 'Zwiń Tory' : 'Pokaż Tory tej Pozycji'}
                        onClick={() => (tiles ? onShowTracks(p.id) : flip(p.id, !shown))}
                      >
                        {n}
                      </button>
                    )}
                    {p.locked ? (
                      <span
                        className="row__slot row__lock"
                        role="img"
                        aria-label={`Pozycja ${p.name} zablokowana przed usunięciem`}
                        title="Zablokowana przez admina — nie da się jej usunąć"
                      >
                        <LockIcon />
                      </span>
                    ) : p.custom && onDelete ? (
                      <button
                        type="button"
                        className="btn btn--icon row__act row__act--del"
                        title="Usuń pozycję"
                        aria-label={`Usuń pozycję ${p.name}`}
                        onClick={() => onDelete(p.id)}
                      >
                        <TrashIcon />
                      </button>
                    ) : (
                      <span className="row__slot" />
                    )}
                  </div>
                  {shown && (
                    <div className="libtracks" role="group" aria-label={`Tory Pozycji ${p.name}`}>
                      {own.map((t) => trackRow(t, p))}
                    </div>
                  )}
                </Fragment>
              );
            })}
          </div>
          );
        })}
      </div>
      {rows.length === 0 && (q || kind) && (
        <NoMatch
          onClear={() => {
            setQuery('');
            onClearKind();
          }}
          label="Wyczyść szukajkę i kategorię"
        />
      )}
      <p className="panel__note">{names.note}</p>
      </div>
    </section>
  );
}
