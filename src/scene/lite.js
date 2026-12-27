/**
 * Lżejszy obraz dla testów w przeglądarce (`playwright.config.js`): połowa rozdzielczości, bez cieni i wygładzania
 * krawędzi. Bez karty graficznej klatka kosztuje wtedy ok. 5 razy mniej. Widz i instruktor tego nie włączają.
 */
export const LITE = globalThis.localStorage?.getItem('tunnel.render') === 'lite';
