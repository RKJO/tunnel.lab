/**
 * Strona `/wycena/`: formularz → opcje → podgląd arkusza dla klienta, który drukuje się jako PDF.
 * Rachunki w `calc.js`; tu tylko pola i rysowanie.
 */
// Ta sama wersja co skrypt strony (`?v=` z widoku): przeglądarka nie zostaje przy starych rachunkach.
const { num, option, bestIndex, zl } = await import(`./calc.js${new URL(import.meta.url).search}`);

const defaults = JSON.parse(document.getElementById('rates').textContent);
const form = document.getElementById('form');
const rowsEl = document.getElementById('rows');
const sheet = document.getElementById('sheet');
const RATE_KEYS = ['coached10', 'coachHour', 'tunnelHour', 'packageHours', 'packagePrice'];
const calcEl = document.getElementById('calc');
const MODE_NAME = { separate: 'czas + coaching osobno', coached: 'czas z coachingiem' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Data lokalna (szwedzki zapis to RRRR-MM-DD); toISOString dałby UTC, czyli wczoraj po północy.
const iso = (d) => d.toLocaleDateString('sv');
const pl = (isoDate) => (isoDate ? isoDate.split('-').reverse().map((p, i) => (i < 2 ? String(+p) : p)).join('.') : '');
const fmt = (n) => String(+n.toFixed(2)).replace('.', ',');
const osob = (n) => (n === 1 ? 'osoba' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'osoby' : 'osób');
const lotow = (n) => (n === 1 ? 'lot' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'loty' : 'lotów');
const opcji = (n) => ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'opcje' : 'opcji');

// Opcja = ile czasu kupuje klient i jak go sprzedaję (osobno albo razem, nigdy oba naraz — Rafał 7.12).
// Czas podaje się łącznie dla grupy (h albo min, `unit`) albo na osobę (min, `each`) — przełącznik
// „Czas podaję”. Przy zmianie liczby osób stoi ta wielkość, którą się podaje.
let rows = [{ total: '2', unit: 'h', each: '', flight: '', mode: 'separate' }];
const basis = () => form.elements.basis.value;
const groupMin = (row) =>
  basis() === 'each' ? num(row.each) * people() : num(row.total) * (row.unit === 'min' ? 1 : 60);
const inUnit = (min, unit) => fmt(unit === 'min' ? min : min / 60);
const noPrint = new Set(); // indeksy opcji wyłączone z PDF-a

function init() {
  for (const k of RATE_KEYS) form.elements[k].value = String(defaults[k]).replace('.', ',');
  const today = new Date();
  form.elements.date.value = iso(today);
  form.elements.valid.value = iso(new Date(today.getTime() + 14 * 864e5));
  form.elements.number.value = `${today.getFullYear()}/${String(today.getMonth() + 1).padStart(2, '0')}/01`;
  drawRows();
}

function rates() {
  const r = { ...defaults };
  for (const k of RATE_KEYS) r[k] = num(form.elements[k].value);
  return r;
}

const people = () => Math.max(0, Math.floor(num(form.elements.people.value)));

function drawRows() {
  const perPerson = basis() === 'each';
  document.getElementById('time-head').textContent = perPerson ? 'Czas na osobę' : 'Czas łącznie';
  document.getElementById('other-head').textContent = perPerson ? 'Łącznie' : 'Na osobę';
  rowsEl.innerHTML = rows
    .map(
      (r, i) => `<tr data-i="${i}"><td><b>${i + 1}</b></td>
      <td class="nowrap">${
        perPerson
          ? `<input data-k="each" value="${esc(r.each)}" inputmode="decimal" aria-label="Minuty na osobę"> min`
          : `<input data-k="total" value="${esc(r.total)}" inputmode="decimal" aria-label="Czas łącznie">
        <select data-k="unit" aria-label="Jednostka"><option value="h" ${r.unit === 'h' ? 'selected' : ''}>h</option><option value="min" ${r.unit === 'min' ? 'selected' : ''}>min</option></select>`
      }</td>
      <td data-out="other"></td>
      <td><select data-k="mode" aria-label="Sprzedaję">
        <option value="separate" ${r.mode === 'separate' ? 'selected' : ''}>czas + coaching osobno</option>
        <option value="coached" ${r.mode === 'coached' ? 'selected' : ''}>czas z coachingiem razem</option></select></td>
      <td><input data-k="flight" value="${esc(r.flight)}" inputmode="decimal" list="lens" placeholder="—" aria-label="Długość lotu"></td>
      <td><button type="button" data-del aria-label="Usuń opcję">×</button></td></tr>`,
    )
    .join('');
  if (!document.getElementById('lens')) document.body.insertAdjacentHTML('beforeend', '<datalist id="lens"><option value="2"><option value="3"><option value="5"></datalist>');
  update();
}

/** Wpisy rozliczenia: każda opcja czasu × każdy wybrany sposób sprzedaży. */
function entries() {
  const r = rates();
  const n = people();
  return rows.map((row, i) => {
    const minutes = n ? groupMin(row) / n : 0;
    const mode = row.mode;
    return { key: String(i), i, row, mode, o: option({ people: n, minutes, flightLen: num(row.flight), mode }, r) };
  });
}

function bestKey(shown) {
  if (shown.length < 2) return null;
  const choice = form.querySelector('input[name="best"]:checked')?.value ?? 'auto';
  if (choice === 'none') return null;
  if (choice === 'auto') return shown[bestIndex(shown.map((e) => e.o))]?.key ?? null;
  return choice;
}

function update() {
  const list = entries();
  [...rowsEl.rows].forEach((tr, i) => {
    const o = list[i].o;
    tr.querySelector('[data-out="other"]').textContent = !o.T ? '—' : basis() === 'each' ? hours(o.T) : mmss(o.minutes);
  });
  const best = form.querySelector('input[name="best"]:checked')?.value;
  calcEl.innerHTML = list
    .map(({ key, i, mode, o }, j) => {
      const first = j === 0 || list[j - 1].i !== i;
      return `<tr class="${first ? '' : 'sub'}" data-key="${key}">
        <td>${first ? `<b>${i + 1}</b> · ${hours(o.T)}` : ''}</td><td>${first && o.minutes ? mmss(o.minutes) : ''}</td>
        <td>${MODE_NAME[mode]}</td><td class="n b">${zl(o.gross)}</td>
        <td class="n mute">${o.parts ? zl(o.parts.time) : '—'}</td><td class="n mute">${o.parts ? zl(o.parts.coaching) : '—'}</td>
        <td class="n">${zl(o.perPerson)}</td><td class="n">${zl(o.cost)}${o.pkg ? ' <small>(pakiet)</small>' : ''}</td><td class="n b">${zl(o.profit)}</td>
        <td><input type="checkbox" data-print ${noPrint.has(key) ? '' : 'checked'} aria-label="W PDF"></td>
        <td><input type="radio" name="best" value="${key}" ${best === key ? 'checked' : ''} aria-label="Najkorzystniejsza"></td></tr>`;
    })
    .join('');
  drawSheet(rates(), list);
}

/** 11,25 → „11 min 15 s” (czas na osobę po równym podziale). */
function mmss(min) {
  const s = Math.round(min * 60);
  return s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`;
}
/** 80 → „1 h 20 min”, 90 → „1,5 h”, 120 → „2 h”. */
const hours = (min) => {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  return m % 30 ? `${Math.floor(m / 60)} h ${m % 60} min`.replace(/^0 h /, '') : `${fmt(m / 60)} h`;
};

function flightsText(o, len) {
  const f = o.flights;
  const flightsPart = !f.count ? '' : f.rest ? `${f.full} × ${fmt(len)} min + 1 × ${fmt(f.rest)} min` : `${f.full} ${lotow(f.full)} po ${fmt(len)} min`;
  return [o.people === 1 ? `${hours(o.T)} lotu` : `${hours(o.T)} dla grupy, po ${mmss(o.minutes)} na osobę`, flightsPart].filter(Boolean).join(', ');
}

function drawSheet(r, list) {
  const v = (k) => form.elements[k].value.trim();
  const n = people();
  const shown = list.filter((e) => !noPrint.has(e.key) && e.o.T > 0);
  const best = bestKey(shown);
  const title = v('title') || `Loty w tunelu z coachem, ${n} ${osob(n)}`;
  const k = shown.length;
  const intro =
    k === 1
      ? 'Proponuję jedną opcję. Po akceptacji zarezerwuję termin we FlySpot.'
      : `Do wyboru ${k} ${opcji(k)}. Proszę o informację, którą wybieracie, a zarezerwuję termin we FlySpot.`;
  const used = new Set(shown.map((e) => e.mode));
  const modeHtml = [
    used.has('coached') &&
      `<div><b>Czas w tunelu z coachingiem</b><p>Jedna stawka za czas w tunelu, w której jest już coach: ${zl(r.coached10)} za 10 minut lotu.</p></div>`,
    used.has('separate') &&
      `<div><b>Czas i coaching osobno</b><p>Czas w tunelu według cennika tunelu: ${zl(r.tunnelHour)} za godzinę, pakiet od ${fmt(r.packageHours)} h ${zl(r.packagePrice)}. Do tego coaching ${zl(r.coachHour)} za godzinę.</p></div>`,
  ].filter(Boolean).join('');
  const rowsHtml = shown
    .map(({ row, o, key, mode }, idx) => {
      const name = mode === 'separate' ? 'Czas w tunelu i coaching osobno' : 'Czas w tunelu z coachingiem';
      const extra = o.parts ? `<br>czas w tunelu ${zl(o.parts.time)}${o.parts.pkg ? ' (pakiet)' : ''} + coaching ${hours(o.parts.coachHours * 60)} ${zl(o.parts.coaching)}` : '';
      return `<tr class="${key === best ? 'best' : ''}"><td class="no">${idx + 1}</td>
        <td>${name}${key === best ? '<span class="tag">Najkorzystniejsza</span>' : ''}<small>${esc(flightsText(o, num(row.flight)))}${extra}</small></td>
        <td class="n">${mmss(o.minutes)}</td> <td class="n b">${zl(o.gross)}</td></tr>`;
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
 <p class="intro">${k ? intro : n ? 'Zaznacz co najmniej jedną opcję „W PDF”.' : 'Wpisz liczbę osób.'}</p>
    <section class="modes">${modeHtml}</section>
    <table><thead><tr><th></th><th>Opcja</th><th class="n">Czas na osobę</th><th class="n">Cena</th></tr></thead>
      <tbody>${rowsHtml}</tbody></table>
    <p class="sum">Ceny w złotych.${best ? ' Najkorzystniejsza: najlepsza cena w stosunku do czasu lotu.' : ''}</p>
    <section class="incl"><h2>W każdej opcji</h2>
      <p>Przygotowanie na ziemi: pozycja, sygnały, bezpieczeństwo.</p><p>Coach przy każdym locie.</p>
      <p>Debriefing z nagraniem zaraz po locie.</p><p>Tor lotu w playerze 3D Made4.</p></section>
    <section class="terms"><p>Wycena jest ważna do podanej daty i zależy od dostępności terminów w tunelu.</p></section>
    <footer><span>${esc(defaults.footer)}</span></footer>
  </div>`;
}

form.addEventListener('input', (e) => {
  const t = e.target;
  const tr = t.closest('#rows tr');
  if (tr && t.dataset.k) {
    const row = rows[+tr.dataset.i];
    if (t.dataset.k === 'unit') {
      // Zmiana jednostki nie zmienia czasu: 2 h → 120 min.
      const min = groupMin(row);
      row.unit = t.value;
      row.total = inUnit(min, row.unit);
      tr.querySelector('[data-k="total"]').value = row.total;
    } else row[t.dataset.k] = t.value;
  }
  if (t.name === 'basis') {
    // Przełączenie podawania czasu przelicza wpisane wartości na drugą postać, czas się nie zmienia.
    const n = people();
    for (const row of rows) {
      const min = t.value === 'each'
        ? num(row.total) * (row.unit === 'min' ? 1 : 60)
        : num(row.each) * n;
      if (t.value === 'each') row.each = n ? fmt(min / n) : '';
      else { row.unit = min % 60 ? 'min' : 'h'; row.total = inUnit(min, row.unit); }
    }
    return drawRows();
  }
  if (t.matches('[data-print]')) {
    const key = t.closest('tr').dataset.key;
    if (t.checked) noPrint.delete(key);
    else noPrint.add(key);
  }
  // Przy minutach na osobę zmiana liczby osób zmienia czas łączny; minuty na osobę zostają.
  if (t.matches('[data-print]') || t.name === 'best') return drawSheet(rates(), entries());
  update();
});
rowsEl.addEventListener('click', (e) => {
  if (!e.target.matches('[data-del]')) return;
  rows.splice(+e.target.closest('tr').dataset.i, 1);
  noPrint.clear();
  form.querySelector('input[name="best"][value="auto"]').checked = true;
  drawRows();
});
document.getElementById('add').addEventListener('click', () => {
  const last = rows.at(-1) ?? { total: '0', unit: 'h', each: '0', flight: '', mode: 'separate' };
  rows.push({
    total: fmt(num(last.total) + (last.unit === 'min' ? 10 : 1)), unit: last.unit,
    each: fmt(num(last.each) + 5), flight: last.flight, mode: last.mode,
  });
  drawRows();
});
document.getElementById('print').addEventListener('click', () => {
  const prev = document.title;
  document.title = `Wycena ${form.elements.number.value} ${form.elements.client.value}`.replace(/[\\/:*?"<>|]+/g, '-').trim();
  window.print();
  document.title = prev;
});

init();
