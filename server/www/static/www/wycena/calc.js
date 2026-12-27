/**
 * Rachunki wyceny lotów (`/wycena/`). Stawki w kształcie `QuoteSettings.as_dict()`.
 * Rozliczenie gotówkowe (Rafał 7.12): bez VAT i podatku; zysk = przychód − koszt tunelu.
 *
 * Czas w tunelu kosztuje według cennika tunelu: od `packageHours` stawka pakietu
 * (`packagePrice` za `packageHours`), krócej stawka standardowa `tunnelHour`.
 * - `separate`: klient płaci czas po cenie tunelu + coaching `coachHour` za każdą godzinę;
 * - `coached`: klient płaci `coached10` za każde 10 minut, czas opłaca Rafał.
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

/**
 * Cena czasu w tunelu za `T` minut: pakiet od `packageHours` (z drobną tolerancją), krócej stawka
 * standardowa. Tuż pod progiem cały pakiet bywa tańszy niż minuty po stawce: wtedy kupuję pakiet.
 */
export function tunnelPrice(T, r) {
  const h = T / 60;
  if (r.packageHours > 0 && h >= r.packageHours - 1e-6) {
    return { price: h * (r.packagePrice / r.packageHours), pkg: true };
  }
  const standard = h * r.tunnelHour;
  return r.packageHours > 0 && r.packagePrice < standard
    ? { price: r.packagePrice, pkg: true }
    : { price: standard, pkg: false };
}

export function option({ people, minutes, flightLen, mode }, r) {
  const T = Math.max(0, people) * Math.max(0, minutes);
  const tunnel = tunnelPrice(T, r);
  const coachHours = T / 60;
  let gross;
  let parts = null;
  if (mode === 'separate') {
    parts = { time: tunnel.price, coaching: coachHours * r.coachHour, coachHours, pkg: tunnel.pkg };
    gross = parts.time + parts.coaching;
  } else {
    gross = (T / 10) * r.coached10;
  }
  return {
    people, minutes, T, flights: flights(minutes, flightLen),
    gross,
    perPerson: people > 0 ? gross / people : 0,
    perMinute: T > 0 ? gross / T : 0,
    parts, cost: tunnel.price, pkg: tunnel.pkg, profit: gross - tunnel.price,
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
