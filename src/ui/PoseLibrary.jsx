import { useState } from 'react';
import { todoHit } from '../data/catalogue.js';
import { recordId, usedBy, visibleRows } from '../data/relations.js';
import { OTHER, groupByKind, kindOf, posesWithTracks } from '../data/poseKinds.js';
import { NoMatch, PublicMark, ReviewMark, RowId, TORY, TrashIcon, plural } from './Relations.jsx';
import { Silhouette } from './Silhouette.jsx';
import { Branch } from './Branch.jsx';
import { Head } from './Tree.jsx';
import { TodoRow } from './Todo.jsx';

/** Kłódka zamiast × przy Pozycji zablokowanej w adminie — obrys `currentColor`, jak `CopyIcon`. */
const LockIcon = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
    <rect x="2.5" y="5.5" width="7" height="5" rx="1" fill="none" stroke="currentColor" />
    <path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" fill="none" stroke="currentColor" />
  </svg>
);

// Półka szkiców wśród kategorii; `~` jak w `OTHER`: admin nie nazwie tak kategorii.
const DRAFTS = '~szkice';
// Tyle sylwetek mieści się przy nazwie Toru; reszta to „+n”.
const STRIP = 3;

/** „zrobione / wszystkie”, a bez braków sama liczba. */
const outOf = (done, todo) => (todo.length ? `${done.length} / ${done.length + todo.length}` : done.length);

/** Ręczna okładka, a gdy jej nie ma albo się nie wczyta — sylwetka z kątów. */
const Thumb = ({ pose }) => {
  const [broken, setBroken] = useState(null);
  if (!pose.cover || pose.cover === broken) return <Silhouette pose={pose} />;
  return <img className="silhouette silhouette--cover" src={pose.cover} alt="" loading="lazy" onError={() => setBroken(pose.cover)} />;
};

/**
 * Biblioteka Pozycji i Torów jako drzewo (docs/biblioteka/README.md): gałąź na kategorię z sylwetką
 * pierwszej Pozycji, w niej Tory (idą za kategorią swojej pierwszej Pozycji) i Pozycje jako kafle.
 * Szkice z filmu stoją na osobnej gałęzi nad kategoriami. Szukajka, chip i filtr powiązań rozwijają
 * trafienia same. Klik w Pozycję ustawia ją na zaznaczonym waypoincie, klik w Tor wczytuje go do
 * aktywnego flyera; licznik na kaflu zostawia w drzewie Tory tej Pozycji (`onShowTracks`).
 */
export function PoseLibrary({
  onShowTracks,
  poses,
  // Wszystkie Pozycje: `poses` bywa jednym działem, a Tor z tego działu może lecieć też Pozycją z innego.
  allPoses = poses,
  tracks,
  graph,
  kinds,
  kind = null,
  onClearKind,
  rel,
  trackRel,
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
  // Plan bez rekordów (`data/catalogue.js`): Pozycje i Tory do zrobienia.
  todo = { poses: [], tracks: [] },
}) {
  const [query, setQuery] = useState('');
  // Kategoria, której Pozycje właśnie układasz (tryb „Kolejność"): ◀ ▶ na kaflach.
  const [ordering, setOrdering] = useState(null);
  const q = query.trim().toLowerCase();
  // Filtr z Pozycji („Tory tej Pozycji”) zawęża tylko Tory: z Pozycji zostaje ona sama, a nagłówek mówi o Torach.
  const posesVisible = rel.visible ?? (rel.source ? new Set([rel.source]) : null);
  const inFilter = visibleRows(poses, posesVisible);
  const tracksInFilter = visibleRows(tracks, trackRel.visible);
  // Kafle szukają tylko po nazwie Pozycji, więc Torów nie dostają; ich liczbę daje graf.
  const poseRows = posesWithTracks({ poses, tracks: [], graph, kinds, kind, q, visible: { poses: posesVisible } });
  // Tory: chip przepuszcza Tor z choć jedną Pozycją tej kategorii, stoi on pod kategorią pierwszej z nich.
  const byId = new Map(allPoses.map((p) => [p.id, p]));
  const posesOf = (t) => [...(graph.down.tracks.get(t.id) ?? [])].flatMap((id) => byId.get(id) ?? []);
  const trackRows = tracksInFilter.filter(
    (t) => (t.label.toLowerCase().includes(q) || recordId('tracks', t)?.toLowerCase() === q) && (!kind || posesOf(t).some((p) => kindOf(p, kinds) === kind))
  );
  // Szkic z filmu stoi na osobnej gałęzi, bez względu na swoje Pozycje. Szkic z planu — pod swoją Pozycją.
  const onShelf = (t) => t.draft && !t.meta?.source?.catalogue;
  const trackKind = (t) => (onShelf(t) ? DRAFTS : posesOf(t)[0] ? kindOf(posesOf(t)[0], kinds) : OTHER);
  const drafts = trackRows.filter(onShelf);
  const total = poses.length + tracks.length;
  const planned = (list) => list.filter((r) => (!kind || r.kind === kind) && todoHit(r, q));
  const [todoPoses, todoTracks] = [planned(todo.poses), planned(todo.tracks)];
  const found = poseRows.length + trackRows.length + todoPoses.length + todoTracks.length;
  const forced = Boolean(q || kind || posesVisible || trackRel.visible);
  // Nagłówek mówi o chipie i szukajce: „Biblioteka · 5/25 · Belly”, nie „· 25” nad pięcioma wierszami.
  const kindName = kind && groupByKind(poses, kinds).find((g) => g.slug === kind)?.name;
  const narrowed = q || kind ? [`${found}/${total}`, kindName, q && `„${query.trim()}”`].filter(Boolean).join(' · ') : null;
  // Układać wolno tylko kategorię w całości: przy szukajce, chipie albo filtrze powiązań widać jej
  // część, a ułożenie podzbioru przestawiłoby ukryte Pozycje względem widocznych.
  const wholeKind = new Map(groupByKind(poses, kinds).map((g) => [g.slug, g.rows]));
  const move = (ids, i, step) => {
    const next = [...ids];
    [next[i], next[i + step]] = [next[i + step], next[i]];
    onReorder(next);
  };
  const shownPoses = new Map(groupByKind(poseRows.map((r) => r.pose), kinds).map((g) => [g.slug, g.rows]));
  const groups = [...kinds, { slug: OTHER, name: 'Inne' }]
    .map((k) => ({
      ...k,
      poses: shownPoses.get(k.slug) ?? [],
      tracks: trackRows.filter((t) => trackKind(t) === k.slug),
      todoPoses: todoPoses.filter((r) => r.kind === k.slug),
      todoTracks: todoTracks.filter((r) => r.kind === k.slug),
    }))
    .filter((g) => g.poses.length + g.tracks.length + g.todoPoses.length + g.todoTracks.length > 0);
  const poseKind = byId.has(poseId) ? kindOf(byId.get(poseId), kinds) : null;
  const loaded = tracks.find((t) => t.id === loadedTrackId);
  // Przy formacji: numery flyerów, którzy mają ten Tor w edytorze (Z3) — kropki w ich kolorach.
  const holders = (id) => (trackIds.length > 1 ? trackIds.flatMap((x, i) => (x === id ? [i] : [])) : []);

  const trackRow = (t) => {
    const who = holders(t.id);
    const strip = posesOf(t);
    return (
      <div key={t.id} className={`row ${t.id === loadedTrackId ? 'row--on' : ''}`}>
        <button type="button" className="btn row__main" title={t.label} onClick={() => onLoad(t)}>
          {strip.length > 0 && (
            <span className="row__strip" aria-hidden="true">
              {strip.slice(0, STRIP).map((x) => <Silhouette key={x.id} pose={x} />)}
              {strip.length > STRIP && `+${strip.length - STRIP}`}
            </span>
          )}
          <span className="row__name">{t.label}</span>
          {t.id === loadedTrackId && <span className="sr-only"> · w edytorze</span>}
          <RowId level="tracks" record={t} />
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
        <ReviewMark record={t} />
        {t.published && <PublicMark />}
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

  const posesBlock = (g) => {
    const canOrder = onReorder && g.poses.length > 1 && g.poses.length === wholeKind.get(g.slug)?.length;
    const moving = canOrder && ordering === g.slug;
    const ids = g.poses.map((r) => r.id);
    return (
      <div className="libgroup libgroup--tiles">
        {canOrder && (
          <p className="libgroup__h">
            <button
              type="button"
              className={`libgroup__order ${moving ? 'libgroup__order--on' : ''}`}
              aria-pressed={moving}
              title="Ustaw kolejność Pozycji w tej kategorii — zostaje zapisana"
              onClick={() => setOrdering(moving ? null : g.slug)}
            >
              Kolejność
            </button>
          </p>
        )}
        {g.poses.map((p, i) => {
          const n = usedBy(graph, 'poses', p.id);
          const words = `${n} ${plural(n, TORY)} Pozycji ${p.name}`;
        return (
            <div key={p.id} className={`row ${p.id === poseId ? 'row--on' : ''} ${rel.source === p.id ? 'row--source' : ''}`}>
              {/* W7: nazwa dostępna to sama nazwa, bez „ · w edytorze” (jak v1); `btn--on` czyta e2e. */}
              <button
                type="button"
                className={`btn row__main ${p.id === poseId ? 'btn--on' : ''}`}
                title={p.name}
                onClick={() => onPick(p.id)}
              >
                <Thumb pose={p} />
                <span className="row__name">{p.name}</span>
                <RowId level="poses" record={p} />
              </button>
              <ReviewMark record={p} />
              {p.published && <PublicMark />}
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
              ) : (
                <button type="button" className="row__n" aria-label={words} title="Pokaż Tory tej Pozycji" onClick={() => onShowTracks(p.id)}>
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
        );
      })}
      </div>
    );
  };

  return (
    <section className="panel__section" aria-label="Biblioteka Pozycji i Torów">
      {!rel.visible && trackRel.visible
        ? trackRel.head(tracks.length, tracksInFilter.length, narrowed)
        : rel.head(total, inFilter.length + tracksInFilter.length, narrowed)}
      <div className="panel__sectionbody">
      {/* J9: zawsze — z Pozycją z filtra powiązań albo z Pozycją zaznaczonego waypointu. */}
      {onNewTrackIn && (
        <button type="button" className="btn btn--sm" onClick={() => onNewTrackIn(newTrackIn.id)}>
          + Nowy Tor z „{newTrackIn.name}”
        </button>
      )}
      <input
        type="search"
        className="input"
        placeholder="Szukaj Pozycji lub Toru"
        aria-label="Szukaj Pozycji lub Toru"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {/* Chipy kategorii POD nagłówkiem, w zwijanej treści (uwaga właściciela 2026-09-28): nad nim
          znikały razem z biblioteką, nagłówek podskakiwał o ich wysokość i następny klik trafiał
          w chip — ten zapalał się na biało jako włączony filtr. */}
      {chips}
      <div className="panel__stack">
        {drafts.length > 0 && (
          <Branch label="Szkice z filmu" head={<Head name="Szkice z filmu" size={drafts.length} />} current forced={forced} className="branch--top">
            {drafts.map(trackRow)}
          </Branch>
        )}
        {groups.map((g, i) => (
          <Branch
            key={g.slug}
            label={g.name}
            head={
              <>
                {wholeKind.has(g.slug) && <Thumb pose={wholeKind.get(g.slug)[0]} />}
                <Head name={g.name} size={`${g.poses.length} / ${g.tracks.length}`} />
              </>
            }
            // Pierwsza gałąź jak w podglądzie, do tego ta z Pozycją i Torem z edytora (studio startuje w drzwiach).
            current={i === 0 || g.slug === poseKind || (Boolean(loaded) && g.slug === trackKind(loaded))}
            forced={forced}
            className="branch--top"
          >
            {g.tracks.length + g.todoTracks.length > 0 && (
              <Branch label={`Tory ${g.name}`} head={<Head name="Tory" size={outOf(g.tracks, g.todoTracks)} />} current forced={forced}>
                {g.tracks.map(trackRow)}
                {g.todoTracks.map((r) => <TodoRow key={r.id} row={r} />)}
              </Branch>
            )}
            {g.poses.length + g.todoPoses.length > 0 && (
              <Branch label={`Pozycje ${g.name}`} head={<Head name="Pozycje" size={outOf(g.poses, g.todoPoses)} />} current forced={forced}>
                {g.poses.length > 0 && posesBlock(g)}
                {g.todoPoses.map((r) => <TodoRow key={r.id} row={r} />)}
              </Branch>
            )}
          </Branch>
        ))}
      </div>
      {found === 0 && (q || kind) && (
        <NoMatch
          onClear={() => {
            setQuery('');
            onClearKind();
          }}
          label="Wyczyść szukajkę i kategorię"
        />
      )}
      {onNewTrackIn && (
        <p className="panel__note">Klik w Pozycję ustawia ją na zaznaczonym waypoincie, w Tor — wczytuje go. Kłódka: Pozycja zablokowana przez admina.</p>
      )}
      </div>
    </section>
  );
}
