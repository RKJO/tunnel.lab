import { Branch } from './Branch.jsx';
import { TodoRow } from './Todo.jsx';

/** Gałąź z liczbą po prawej. */
export const Head = ({ name, size }) => (
  <>
    <span className="branch__name">{name}</span>
    <span className="branch__n">{size}</span>
  </>
);

const some = (n, is) => (n.kids ? n.kids.some((k) => some(k, is)) : n.rows.some(is));
const holds = (n, id) => some(n, (r) => r.id === id);

/** Drzewo z `libraryTree.js`. Na start rozwinięta jest gałąź z rekordem z edytora, a bez niego pierwsza, w której
 * jest coś poza samym planem (`todo`). */
export function Tree({ nodes, row, currentId, forced, top = true }) {
  const found = nodes.some((n) => holds(n, currentId));
  const first = Math.max(0, nodes.findIndex((n) => some(n, (r) => !r.todo)));
  return nodes.map((n, i) => (
    <Branch
      key={n.name}
      label={n.name}
      head={<Head name={n.name} size={n.size} />}
      current={found ? holds(n, currentId) : i === first}
      forced={forced}
      className={top ? 'branch--top' : ''}
    >
      {n.kids ? <Tree nodes={n.kids} row={row} currentId={currentId} forced={forced} top={false} /> : n.rows.map((r) => (r.todo ? <TodoRow key={r.id} row={r} /> : row(r)))}
    </Branch>
  ));
}
