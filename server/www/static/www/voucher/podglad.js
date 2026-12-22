// Podgląd karty na żywo (templates/www/_podglad.html). To, co wpisuje klient, trafia na kartę tylko
// przez textContent. Bez tego skryptu formularz działa tak samo, a czasu pilnuje serwer.
import { fit } from './karta.js?v=s3';

const form = document.querySelector('[data-karta-form]');
const host = form.querySelector('.podglad');
// Starsza przeglądarka zostawia shadow DOM jako zwykły <template>.
const plain = host.querySelector('template');
if (plain) host.attachShadow({ mode: 'open' }).append(plain.content);
const root = host.shadowRoot;
const slot = root.querySelector('.karta');
const value = (name) => form.elements[name]?.value ?? '';
let key, own; // karta na ekranie i jej teksty na wypadek pustych pól

function show() {
  const card = form.querySelector(`[data-karta^="${value('design')}-${value('occasion')}"]`);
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
  const typed = value('recipient').trim();
  name.textContent = typed || own[0];
  name.parentElement.classList.toggle('k-imie--brak', !typed);
  wishes.textContent = value('wishes').trim().replace(/\s*\n\s*/g, '\n') || own[1];
  const time = slot.querySelector('.k-czas');
  if (value('minutes')) time.textContent = time.textContent.replace(/\d+/, value('minutes'));
  fit(root);
  document.fonts.ready.then(() => fit(root)); // polskie litery dociągają drugi plik fontu
}

// Okazja ze stałym czasem (AFF, dla dwojga) zostawia jeden kafel; powrót oddaje wcześniejszy wybór.
const fixed = JSON.parse(form.dataset.fixed || '{}');
const times = [...form.querySelectorAll('[name="minutes"]')];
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
new ResizeObserver(() => host.style.setProperty('--skala', host.clientWidth / 730)).observe(host);
root.querySelector('link').addEventListener('load', show);
// Także po „wstecz”, gdy przeglądarka przywraca wpisane pola już po starcie skryptu.
addEventListener('pageshow', () => {
  if (!fixed[value('occasion')]) free = value('minutes') === String(fixed.pair) ? '10' : value('minutes');
  sync();
});
