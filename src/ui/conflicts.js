/**
 * Odmowy 409 z serwera jako zdanie dla instruktora (A2, E6). `body` — treść
 * odpowiedzi (`server/library/views.py`, `blocked()`), `ctx` — listy z biblioteki
 * do nazw. Cudzych rekordów zwykle nie ma na liście (nieopublikowane) albo nie są
 * nasze — nazywamy tylko własne, resztę liczymy.
 */
function split(slugs, list = []) {
  const own = [];
  let others = 0;
  for (const slug of slugs ?? []) {
    const rec = list.find((r) => r.id === slug);
    if (rec && rec.mine !== false) own.push(`„${rec.label ?? slug}"`);
    else others += 1;
  }
  return { own, others };
}

function inSequences(slugs, sequences) {
  const { own, others } = split(slugs, sequences);
  const parts = [];
  if (own.length) parts.push(`w Sekwencjach ${own.join(', ')}`);
  if (others) parts.push(`w ${others} ${others === 1 ? 'cudzej Sekwencji' : 'cudzych Sekwencjach'}`);
  return parts.join(' i ');
}

const plainList = ({ own, others }) => [...own, ...(others ? [`${others} cudzych`] : [])].join(', ');

export function conflictMessage(kind, body, { tracks = [], formations = [], sequences = [], records = [] } = {}) {
  switch (kind) {
    case 'pose-delete': {
      if (body?.locked) return 'Nie można usunąć — Pozycja jest zablokowana przez admina.';
      const clips = split(body?.clips, tracks);
      const parts = [];
      if (clips.own.length || clips.others) parts.push(`w torach: ${plainList(clips)}`);
      if ((body?.sequences ?? []).length) parts.push(`w lokalnych wersjach kroków: ${inSequences(body.sequences, sequences)}`);
      return `Nie można usunąć — pozycja jest użyta ${parts.join('; ')}.`;
    }
    case 'track-delete':
      return `Nie można usunąć — Tor jest w Figurach: ${plainList(split(body?.formations, formations))}.`;
    case 'figure-delete':
      return `Nie można usunąć — Figura jest ${inSequences(body?.sequences, sequences)}. Usuń najpierw jej kroki.`;
    case 'figure-count':
      return `Nie zapisano — Figura jest ${inSequences(body?.sequences, sequences)}. Zmiana liczby flyerów by je zepsuła; ten wariant zapisz pod nową nazwą.`;
    case 'copy': {
      const mine = records.find((r) => r.id === body?.slug);
      return `Masz już kopię „${mine?.label ?? body?.slug ?? ''}" — edytuj ją zamiast robić drugą.`;
    }
    default:
      return body?.detail ?? 'Serwer odmówił zmiany.';
  }
}
