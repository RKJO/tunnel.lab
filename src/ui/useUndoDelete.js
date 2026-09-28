import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Usunięcie z „Cofnij” (uwaga właściciela 2026-09-28): wiersz znika od razu, a DELETE idzie
 * dopiero po `ms` — albo wcześniej: przy następnym usunięciu, „Usuń teraz” w komunikacie albo
 * przy zamknięciu karty (`pagehide`; żądania DELETE mają `keepalive`). „Cofnij” w tym czasie
 * odwołuje DELETE — serwer o niczym nie wie, więc nie ma czego odtwarzać.
 *
 * `pending` — to, co schowane: `{ level, id, what }`. Na raz jedno; nowe najpierw wysyła stare.
 */
export function useUndoDelete(ms = 8000) {
  const [pending, setPending] = useState(null);
  const job = useRef(null);

  const flush = useCallback(() => {
    const j = job.current;
    if (!j) return;
    job.current = null;
    clearTimeout(j.timer);
    setPending(null);
    j.run();
  }, []);

  const undo = () => {
    clearTimeout(job.current?.timer);
    job.current = null;
    setPending(null);
  };

  const schedule = (item, run) => {
    flush();
    job.current = { run, timer: setTimeout(flush, ms) };
    setPending(item);
  };

  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [flush]);

  return { pending, schedule, undo, flush };
}
