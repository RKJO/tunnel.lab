/* Ikony publicznego playera (makieta 25.12). Ogólne to Lucide (ISC), wklejone jak na stronie made4.pl — bez zależności. */

/** Sześcian z zaznaczoną ścianą: skąd patrzy kamera. */
const cube = (face) => (
  <>
    <path fill="currentColor" stroke="none" d={face} />
    <path d="M12 2.5 20.5 7.2v9.6L12 21.5 3.5 16.8V7.2ZM3.5 7.2 12 12l8.5-4.8M12 12v9.5" />
  </>
);

const PATHS = {
  camera: <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5M4 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z" />,
  plane: <path d="M2 13h7l3 6h2l-1-6h6l2 2h1l-1-4 1-4h-1l-2 2h-6l1-6h-2L9 9H4L2 13z" />,
  scenery: <path d="m8 3 4 8 5-5 5 15H2L8 3z" />,
  library: <path d="M4 19.5V5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1 0-4h14M9 7h7" />,
  follow: <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0" />,
  check: <path d="M20 6 9 17l-5-5" />,
  fix: <path d="M12 20h9M16.4 3.6a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />,
  photo: <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3ZM9 13a3 3 0 1 0 6 0 3 3 0 1 0-6 0" />,
  reel: <path d="M7 2.5h10a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2ZM10 8.5v7l5.5-3.5Z" />,
  globe: <path d="M2.5 12a9.5 9.5 0 1 0 19 0 9.5 9.5 0 1 0-19 0M2.5 12h19M12 2.5c5 5 5 14 0 19M12 2.5c-5 5-5 14 0 19" />,
  // Narzędzia rysowania (`DrawTools`).
  arrow: <path d="M4 20 20 4M10 4h10v10" />,
  turn: <path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5" />,
  pen: <path d="M3 17c4-9 7-9 8-4s4 5 10-6" />,
  undo: <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
  down: <path d="m6 9 6 6 6-6" />,
  layers: (
    <path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83ZM22 17.65l-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65M22 12.65l-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" />
  ),
  light: <path d="M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4" />,
  wind: <path d="M12.8 19.6A2 2 0 1 0 14 16H2M17.5 8a2.5 2.5 0 1 1 2 4H2M9.8 4.4A2 2 0 1 1 11 8H2" />,
  back: <path d="m15 18-6-6 6-6" />,
  next: <path d="m9 18 6-6-6-6" />,
  // SVG, nie glif: „▶” iOS potrafi narysować jako kolorowe emoji.
  play: <path fill="currentColor" d="M7 4v16l13-8z" />,
  pause: <path fill="currentColor" d="M7 4h3v16H7zM15 4h3v16h-3z" />,
  hand: (
    <path d="M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
  ),
  free: (
    <path d="M16.466 7.5C15.643 4.237 13.952 2 12 2 9.239 2 7 6.477 7 12s2.239 10 5 10c.342 0 .677-.069 1-.2M15.194 13.707l3.814 1.86-1.86 3.814M19 15.57c-1.804.885-4.274 1.43-7 1.43-5.523 0-10-2.239-10-5s4.477-5 10-5c4.838 0 8.873 1.718 9.8 4" />
  ),
  front: cube('M3.5 7.2 12 12v9.5L3.5 16.8Z'),
  side: cube('M20.5 7.2 12 12v9.5l8.5-4.7Z'),
  top: cube('M12 2.5 20.5 7.2 12 12 3.5 7.2Z'),
  // Komora z góry i linia, na której stoi sędzia.
  sideline: <path d="M2.5 12a9.5 9.5 0 1 0 19 0 9.5 9.5 0 1 0-19 0M17 4v16" />,
  centreline: <path d="M2.5 12a9.5 9.5 0 1 0 19 0 9.5 9.5 0 1 0-19 0M12 2.5v19" />,
  // Komora na postumencie.
  studio: <path d="M7 4a5 1.7 0 1 0 10 0A5 1.7 0 1 0 7 4v10a5 1.7 0 0 0 10 0V4M6 17.5h12l2.5 4h-17Z" />,
  // Siedzisko z oparciem.
  lobby: <path d="M3 5a9 3 0 1 0 18 0A9 3 0 1 0 3 5v14a9 3 0 0 0 18 0V5" />,
  // Publiczność.
  event: <path d="M9 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M7 20v-3a5 5 0 0 1 10 0v3M2 9.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M18 9.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M1.5 18v-1.5A3 3 0 0 1 4 13.6M22.5 18v-1.5A3 3 0 0 0 20 13.6" />,

  sky: <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />,
  glass: <path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 11l4-4M9 16l7-7" />,
  lines: <path d="M8 2v20M2 9h20M5.5 9a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0" />,
  // Strugi opływające ciało.
  air: <path d="M9 13a3 3 0 1 0 6 0 3 3 0 1 0-6 0M8 21c-5-5-5-11-1-18M16 21c5-5 5-11 1-18M12 7V3" />,
  // Plan z góry ze strzałką.
  direction: <path d="M2.5 12a9.5 9.5 0 1 0 19 0 9.5 9.5 0 1 0-19 0M8.5 15.5l7-7M10.5 8.5h5v5" />,
  path: <path d="M3 19a3 3 0 1 0 6 0 3 3 0 1 0-6 0M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15M15 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0" />,
};

export function ViewerIcon({ name, size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
