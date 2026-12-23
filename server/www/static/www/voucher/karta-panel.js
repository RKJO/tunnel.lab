// Ekran karty w panelu (templates/admin/www/vouchercard/change_form.html): podgląd na żywo.
// Karta przychodzi z serwera, osobno na każdą okazję; tu zmieniamy układ, zdjęcie, kadr i teksty.
import { fit, mount } from './karta.js?v=s7';

const panel = document.querySelector('[data-karta-panel]');
const form = panel.closest('form');
const root = mount(panel.querySelector('.podglad'), 730);
const slot = root.querySelector('.karta');
const value = (name) => form.elements[name]?.value ?? '';
const SAMPLES = [
  ['Zosia', 'Leć wysoko!\nBabcia i dziadek'],
  ['Maksymilian Aleksander Wiśniewski-Kowalczyk', 'Wszystkiego najlepszego!\nTyle lat marzyłeś o lataniu,\nwięc teraz Twoja kolej.\nTrzymamy kciuki!\nMama, tata, Hania i Staś'],
  ['Ola i Staś', 'Lećcie razem!'],
  ['na okaziciela', ''],
];
let upload; // adres wgrywanego pliku
let tile; // ostatnio wybrany kafel

function show() {
  slot.replaceChildren(panel.querySelector(`[data-okazja="${value('occasion')}"]`).content.cloneNode(true));
  const card = slot.querySelector('.k-karta');
  card.className = `k-karta u u--${value('layout')} u--${value('color')}`;
  const [name, wishes] = SAMPLES[panel.querySelector('[data-proba]').value];
  card.querySelector('.k-imie p').textContent = name;
  card.querySelector('.k-imie').classList.toggle('k-imie--brak', !wishes);
  if (value('title').trim()) card.querySelector('h1').textContent = value('title');
  const text = wishes || value('text').trim();
  if (text) card.querySelector('.k-slowa p').textContent = text;
  const img = card.querySelector('.u-foto img');
  img.onload = frame;
  const src = upload ?? form.querySelector('[name=pick]:checked')?.dataset.src;
  img.hidden = !src;
  if (src) img.src = src;
  else panel.querySelector('[data-dpi]').textContent = '';
  frame();
  document.fonts.ready.then(() => fit(root));
}

function frame() {
  const img = slot.querySelector('.u-foto img');
  for (const name of ['x', 'y', 'zoom']) {
    img.style.setProperty(`--${name}`, value(name) + (name === 'zoom' ? '' : '%'));
    form.elements[name].closest('.suwak').querySelector('output').textContent = `${value(name)}%`;
  }
  const [w, h, W, H] = [img.naturalWidth, img.naturalHeight, img.offsetWidth, img.offsetHeight];
  if (!w || !W) return;
  const scale = Math.max(W / w, H / h) * value('zoom') / 100;
  // Zdjęcie wypełnia pole co do piksela: w tę stronę nie ma czego przesuwać, póki się nie przybliży.
  const still = (name, side) => form.elements[name].closest('.suwak').classList.toggle('suwak--stoi', side < 1);
  still('x', w * scale - W);
  still('y', h * scale - H);
  const dpi = Math.round(96 / scale); // karta ma 96 px CSS na cal
  panel.querySelector('[data-dpi]').textContent = dpi >= 200 ? ''
    : `Wydruk będzie mniej ostry: ${dpi} dpi, a dobrze wygląda od 200. Weź większe zdjęcie albo mniej je przybliż.`;
}

form.addEventListener('input', ({ target }) => {
  if (['x', 'y', 'zoom'].includes(target.name)) return frame();
  if (target.name === 'pick') {
    form.elements.upload.value = '';
    upload = undefined;
    tile = target;
  }
  // Życzenia z przykładu zasłaniają tekst karty: przy pisaniu pokazujemy przykład bez nich.
  if (target.name === 'text') panel.querySelector('[data-proba]').value = '3';
  show();
});
form.elements.upload.addEventListener('change', ({ target }) => {
  const file = target.files[0]; // puste po „Anuluj” w oknie wyboru
  upload = file && URL.createObjectURL(file);
  if (tile) tile.checked = !file;
  show();
});
tile = form.querySelector(`[name=pick][value="${panel.dataset.pick}"]`);
if (tile) tile.checked = true;
// Okładki są w WebP: przed zapisem dokładamy to samo zdjęcie w JPEG (`shrink` ze zdjecie.js).
// Gdy się nie uda, zostaje WebP.
form.addEventListener('submit', async (event) => {
  const pick = form.querySelector('[name=pick]:checked');
  if (!pick?.dataset.src.endsWith('.webp')) return;
  event.preventDefault();
  form.inert = true;
  try {
    const file = await fetch(panel.dataset.plik.replace('photo:0', pick.value));
    const jpeg = new DataTransfer();
    jpeg.items.add(await window.shrink(await file.blob()));
    form.elements.jpeg.files = jpeg.files;
  } catch {
    // zostaje WebP
  }
  form.submit();
});
root.querySelector('link').addEventListener('load', show);
addEventListener('pageshow', () => {
  form.inert = false; // powrót „Wstecz” po zapisie
  show();
});
