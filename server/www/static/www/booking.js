// Formularz „Kiedy lecimy?” — czyste funkcje, bez DOM (testy: scripts/site-booking.test.mjs).
// Klucze ofert i poziomów te same co w server/www/models.py (OFFERS, LEVELS).

export const WA_NUMBER = '48531356412';
export const OFFERS = { indywidualne: 'zajęcia indywidualne', aff: 'przygotowanie do AFF', dzieci: 'lot dziecka' };
export const LEVELS = { first: 'pierwszy raz', few: 'latałem kilka razy', regular: 'latam regularnie' };

const ZONE = 'Europe/Warsaw';
export const dayFormat = new Intl.DateTimeFormat('pl-PL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: ZONE });
const isoInZone = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: ZONE });
const DAY_MS = 24 * 60 * 60 * 1000;

// Data „YYYY-MM-DD” jako południe UTC: w Warszawie to zawsze ten sam dzień kalendarzowy.
export const noon = (iso) => new Date(`${iso}T12:00:00Z`);

/** Wiadomość WhatsApp (decyzja 11 z 20.10): puste części wypadają, wiersze łączy `\n`. */
export function waMessage({ offer, level, slot, message, name, phone }) {
  return [
    `Cześć Rafał, chcę umówić zajęcia${OFFERS[offer] ? `: ${OFFERS[offer]}` : ''}.`,
    LEVELS[level] && `Poziom: ${LEVELS[level]}.`,
    slot && `Proponowany termin: ${slot}.`,
    message?.trim(),
    `${name.trim()}, ${phone.trim()}`,
  ].filter(Boolean).join('\n');
}

export const waLink = (text) => `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;

/** „pt., 23 paź, 17:30” — dzień z FlySpot i godzina początku slotu. */
export const slotLabel = (date, from) => `${dayFormat.format(noon(date))}, ${from}`;

/** Zakres `n` dni od dzisiejszej daty w Warszawie, jako parametry `/api/availability/days/`. */
export function dayRange(now, n = 14) {
  const from = isoInZone.format(now);
  const to = new Date(noon(from).getTime() + (n - 1) * DAY_MS).toISOString().slice(0, 10);
  return { from, to };
}

/** Body `POST /api/inquiries/`: pola formularza, slot albo wpisany termin, UTM z adresu wejścia. */
export function inquiryBody(fields, slot, search, referrer) {
  const body = {
    name: fields.name.trim(),
    phone: fields.phone.trim(),
    level: LEVELS[fields.level] ? fields.level : '',
    offer: OFFERS[fields.offer] ? fields.offer : '',
    message: (fields.message || '').trim(),
    website: fields.website || '',
  };
  if (slot) {
    body.slot_date = slot.date;
    body.slot_from = slot.from;
  } else if (fields.preferred?.trim()) {
    body.preferred = fields.preferred.trim();
  }
  const params = new URLSearchParams(search);
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
    const value = params.get(key);
    if (value) body[key] = value.slice(0, 200);
  }
  if (referrer) body.referrer = referrer.slice(0, 200);
  return body;
}
