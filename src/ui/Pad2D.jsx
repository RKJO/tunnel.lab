import { useRef } from 'react';

/**
 * Pole 2D: dwa kąty naraz, jednym palcem.
 *
 * Dla miednicy i tułowia suwak po suwaku nie oddaje ruchu, którym mówi instruktor: „kółko
 * biodrami” to jednoczesna zmiana przodo-/tyłopochylenia i unoszenia biodra, a „więcej łuku,
 * lekko w prawo” to łuk i skłon. Na polu kropka = para kątów; przeciągnięcie rysuje kółko.
 *
 * Pole nie wie, co ustawia: dostaje dwie osie `{ label, min, max, lo, hi, value }` (lo/hi to
 * podpisy końców) i oddaje `onChange(x, y)` w stopniach. Opcjonalne `norm` / `athl` na osi
 * ([min, max]) rysują pasma: szare = norma, bursztynowe = ponad normą (wysportowany flyer),
 * reszta pola = poza zakresem. Pasma tylko pokazują — niczego nie obcinają.
 *
 * Klawiatura: strzałki po 1°, z Shiftem po 5°. Fokus na całym polu (`role="slider"` nie
 * oddaje dwóch osi, więc opis idzie przez `aria-label` i `aria-valuetext`).
 */
export function Pad2D({ title, x, y, onChange, size = 128 }) {
  const ref = useRef(null);
  // Ramka pola zmierzona przy dotknięciu i trzymana do końca gestu. Pierwsza zmiana pozy potrafi
  // przebudować pasek (np. znika karta startowa nad zakładką) i pole przesuwa się o kilkadziesiąt
  // pikseli pod palcem — z żywą ramką kropka uciekała wtedy w róg.
  const dragRect = useRef(null);

  const pct = (v, a, b) => Math.max(0, Math.min(100, ((v - a) / (b - a)) * 100));
  const fromPointer = (e) => {
    const r = dragRect.current ?? ref.current.getBoundingClientRect();
    const fx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const fy = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    onChange(Math.round(x.min + fx * (x.max - x.min)), Math.round(y.max - fy * (y.max - y.min)));
  };

  const onPointerDown = (e) => {
    // Tylko główny przycisk; prawy ma zostać dla menu przeglądarki.
    if (e.button !== 0) return;
    // Fokus bez przewijania: domyślny fokus przy kliknięciu przewija panel tak, żeby pole było
    // widoczne w całości, i pole ucieka spod palca w trakcie gestu (kropka lądowała w rogu).
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    dragRect.current = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    fromPointer(e);
  };
  const onPointerMove = (e) => {
    if (dragRect.current) fromPointer(e);
  };
  const onPointerUp = (e) => {
    dragRect.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const onKeyDown = (e) => {
    const step = e.shiftKey ? 5 : 1;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (!d) return;
    e.preventDefault();
    onChange(clamp(x.value + d[0], x), clamp(y.value + d[1], y));
  };

  const band = (ax, range) => (range ? [pct(range[0], ax.min, ax.max), pct(range[1], ax.min, ax.max)] : null);
  const bx = { norm: band(x, x.norm), athl: band(x, x.athl) };
  const by = { norm: band(y, y.norm), athl: band(y, y.athl) };
  // Oś Y rośnie w górę, a CSS liczy od góry — stąd 100 − …
  const rect = (hx, hy) =>
    hx && hy
      ? { left: `${hx[0]}%`, width: `${hx[1] - hx[0]}%`, top: `${100 - hy[1]}%`, height: `${hy[1] - hy[0]}%` }
      : null;
  const athl = rect(bx.athl, by.athl);
  const norm = rect(bx.norm, by.norm);

  const valuetext = `${y.label} ${fmt(y.value)}, ${x.label} ${fmt(x.value)}`;

  return (
    <div className="pad" style={{ '--pad-size': `${size}px` }}>
      {title && <span className="pad__title">{title}</span>}
      <span className="pad__edge pad__edge--top">{y.hi}</span>
      <div
        ref={ref}
        className="pad__field"
        tabIndex={0}
        role="group"
        aria-label={`${title ?? 'Pole'}: ${y.label} i ${x.label}. Przeciągnij albo użyj strzałek.`}
        aria-description={valuetext}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        {athl && <span className="pad__band pad__band--athl" style={athl} />}
        {norm && <span className="pad__band pad__band--norm" style={norm} />}
        <span className="pad__axis pad__axis--h" style={{ top: `${100 - pct(0, y.min, y.max)}%` }} />
        <span className="pad__axis pad__axis--v" style={{ left: `${pct(0, x.min, x.max)}%` }} />
        <span
          className="pad__dot"
          style={{ left: `${pct(x.value, x.min, x.max)}%`, top: `${100 - pct(y.value, y.min, y.max)}%` }}
        />
      </div>
      <span className="pad__edge pad__edge--bottom">{y.lo}</span>
      <span className="pad__edges">
        <span>{x.lo}</span>
        <span>{x.hi}</span>
      </span>
      <span className="pad__readout">
        <span>
          {y.label} <em className={zoneClass(y)}>{fmt(y.value)}</em>
        </span>
        <span>
          {x.label} <em className={zoneClass(x)}>{fmt(x.value)}</em>
        </span>
      </span>
    </div>
  );
}

const clamp = (v, { min, max }) => Math.min(max, Math.max(min, v));
const fmt = (v) => {
  const r = Math.round(v * 10) / 10;
  return `${r > 0 ? '+' : ''}${r}°`;
};
const within = (v, r) => r && v >= r[0] && v <= r[1];
/** Kolor liczby: norma / ponad normą / poza zakresem. Bez pasm — neutralny. */
const zoneClass = (ax) => {
  if (!ax.norm && !ax.athl) return '';
  if (within(ax.value, ax.norm)) return '';
  if (within(ax.value, ax.athl)) return 'pad__num--athl';
  return 'pad__num--out';
};
