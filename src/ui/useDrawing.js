import { useCallback, useEffect, useMemo, useState } from 'react';
import { listDrawings, putDrawing } from '../data/repo.js';
import { createDrawingSync } from '../data/drawingSync.js';
import { drawingAt, shotFor } from '../scene/drawing.js';

/**
 * Rysowanie na zatrzymanej klatce lotu (właściciel 1.01.2027): moje rysunki otwartego rekordu, narzędzie, cofanie i zapis.
 * Rysunek na żywo, przy kliencie, znika po wyjściu z lotu. „Zachowaj” (`kept`) zapisuje go, a dalsze zmiany zapisują się już same. Na telefonie w bibliotece i w Laboratorium (tablet, komputer); gość nie dostaje nic.
 *
 * `target` = `clips/slug` otwartego rekordu albo `null`, gdy nie ma na czym rysować. `moment()` = sekunda lotu od startu.
 * Gesty i malowanie: `scene/DrawingLayer.jsx`, przyciski: `DrawTools.jsx`.
 */
export const COLORS = { Żółty: '#f5c518', Czerwony: '#ff5038', Biały: '#f3ece3', Niebieski: '#58c4ff' };
const HINT = {
  arrow: 'Przeciągnij od części ciała tam, dokąd ma się ruszyć',
  turn: 'Złap rękę, nogę albo biodra i kręć w poprzek',
  pen: 'Rysuj linię od ręki',
};
const STATE = { waiting: 'Brak połączenia. Rysunek zapisze się, gdy wróci.', refused: 'Serwer nie przyjął tego rysunku.' };
const EMPTY = [];
/** Na serwer idą tylko zachowane, bez znacznika. */
const saved = (list) => list.filter((d) => d.kept).map(({ t, camera, items }) => ({ t, camera, items }));
const SEEN = { t: null, moved: false, aspect: 1 };

export function useDrawing({ target, player, moment, start, duration }) {
  const [book, setBook] = useState({ target: null, list: EMPTY, undo: [], redo: [] });
  const [on, setOn] = useState(false);
  const [shown, setShown] = useState(true);
  const [tool, setTool] = useState('arrow');
  const [color, setColor] = useState(COLORS.Żółty);
  const [sel, setSel] = useState(null);
  const [tray, setTray] = useState(false);
  const [message, setMessage] = useState(null);
  const [save, setSave] = useState('saved');
  const [pen, setPen] = useState(false);
  const [seen, setSeen] = useState(SEEN);
  const [shot, goTo] = useState(null);
  const [sync] = useState(() => createDrawingSync(putDrawing, setSave));

  // Inny rekord: rysowanie się kończy, a stare rysunki nie migną na nowym locie.
  const [was, setWas] = useState(target);
  if (was !== target) {
    setWas(target);
    setOn(false);
    setSel(null);
    setTray(false);
    setMessage(null);
  }
  const ready = target != null && book.target === target;
  const drawings = ready ? book.list : EMPTY;

  const load = useCallback(() => {
    if (!target) return undefined;
    let gone = false;
    listDrawings(target)
      .then((list) => !gone && setBook({ target, list: sync.merge(target, list).map((d) => ({ ...d, kept: true })), undo: [], redo: [] }))
      .catch((err) => {
        console.error('Nie udało się wczytać rysunków:', err);
        if (!gone) setBook({ target: null, list: EMPTY, undo: [], redo: [], failed: target });
      });
    return () => (gone = true);
  }, [target, sync]);
  useEffect(load, [load]);

  const visible = shown && drawings.length > 0;
  useEffect(() => {
    const { current } = player.hold;
    current.stops = visible && duration > 0 ? drawings.map((d) => start + d.t) : [];
    return () => (current.stops = []);
  }, [player.hold, drawings, visible, start, duration]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(null), 4200);
    return () => clearTimeout(timer);
  }, [message]);

  const change = useCallback(
    (list, extra) => {
      const kept = list.filter((d) => d.items.length);
      sync.change(target, saved(drawings), saved(kept));
      setBook((b) => ({ ...b, list: kept, undo: [...b.undo.slice(-60), b.list], redo: [], ...extra?.(b) }));
    },
    [drawings, sync, target]
  );
  const commit = useCallback(
    (list, next = null) => {
      change(list);
      setSel(next);
    },
    [change]
  );
  const step = useCallback(
    (from, to) => {
      if (!book[from].length) return;
      change(book[from].at(-1), (b) => ({ [from]: b[from].slice(0, -1), [to]: [...b[to], b.list] }));
      setSel(null);
    },
    [book, change]
  );
  const undo = useCallback(() => step('undo', 'redo'), [step]);
  const redo = useCallback(() => step('redo', 'undo'), [step]);

  const here = drawings.find((d) => d.t === seen.t);
  const item = here?.items[sel];
  /** Zmiana zaznaczonego elementu; `null` go usuwa. */
  const edit = useCallback(
    (patch) => {
      const list = structuredClone(drawings);
      const at = drawingAt(list, moment());
      if (!at?.items[sel]) return;
      if (patch) at.items[sel] = { ...at.items[sel], ...patch };
      else at.items.splice(sel, 1);
      commit(list, patch ? sel : null);
    },
    [drawings, moment, sel, commit]
  );

  const pickTool = useCallback((next) => {
    setTool(next);
    setSel(null);
    setTray(false);
    setMessage(HINT[next]);
  }, []);
  const close = useCallback(() => {
    setOn(false);
    setSel(null);
    setTray(false);
    setMessage(null);
  }, []);

  // Przed skrótami studia (Ctrl+Z cofa tam edycję lotu): w rysowaniu te same klawisze dotyczą rysunku.
  useEffect(() => {
    if (!on) return undefined;
    const keys = { s: () => pickTool('arrow'), o: () => pickTool('turn'), p: () => pickTool('pen'), delete: () => edit(null), backspace: () => edit(null) };
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName) && e.target.type !== 'range') return;
      const key = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      const act = ctrl
        ? { z: e.shiftKey ? redo : undo, y: redo }[key]
        : key === 'escape'
          ? () => (sel == null ? close() : setSel(null))
          : keys[key];
      if (!act || e.altKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      act();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [on, sel, undo, redo, edit, close, pickTool]);

  return useMemo(() => {
    if (!target) return null;
    const show = (d) => {
      player.stop();
      player.seek(start + d.t);
      setSel(null);
      goTo(shotFor(d.camera, seen.aspect));
    };
    return {
      on, shown, tool, color, sel, tray, pen, drawings, here, item, shot, moment,
      message: STATE[save] ?? message,
      moved: seen.moved && Boolean(here),
      canUndo: book.undo.length > 0,
      timed: duration > 0,
      place: (d) => (duration > 0 ? Math.min(1, d.t / duration) : 0),
      open: () => {
        player.stop();
        if (!ready) {
          load();
          setMessage(book.failed === target ? 'Nie udało się wczytać rysunków. Próbuję jeszcze raz.' : 'Wczytuję rysunki…');
          return;
        }
        setShown(true);
        setOn(true);
        setMessage(pen ? 'Rysik rysuje, palec obraca' : window.matchMedia('(pointer: coarse)').matches ? 'Jeden palec rysuje, dwa obracają' : 'Lewy przycisk rysuje, prawy obraca');
      },
      close,
      toggleShown: () => setShown((v) => !v),
      pickTool,
      toggleTray: () => setTray((v) => !v),
      touched: () => setTray(false),
      pickColor: (next) => {
        setColor(next);
        setTray(false);
        if (sel != null) edit({ color: next });
      },
      undo,
      remove: () => edit(null),
      rename: (label) => edit({ label }),
      keep: () => commit(drawings.map((d) => (d === here ? { ...d, kept: true } : d)), sel),
      clear: () => commit(drawings.filter((d) => d !== here)),
      commit,
      select: setSel,
      say: setMessage,
      seePen: () => {
        if (!pen) setMessage('Rysik rysuje, palec obraca');
        setPen(true);
      },
      // Zejście z klatki zdejmuje zaznaczenie; nowy rysunek (z `null` na klatkę) je zachowuje.
      tell: (next, from) => {
        if (from != null && from !== next.t) setSel(null);
        setSeen(next);
      },
      goTo,
      back: () => goTo(shotFor(here.camera, seen.aspect)),
      show,
      // Krok o klatkę filmu (25/s).
      nudge: (by) => {
        player.stop();
        player.seek(start + Math.min(duration, Math.max(0, Math.round(moment() * 25 + by) / 25)));
        setSel(null);
      },
    };
  }, [target, on, shown, tool, color, sel, tray, pen, drawings, here, item, shot, moment, save, message, seen, book.undo.length, book.failed, duration, ready, load, close, pickTool, edit, undo, commit, player, start]);
}
