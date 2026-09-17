/*
 * Testy sedna `useHistory`: CO liczy się jako jeden krok cofnięcia.
 *
 * Hook chodzi na prawdziwym Reakcie (react-test-renderer), nie na atrapie
 * hooków — StrictMode woła aktualizatory stanu dwa razy i dokładnie ta
 * własność ma tu swoją kontrolę. Czas sklejania jest wstrzykiwany przez
 * podmianę `Date.now`, żeby test nie zależał od zegara maszyny.
 */
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { create, act } from 'react-test-renderer';
import { useHistory } from './useHistory.js';

// react-test-renderer wymaga jawnej zgody na `act` poza środowiskiem testowym DOM.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const realNow = Date.now;
let now = 1_000_000;
beforeEach(() => {
  now = 1_000_000;
  Date.now = () => now;
});
afterEach(() => {
  Date.now = realNow;
});

/**
 * Montuje hook w StrictMode i oddaje uchwyt z zawsze świeżym wynikiem.
 * StrictMode celowo: podwójne wywołania renderu i aktualizatorów mają nie
 * zostawiać podwójnych wpisów w historii.
 */
function renderHistory(initial, options) {
  let latest;
  function Probe() {
    latest = useHistory(initial, options);
    return null;
  }
  let renderer;
  act(() => {
    renderer = create(React.createElement(React.StrictMode, null, React.createElement(Probe)));
  });
  return {
    get current() {
      return latest;
    },
    act: (fn) => act(() => fn(latest)),
    unmount: () => act(() => renderer.unmount()),
  };
}

test('commit zostawia wpis, undo wraca, redo ponawia', () => {
  const h = renderHistory({ n: 0 });
  h.act((api) => api.commit({ n: 1 }));
  assert.equal(h.current.value.n, 1);
  assert.equal(h.current.canUndo, true);

  h.act((api) => api.undo());
  assert.equal(h.current.value.n, 0);
  assert.equal(h.current.canRedo, true);

  h.act((api) => api.redo());
  assert.equal(h.current.value.n, 1);
  h.unmount();
});

test('zmiany tej samej kontrolki w oknie sklejania sa jednym krokiem', () => {
  const h = renderHistory({ n: 0 });
  h.act((api) => api.commit({ n: 1 }, 'suwak'));
  now += 100;
  h.act((api) => api.commit({ n: 2 }, 'suwak'));
  now += 100;
  h.act((api) => api.commit({ n: 3 }, 'suwak'));

  h.act((api) => api.undo());
  // Jeden Ctrl+Z cofa cale przeciagniecie suwaka, nie jeden waypoint ruchu.
  assert.equal(h.current.value.n, 0);
  assert.equal(h.current.canUndo, false);
  h.unmount();
});

test('po uplywie okna ta sama kontrolka zaczyna nowy wpis (kontrola negatywna)', () => {
  const h = renderHistory({ n: 0 });
  h.act((api) => api.commit({ n: 1 }, 'suwak'));
  now += 401; // tuz za oknem COALESCE_MS
  h.act((api) => api.commit({ n: 2 }, 'suwak'));

  h.act((api) => api.undo());
  assert.equal(h.current.value.n, 1);
  h.act((api) => api.undo());
  assert.equal(h.current.value.n, 0);
  h.unmount();
});

test('inna kontrolka zaczyna nowy wpis nawet w oknie sklejania', () => {
  const h = renderHistory({ n: 0 });
  h.act((api) => api.commit({ n: 1 }, 'lokiec'));
  h.act((api) => api.commit({ n: 2 }, 'kolano'));

  h.act((api) => api.undo());
  assert.equal(h.current.value.n, 1);
  h.unmount();
});

test('gest przeciagania sklejony w jeden wpis niezaleznie od liczby waypointów', () => {
  const h = renderHistory({ n: 0 });
  h.act((api) => api.beginGesture());
  for (let i = 1; i <= 30; i += 1) {
    h.act((api) => api.commit({ n: i }));
  }
  h.act((api) => api.endGesture());

  assert.equal(h.current.value.n, 30);
  h.act((api) => api.undo());
  assert.equal(h.current.value.n, 0);
  assert.equal(h.current.canUndo, false);
  h.unmount();
});

test('klik bez ruchu (gest bez commitow) nie zostawia wpisu', () => {
  const h = renderHistory({ n: 0 });
  h.act((api) => api.beginGesture());
  h.act((api) => api.endGesture());
  assert.equal(h.current.canUndo, false);
  h.unmount();
});

test('po gescie ta sama kontrolka zaczyna nowy wpis mimo okna sklejania', () => {
  const h = renderHistory({ n: 0 });
  h.act((api) => api.commit({ n: 1 }, 'suwak'));
  h.act((api) => api.beginGesture());
  h.act((api) => api.commit({ n: 2 }));
  h.act((api) => api.endGesture());
  h.act((api) => api.commit({ n: 3 }, 'suwak'));

  h.act((api) => api.undo());
  assert.equal(h.current.value.n, 2);
  h.unmount();
});

test('replace zmienia stan bez wpisu w historii', () => {
  const h = renderHistory({ n: 0, poseId: 'belly' });
  h.act((api) => api.replace((v) => ({ ...v, poseId: 'back' })));
  assert.equal(h.current.value.poseId, 'back');
  assert.equal(h.current.canUndo, false);
  h.unmount();
});

test('commit bez realnej zmiany (ta sama tozsamosc) nie zostawia wpisu', () => {
  const h = renderHistory({ n: 0 });
  h.act((api) => api.commit((v) => v));
  assert.equal(h.current.canUndo, false);
  h.unmount();
});

test('nowa edycja kasuje przyszlosc redo', () => {
  const h = renderHistory({ n: 0 });
  h.act((api) => api.commit({ n: 1 }, 'a'));
  h.act((api) => api.undo());
  h.act((api) => api.commit({ n: 9 }, 'b'));
  assert.equal(h.current.canRedo, false);
  assert.equal(h.current.value.n, 9);
  h.unmount();
});

test('limit przycina najstarsze wpisy', () => {
  const h = renderHistory({ n: 0 }, { limit: 3 });
  for (let i = 1; i <= 6; i += 1) {
    now += 500; // poza oknem sklejania: kazdy commit to osobny wpis
    h.act((api) => api.commit({ n: i }, 'suwak'));
  }
  h.act((api) => api.undo());
  h.act((api) => api.undo());
  h.act((api) => api.undo());
  // Trzy wpisy wstecz to n=3; starsze zostaly przyciete.
  assert.equal(h.current.value.n, 3);
  assert.equal(h.current.canUndo, false);
  h.unmount();
});

test('StrictMode nie podwaja wpisow (kontrola czystosci aktualizatora)', () => {
  // Sam StrictMode jest juz w renderHistory; ten test mierzy skutek wprost:
  // jeden commit -> dokladnie jeden krok cofniecia.
  const h = renderHistory({ n: 0 });
  h.act((api) => api.commit({ n: 1 }, 'x'));
  h.act((api) => api.undo());
  assert.equal(h.current.value.n, 0);
  assert.equal(h.current.canUndo, false);
  assert.equal(h.current.canRedo, true);
  h.unmount();
});
