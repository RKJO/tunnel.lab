import { useEffect } from 'react';
import { t } from '../i18n.js';
import { libraryUrl } from './deepLink.js';
import { dropBoot } from './loading.js';

/** Czy przeglądarka narysuje scenę: three.js potrzebuje WebGL 2. Bez tego `Canvas` rzuca wyjątek i zostaje czarna strona. */
export function canDraw3D() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext(); // telefon ma mało kontekstów, a ten był tylko próbą
    return Boolean(gl);
  } catch {
    return false;
  }
}

/** Zamiast playera i studia, gdy przeglądarka nie ma grafiki 3D. */
export function No3D() {
  useEffect(dropBoot, []);
  return (
    <div className="gate">
      <div className="gate__card">
        <h1 style={{ textWrap: 'balance' }}>{t('Ta przeglądarka nie pokaże lotu w 3D')}</h1>
        <p>{t('Grafika 3D jest w niej wyłączona albo niedostępna. Otwórz tę stronę w aktualnym Chrome, Safari, Edge lub Firefoksie albo na telefonie.')}</p>
        <p>{t('Jeśli to jedna z nich, włącz w ustawieniach akcelerację sprzętową i uruchom przeglądarkę ponownie.')}</p>
        <a className="btn btn--on" href={libraryUrl()}>
          {t('Wróć do biblioteki')}
        </a>
      </div>
    </div>
  );
}
