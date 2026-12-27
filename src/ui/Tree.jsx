import { Branch } from './Branch.jsx';

/** Gałąź z liczbą po prawej. */
export const Head = ({ name, size }) => (
  <>
    <span className="branch__name">{name}</span>
    <span className="branch__n">{size}</span>
  </>
);

const holds = (n, id) => (n.kids ? n.kids.some((k) => holds(k, id)) : n.rows.some((r) => r.id === id));

/** Drzewo z `libraryTree.js`. Na start rozwinięta jest gałąź z rekordem z edytora, a bez niego pierwsza. */
export function Tree({ nodes, row, currentId, forced, top = true }) {
  const found = nodes.some((n) => holds(n, currentId));
  return nodes.map((n, i) => (
    <Branch
      key={n.name}
      label={n.name}
      head={<Head name={n.name} size={n.size} />}
      current={found ? holds(n, currentId) : i === 0}
      forced={forced}
      className={top ? 'branch--top' : ''}
    >
      {n.kids ? <Tree nodes={n.kids} row={row} currentId={currentId} forced={forced} top={false} /> : n.rows.map(row)}
    </Branch>
  ));
}
