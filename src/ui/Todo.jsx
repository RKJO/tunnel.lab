/** Wiersz planu, którego jeszcze nie ma w bibliotece (`data/catalogue.js`): numer K, a po rozwinięciu opis i film. */
export function TodoRow({ row }) {
  const facts = [row.from, row.how, row.note, row.lvl && `Poziom: ${row.lvl}`].filter(Boolean);
  return (
    <details className="todo">
      <summary>
        <span className="todo__name">
          {row.code && <span className="row__code">{row.code} · </span>}
          {row.name}
        </span>
        <span className="row__meta row__id">{row.id}</span>
      </summary>
      <div className="todo__body">
        {facts.map((fact) => (
          <p key={fact}>{fact}</p>
        ))}
        {row.film && (
          <a href={row.film} target="_blank" rel="noreferrer">
            Film
          </a>
        )}
        {!facts.length && !row.film && <p>Bez opisu.</p>}
      </div>
    </details>
  );
}
