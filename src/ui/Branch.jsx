import { useState } from 'react';

/**
 * Zwijana gałąź drzewa biblioteki (`<details>`). `current`: trzyma to, co właśnie edytujesz — rozwija
 * się sama, ale sama się nie zwija (lista nie skacze pod kursorem). `forced`: szukajka albo filtr
 * pokazują trafienia bez klikania.
 */
export function Branch({ label, head, current = false, forced = false, className = '', children }) {
  // Przy szukajce i filtrze `current` liczy się z przyciętej listy — nie zapamiętujemy go.
  const wants = current && !forced;
  const [open, setOpen] = useState(wants);
  const [was, setWas] = useState(wants);
  if (!forced && wants !== was) {
    setWas(wants);
    if (wants) setOpen(true);
  }
  return (
    <details className={`branch ${className}`} aria-label={label} open={forced || open}>
      <summary
        onClick={(e) => {
          e.preventDefault();
          if (!forced) setOpen(!open);
        }}
      >
        {head}
      </summary>
      {children}
    </details>
  );
}
