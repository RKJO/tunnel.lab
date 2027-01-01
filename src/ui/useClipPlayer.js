import { useCallback, useRef, useState } from 'react';

/**
 * Odtwarzanie toru lotu.
 *
 * Czas siedzi w REFIE, nie w stanie Reacta. Ten kod raz już tę decyzję podjął
 * (`Flyer.jsx`): poza liczy się co klatkę, a czas w stanie znaczyłby re-render
 * całej aplikacji sześćdziesiąt razy na sekundę. W stanie są tylko rzeczy,
 * które zmieniają się od kliknięcia — gra/nie gra, pętla, tempo.
 *
 * Sam zegar chodzi w `Scene`, bo tylko tam jest `useFrame`. Ten hook trzyma
 * stan i daje refy, których zegar używa bez odczytu przez domknięcie.
 */
export function useClipPlayer() {
  const time = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [speed, setSpeed] = useState(1);

  // Zegar w `useFrame` czyta te wartości co klatkę. Przez stan widziałby je
  // z opóźnieniem jednego renderu, przez ref widzi natychmiast. Zapis w trakcie
  // renderu jest tu celowy: aktualizacja w efekcie przywróciłaby dokładnie to
  // opóźnienie, przed którym ten ref chroni.
  const flags = useRef({ playing, loop, speed });
  // eslint-disable-next-line react-hooks/refs
  flags.current = { playing, loop, speed };
  // Eksport wideo (spec 2026-10-02, D10): na czas renderu player stoi, a czas ustawia eksport
  // klatka po klatce — ta flaga mówi scenie „to jednak odtwarzanie” (bezwładność w `Flyer`).
  const exporting = useRef(false);

  // Postój na klatkach z rysunkiem: `stops` ustawia `useDrawing`, `left` = ile jeszcze stać (odlicza `Scene`).
  const hold = useRef({ stops: [], left: 0 });

  const seek = useCallback((t) => {
    time.current = t;
    hold.current.left = 0;
  }, []);

  const stop = useCallback(() => {
    hold.current.left = 0;
    setPlaying(false);
  }, []);
  const start = useCallback(() => setPlaying(true), []);

  return {
    time,
    flags,
    exporting,
    hold,
    playing,
    loop,
    speed,
    toggle: useCallback(() => {
      hold.current.left = 0;
      setPlaying((p) => !p);
    }, []),
    stop,
    start,
    setLoop,
    setSpeed,
    seek,
  };
}
