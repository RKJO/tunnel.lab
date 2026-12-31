/**
 * Rolki z rozpiski (`/start/social/`), do których należy otwarty rekord (właściciel 30.12.2026). Dotknięcie przypina
 * albo odpina; ten sam lot może być w kilku. `reels` = null, dopóki lista się wczytuje.
 */
export function ReelsPanel({ reels, kind, slug, saving, onToggle }) {
  if (!reels) return <p role="status">Wczytuję rolki…</p>;
  const has = (reel) => reel.flights.some((f) => f.kind === kind && f.slug === slug);
  return (
    <section className="reels" aria-label="Rolki">
      <p>Do której rolki należy?</p>
      <ul>
        {reels.map((reel) => (
          <li key={reel.id}>
            <button type="button" aria-pressed={has(reel)} disabled={saving} onClick={() => onToggle(reel, !has(reel))}>
              <span>
                {reel.number > 0 && `${reel.number}. `}
                {reel.title}
              </span>
              <small>{reel.flights.length ? reel.flights.map((f) => f.number).join(', ') : 'brak lotu'}</small>
            </button>
          </li>
        ))}
      </ul>
      <a href="/start/social/">Cała rozpiska</a>
    </section>
  );
}
