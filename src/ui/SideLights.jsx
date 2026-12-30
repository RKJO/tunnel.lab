import { LIGHT_SIDES, SIDE_MAX } from '../scene/sky.js';
import { t } from '../i18n.js';

/**
 * Światło Studia z każdej strony (właściciel 2026-12-30): sześć suwaków, 0–200%. Kierunki jak w ujęciach kamery:
 * „Przód” świeci od strony kamery Przód, „Prawo” od strony kamery Bok. Ten sam komponent w menu „Widok” i w pasku ikon.
 */
export function SideLights({ sides, onChange, className }) {
  return (
    <div className={`sidelights ${className ?? ''}`} role="group" aria-label={t('Światło z każdej strony')}>
      {Object.entries(LIGHT_SIDES).map(([key, label]) => (
        <label key={key} className="sidelights__one">
          <span>{label}</span>
          <input
            type="range"
            min={0}
            max={SIDE_MAX * 100}
            step={5}
            value={Math.round(sides[key] * 100)}
            onChange={(e) => onChange({ sides: { ...sides, [key]: Number(e.target.value) / 100 } })}
          />
          <output>{Math.round(sides[key] * 100)}%</output>
        </label>
      ))}
    </div>
  );
}
