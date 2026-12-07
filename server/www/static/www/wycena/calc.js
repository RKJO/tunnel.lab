/**
 * Rachunki wyceny lotów (`/wycena/`). Stawki w kształcie `QuoteSettings.as_dict()`, wszystkie brutto.
 * Kwoty bez zaokrągleń: zaokrągla dopiero widok (`zl`).
 */

/** Tekst z pola → liczba; przecinek jak kropka, puste i śmieci → 0. */
export const num = (text) => {
  const n = Number(String(text ?? '').trim().replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

/** Minuty na osobę → loty: `full` po `flightLen` i ewentualnie jeden krótszy `rest`. */
export function flights(minPerPerson, flightLen) {
  if (!(flightLen > 0) || !(minPerPerson > 0)) return { count: 0, full: 0, rest: 0 };
  const full = Math.floor(minPerPerson / flightLen);
  const rest = +(minPerPerson - full * flightLen).toFixed(2);
  return { count: full + (rest > 0 ? 1 : 0), full, rest };
}

export function option({ people, minutes, flightLen, mode, coachHours = null }, r) {
  const T = Math.max(0, people) * Math.max(0, minutes);
  const vat = 1 + r.vat / 100;
  let gross;
  let parts = null;
  if (mode === 'separate') {
    const hours = coachHours ?? T / 60;
    parts = { time: (T / 10) * r.time10, coaching: hours * r.coachHour, coachHours: hours };
    gross = parts.time + parts.coaching;
  } else {
    gross = (T / 10) * r.coached10;
  }
  const net = gross / vat;
  const cost = T * r.costMin;
  const costNet = cost / vat;
  const profitBeforeTax = net - costNet;
  const tax = (r.taxRate / 100) * (r.taxMode === 'liniowy' ? Math.max(0, profitBeforeTax) : net);
  return {
    people, minutes, T, flights: flights(minutes, flightLen),
    gross, net, vatAmount: gross - net,
    perPerson: people > 0 ? gross / people : 0,
    perMinute: T > 0 ? gross / T : 0,
    parts, cost, costNet, profitBeforeTax, tax, profit: profitBeforeTax - tax,
  };
}

/** Najtańsza minuta lotu; remis (do pół grosza) wygrywa więcej minut na osobę. Brak → -1. */
export function bestIndex(options) {
  let best = -1;
  options.forEach((o, i) => {
    if (!(o.T > 0)) return;
    if (best < 0) { best = i; return; }
    const b = options[best];
    const d = o.perMinute - b.perMinute;
    if (d < -0.005 || (Math.abs(d) <= 0.005 && o.minutes > b.minutes)) best = i;
  });
  return best;
}

const PLN = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: true });
export const zl = (x) => `${PLN.format(x)} zł`;
