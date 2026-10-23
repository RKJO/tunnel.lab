import { useEffect, useState } from 'react';
import { whoAmI } from '../data/repo.js';

/**
 * Bramka logowania.
 *
 * Bez niej wyłączony serwer albo wygasła sesja dają białą stronę: `listPoses`
 * rzuca, React nie ma co narysować. Tutaj to jest komunikat i przycisk.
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

  if (state.status === 'wpuszczony') return children(recheck);

  return (
    <div className="gate">
      <div className="gate__card">
        {state.status === 'sprawdzam' && <p>Sprawdzam sesję…</p>}
        {state.status === 'obcy' && (
          <>
            <h1>tunnel.lab</h1>
            <p>Zaloguj się kontem instruktora.</p>
            {/*
             * Logowanie hasłem, bo Google OAuth nie jest jeszcze skonfigurowany.
             * `next` wraca na front — bez niego Django zostawia instruktora na
             * swojej stronie po zalogowaniu. Adres z `BASE_URL`, nie sztywne `/`:
             * front może stać pod przedrostkiem (`APP_BASE`; do 2026-10 studio
             * stało pod `made4.pl/lab/`, dziś w korzeniu `app.made4.pl`).
             */}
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
