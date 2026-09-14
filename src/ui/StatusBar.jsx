/**
 * Sticky pasek pod nagłówkiem, zawsze widoczny mimo scrolla panelu.
 * Zastępuje dawną linijkę "Edytujesz: Flyer X" (`ControlPanel.jsx`, dziś
 * znikała przy scrollu i pokazywała tylko flyera, nie klatkę ani zmiany).
 */
export function StatusBar({
  activeFlyer,
  allFlyers,
  formationCount,
  flyerColors,
  tunedKeyNumber,
  keyCount,
  changed,
}) {
  const multi = formationCount > 1;
  return (
    <div className="status-bar">
      {multi && !allFlyers && (
        <span
          className="status-bar__dot"
          style={{ background: flyerColors[activeFlyer % flyerColors.length] }}
        />
      )}
      <span className="status-bar__label">
        {multi
          ? allFlyers
            ? 'Wszyscy naraz'
            : `Flyer ${activeFlyer + 1}`
          : `Klatka ${tunedKeyNumber}/${keyCount}`}
      </span>
      <span className="status-bar__meta">
        {multi && `klatka ${tunedKeyNumber}/${keyCount} · `}
        {changed > 0 ? (
          <span className="status-bar__changed">
            {changed} {changed === 1 ? 'zmiana' : 'zmian'}
          </span>
        ) : 'bez zmian'}
      </span>
    </div>
  );
}
