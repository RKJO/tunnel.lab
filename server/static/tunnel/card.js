// Karta obok listy (admin A-lite): klik w wiersz ładuje kartę rekordu, zapis karty odświeża
// wiersze. Bez JS lista działa jak zwykła lista Django (link w wierszu → formularz).
(() => {
  const pane = document.getElementById('card');
  const table = document.getElementById('result_list');
  if (!pane || !table) return;
  let current = null;

  const cardUrl = (row) => row.querySelector('a[href*="/change/"]')?.getAttribute('href').replace(/change\/(\?.*)?$/, 'card/');
  const mark = () => table.querySelectorAll('tbody tr').forEach((r) => r.classList.toggle('card-on', cardUrl(r) === current));

  async function show(row) {
    const url = cardUrl(row);
    if (!url) return;
    current = url;
    mark();
    const res = await fetch(url, { credentials: 'same-origin' });
    if (url !== current) return; // szybszy klik w inny wiersz wygrywa
    // Karta nie przekierowuje — przekierowanie to wygasła sesja: cała strona idzie na logowanie.
    if (res.redirected) return location.reload();
    pane.innerHTML = res.ok ? await res.text() : `<p class="cardlayout__empty">${pane.dataset.error}</p>`;
  }

  table.addEventListener('click', (e) => {
    if (e.target.closest('input, label, .action-checkbox')) return;
    const row = e.target.closest('tbody tr');
    if (!row) return;
    // Ctrl/⌘/środkowy klik w link otwiera formularz w nowej karcie, jak zawsze.
    if (e.target.closest('a') && (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0)) return;
    e.preventDefault();
    show(row);
  });

  pane.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-card-form]');
    if (!form) return;
    e.preventDefault();
    const res = await fetch(form.action, { method: 'POST', body: new FormData(form), credentials: 'same-origin' });
    if (res.redirected) return location.reload();
    if (!res.ok) {
      pane.insertAdjacentHTML('beforeend', `<p class="card__error" role="alert">${pane.dataset.error}</p>`);
      return;
    }
    pane.innerHTML = await res.text();
    // Wiersz listy pokazuje stare wartości — świeże komórki tego wiersza z tej samej strony listy.
    // Tylko komórki, bez checkboxa i bez podmiany tbody: actions.js Django trzyma do nich
    // odniesienia (zaznaczanie, licznik, akcje zbiorcze).
    const html = await (await fetch(location.href, { credentials: 'same-origin' })).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const fresh = [...doc.querySelectorAll('#result_list tbody tr')].find((r) => cardUrl(r) === current);
    const row = [...table.tBodies[0].rows].find((r) => cardUrl(r) === current);
    if (!fresh || !row) return;
    [...row.cells].forEach((cell, i) => {
      if (!cell.classList.contains('action-checkbox') && fresh.cells[i]) cell.innerHTML = fresh.cells[i].innerHTML;
    });
  });
})();
