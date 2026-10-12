import { useRef } from 'react';

// Cztery rzeczy, które da się zacząć od zera — jedna lista dla menu „Nowy" w bibliotece i dla bloku
// „Od czego zacząć" w pustej kolumnie edycji.
const CHOICES = [
  ['pose', 'Pozycja', 'Ułóż ciało. Bez ruchu i bez czasu.'],
  ['track', 'Tor', 'Poprowadź Pozycję po komorze przez waypointy.'],
  ['figure', 'Figura', 'Ustaw 1, 2 albo 4 flyerów na Torach.'],
  ['sequence', 'Sekwencja', 'Złóż rundę z Figur.'],
];

/** Cztery wybory, każdy z jednym zdaniem; `onPick('pose' | 'track' | 'figure' | 'sequence')`. */
export function NewChoices({ onPick }) {
  return (
    <ul className="newchoices">
      {CHOICES.map(([id, name, hint]) => (
        <li key={id}>
          <button type="button" className="btn newchoice" onClick={() => onPick(id)}>
            <strong>{name}</strong>
            <span>{hint}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * „Nowy" w nagłówku biblioteki: natywne `<details>` z listą wyborów. Zamyka się po wyborze i po
 * Escape (fokus wraca na przycisk); poza tym stoi otwarte, aż ktoś go przełączy — bez zamykania na
 * `blur`, bo Safari nie daje przyciskom fokusu przy kliku i zamknęłoby listę przed kliknięciem.
 */
export function NewMenu({ onPick }) {
  const ref = useRef(null);
  const close = () => {
    ref.current.open = false;
  };
  return (
    <details
      ref={ref}
      className="newmenu"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !ref.current.open) return;
        close();
        ref.current.querySelector('summary').focus();
      }}
    >
      <summary className="btn btn--sm" title="Zacznij nową Pozycję, Tor, Figurę albo Sekwencję">
        Nowy
      </summary>
      <div className="card newmenu__list">
        <NewChoices
          onPick={(id) => {
            close();
            // Fokus nie może zostać na wyborze w zamkniętej liście; pole nazwy (Pozycja, Figura) przejmie go zaraz po renderze.
            ref.current.querySelector('summary').focus();
            onPick(id);
          }}
        />
      </div>
    </details>
  );
}
