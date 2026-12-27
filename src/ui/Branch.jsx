import { useState } from 'react';

/**
 * Zwijana gałąź drzewa biblioteki (`<details>`). `current`: trzyma to, co właśnie edytujesz — rozwija
 * się sama, ale sama się nie zwija (lista nie skacze pod kursorem). `forced`: szukajka albo filtr
 * pokazują trafienia bez klikania.
 */
export function Branch({ label, head, current = false, forced = false, className = '', children }) {
  const [open, setOpen] = useState(current);
  const [was, setWas] = useState(current);
  if (current !== was) {
    setWas(current);
    if (current) setOpen(true);
  }
  return (
    <details className={`branch ${className}`} aria-label={label} open={forced || open}>
      <summary
        onClick={(e) => {
          e.preventDefault();
          if (!forced) setOpen(!open);
        }}
      >
        {head ?? label}
      </summary>
      {children}
    </details>
  );
}
