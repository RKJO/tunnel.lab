/**
 * Skróty do sekcji panelu. "Tor lotu" nie ma tu kotwicy — TrackBar jest
 * zawsze widoczny na dole ekranu, nie trzeba do niego przewijać.
 */
const TARGETS = [
  ['section-cialo', 'Pozycja ciała'],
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
