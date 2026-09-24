/**
 * Skróty do sekcji panelu. Ani "Tor lotu", ani "Pozycja ciała" nie mają tu
 * kotwicy — obie mieszkają teraz w zakładkach `TrackBar`, zawsze widocznego
 * na dole ekranu; nie trzeba do nich przewijać.
 */
const TARGETS = [
  ['section-sekwencja', 'Sekwencja'],
  ['section-pozycja', 'Pozycja'],
  ['section-gra', 'Odtwarzanie'],
];

export function QuickNav() {
  const jump = (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.tagName === 'DETAILS') el.open = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="panel__row">
      {TARGETS.map(([id, label]) => (
        <button key={id} type="button" className="btn btn--sm" onClick={() => jump(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}
