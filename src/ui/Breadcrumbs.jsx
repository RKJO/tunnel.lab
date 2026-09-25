/**
 * Okruszki nad sceną (spec, ustalenie 9; A2 P2): gdzie jestem i jak wrócić.
 * Bieżący element to tekst z `aria-current`, nie przycisk — klikalne są tylko
 * drogi powrotu. W otwartym kroku ostatni element przełącza flyera (M3).
 */
export function Breadcrumbs({ items, flyers = null }) {
  if (!items.length) return null;
  return (
    <nav className="crumbs" aria-label="Gdzie jesteś">
      {items.map((it, i) => (
        <span key={i} className="crumbs__item">
          {i > 0 && (
            <span className="crumbs__sep" aria-hidden="true">
              ›
            </span>
          )}
          {it.onClick ? (
            <button type="button" className="crumb" title={it.title} onClick={it.onClick}>
              {it.label}
            </button>
          ) : (
            <span className="crumb crumb--here" aria-current="page" title={it.title}>
              {it.label}
            </span>
          )}
        </span>
      ))}
      {flyers && (
        <span className="crumbs__item">
          <span className="crumbs__sep" aria-hidden="true">
            ›
          </span>
          <span className="crumbseg" role="group" aria-label="Tor flyera">
            <span className="crumbseg__lbl">Tor</span>
            {Array.from({ length: flyers.count }, (_, i) => (
              <button
                key={i}
                type="button"
                className={`crumbseg__btn ${i === flyers.active ? 'crumbseg__btn--on' : ''}`}
                aria-pressed={i === flyers.active}
                onClick={() => flyers.onPick(i)}
              >
                <span
                  className="crumbseg__dot"
                  style={{ background: flyers.colors[i % flyers.colors.length] }}
                  aria-hidden="true"
                />
                P#{i + 1}
              </button>
            ))}
          </span>
        </span>
      )}
    </nav>
  );
}
