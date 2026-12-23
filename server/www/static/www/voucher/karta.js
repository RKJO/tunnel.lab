import { draw } from './dzieci.js?v=1';

// Długie imię i życzenia zmniejszamy, aż zmieszczą się w swoim polu; po wczytaniu fontów.
export const fit = (root) => {
  root.querySelectorAll('[data-box]').forEach(shrink);
  draw(root);
};
const shrink = (box) => {
  const el = box.firstElementChild;
  // „Ola i Staś” łamie się po „Ola”, nie po samotnym „i”.
  if (box.dataset.box) el.textContent = el.textContent.replace(/ (\p{L}) /gu, ' $1\u00a0');
  el.style.fontSize = el.style.overflowWrap = '';
  let size = parseFloat(getComputedStyle(el).fontSize);
  const over = () => el.scrollWidth > box.clientWidth || el.offsetHeight > box.clientHeight;
  while (size > 8 && over()) {
    if (size < 20) el.style.overflowWrap = 'anywhere'; // jedno słowo na całą kartę: wolno je złamać
    el.style.fontSize = `${(size *= 0.96)}px`;
  }
};
// Karta na stronie, w skali miejsca. Starsza przeglądarka zostawia shadow DOM jako <template>.
export const mount = (host, width) => {
  const plain = host.querySelector('template');
  if (plain) host.attachShadow({ mode: 'open' }).append(plain.content);
  new ResizeObserver(() => host.style.setProperty('--skala', host.clientWidth / width)).observe(host);
  return host.shadowRoot;
};
document.fonts.ready.then(() => fit(document)); // wydruk; podgląd w sklepie woła `fit` sam
