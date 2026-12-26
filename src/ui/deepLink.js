/**
 * Link prosto do rekordu w publicznym playerze (`?pose=<slug>` itd.) — z plakatu „Zobacz w 3D”
 * na made4.pl (server/www/home.py, PARAMS) i z relacji na Instagramie.
 */
import { lang, langOf } from '../i18n.js';

const TYPES = ['pose', 'track', 'figure', 'sequence'];

/** Link ze strony made4.pl (`&player=1`): widok oglądającego także dla zalogowanego instruktora. */
export const forcedViewer = (search) => new URLSearchParams(search).get('player') === '1';

export function parse(search) {
  const params = new URLSearchParams(search);
  const type = TYPES.find((t) => params.get(t));
  return type ? { type, slug: params.get(type) } : null;
}

/** Adres rekordu w playerze: `player=1` zostaje, żeby zalogowany po odświeżeniu nie wpadł do studia. */
export const viewerQuery = (type, slug, search) =>
  `?${new URLSearchParams({ [type]: slug, ...(forcedViewer(search) && { player: '1' }), ...(langOf(search) === 'en' && { lang: 'en' }) })}`;

/** Ten sam widok w drugim języku (przełącznik PL / EN w playerze). */
export function otherLanguageQuery(search) {
  const params = new URLSearchParams(search);
  if (langOf(search) === 'en') params.delete('lang');
  else params.set('lang', 'en');
  return `?${params}`;
}

/** „Umów zajęcia” z playera: formularz na stronie, źródło zapisze się przy zgłoszeniu. */
export function bookingUrl(slug, to = lang) {
  const params = new URLSearchParams({ utm_source: 'tunnel.lab', utm_medium: 'player' });
  if (slug) params.set('utm_content', slug);
  return `https://made4.pl/${to === 'en' ? 'en/' : ''}?${params}#zgloszenie`;
}

/** Powrót z playera do biblioteki na made4.pl, na rozdział pozycji (Belly, Back, Side → Horizontal). */
export function libraryUrl(orientation, to = lang) {
  const chapter = ['belly', 'back', 'side'].includes(orientation) ? 'horizontal' : orientation;
  return `https://made4.pl/${to === 'en' ? 'en/library' : 'biblioteka'}/${chapter ? `#${chapter}` : ''}`;
}

/** „head-down” → „Head down”, jak w bibliotece na stronie. */
export const orientationLabel = (orientation = '') =>
  orientation.charAt(0).toUpperCase() + orientation.slice(1).replace('-', ' ');
