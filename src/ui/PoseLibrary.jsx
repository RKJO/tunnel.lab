import { Fragment, useState } from 'react';
import { visibleRows } from '../data/relations.js';
import { groupByKind, posesWithTracks } from '../data/poseKinds.js';
import { NoMatch, TORY, TrashIcon, plural } from './Relations.jsx';

/** Kłódka zamiast × przy Pozycji zablokowanej w adminie — obrys `currentColor`, jak `CopyIcon`. */
const LockIcon = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
    <rect x="2.5" y="5.5" width="7" height="5" rx="1" fill="none" stroke="currentColor" />
    <path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" fill="none" stroke="currentColor" />
  </svg>
);

/**
 * Biblioteka wspólnej zakładki (panel v3, uwagi 3–4): Pozycje są statyczne, Tory nadają im
 * dynamikę — jedna lista Pozycji (szukajka, chipy, grupy kategorii jak v2), a pod Pozycją jej Tory,
 * wcięte (`posesWithTracks`). Pozycja w edytorze (`poseId`) ma Tory zawsze rozwinięte; każda inna
 * z Torami ma licznik, który je rozwija i zwija. Filtr powiązań i trafienie szukajki w nazwę Toru
 * rozwijają Tory same. Klik w Pozycję ustawia ją na zaznaczonym waypoincie, klik w Tor wczytuje go
 * do aktywnego flyera (historia edycji: Ctrl+Z wraca do toru sprzed kliknięcia).
 */
export function PoseLibrary({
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
  onToFigure,
  newTrackIn,
  onNewTrackIn,
  trackIds = [],
  colors = [],
  chips = null,
}) {
  const [query, setQuery] = useState('');
  // Kategoria, której Pozycje właśnie układasz (tryb „Kolejność"): ▲ ▼ przy wierszach.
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
  const inFilter = visibleRows(poses, rel.visible);
  const rows = posesWithTracks({ poses, tracks, graph, kinds, kind, q, visible: { poses: rel.visible, tracks: tracksVisible } });
  // Nagłówek mówi o chipie i szukajce: „Biblioteka · 5/25 · Belly”, nie „· 25” nad pięcioma wierszami.
  const kindName = kind && groupByKind(poses, kinds).find((g) => g.slug === kind)?.name;
  const narrowed = q || kind ? [`${rows.length}/${poses.length}`, kindName, q && `„${query.trim()}”`].filter(Boolean).join(' · ') : null;
  const rowOf = new Map(rows.map((r) => [r.pose.id, r]));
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
    return (
      <div key={t.id} className={`row ${t.id === loadedTrackId ? 'row--on' : ''}`}>
        {/* Grupa, w której wczytujesz Tor, zostaje rozwinięta — także gdy rozwinęła ją szukajka albo filtr, które potem zdejmiesz. */}
        <button
          type="button"
          className="btn row__main"
          title={t.label}
          onClick={() => {
            flip(p.id, true);
            onLoad(t);
          }}
        >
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
        {t.mine !== false && onTrackDelete ? (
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
    <section className="panel__section" aria-label="Biblioteka Pozycji i Torów">
      {rel.head(poses.length, inFilter.length, narrowed)}
      {/* Task 3: biblioteka zwinięta ma `hidden`, nie odmontowana — szukajka i rozwinięcia Torów
          (`open`, wyżej) przeżywają zwinięcie/rozwinięcie. */}
      <div className="panel__sectionbody" hidden={rel.collapsed}>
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
        {groupByKind(
          rows.map((r) => r.pose),
          kinds
        ).map((g) => {
          const canOrder = onReorder && g.rows.length > 1 && g.rows.length === wholeKind.get(g.slug);
          const moving = canOrder && ordering === g.slug;
          const ids = g.rows.map((r) => r.id);
          return (
          <div key={g.slug} className="libgroup" role="group" aria-label={g.name}>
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
              const n = own.length;
              const always = p.id === poseId || hit || tracksVisible !== null;
              const shown = n > 0 && (always || open.has(p.id));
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
                      <span className="row__name">{p.name}</span>
                    </button>
                    {moving && (
                      <span className="row__move">
                        <button
                          type="button"
                          className="btn btn--icon row__act"
                          aria-label={`Przesuń ${p.name} wyżej`}
                          title="Wyżej"
                          disabled={i === 0}
                          onClick={() => move(ids, i, -1)}
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          className="btn btn--icon row__act"
                          aria-label={`Przesuń ${p.name} niżej`}
                          title="Niżej"
                          disabled={i === ids.length - 1}
                          onClick={() => move(ids, i, 1)}
                        >
                          ▼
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
                        aria-expanded={shown}
                        aria-label={words}
                        title={shown ? 'Zwiń Tory' : 'Pokaż Tory tej Pozycji'}
                        onClick={() => flip(p.id, !shown)}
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
      <p className="panel__note">Klik w Pozycję ustawia ją na zaznaczonym waypoincie, w Tor — wczytuje go. Kłódka: Pozycja zablokowana przez admina.</p>
      </div>
    </section>
  );
}
