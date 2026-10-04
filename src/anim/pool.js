/**
 * Pula i Speed Routine D2W/D4W (spec 2026-10-02, etap B). Czyste funkcje: losowanie z
 * wstrzykiwanym RNG, budowa rundy z kodów, dobór Figur z biblioteki — sprawdzane `node --test`,
 * UI (`PoolGenerator.jsx`) tylko je woła.
 */

/**
 * Kody FAI Dynamic 2026 (Annex A, katalog §3) i kody przejść, wejścia i wyjścia (spec, D4) — STAŁE:
 * na nich stoi lista Figur do nagrania (Etap C). `head` — orientacja Snake'a, od której zależą
 * przejścia i wyjście (D5). Snake/Vertical/Mixer = `enum` w schema/pool.schema.json (test pilnuje).
 * Nazwy Figur po angielsku jak w FAI, przejść po polsku (D17).
 */
export const CODES = {
  'S-1': { group: 'snake', name: 'Head-down Inface Snake', head: 'HD' },
  'S-2': { group: 'snake', name: 'Head-down Switching Snake', head: 'HD' },
  'S-3': { group: 'snake', name: 'Head-up Inface Snake', head: 'HU' },
  'S-4': { group: 'snake', name: 'Head-up Switching Snake', head: 'HU' },
  'S-5': { group: 'snake', name: 'Head-down Mixed Snake', head: 'HD' },
  'S-6': { group: 'snake', name: 'Head-up Mixed Snake', head: 'HU' },
  'S-7': { group: 'snake', name: 'Head-down Inface 360 Snake', head: 'HD' },
  'S-8': { group: 'snake', name: 'Head-up Inface 360 Snake', head: 'HU' },
  'V-1': { group: 'vertical', name: 'Back Layout' },
  'V-2': { group: 'vertical', name: 'Butterfly' },
  'V-3': { group: 'vertical', name: 'Classic' },
  'V-4': { group: 'vertical', name: 'Head-down 360°' },
  'V-5': { group: 'vertical', name: 'Head-up 360°' },
  'V-6': { group: 'vertical', name: 'Crossing Classic' },
  'V-7': { group: 'vertical', name: 'Bottom Loop' },
  'V-8': { group: 'vertical', name: 'Crossing Layout' },
  'M-1': { group: 'mixer', name: 'Head-down Inface Circles' },
  'M-2': { group: 'mixer', name: 'Head-up Inface Circles' },
  'M-3': { group: 'mixer', name: 'Mixed Circles' },
  'M-4': { group: 'mixer', name: 'Reverse Mixed Circles' },
  'M-5': { group: 'mixer', name: 'Head-down Shuffler' },
  'M-6': { group: 'mixer', name: 'Head-up Shuffler' },
  'M-7': { group: 'mixer', name: 'Mixed Shuffler' },
  'M-8': { group: 'mixer', name: 'Head-down Inface Shuffler' },
  'M-9': { group: 'mixer', name: 'Head-up Inface Shuffler' },
  ENT: { group: 'entry', name: 'Wejście' },
  'T-HD-SV': { group: 'transition', name: 'Przejście HD Snake → Vertical' },
  'T-HU-SV': { group: 'transition', name: 'Przejście HU Snake → Vertical' },
  'T-M-HD': { group: 'transition', name: 'Przejście Mixer → HD' },
  'T-M-HU': { group: 'transition', name: 'Przejście Mixer → HU' },
  'EXIT-HD': { group: 'exit', name: 'Wyjście HD' },
  'EXIT-HU': { group: 'exit', name: 'Wyjście HU' },
};

/** Grupy rundy w kolejności lotu (FAI 2.10.1). W kodzie, nie w Puli: `jsonb` gubi kolejność kluczy (D3). */
export const DRAW = ['snake', 'vertical', 'mixer'];

/** Fisher–Yates na kopii; `random` jak `Math.random` (0 ≤ x < 1). */
function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Rundy zawodów jak generator dynamicflying.com (D8): każda grupa ma worek — tasowanie bez
 * zwracania, po wyczerpaniu od nowa; grupy niezależne. Figura nie wraca, dopóki worek jej grupy
 * się nie opróżni; na styku worków może wypaść dwa razy z rzędu (jak w oryginale).
 */
export function drawRounds(groups, n, random = Math.random) {
  const bags = Object.fromEntries(DRAW.map((g) => [g, []]));
  return Array.from({ length: n }, () =>
    Object.fromEntries(
      DRAW.map((g) => {
        if (!bags[g].length) bags[g] = shuffle(groups[g], random);
        return [g, bags[g].shift()];
      })
    )
  );
}
