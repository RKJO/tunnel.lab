// Formularz „Kiedy lecimy?” — czyste funkcje, bez DOM (testy: scripts/site-booking.test.mjs).
// Klucze ofert i poziomów te same co w server/www/models.py (OFFERS, LEVELS).

export const WA_NUMBER = '48531356412';
export const OFFERS = { indywidualne: 'zajęcia indywidualne', aff: 'przygotowanie do AFF', dzieci: 'lot dziecka' };
export const LEVELS = { first: 'pierwszy raz', few: 'latałem kilka razy', regular: 'latam regularnie' };

const ZONE = 'Europe/Warsaw';
const short = { weekday: 'short', day: 'numeric', month: 'short', timeZone: ZONE };
export const dayFormat = new Intl.DateTimeFormat('pl-PL', short);
export const dayFormatEn = new Intl.DateTimeFormat('en-GB', short);

export const OFFERS_EN = { indywidualne: 'one-to-one coaching', aff: 'AFF preparation', dzieci: "a child's flight" };
export const LEVELS_EN = { first: 'first time', few: 'I have flown a few times', regular: 'I fly regularly' };

// Data „YYYY-MM-DD” jako południe UTC: w Warszawie to zawsze ten sam dzień kalendarzowy.
export const noon = (iso) => new Date(`${iso}T12:00:00Z`);

/** Wiadomość WhatsApp (decyzja 11 z 20.10): puste części wypadają, wiersze łączy `\n`. */
export function waMessage({ offer, level, slot, message, name, phone, lang }) {
  const en = lang === 'en';
  const offers = en ? OFFERS_EN : OFFERS, levels = en ? LEVELS_EN : LEVELS;
  return [
    `${en ? 'Hi Rafał, I would like to book a session' : 'Cześć Rafał, chcę umówić zajęcia'}${offers[offer] ? `: ${offers[offer]}` : ''}.`,
    levels[level] && `${en ? 'Level' : 'Poziom'}: ${levels[level]}.`,
    slot && `${en ? 'Preferred time' : 'Proponowany termin'}: ${slot}.`,
    message?.trim(),
    `${name.trim()}, ${phone.trim()}`,
  ].filter(Boolean).join('\n');
}

const longDay = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: ZONE });

/** Prośba o termin z /v/KOD: czego nie wybrano, tego w wiadomości nie ma. */
export function voucherMessage({ code, place, date, time }) {
  const when = [date && longDay.format(noon(date)), time].filter(Boolean).join(', ');
  return [
    `Dzień dobry, mam voucher Made4 ${code}. Chcę umówić lot.`,
    place && `Miejsce: ${place}.`,
    when && `Proponowany termin: ${when}.`,
  ].filter(Boolean).join('\n');
}

export const waLink = (text) => `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;

/** „pt., 23 paź, 17:30” — dzień z FlySpot i godzina początku slotu. */
export const slotLabel = (date, from, lang) => `${(lang === 'en' ? dayFormatEn : dayFormat).format(noon(date))}, ${from}`;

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

/** Licznik serc na karcie „Zobacz w 3D”: „1 polubienie”, „2 polubienia”, „5 polubień”, „22 polubienia”. */
export function likesLabel(n, lang) {
  if (lang === 'en') return `${n} ${n === 1 ? 'like' : 'likes'}`;
  const few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
  return `${n} ${n === 1 ? 'polubienie' : few ? 'polubienia' : 'polubień'}`;
}
