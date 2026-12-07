/**
 * Strona `/wycena/`: formularz → opcje → podgląd arkusza dla klienta, który drukuje się jako PDF.
 * Rachunki w `calc.js`; tu tylko pola i rysowanie.
 */
import { num, option, bestIndex, zl } from './calc.js';

const defaults = JSON.parse(document.getElementById('rates').textContent);
const form = document.getElementById('form');
const rowsEl = document.getElementById('rows');
const sheet = document.getElementById('sheet');
const RATE_KEYS = ['coached10', 'time10', 'coachHour', 'costMin', 'vat', 'taxRate'];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const iso = (d) => d.toISOString().slice(0, 10);
const pl = (isoDate) => (isoDate ? isoDate.split('-').reverse().map((p, i) => (i < 2 ? String(+p) : p)).join('.') : '');
const fmt = (n) => String(+n.toFixed(2)).replace('.', ',');
const osob = (n) => (n === 1 ? 'osoba' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'osoby' : 'osób');
const lotow = (n) => (n === 1 ? 'lot' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'loty' : 'lotów');
const opcji = (n) => ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'opcje' : 'opcji');

// Start: 3 opcje z makiety (zaakceptowana 7.12).
// Czas podaje się łącznie dla grupy (w godzinach); strona dzieli go po równo na osoby (Rafał 7.12).
let rows = [
  { total: '2', flight: '', mode: 'separate', hours: '', print: true },
  { total: '1,5', flight: '', mode: 'separate', hours: '', print: true },
  { total: '1', flight: '', mode: 'separate', hours: '', print: true },
];
let manualBest = null; // indeks wiersza z radia albo null = auto/none wg `best`

function init() {
  for (const k of [...RATE_KEYS, 'taxMode']) form.elements[k].value = String(defaults[k]).replace('.', ',');
  const today = new Date();
  form.elements.date.value = iso(today);
  form.elements.valid.value = iso(new Date(today.getTime() + 14 * 864e5));
  form.elements.number.value = `${today.getFullYear()}/${String(today.getMonth() + 1).padStart(2, '0')}/01`;
  drawRows();
}

function rates() {
  const r = { ...defaults, taxMode: form.elements.taxMode.value };
  for (const k of RATE_KEYS) r[k] = num(form.elements[k].value);
  return r;
}

function drawRows() {
  rowsEl.innerHTML = rows
    .map(
      (r, i) => `<tr data-i="${i}">
      <td><input type="checkbox" data-k="print" ${r.print ? 'checked' : ''} aria-label="W PDF"></td>
      <td><input data-k="total" value="${esc(r.total)}" inputmode="decimal" size="4" aria-label="Czas łącznie dla grupy (h)"></td>
      <td><input data-each value="" inputmode="decimal" size="5" aria-label="Minuty na osobę"></td>
      <td><input data-k="flight" value="${esc(r.flight)}" inputmode="decimal" size="3" list="lens" placeholder="—" aria-label="Długość lotu (opcjonalnie)"></td>
      <td><select data-k="mode" aria-label="Sposób"><option value="coached" ${r.mode === 'coached' ? 'selected' : ''}>z coachingiem</option><option value="separate" ${r.mode === 'separate' ? 'selected' : ''}>osobno</option></select></td>
      <td><input data-k="hours" value="${esc(r.hours)}" inputmode="decimal" size="4" ${r.mode === 'separate' ? '' : 'disabled'} aria-label="Godziny coachingu"></td>
      <td><input type="radio" name="best" value="${i}" ${manualBest === i ? 'checked' : ''} aria-label="Najkorzystniejsza"></td>
      <td class="n" data-out="gross"></td><td class="n" data-out="cost"></td><td class="n" data-out="pbt"></td><td class="n" data-out="tax"></td><td class="n b" data-out="profit"></td>
      <td><button type="button" data-del aria-label="Usuń opcję">×</button></td></tr>`,
    )
    .join('');
  if (!document.getElementById('lens')) document.body.insertAdjacentHTML('beforeend', '<datalist id="lens"><option value="2"><option value="3"><option value="5"></datalist>');
  update();
}

function compute() {
  const r = rates();
  const people = Math.max(0, Math.floor(num(form.elements.people.value)));
  return rows.map((row) =>
    option(
      { people, minutes: people ? ((row.exact ?? num(row.total)) * 60) / people : 0, flightLen: num(row.flight), mode: row.mode, coachHours: row.mode === 'separate' && row.hours.trim() ? num(row.hours) : null },
      r,
    ),
  );
}

function update() {
  const r = rates();
  const opts = compute();
  [...rowsEl.rows].forEach((tr, i) => {
    const o = opts[i];
    const set = (k, v) => (tr.querySelector(`[data-out="${k}"]`).textContent = zl(v));
    // Pole „min / osobę” liczy się z czasu łącznego, chyba że właśnie je wpisujesz.
    const each = tr.querySelector('[data-each]');
    if (each !== document.activeElement) each.value = o.minutes ? fmt(Math.round(o.minutes * 100) / 100) : '';
    set('gross', o.gross); set('cost', o.cost); set('pbt', o.profitBeforeTax); set('tax', o.tax); set('profit', o.profit);
    const h = tr.querySelector('[data-k="hours"]');
    h.placeholder = o.parts ? fmt(o.T / 60) : '';
  });
  drawSheet(r, opts);
}

/** 11,25 → „11 min 15 s” (czas na osobę po równym podziale). */
function mmss(min) {
  const s = Math.round(min * 60);
  return s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`;
}
/** 80 → „1 h 20 min”, 90 → „1,5 h”, 120 → „2 h”. */
const hours = (min) => {
  const m = Math.round(min);
  return m % 30 ? `${Math.floor(m / 60)} h ${m % 60} min`.replace(/^0 h /, '') : `${fmt(m / 60)} h`;
};

function flightsText(o, len) {
  const f = o.flights;
  const flightsPart = !f.count ? '' : f.rest ? `${f.full} × ${fmt(len)} min + 1 × ${fmt(f.rest)} min` : `${f.full} ${lotow(f.full)} po ${fmt(len)} min`;
  return [`${hours(o.T)} dla grupy, po ${mmss(o.minutes)} na osobę`, flightsPart].filter(Boolean).join(', ');
}

function drawSheet(r, opts) {
  const v = (k) => form.elements[k].value.trim();
  const people = Math.max(0, Math.floor(num(v('people'))));
  const shown = rows.map((row, i) => ({ row, o: opts[i], i })).filter(({ row, o }) => row.print && o.T > 0);
  const choice = form.querySelector('input[name="best"]:checked')?.value ?? 'auto';
  let best = -1;
  if (shown.length > 1) {
    if (choice === 'auto') best = shown[bestIndex(shown.map((s) => s.o))]?.i ?? -1;
    else if (choice !== 'none') best = +choice;
  }
  const title = v('title') || `Loty w tunelu z coachem, ${people} ${osob(people)}`;
  const k = shown.length;
  const intro =
    k === 1
      ? 'Proponuję jedną opcję. Po akceptacji zarezerwuję termin we FlySpot.'
      : `Do wyboru ${k} ${opcji(k)}. Proszę o informację, którą wybieracie, a zarezerwuję termin we FlySpot.`;
  const modes = new Set(shown.map((s) => s.row.mode));
  const modeHtml = [
    modes.has('coached') &&
      `<div><b>Czas w tunelu z coachingiem</b><p>Jedna stawka za czas w tunelu, w której jest już coach: ${zl(r.coached10)} brutto za 10 minut lotu.</p></div>`,
    modes.has('separate') &&
      `<div><b>Czas i coaching osobno</b><p>Czas w tunelu ${zl(r.time10)} brutto za 10 minut oraz coaching ${zl(r.coachHour)} brutto za godzinę, liczone osobno.</p></div>`,
  ].filter(Boolean).join('');
  const rowsHtml = shown
    .map(({ row, o, i }, n) => {
      const name = row.mode === 'separate' ? 'Czas w tunelu i coaching osobno' : 'Czas w tunelu z coachingiem';
      const extra = o.parts ? `<br>czas ${zl(o.parts.time)} + coaching ${hours(o.parts.coachHours * 60)} ${zl(o.parts.coaching)} (brutto)` : '';
      return `<tr class="${i === best ? 'best' : ''}"><td class="no">${n + 1}</td>
        <td>${name}${i === best ? '<span class="tag">Najkorzystniejsza</span>' : ''}<small>${esc(flightsText(o, num(row.flight)))}${extra}</small></td>
        <td class="n">${mmss(o.minutes)}</td><td class="n">${zl(o.net)}</td><td class="n">${zl(o.vatAmount)}</td>
        <td class="n b">${zl(o.gross)}</td><td class="n">${zl(o.perPerson)}<small>${fmt(Math.round(o.perMinute * 100) / 100)} zł / min</small></td></tr>`;
    })
    .join('');
  const seller = [`<b>${esc(defaults.sellerName)}</b>`, defaults.sellerNip && `NIP ${esc(defaults.sellerNip)}`, ...String(defaults.sellerAddress || '').split('\n').filter(Boolean).map(esc)]
    .filter(Boolean)
    .join('<br>');
  sheet.innerHTML = `
  <div class="band"><span class="logo">Made<i>4</i></span><span class="doc"><span>Wycena nr ${esc(v('number'))}</span><img src="${window.WYCENA_EMBLEM}" alt=""></span></div>
  <div class="body">
    <section class="parties">
      <div><div class="lbl">Wystawia</div><p>${seller}</p></div>
      <div><div class="lbl">Dla</div><p><b>${esc(v('client')) || '—'}</b>${v('contact') ? `<br>${esc(v('contact'))}` : ''}</p></div>
      <div><div class="lbl">Data</div><p>${pl(v('date'))}</p><div class="lbl gap">Ważna do</div><p>${pl(v('valid'))}</p></div>
    </section>
    <h1>${esc(title)}</h1>
    <p class="intro">${k ? intro : people ? 'Zaznacz co najmniej jedną opcję „W PDF”.' : 'Wpisz liczbę osób.'}</p>
    <section class="modes">${modeHtml}</section>
    <table><thead><tr><th></th><th>Opcja</th><th class="n">Czas na osobę</th><th class="n">Netto</th><th class="n">VAT ${fmt(r.vat)}%</th><th class="n">Brutto</th><th class="n">Za osobę</th></tr></thead>
      <tbody>${rowsHtml}</tbody></table>
    <p class="sum">Ceny w złotych.${best >= 0 ? ' Najkorzystniejsza: najniższa cena za minutę lotu i najwięcej czasu na nauczenie się stabilnej pozycji.' : ''} Po wyborze opcji wystawiam fakturę VAT.</p>
    <section class="incl"><h2>W każdej opcji</h2>
      <p>Przygotowanie na ziemi: pozycja, sygnały, bezpieczeństwo.</p><p>Coach przy każdym locie.</p>
      <p>Debriefing z nagraniem zaraz po locie.</p><p>Tor lotu w playerze 3D Made4.</p></section>
    <section class="terms"><p>Wycena jest ważna do podanej daty i zależy od dostępności terminów w tunelu.</p></section>
    <footer><span>${esc(defaults.footer)}</span><span>Strona 1 z 1</span></footer>
  </div>`;
}

form.addEventListener('input', (e) => {
  const tr = e.target.closest('tr[data-i]');
  if (tr && (e.target.dataset.k || e.target.matches('[data-each]'))) {
    const row = rows[+tr.dataset.i];
    if (e.target.matches('[data-each]')) {
      // Wpisane minuty na osobę → czas łączny dla grupy (h); dalej liczy się jak zwykle.
      const people = Math.max(0, Math.floor(num(form.elements.people.value)));
      // `exact` trzyma pełną dokładność: 10 min × 8 os. = 1,333… h, a w polu widać „1,33”.
      row.exact = (num(e.target.value) * people) / 60;
      row.total = fmt(row.exact);
      tr.querySelector('[data-k="total"]').value = row.total;
    } else {
      row[e.target.dataset.k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (e.target.dataset.k === 'total') row.exact = null;
    }
    if (e.target.dataset.k === 'mode') return drawRows();
  }
  if (e.target.name === 'best') manualBest = /^\d+$/.test(e.target.value) ? +e.target.value : null;
  update();
});
rowsEl.addEventListener('click', (e) => {
  if (!e.target.matches('[data-del]')) return;
  const i = +e.target.closest('tr').dataset.i;
  rows.splice(i, 1);
  if (manualBest === i) manualBest = null;
  else if (manualBest > i) manualBest -= 1;
  if (manualBest === null && !form.querySelector('input[name="best"][value="none"]').checked) form.querySelector('input[name="best"][value="auto"]').checked = true;
  drawRows();
});
document.getElementById('add').addEventListener('click', () => {
  const last = rows.at(-1) ?? { total: '1', flight: '', mode: 'separate' };
  rows.push({ ...last, hours: '', print: true });
  drawRows();
});
document.getElementById('print').addEventListener('click', () => {
  const prev = document.title;
  document.title = `Wycena ${form.elements.number.value} ${form.elements.client.value}`.replace(/[\\/:*?"<>|]+/g, '-').trim();
  window.print();
  document.title = prev;
});

init();
