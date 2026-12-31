import { useEffect, useState } from 'react';
import { t } from '../i18n.js';

/** Zasłona w kolorze nieba schodzi, zanim kamera przeskoczy do zwykłego kadru, a potem się odsłania. */
const COVER_MS = 180;

/**
 * „Pomiń” podczas wejścia z samolotu (`scene/skok.js`): przycisk albo Esc. Ujęcia nie przewijamy na skróty,
 * bo kamera przeleciałaby przez samolot.
 */
export function SkipJump({ onSkip }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setLeaving(true);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (!leaving) return undefined;
    const id = setTimeout(onSkip, COVER_MS);
    return () => clearTimeout(id);
  }, [leaving, onSkip]);
  return (
    <>
      <div className={leaving ? 'jumpveil jumpveil--on' : 'jumpveil'} aria-hidden="true" />
      <button type="button" className="jumpskip" onClick={() => setLeaving(true)}>
        {t('Pomiń')}
      </button>
    </>
  );
}
