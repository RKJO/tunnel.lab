/**
 * Plakietki działów (Static, Dynamic, FS, VFS — słownik z serwera): wybór działów Sekwencji i Figury
 * przy zapisie oraz filtr działu w bibliotece. Jeden kawałek na trzy miejsca; `selected` to slugi.
 */
export function DisciplineChips({ disciplines, selected, onToggle, label, disabled = false }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {disciplines.map((d) => (
        <button
          key={d.slug}
          type="button"
          className={`chip ${selected.includes(d.slug) ? 'chip--on' : ''}`}
          aria-pressed={selected.includes(d.slug)}
          disabled={disabled}
          onClick={() => onToggle(d.slug)}
        >
          {d.name}
        </button>
      ))}
    </div>
  );
}
