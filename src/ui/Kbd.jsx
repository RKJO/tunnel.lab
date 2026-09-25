const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** Znaczek skrótu przy celu Ctrl+S (pasek v2, J7). Tylko wizualny — czytnik dostaje `aria-keyshortcuts`. */
export const Kbd = () => (
  <kbd className="kbd" aria-hidden="true">
    {MAC ? '⌘S' : 'Ctrl+S'}
  </kbd>
);

/** Atrybuty celu Ctrl+S na przycisku zapisu. */
export const hotkeyProps = (on) => (on ? { 'aria-keyshortcuts': 'Control+S Meta+S' } : {});
