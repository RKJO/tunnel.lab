import { useCallback, useRef, useState } from 'react';

/**
 * Historia stanu edycji, z sklejaniem gestów.
 *
 * Sedno tego pliku nie jest w stosie — stos jest trywialny. Sedno jest w tym,
 * CO liczy się jako jeden krok cofnięcia.
 *
 * Chwytanie kończyny w scenie woła `onAim` przy każdym ruchu myszy, czyli
 * kilkadziesiąt razy na sekundę. Bez sklejenia jedno przeciągnięcie ręki
 * zostawiłoby kilkaset wpisów i Ctrl+Z przestałby cokolwiek znaczyć — trzeba by
 * go trzymać przez pół minuty, żeby wrócić przed gest. Dlatego:
 *
 *  - `beginGesture` / `endGesture` obejmują całe przeciągnięcie i dają JEDEN
 *    wpis, niezależnie od liczby waypointów,
 *  - `commit(next, key)` z tym samym `key` w oknie `COALESCE_MS` też dokłada się
 *    do poprzedniego wpisu — tak przeciągnięcie suwaka zostaje jednym krokiem,
 *    a ruszenie innego suwaka zaczyna nowy.
 *
 * `replace` zmienia stan BEZ tworzenia wpisu — do rzeczy, które nie są edycją
 * (przełączenie oglądanej pozycji). Dzięki temu wpis niesie też `poseId`, więc
 * cofnięcie wraca do pozycji, przy której ta zmiana powstała.
 */

/** Okno sklejania kolejnych zmian tej samej kontrolki. */
const COALESCE_MS = 400;

export function useHistory(initial, { limit = 50 } = {}) {
  const [hist, setHist] = useState(() => ({ past: [], present: initial, future: [] }));

  // Otwarty gest przeciągania. `pushed` pilnuje, żeby wpis powstał dopiero przy
  // pierwszej realnej zmianie — samo kliknięcie bez ruchu nie ma czego cofać.
  const gesture = useRef(null);
  const lastKey = useRef({ key: null, at: 0 });

  const commit = useCallback(
    (next, key = null) => {
      // Decyzja liczona POZA aktualizatorem stanu: w StrictMode React woła
      // aktualizator dwa razy, a to musi zostać czystą funkcją.
      let push;
      if (gesture.current) {
        // Pułapka: `pushed` zużywa się tu, zanim wiadomo, czy wartość się zmieni.
        // `commit` bez zmiany (ta sama wartość) nie da wpisu, a kolejne nadpiszą
        // `present` bez wpisu — skleją się z poprzednią zmianą. Gest musi dostać
        // pierwszą PRAWDZIWĄ zmianę (np. `StepRotateRing` pomija ten sam kąt).
        push = !gesture.current.pushed;
        gesture.current.pushed = true;
      } else {
        const now = Date.now();
        push = !(
          key !== null &&
          lastKey.current.key === key &&
          now - lastKey.current.at < COALESCE_MS
        );
        lastKey.current = { key, at: now };
      }

      setHist((h) => {
        const present = typeof next === 'function' ? next(h.present) : next;
        if (present === h.present) return h;
        return push
          ? { past: [...h.past, h.present].slice(-limit), present, future: [] }
          : { ...h, present, future: [] };
      });
    },
    [limit]
  );

  /** Zmiana, która nie jest edycją — nie zostawia wpisu w historii. */
  const replace = useCallback((next) => {
    setHist((h) => {
      const present = typeof next === 'function' ? next(h.present) : next;
      return present === h.present ? h : { ...h, present };
    });
  }, []);

  const beginGesture = useCallback(() => {
    gesture.current = { pushed: false };
  }, []);

  const endGesture = useCallback(() => {
    gesture.current = null;
    // Następna zmiana ma zacząć nowy wpis, nawet jeśli trafi w to samo okno.
    lastKey.current = { key: null, at: 0 };
  }, []);

  const undo = useCallback(() => {
    lastKey.current = { key: null, at: 0 };
    setHist((h) =>
      h.past.length
        ? {
            past: h.past.slice(0, -1),
            present: h.past[h.past.length - 1],
            future: [h.present, ...h.future],
          }
        : h
    );
  }, []);

  const redo = useCallback(() => {
    lastKey.current = { key: null, at: 0 };
    setHist((h) =>
      h.future.length
        ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) }
        : h
    );
  }, []);

  return {
    value: hist.present,
    commit,
    replace,
    undo,
    redo,
    beginGesture,
    endGesture,
    canUndo: hist.past.length > 0,
    canRedo: hist.future.length > 0,
  };
}
