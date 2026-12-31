import { Component, lazy, Suspense, useLayoutEffect } from 'react';
import { Backdrop } from './Backdrop.jsx';
import { TunnelScenery } from './TunnelScenery.jsx';
import { ROOM_HALLS, SKY_FALLBACK } from './sky.js';

/*
 * Leniwie (D13): widz tunelu nie pobiera ani kodu nieba, ani jego danych (teren i tekstury to kilka MB).
 * Gdy coś się nie wczyta — stara karta po wdrożeniu (`rsync --delete` usuwa stary hash z serwera) albo
 * słaba sieć na telefonie — zostaje samo tło w kolorze horyzontu. Bez tego błąd importu wywracał całe
 * studio razem z niezapisanymi zmianami; przeładowanie strony przywraca pełne Niebo.
 */
const SkyFallback = () => <Backdrop color={SKY_FALLBACK} />;

/**
 * Sygnał dla ekranu wczytywania (`SceneLoader`): Niebo stoi już na scenie albo zastąpiło je tło zastępcze
 * (`SkyBoundary`). Leży w Suspense OBOK Nieba, więc montuje się dopiero, gdy Niebo się rozwiąże; odmontowanie
 * (inna sceneria, błąd) zdejmuje sygnał, żeby kolejne wejście w Niebo zaczynało od „niegotowe”.
 * Efekt layout, nie zwykły: gdy już pokazane Niebo znów dociąga dane (np. teren większego poziomu po obrocie
 * telefonu), React chowa jego drzewo i uruchamia tylko sprzątanie efektów layout — zwykły efekt zostawiłby
 * sygnał „gotowe" przy gołym tle zastępczym.
 */
function SkyDone({ onDone }) {
  useLayoutEffect(() => {
    onDone?.(true);
    return () => onDone?.(false);
  }, [onDone]);
  return null;
}

const SkyScenery = lazy(() => import('./SkyScenery.jsx'));
const HallRoom = lazy(() => import('./HallRoom.jsx').then((m) => ({ default: m.HallRoom })));
const StudioScenery = lazy(() => import('./StudioScenery.jsx').then((m) => ({ default: m.StudioScenery })));

/** Łapie błąd kodu ALBO danych Nieba i sal (`lazy` i `useLoader` rzucają w renderze) — jedna droga na oba. */
class SkyBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? (
      <>
        {this.props.fallback ?? <SkyFallback />}
        <SkyDone onDone={this.props.onDone} />
      </>
    ) : (
      this.props.children
    );
  }
}

/**
 * Świat wokół flyerów (spec 2026-10-07). Flyerzy, Tory, uchwyty i kamera nie wiedzą nic
 * o otoczeniu — zmienia się tylko to, co tu.
 */
export function Scenery({ scenery, showShell, showCompetition, flyers, player, lite, onSkyDone, entry = null, onPlane }) {
  if (scenery.kind !== 'sky') {
    const props = { showShell, showCompetition, light: scenery.light };
    if (!ROOM_HALLS.includes(scenery.hall)) return <TunnelScenery {...props} hall={scenery.hall} />;
    // `key`: błąd jednej sali nie zostaje przy następnej. Gdy plik się nie wczyta, stoi sama komora.
    return (
      <SkyBoundary key={scenery.hall} onDone={onSkyDone} fallback={<TunnelScenery {...props} hall="none" />}>
        <Suspense fallback={<Backdrop color="#0a0908" />}>
          {scenery.hall === 'studio' ? <StudioScenery {...props} sides={scenery.sides} /> : <HallRoom {...props} hall={scenery.hall} />}
          <SkyDone onDone={onSkyDone} />
        </Suspense>
      </SkyBoundary>
    );
  }
  return (
    <SkyBoundary onDone={onSkyDone}>
      {/* Fallback w kolorze horyzontu — bez czarnego mignięcia; na czas wczytywania zakrywa go ekran `SceneLoader`. */}
      <Suspense fallback={<SkyFallback />}>
        <SkyScenery flyers={flyers} player={player} lite={lite} clouds={scenery.clouds} entry={entry} onPlane={onPlane} />
        <SkyDone onDone={onSkyDone} />
      </Suspense>
    </SkyBoundary>
  );
}
