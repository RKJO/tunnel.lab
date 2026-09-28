// Karta obok listy w adminie (server/static/tunnel/card.js), uruchomiona w vm z tym, czego
// dotyka ze strony. Tu, nie przy skrypcie: collectstatic wywiózłby test na serwer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../server/static/tunnel/card.js', import.meta.url), 'utf8');
const CARD = '/admin/library/pose/1/card/';

function page(response) {
  const on = {};
  const listen = (el) => Object.assign(el, { addEventListener: (type, fn) => { on[type] = fn; } });
  const pane = listen({ innerHTML: 'karta', dataset: { error: 'błąd' }, insertAdjacentHTML() {} });
  const table = listen({ querySelectorAll: () => [] });
  const row = { querySelector: () => ({ getAttribute: () => '/admin/library/pose/1/change/' }) };
  const location = { href: '/admin/library/pose/', reloads: 0, reload() { this.reloads += 1; } };
  vm.runInNewContext(code, {
    document: { getElementById: (id) => ({ card: pane, result_list: table })[id] },
    fetch: async () => response,
    FormData: class {},
    location,
  });
  const event = (targets) => ({ target: { closest: (sel) => targets[sel] ?? null }, preventDefault() {} });
  return { on, pane, row, location, event };
}

// Wygasła sesja: admin przekierowuje fetch na logowanie, a fetch idzie za przekierowaniem.
const login = { ok: true, redirected: true, url: '/admin/login/?next=' + CARD, text: async () => '<form>login</form>' };
const settle = () => new Promise((resolve) => setImmediate(resolve));

test('klik w wiersz po wygaśnięciu sesji przeładowuje stronę zamiast wstawić logowanie w kartę', async () => {
  const p = page(login);
  p.on.click(p.event({ 'tbody tr': p.row }));
  await settle();
  assert.equal(p.pane.innerHTML, 'karta');
  assert.equal(p.location.reloads, 1);
});

test('zapis karty po wygaśnięciu sesji przeładowuje stronę zamiast wstawić logowanie w kartę', async () => {
  const p = page(login);
  p.on.submit(p.event({ '[data-card-form]': { action: CARD } }));
  await settle();
  assert.equal(p.pane.innerHTML, 'karta');
  assert.equal(p.location.reloads, 1);
});
