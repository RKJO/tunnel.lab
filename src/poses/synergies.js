import { JOINT_GROUPS } from './joints.js';
import { TUNABLE } from './tunable.js';

/**
 * Ruchy złożone tułowia — jeden suwak, kilka stawów.
 *
 * Instruktor mówi „więcej łuku”, nie „dolny kręg 20, środkowy 10, górny 5”. Ruch złożony
 * (synergia) to wektor wag na kąty kilku stawów: suwak rozkłada JEDNĄ liczbę na miednicę
 * i trzy kręgi w stałej proporcji, a pojedyncze kąty zostają do korekty.
 *
 * ## Zapis
 *
 * W bazie NIE ma synergii. Zapisane są wyłącznie kąty stawów (`joints.js`), a suwak synergii
 * jest tylko pilotem, który te kąty ustawia. Dzięki temu stare Pozycje, weryfikator, retarget
 * i eksport nie wiedzą, że synergie istnieją.
 *
 * ## Odczyt: rzut, nie stan
 *
 * Wartość suwaka to rzut bieżących kątów na wektor synergii (najmniejsze kwadraty):
 * v = Σ wᵢ·aᵢ / Σ wᵢ². Po ręcznej poprawce jednego kręgu w „Szczegółach” suwak pokazuje nową
 * wartość sam z siebie i nic się nie rozjeżdża — nie ma stanu, który trzeba by synchronizować.
 *
 * ## Ruch: przyrostowy
 *
 * Przesunięcie suwaka z v₀ na v dokłada (v − v₀)·wᵢ do każdego kąta. Ręczne odchylenia od
 * proporcji (np. klatka wypięta bardziej niż wynika z łuku) ZOSTAJĄ — suwak przesuwa cały
 * zestaw, nie wyrównuje go do wzorca. Przy kątach na zerze i v = 0 nic się nie zmienia.
 *
 * ## Proporcje
 *
 * Łuk: miednica 30 % (jako przodopochylenie, czyli ujemne `tuck`), lędźwie 45 %, środek 15 %,
 * klatka 10 % — wariant A z planu (`docs/szkielet-i-zakresy.md`), oparty o rytm
 * lędźwiowo-miedniczny (wyprost ≈ 2/3 lędźwie, 1/3 biodra). Literatura opisuje skłon na
 * stojąco, nie łuk pod strugą, więc proporcje są do zatwierdzenia przez właściciela na modelu
 * (warianty A/B/C). Zmiana proporcji NIE zmienia zapisanych Pozycji — tylko to, jak suwak
 * rozkłada kolejne ruchy.
 *
 * Skręt: lędźwie skręcają tylko 5–7°, piersiowy 40–55° (Cheek 2001, Johnson 2012) — stąd
 * 10/30/60. Miednica NIE wchodzi w skręt tułowia: jej skręt (`pelvis.spin`) to ruch nóg
 * względem klatki, osobny suwak.
 *
 * Skłon w bok: po równo z lekką przewagą dołu (L 25–35°, Th 20–25°).
 */

const ARCH_MIX = {
  A: [-0.3, 0.45, 0.15, 0.1],
  B: [-0.25, 0.25, 0.25, 0.25],
  C: [-0.15, 0.25, 0.25, 0.35],
};

/** Który rozkład łuku obowiązuje. Decyzja właściciela (plan, sekcja „Decyzje”); domyślnie A. */
export const ARCH_VARIANT = 'A';

/** Podpisy wariantów w „Szczegółach” panelu — właściciel porównuje je na modelu, zanim wybierze. */
export const ARCH_VARIANTS = {
  A: 'A · lędźwie i miednica',
  B: 'B · równo',
  C: 'C · więcej z klatki',
};

const archParts = (mix) => [
  ['pelvis', 'tuck', mix[0]],
  ['spineLower', 'arch', mix[1]],
  ['spineMid', 'arch', mix[2]],
  ['spineUpper', 'arch', mix[3]],
];

/**
 * Łuk z danym rozkładem. Panel bierze wariant z wyboru właściciela (do czasu decyzji), reszta kodu
 * `SYNERGIES['torso.arch']` z `ARCH_VARIANT`.
 *
 * `norm` / `athl`: zakres całego odcinka Th-L dla ogółu ludzi i dla wysportowanego flyera
 * (plan, „Zakresy stawów ze źródłami”: zgięcie 45–90 / 110–120, wyprost 25–30 / 60–90; miękki
 * limit z górnej części normy). Pasma tylko pokazują — nic nie obcinają.
 */
export const archSynergy = (variant = ARCH_VARIANT) => ({
  id: 'torso.arch',
  label: 'Tułów: zgięcie ↔ łuk',
  min: -120,
  max: 100,
  norm: [-90, 30],
  athl: [-120, 90],
  hint: 'dodatnie = łuk (mostek), ujemne = zaokrąglenie (koci grzbiet); rozkłada się na miednicę i 3 kręgi',
  parts: archParts(ARCH_MIX[variant]),
});

/**
 * `parts`: [grupa, kąt, waga]. Wagi sumują się (co do modułu) do 1, więc wartość suwaka
 * jest w stopniach „całego ruchu”: łuk 40 = razem 40° wyprostu rozłożone po segmentach.
 */
export const SYNERGIES = {
  'torso.arch': archSynergy(),
  'torso.twist': {
    id: 'torso.twist',
    label: 'Tułów: skręt',
    min: -80,
    max: 80,
    // Skręt Th-L: norma 30–45, wysportowani 60–70 (SNCC, Johnson 2012).
    norm: [-45, 45],
    athl: [-70, 70],
    hint: 'dodatnie = w lewo; idzie głównie przez klatkę, lędźwie skręcają tylko 5–7°',
    parts: [
      ['spineLower', 'twist', 0.1],
      ['spineMid', 'twist', 0.3],
      ['spineUpper', 'twist', 0.6],
    ],
  },
  'torso.sideBend': {
    id: 'torso.sideBend',
    label: 'Tułów: skłon w bok',
    min: -60,
    max: 60,
    // Skłon Th-L: norma 25–35, wysportowani 45–60 (DSHS, SNCC).
    norm: [-35, 35],
    athl: [-60, 60],
    hint: 'dodatnie = w prawo; po równo na trzy kręgi',
    parts: [
      ['spineLower', 'sideBend', 0.35],
      ['spineMid', 'sideBend', 0.35],
      ['spineUpper', 'sideBend', 0.3],
    ],
  },
};

export const SYNERGY_LIST = Object.values(SYNERGIES);

// Kontrola przy starcie: synergia na nieznany staw albo kąt to cichy brak ruchu w scenie.
for (const syn of SYNERGY_LIST) {
  for (const [group, angle] of syn.parts) {
    const def = JOINT_GROUPS[group];
    if (!def || !def.rot.some(([a]) => a === angle)) {
      throw new Error(`Synergia "${syn.id}": staw "${group}" nie ma kąta "${angle}".`);
    }
    if (def.mirror) {
      throw new Error(`Synergia "${syn.id}": staw "${group}" jest parzysty — synergie są tylko dla osi ciała.`);
    }
  }
}

const angleOf = (pose, group, angle) => pose.joints?.[group]?.[angle] ?? 0;

/** Rzut bieżących kątów pozy na synergię — to, co pokazuje suwak. */
export function synergyValue(pose, syn) {
  let num = 0;
  let den = 0;
  for (const [group, angle, w] of syn.parts) {
    num += w * angleOf(pose, group, angle);
    den += w * w;
  }
  return den === 0 ? 0 : num / den;
}

/**
 * Przesunięcie synergii na `value`: różnica rozkłada się po stawach wagami i trafia do nadpisań.
 *
 * `pose` to poza z już nałożonymi nadpisaniami (tak jak w `shiftGroupAngles`): dwa zdarzenia
 * suwaka przed re-renderem liczą od tej samej migawki i nie doliczają zmiany dwa razy.
 * Nie mutuje wejścia.
 */
export function setSynergy(pose, overrides, syn, value) {
  const delta = value - synergyValue(pose, syn);
  const next = JSON.parse(JSON.stringify(overrides ?? {}));
  next.joints ??= {};
  for (const [group, angle, w] of syn.parts) {
    const current = angleOf(pose, group, angle);
    // Staw zatrzymuje się na granicy własnego suwaka (jak strona przy blokadzie symetrii, `shiftGroupAngles`):
    // łuk -120 × 0,45 dałby dolnemu kręgowi -54 przy suwaku od -40 — kąt, którego żadna kontrolka nie osiąga.
    // Wartość już poza zakresem (stara Pozycja) nie jest przycinana, tylko nie rośnie dalej.
    const { min, max } = TUNABLE.find((c) => c.group === group && c.angle === angle);
    const target = round(current + delta * w);
    const kept = Math.min(Math.max(max, current), Math.max(Math.min(min, current), target));
    next.joints[group] = { ...(next.joints[group] ?? {}), [angle]: kept };
  }
  return next;
}

const round = (v) => Math.round(v * 10) / 10;
