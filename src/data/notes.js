/** Uwagi do rekordów (`server/library/notes.py`): moment lotu słowami i uwagi jednego rekordu. */

/** Sekundy na osi czasu, z dziesiątą, bo ułożenie zmienia się w ułamku sekundy: 63.24 → „1:03,2”. */
export function sayTime(t) {
  const tenths = Math.round(Math.max(0, t) * 10);
  const s = Math.floor(tenths / 10);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')},${tenths % 10}`;
}

/** Uwagi rekordu: najpierw otwarte, a w grupie według momentu lotu. */
export const notesOf = (notes, kind, slug) =>
  notes.filter((n) => n.kind === kind && n.slug === slug).sort((a, b) => Boolean(a.done) - Boolean(b.done) || (a.t ?? -1) - (b.t ?? -1));

const KIND = { poses: 'Pozycja', clips: 'Tor', formations: 'Figura', sequences: 'Sekwencja' };

/** Jedna uwaga w linii do rozmowy: „#12 T57 Tor „Snake” 0:03,2 (Centreline): nogi za nisko”. */
export const noteLine = (n) =>
  `#${n.id} ${n.number} ${KIND[n.kind]} „${n.name}”${n.t == null ? '' : ` ${sayTime(n.t)}`}${n.view ? ` (${n.view})` : ''}: ${n.text}`;
