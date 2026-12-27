// Podgląd karty na żywo (templates/www/_podglad.html). To, co wpisuje klient, trafia na kartę tylko
// przez textContent. Bez tego skryptu formularz działa tak samo, a czasu pilnuje serwer.
import { fit, mount } from './karta.js?v=s7';

const form = document.querySelector('[data-karta-form]');
const root = mount(form.querySelector('.podglad'), 730);
const slot = root.querySelector('.karta');
const plural = new Intl.PluralRules('pl'), MINUTES = { one: 'minuta', few: 'minuty' };
const value = (name) => form.elements[name]?.value ?? '';
let key, own; // karta na ekranie i jej teksty na wypadek pustych pól

const cardOf = (design) => form.querySelector(`[data-karta^="${design}-${value('occasion')}"]`);

function show() {
  // Karta na jedną okazję znika przy pozostałych; wybrana ustępuje wtedy pierwszej z listy.
  const designs = [...form.querySelectorAll('[name="design"]')];
  designs.forEach((d) => { d.closest('label').hidden = !cardOf(d.value); });
  const free = (d) => cardOf(d.value);
  if (!cardOf(value('design'))) (designs.find((d) => d.defaultChecked && free(d)) ?? designs.find(free) ?? {}).checked = true;
  const card = cardOf(value('design'));
  if (!card) return;
  const parts = () => [slot.querySelector('.k-imie p'), slot.querySelector('.k-slowa p')];
  if (key !== card.dataset.karta) {
    key = card.dataset.karta;
    slot.replaceChildren(card.content.cloneNode(true));
    own = parts().map((p) => p?.textContent);
  }
  const [name, wishes] = parts();
  form.querySelector('[data-stary]').hidden = !!name;
  if (!name) return; // dzisiejsze wzory: sam obraz
  const typed = form.elements.bearer?.checked ? '' : value('recipient').trim();
  name.textContent = typed || own[0];
  name.parentElement.classList.toggle('k-imie--brak', !typed);
  wishes.textContent = value('wishes').trim().replace(/\s*\n\s*/g, '\n') || own[1];
  const time = slot.querySelector('.k-czas').firstChild; // sam tekst: układ z boku chowa „w tunelu”
  const n = value('minutes');
  if (n) time.data = time.data.replace(/\d+ minut\S*/, `${n} ${MINUTES[plural.select(n)] ?? 'minut'}`);
  const until = slot.querySelector('dl dd');
  if (value('valid_until')) until.textContent = value('valid_until').split('-').reverse().join('.');
  fit(root);
  document.fonts.ready.then(() => fit(root)); // polskie litery dociągają drugi plik fontu
}

// Okazja ze stałym czasem (AFF, dla dwojga) zostawia jeden kafel; powrót oddaje wcześniejszy wybór.
const fixed = JSON.parse(form.dataset.fixed || '{}');
const times = [...form.querySelectorAll('[name="minutes"][type="radio"]')]; // w panelu zwykłe pole
let free = '10';
function sync() {
  const only = fixed[value('occasion')];
  times.forEach((t) => {
    const mine = only ? +t.value === only : +t.value !== fixed.pair;
    t.closest('label').hidden = !mine;
    if (only ? mine : t.value === free) t.checked = true;
  });
  show();
}

form.addEventListener('input', (e) => {
  if (e.target.name === 'minutes') free = e.target.value;
  if (e.target.name === 'occasion') sync();
  else show();
});
root.querySelector('link').addEventListener('load', show);
// Także po „wstecz”, gdy przeglądarka przywraca wpisane pola już po starcie skryptu.
addEventListener('pageshow', () => {
  if (!fixed[value('occasion')]) free = value('minutes') === String(fixed.pair) ? '10' : value('minutes');
  sync();
});
