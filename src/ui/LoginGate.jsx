import { useEffect, useState } from 'react';
import { whoAmI } from '../data/repo.js';
import { dropBoot } from './loading.js';

/**
 * Bramka logowania.
 *
 * Bez niej wyłączony serwer albo wygasła sesja dają białą stronę: `listPoses`
 * rzuca, React nie ma co narysować. Tutaj to jest komunikat.
 *
 * Niezalogowany nie dostaje już karty logowania, tylko publiczny player (plan strony, D12):
 * `children(null, true)` — bez `recheck`, bo pusta biblioteka anonima to nie wygasła sesja.
 * Wyjątek: sesja, która była i wygasła w trakcie pracy, dostaje kartę „Sesja wygasła” — cichy
 * skok edytora w podgląd zgubiłby niezapisaną pracę bez słowa.
 *
 * `children` to funkcja, nie gotowy element: dostaje `recheck` (i odpowiedź `/api/me/`) i przekazuje go
 * niżej. Sesja wygasa dziś po wejściu, a dziecko (edytor) samo wie, kiedy
 * wczytanie danych wygląda podejrzanie — to jedyny moment, w którym warto
 * sprawdzić `/api/me/` jeszcze raz, bez pętli odpytywania.
 */
export function LoginGate({ children }) {
  const [state, setState] = useState({ status: 'sprawdzam' });

  const recheck = () => {
    whoAmI()
      .then((me) =>
        setState((prev) => ({
          status: me.authenticated ? 'wpuszczony' : prev.status === 'wpuszczony' ? 'wygasla' : 'obcy',
          me,
        })),
      )
      .catch(() => setState({ status: 'brak-serwera' }));
  };

  useEffect(recheck, []);

  // „Sprawdzam sesję…" siedzi pod ekranem wczytywania z index.html (zdejmie go player); karta błędu ma być widać.
  useEffect(() => {
    if (state.status === 'wygasla' || state.status === 'brak-serwera') dropBoot();
  }, [state.status]);

  if (state.status === 'wpuszczony') return children(recheck, false, state.me);
  if (state.status === 'obcy') return children(null, true);

  return (
    <div className="gate">
      <div className="gate__card">
        {state.status === 'sprawdzam' && <p>Sprawdzam sesję…</p>}
        {state.status === 'wygasla' && (
          <>
            <h1>Sesja wygasła</h1>
            <p>Zaloguj się ponownie, żeby dalej pracować w studiu.</p>
            {/* `next` wraca na front, który może stać pod przedrostkiem (`APP_BASE`). */}
            <a className="btn btn--on" href={`/login/?next=${import.meta.env.BASE_URL}`}>
              Zaloguj się
            </a>
          </>
        )}
        {state.status === 'brak-serwera' && (
          <>
            <h1>Serwer nie odpowiada</h1>
            <p>Uruchom backend i odśwież stronę.</p>
          </>
        )}
      </div>
    </div>
  );
}
