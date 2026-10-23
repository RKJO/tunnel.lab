import { useEffect, useState } from 'react';
import { whoAmI } from '../data/repo.js';

/**
 * Bramka logowania.
 *
 * Bez niej wyłączony serwer albo wygasła sesja dają białą stronę: `listPoses`
 * rzuca, React nie ma co narysować. Tutaj to jest komunikat.
 *
 * Niezalogowany nie dostaje już karty logowania, tylko publiczny player (plan strony, D12):
 * `children(null, true)` — bez `recheck`, bo pusta biblioteka anonima to nie wygasła sesja.
 *
 * `children` to funkcja, nie gotowy element: dostaje `recheck` i przekazuje go
 * niżej. Sesja wygasa dziś po wejściu, a dziecko (edytor) samo wie, kiedy
 * wczytanie danych wygląda podejrzanie — to jedyny moment, w którym warto
 * sprawdzić `/api/me/` jeszcze raz, bez pętli odpytywania.
 */
export function LoginGate({ children }) {
  const [state, setState] = useState({ status: 'sprawdzam' });

  const recheck = () => {
    whoAmI()
      .then((me) => setState({ status: me.authenticated ? 'wpuszczony' : 'obcy', me }))
      .catch(() => setState({ status: 'brak-serwera' }));
  };

  useEffect(recheck, []);

  if (state.status === 'wpuszczony') return children(recheck, false);
  if (state.status === 'obcy') return children(null, true);

  return (
    <div className="gate">
      <div className="gate__card">
        {state.status === 'sprawdzam' && <p>Sprawdzam sesję…</p>}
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
