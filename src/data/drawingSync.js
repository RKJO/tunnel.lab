/**
 * Zapis rysunków bez przycisku: każda zmieniona klatka idzie sama na serwer, jedna po drugiej.
 *
 * `put(klucz, rysunek)` zapisuje jedną klatkę (puste `items` kasują). Nieudany zapis zostaje w kolejce i wraca po
 * `retry` ms; zły rysunek (400) wypada, bo ponowienie dałoby to samo. `onState('saving' | 'saved' | 'waiting' | 'refused')`.
 */
export function createDrawingSync(put, onState = () => {}, { retry = 5000, later = setTimeout } = {}) {
  const queue = new Map(); // `klucz t` → { key, drawing }
  let busy = false;

  async function flush() {
    if (busy) return;
    busy = true;
    let refused = false;
    while (queue.size) {
      const [id, job] = queue.entries().next().value;
      onState('saving');
      try {
        await put(job.key, job.drawing);
      } catch (err) {
        if (![400, 403, 404].includes(err?.status)) {
          busy = false;
          onState('waiting');
          later(flush, retry);
          return;
        }
        refused = true;
        console.error('Serwer odrzucił rysunek:', err);
      }
      // W trakcie zapisu mogła dojść nowsza wersja tej samej klatki: zostaje w kolejce.
      if (queue.get(id) === job) queue.delete(id);
    }
    busy = false;
    onState(refused ? 'refused' : 'saved');
  }

  return {
    /** Różnica między dwiema listami rysunków rekordu `key` idzie do zapisu. */
    change(key, before, after) {
      const was = new Map(before.map((d) => [d.t, d]));
      const now = new Map(after.map((d) => [d.t, d]));
      for (const t of new Set([...was.keys(), ...now.keys()])) {
        if (JSON.stringify(was.get(t)) === JSON.stringify(now.get(t))) continue;
        queue.set(`${key} ${t}`, { key, drawing: now.get(t) ?? { t, items: [] } });
      }
      if (queue.size) flush();
    },
    /** Lista z serwera z naniesionymi klatkami, które jeszcze czekają na zapis. */
    merge(key, list) {
      const waiting = [...queue.values()].filter((job) => job.key === key).map((job) => job.drawing);
      const fresh = list.filter((d) => !waiting.some((w) => w.t === d.t));
      return [...fresh, ...waiting.filter((d) => d.items.length)].sort((a, b) => a.t - b.t);
    },
  };
}
