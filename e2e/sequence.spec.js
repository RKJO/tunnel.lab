import { test, expect } from '@playwright/test';
import { openStudio, openView, panelTab, showLibrary, openSave } from './helpers.js';
import { api, makeTrack, makeFigure, drop } from './api.js';

test.describe('Figura', () => {
  // Na poziomie describe: sprzątanie w `afterEach`, żeby padnięcie w środku nie zostawiało rekordów.
  let stamp;
  let track = null;

  test.afterEach(async ({ page }) => {
    const figs = await api(page, 'GET', '/formations/');
    for (const f of figs.filter((r) => r.label === `E2E figura ${stamp}`)) await drop(page, 'formations', f.slug);
    // Tory zapisane razem z Figurą („<Figura> · P#n”) — po Figurze, która je spina.
    const made = await api(page, 'GET', '/clips/');
    for (const c of made.filter((r) => r.label.startsWith(`E2E figura ${stamp} · P#`))) await drop(page, 'clips', c.slug);
    if (track) await drop(page, 'clips', track);
    track = null;
  });

  test('kod, grupa i opóźnienie P#2 wracają po przeładowaniu (T3)', async ({ page }) => {
    // 84 s lokalnie, a runner CI jest ~1,7× wolniejszy — bez `slow` kończyło się na limicie 120 s (PR #25).
    test.slow();
    await openStudio(page);
    stamp = Date.now();
    const trackName = `E2E tor F ${stamp}`;
    track = await makeTrack(page, trackName, [[0, 1.2, 0], [0.5, 1.2, 0]]);
    await openStudio(page); // katalog z nowym Torem

    const bar = page.locator('#editor');
    await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
    await bar.getByRole('group', { name: 'Liczba flyerów' }).getByRole('button', { name: '2', exact: true }).click();
    const flyer = bar.getByRole('group', { name: 'Flyer', exact: true });
    await panelTab(page, 'Tory');
    await page.getByRole('button', { name: trackName, exact: true }).click(); // Tor dla P#1
    await flyer.getByRole('button', { name: 'P#2', exact: true }).click();
    await showLibrary(page); // przełącznik flyera stoi w kolumnie edycji — zwinął bibliotekę
    await page.getByRole('button', { name: trackName, exact: true }).click(); // ten sam Tor dla P#2
    await bar.getByLabel('Opóźnienie (s)').fill('0.8');
    // Δ „Za liderem” przeżywa przełączenie zakładki kolumny edycji (fix round 1): stan żyje
    // w `EditColumn` (zawsze zamontowana), nie w `SzykTab` (montuje się tylko na „Szyk”).
    await bar.getByLabel('Odstęp między flyerami (s)').fill('1.5');
    await bar.getByRole('tab', { name: 'Tor', exact: true }).click();
    await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
    await expect(bar.getByLabel('Odstęp między flyerami (s)')).toHaveValue('1.5');
    // Karta Figury stoi w kroku „Szyk”, na którym kolumna została; lista zapisanych — w bibliotece.
    const figura = bar.locator('#card-figure');
    await openSave(page);
    await figura.getByLabel('Nazwa Figury').fill(`E2E figura ${stamp}`);
    await figura.getByLabel('Kod Figury').fill(`E2E-${stamp}`);
    await figura.getByLabel('Grupa Figury').selectOption('snake');
    await figura.getByRole('button', { name: 'Zapisz Figurę', exact: true }).click();
    await panelTab(page, 'Figury');
    await expect(page.locator('#panel-figures').getByRole('button', { name: new RegExp(`E2E-${stamp}`) })).toBeVisible();

    await openStudio(page);
    await panelTab(page, 'Figury');
    await page.locator('#panel-figures').getByRole('button', { name: new RegExp(`E2E-${stamp}`) }).click();
    const bar2 = page.locator('#editor');
    await bar2.getByRole('tab', { name: 'Szyk', exact: true }).click();
    // Wczytanie z biblioteki wypełnia kartę Figury kodem i grupą.
    await expect(bar2.getByLabel('Kod Figury')).toHaveValue(`E2E-${stamp}`);
    await expect(bar2.getByLabel('Grupa Figury')).toHaveValue('snake');
    const flyer2 = bar2.getByRole('group', { name: 'Flyer', exact: true });
    await flyer2.getByRole('button', { name: 'P#2', exact: true }).click();
    await expect(bar2.getByLabel('Opóźnienie (s)')).toHaveValue('0.8');
    // Kontrola negatywna: P#1 ma swoje opóźnienie, nie P#2.
    await flyer2.getByRole('button', { name: 'P#1', exact: true }).click();
    await expect(bar2.getByLabel('Opóźnienie (s)')).toHaveValue('0');
  });

  test('Figura 2-way z niezapisanych Torów: jeden zapis zapisuje Tory i Figurę, po przeładowaniu wraca', async ({ page }) => {
    test.slow();
    await openStudio(page);
    stamp = Date.now();
    const name = `E2E figura ${stamp}`;
    const bar = page.locator('#editor');
    const figura = bar.locator('#card-figure');
    await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
    await bar.getByRole('group', { name: 'Liczba flyerów' }).getByRole('button', { name: '2', exact: true }).click();
    const flyer = bar.getByRole('group', { name: 'Flyer', exact: true });
    // Dwa różne, niezapisane Tory: P#1 — Carving, P#2 — Eagle.
    await bar.getByRole('tab', { name: 'Tor', exact: true }).click();
    await bar.getByRole('button', { name: 'Carving', exact: true }).click();
    await flyer.getByRole('button', { name: 'P#2', exact: true }).click();
    await bar.getByRole('button', { name: 'Eagle', exact: true }).click();
    await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
    await bar.getByLabel('Opóźnienie (s)').fill('0.8'); // aktywny jest P#2
    await expect(figura.locator('.flyertracks__name--none')).toHaveCount(2);
    await openSave(page);
    await figura.getByLabel('Nazwa Figury').fill(name);

    // Przycisk czynny mimo niezapisanych Torów: jeden zapis robi wszystko.
    await figura.getByRole('button', { name: 'Zapisz Figurę', exact: true }).click();
    await expect(page.locator('.warning--ok')).toContainText(`Zapisano: 2 Tory i Figurę „${name}”`);
    const clips = (await api(page, 'GET', '/clips/')).filter((r) => r.label.startsWith(`${name} · P#`));
    expect(clips.map((c) => c.label).sort()).toEqual([`${name} · P#1`, `${name} · P#2`]);
    const slugOf = (label) => clips.find((c) => c.label === label).slug;
    const fig = (await api(page, 'GET', '/formations/')).find((f) => f.label === name);
    expect(fig.data.flyers.map((f) => f.clipId)).toEqual([slugOf(`${name} · P#1`), slugOf(`${name} · P#2`)]);
    expect(fig.data.flyers[1].dt).toBe(0.8);
    // Kontrola negatywna: to dwa różne Tory, nie jeden wspólny.
    expect(clips[0].data.waypoints).not.toEqual(clips[1].data.waypoints);
    // Karta widzi je jako zapisane, bez przeładowania.
    await expect(figura.locator('.flyertracks__state')).toHaveText(['zapisany', 'zapisany']);

    await openStudio(page); // przeładowanie: katalog z nową Figurą i jej Torami
    await panelTab(page, 'Figury');
    await page.locator('#panel-figures').getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
    await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
    await expect(bar.getByRole('group', { name: 'Liczba flyerów' }).getByRole('button', { name: '2', exact: true })).toHaveClass(/btn--on/);
    await expect(figura.locator('.flyertracks__name')).toHaveText([`${name} · P#1`, `${name} · P#2`]);
    await bar.getByRole('group', { name: 'Flyer', exact: true }).getByRole('button', { name: 'P#2', exact: true }).click();
    await expect(bar.getByLabel('Opóźnienie (s)')).toHaveValue('0.8');
    // Ponowny zapis niczego nie dubluje: oba Tory są już rekordami i bez zmian.
    await openSave(page);
    await figura.getByRole('button', { name: /^Aktualizuj/ }).click();
    await expect(page.locator('.warning--ok')).toContainText(`Zapisano: Figurę „${name}”`);
    const again = (await api(page, 'GET', '/clips/')).filter((r) => r.label.startsWith(`${name} · P#`));
    expect(again).toHaveLength(2);
  });

  test('zapis Figury pyta, gdy aktualizowany Tor jest też w innej Figurze; odmowa nie zapisuje niczego', async ({ page }) => {
    test.slow();
    await openStudio(page);
    stamp = Date.now();
    const name = `E2E figura ${stamp}`;
    const other = `E2E figura B ${stamp}`;
    track = await makeTrack(page, `E2E tor W ${stamp}`, [[0, 1.2, 0], [0.5, 1.2, 0]]);
    await makeFigure(page, name, [track]);
    await makeFigure(page, other, [track]);
    try {
      await openStudio(page); // katalog z Torem i dwiema Figurami
      await panelTab(page, 'Figury');
      await page.locator('#panel-figures').getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
      const bar = page.locator('#editor');
      await bar.getByRole('tab', { name: 'Tor', exact: true }).click();
      await bar.getByRole('button', { name: 'Carving', exact: true }).click(); // wczytany Tor staje się ruszony
      await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
      const update = bar.locator('#card-figure').getByRole('button', { name: /^Aktualizuj/ });
      await openSave(page);
      const before = (await api(page, 'GET', `/clips/${track}/`)).data.waypoints;

      let asked = '';
      page.once('dialog', (d) => {
        asked = d.message();
        d.dismiss();
      });
      await update.click();
      await expect.poll(() => asked).toContain(`„${other}”`);
      expect(asked).toContain(`„E2E tor W ${stamp}”`);
      // Odmowa przerywa całość, zanim cokolwiek pójdzie na serwer.
      expect((await api(page, 'GET', `/clips/${track}/`)).data.waypoints).toEqual(before);
      await expect(page.getByRole('alert')).toHaveCount(0);

      page.once('dialog', (d) => d.accept());
      await update.click();
      await expect(page.locator('.warning--ok')).toContainText(`Zapisano: 1 Tor i Figurę „${name}”`);
      expect((await api(page, 'GET', `/clips/${track}/`)).data.waypoints).not.toEqual(before);
    } finally {
      const figs = await api(page, 'GET', '/formations/');
      for (const f of figs.filter((r) => r.label === other)) await drop(page, 'formations', f.slug);
    }
  });

  test('Figura 4-way: cztery miejsca z Torem, opóźnienie P#4 wraca po przeładowaniu', async ({ page }) => {
    // Ponad 120 s lokalnie przy czterech flyerach (cztery razy wczytanie z biblioteki) — jak testy niżej.
    test.slow();
    await openStudio(page);
    stamp = Date.now();
    const trackName = `E2E tor F4 ${stamp}`;
    track = await makeTrack(page, trackName, [[0, 1.2, 0], [0.3, 1.2, 0]]);
    await openStudio(page); // katalog z nowym Torem

    const bar = page.locator('#editor');
    await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
    await bar.getByRole('group', { name: 'Liczba flyerów' }).getByRole('button', { name: '4', exact: true }).click();
    const flyer = bar.getByRole('group', { name: 'Flyer', exact: true });
    await panelTab(page, 'Tory');
    // Zapis Figury wymaga zapisanego Toru w każdym miejscu.
    for (const p of ['P#1', 'P#2', 'P#3', 'P#4']) {
      await flyer.getByRole('button', { name: p, exact: true }).click();
      await showLibrary(page); // przełącznik flyera stoi w kolumnie edycji — zwinął bibliotekę
      await page.getByRole('button', { name: trackName, exact: true }).click();
    }
    await bar.getByLabel('Opóźnienie (s)').fill('0.6'); // aktywny został P#4
    const figura = bar.locator('#card-figure');
    await openSave(page);
    await figura.getByLabel('Nazwa Figury').fill(`E2E figura ${stamp}`);
    await figura.getByLabel('Kod Figury').fill(`E2E4-${stamp}`);
    await figura.getByRole('button', { name: 'Zapisz Figurę', exact: true }).click();
    await panelTab(page, 'Figury');
    await expect(page.locator('#panel-figures').getByRole('button', { name: new RegExp(`E2E4-${stamp}`) })).toBeVisible();

    await openStudio(page);
    await panelTab(page, 'Figury');
    await page.locator('#panel-figures').getByRole('button', { name: new RegExp(`E2E4-${stamp}`) }).click();
    const bar2 = page.locator('#editor');
    await bar2.getByRole('tab', { name: 'Szyk', exact: true }).click();
    await expect(bar2.getByRole('group', { name: 'Liczba flyerów' }).getByRole('button', { name: '4', exact: true })).toHaveClass(/btn--on/);
    const flyer2 = bar2.getByRole('group', { name: 'Flyer', exact: true });
    await expect(flyer2.getByRole('button', { name: /^P#\d$/ })).toHaveCount(4);
    await flyer2.getByRole('button', { name: 'P#4', exact: true }).click();
    await expect(bar2.getByLabel('Opóźnienie (s)')).toHaveValue('0.6');
    // Kontrola negatywna: P#3 ma swoje opóźnienie, nie P#4.
    await flyer2.getByRole('button', { name: 'P#3', exact: true }).click();
    await expect(bar2.getByLabel('Opóźnienie (s)')).toHaveValue('0');
  });

  test('szukajka po kodzie i filtr grupy zostawiają jedną Figurę (F3, G1)', async ({ page }) => {
    await openStudio(page);
    const s = Date.now();
    const t = await makeTrack(page, `E2E fg ${s}`, [[0, 1.2, 0]]);
    const a = await makeFigure(page, `E2E fg snake ${s}`, [t], { group: 'snake', code: `FG-${s}` });
    const b = await makeFigure(page, `E2E fg mixer ${s}`, [t], { group: 'mixer' });
    try {
      await openStudio(page);
      await panelTab(page, 'Figury');
      const figs = page.locator('#panel-figures');
      const snake = figs.locator('.row__main', { hasText: `E2E fg snake ${s}` });
      const mixer = figs.locator('.row__main', { hasText: `E2E fg mixer ${s}` });
      await figs.getByLabel('Szukaj Figury').fill(`E2E fg`);
      await expect(snake).toHaveCount(1);
      await expect(mixer).toHaveCount(1);
      await figs.getByLabel('Filtr grupy').selectOption('snake');
      await expect(snake).toHaveCount(1);
      // Kontrola negatywna: Figura innej grupy znika.
      await expect(mixer).toHaveCount(0);
      await figs.getByLabel('Filtr grupy').selectOption('all');
      await figs.getByLabel('Szukaj Figury').fill(`FG-${s}`);
      await expect(snake).toHaveCount(1);
      await expect(mixer).toHaveCount(0);
      await figs.getByRole('group', { name: 'Filtr liczby flyerów' }).getByRole('button', { name: '2-way' }).click();
      await expect(snake).toHaveCount(0); // 1-way
    } finally {
      await drop(page, 'formations', a);
      await drop(page, 'formations', b);
      await drop(page, 'clips', t);
    }
  });
});

test.describe('Sekwencja', () => {
  let stamp;
  let tracks = [];
  let figures = [];

  test.beforeEach(async ({ page }) => {
    await openStudio(page);
    stamp = Date.now();
    // A kończy się w x = 0,5; B zaczyna w x = −0,5 → doklejenie przesuwa B o 1,00 m.
    const tA = await makeTrack(page, `E2E A ${stamp}`, [[0, 1.2, 0], [0.5, 1.2, 0]]);
    const tB = await makeTrack(page, `E2E B ${stamp}`, [[-0.5, 1.2, 0], [-0.5, 1.2, 0.5]]);
    tracks = [tA, tB];
    figures = [await makeFigure(page, `E2E FA ${stamp}`, [tA]), await makeFigure(page, `E2E FB ${stamp}`, [tB])];
    await openStudio(page); // katalog z nowymi rekordami
  });

  test.afterEach(async ({ page }) => {
    const seqs = await api(page, 'GET', '/sequences/');
    for (const s of seqs.filter((r) => r.label.includes(String(stamp)))) await drop(page, 'sequences', s.slug);
    // Kopie kroku („Zapisz jako nowy Tor") nie są w `tracks` — przed Figurami, jak Sekwencje.
    const clips = await api(page, 'GET', '/clips/');
    for (const c of clips.filter((r) => r.label.includes(String(stamp)) && !tracks.includes(r.slug))) {
      await drop(page, 'clips', c.slug);
    }
    for (const f of figures) await drop(page, 'formations', f);
    for (const t of tracks) await drop(page, 'clips', t);
  });

  /** Nowa Sekwencja z FA i FB (FB doklejona). */
  async function compose(page) {
    await panelTab(page, 'Sekwencje');
    await page.getByRole('button', { name: 'Nowa sekwencja', exact: true }).click();
    await page.getByRole('button', { name: '+ Dodaj Figurę' }).click(); // Z5: przełącza na Figury
    await page.getByRole('button', { name: `Dodaj E2E FA ${stamp} do Sekwencji` }).click();
    await page.getByRole('button', { name: `Dodaj E2E FB ${stamp} do Sekwencji` }).click();
    await panelTab(page, 'Sekwencje');
    return page.getByRole('list', { name: 'Kroki sekwencji' });
  }

  test('doklejony krok: informacja o przesunięciu; zapis na listę; Figura w użyciu nie znika (T1, E6)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // E2: „Nowa" czyści formularz także przy Sekwencji bez id (nigdy niezapisanej).
    await panelTab(page, 'Sekwencje');
    await page.getByRole('button', { name: 'Nowa sekwencja', exact: true }).click();
    await page.getByLabel('Nazwa Sekwencji').fill(`E2E porzucona ${stamp}`);
    await page.getByRole('button', { name: 'Nowa', exact: true }).click();
    await expect(page.getByLabel('Nazwa Sekwencji')).toHaveValue('');
    await page.getByRole('button', { name: 'Zamknij sekwencję', exact: true }).click(); // `compose` zaczyna od pustego panelu
    const steps = await compose(page);
    await expect(steps.getByRole('listitem')).toHaveCount(2);
    await expect(page.getByRole('button', { name: /Krok 2 .*przesunięty o 1,00 m/ })).toBeVisible();
    // Kontrola negatywna: doklejenie to informacja, nie luka.
    await expect(page.getByRole('button', { name: /luka/ })).toHaveCount(0);

    await page.getByLabel('Nazwa Sekwencji').fill(`E2E sekwencja ${stamp}`);
    await page.locator('#card-sequence').getByRole('button', { name: 'Zapisz Sekwencję', exact: true }).click();
    // Pierwsza zapisana Sekwencja: nagłówek biblioteki dopiero się pojawia — zwinięty (2026-09-29).
    await expect(page.locator('#panel-sequences .libhead')).toBeVisible();
    await showLibrary(page);
    const savedRow = page.getByRole('button', { name: new RegExp(`E2E sekwencja ${stamp} · w edytorze`) });
    await expect(savedRow).toBeVisible();
    // Sekwencje w grupach n-way (G3): n-way w nagłówku grupy, w wierszu liczba kroków.
    await expect(savedRow).toContainText('2 kroki');
    // Regex bez „ · w edytorze”: samo `E2E sekwencja ${stamp}` łapie też „Usuń Sekwencję …” (strict mode).
    await expect(
      page.getByRole('group', { name: '1-way' }).getByRole('button', { name: new RegExp(`E2E sekwencja ${stamp} · w edytorze`) })
    ).toBeVisible();

    await panelTab(page, 'Figury');
    // Figura w Sekwencji: odmowa od razu, z grafu — bez modala (uwaga właściciela 2026-09-28).
    await page.getByRole('button', { name: `Usuń Figurę E2E FA ${stamp}` }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('alert')).toContainText('Figura jest w Sekwencjach');
    await expect(page.getByRole('button', { name: `Dodaj E2E FA ${stamp} do Sekwencji` })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('📍 na doklejonym kroku daje lukę; odtwarzanie całości przesuwa czas (T1)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const steps = await compose(page);
    await steps.getByRole('button', { name: /^2\b/ }).click();
    await page.getByRole('button', { name: /Jak nagrany/ }).click();
    await expect(page.getByRole('button', { name: /Krok 2 .*luka 1,00 m/ })).toBeVisible();
    // Kontrola negatywna: przypięty krok nie jest już przesuwany.
    await expect(page.getByRole('button', { name: /przesunięty/ })).toHaveCount(0);

    const summary = page.locator('.editor__summary');
    await expect(summary).toContainText('krok 2/2');
    const before = await summary.textContent();
    await page.getByRole('button', { name: 'Odtwórz' }).click();
    await expect(summary).not.toHaveText(before ?? '');
    await page.getByRole('button', { name: 'Pauza' }).click();
    expect(errors).toEqual([]);
  });

  test('Sekwencja stoi w „Całej komorze”, także po powrocie z Przekroju', async ({ page }) => {
    await compose(page);
    await openView(page);
    const whole = page.getByRole('radio', { name: 'Cała komora' });
    await expect(whole).toBeChecked();
    // Przekrój nie ma „Całej komory”; w edytorze stoi jeden niski flyer, ale to Sekwencja decyduje o kadrze.
    await page.getByRole('button', { name: 'Przekrój', exact: true }).click();
    await expect(page.getByRole('radio', { name: 'Swobodna' })).toBeChecked();
    await page.getByRole('button', { name: 'Tunel', exact: true }).click();
    await expect(whole).toBeChecked();
  });

  test('„Zapisz” w górnym rzędzie prowadzi do pola nazwy Sekwencji, także ze zwiniętego paska i z widoku Figury', async ({ page }) => {
    await compose(page);
    const bar = page.locator('.recordbar');
    const name = page.getByLabel('Nazwa Sekwencji');
    await expect(bar).toContainText('niezapisana');
    await page.getByRole('button', { name: 'Zwiń edycję' }).click();
    await bar.getByRole('button', { name: 'Zapisz', exact: true }).click();
    await expect(name).toBeFocused();

    // Z widoku Figury: okienko nie zapisuje w ciemno, tylko otwiera widok z nazwą i listą braków.
    await name.fill(`E2E pasek ${stamp}`);
    await page.getByRole('navigation', { name: 'Gdzie jesteś' }).getByRole('button', { name: 'Figura', exact: true }).click();
    await openSave(page);
    await page.locator('#savemenu').getByRole('button', { name: 'Przejdź do zapisu Sekwencji' }).click();
    await expect(name).toBeFocused();
    await expect(name).toHaveValue(`E2E pasek ${stamp}`);
    await page.locator('#card-sequence').getByRole('button', { name: 'Zapisz Sekwencję', exact: true }).click();
    await expect(bar).toContainText(`E2E pasek ${stamp}`);
    await expect(bar).toContainText('z biblioteki');

    // „Nowy → Figura” z widoku Sekwencji pokazuje okienko z polem nazwy Figury.
    await showLibrary(page);
    const menu = page.locator('#panel .newmenu');
    await menu.locator('summary').click();
    await menu.getByRole('button', { name: /^Figura/ }).click();
    await expect(page.getByLabel('Nazwa Figury')).toBeFocused();
  });

  test('pole kroku opuszczone bez zmiany nie brudzi zapisanej Sekwencji (S7)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const steps = await compose(page);
    await page.getByLabel('Nazwa Sekwencji').fill(`E2E czysta ${stamp}`);
    await page.locator('#card-sequence').getByRole('button', { name: 'Zapisz Sekwencję', exact: true }).click();
    // Pierwsza zapisana Sekwencja: nagłówek biblioteki dopiero się pojawia — zwinięty (2026-09-29).
    await expect(page.locator('#panel-sequences .libhead')).toBeVisible();
    await showLibrary(page);
    await expect(page.getByRole('button', { name: new RegExp(`E2E czysta ${stamp} · w edytorze`) })).toBeVisible();
    const meta = page.locator('.seq__meta');
    await expect(meta).not.toContainText('niezapisana');

    await steps.getByRole('button', { name: /^2\b/ }).click();
    const lead = page.getByLabel('Dolot (s)', { exact: true });
    await lead.focus();
    await lead.blur();
    await expect(meta).not.toContainText('niezapisana');

    // Kontrola pozytywna: prawdziwa zmiana w tym samym polu brudzi.
    await lead.fill('0.5');
    await lead.blur();
    await expect(meta).toContainText('niezapisana');
    expect(errors).toEqual([]);
  });

  test('edycja waypointu w kroku nie zmienia Toru w bibliotece, krok dostaje ✎ (T2)', async ({ page }) => {
    const steps = await compose(page);
    const before = await api(page, 'GET', `/clips/${tracks[1]}/`);
    await steps.getByRole('button', { name: /^2\b/ }).click();
    await page.getByRole('button', { name: '✎ Otwórz', exact: true }).click();
    await expect(page.getByRole('navigation', { name: 'Gdzie jesteś' })).toContainText('2.');

    const bok = page.getByRole('slider', { name: /^W bok/ });
    await bok.focus();
    for (let i = 0; i < 10; i++) await bok.press('ArrowRight');
    await page.getByRole('navigation', { name: 'Gdzie jesteś' }).getByRole('button', { name: /^Sekwencja „/ }).click();

    const after = await api(page, 'GET', `/clips/${tracks[1]}/`);
    expect(after.data.waypoints).toEqual(before.data.waypoints);
    await expect(steps.getByRole('button', { name: /^2\b/ }).getByTitle('zmieniony tutaj')).toBeVisible();
    // Kontrola negatywna: krok 1 nie dostał lokalnej wersji.
    await expect(steps.getByRole('button', { name: /^1\b/ }).getByTitle('zmieniony tutaj')).toHaveCount(0);
  });

  test('„Zapisz jako nowy Tor” w kroku dwa razy daje dwa nowe Tory, oryginał bez zmian (ustalenie 10)', async ({ page }) => {
    test.slow(); // 34 s w pełnym przebiegu przy limicie 60 s
    const steps = await compose(page);
    const before = await api(page, 'GET', `/clips/${tracks[1]}/`);
    await steps.getByRole('button', { name: /^2\b/ }).click();
    await page.getByRole('button', { name: '✎ Otwórz', exact: true }).click();
    const bok = page.getByRole('slider', { name: /^W bok/ });
    await bok.focus();
    for (let i = 0; i < 5; i++) await bok.press('ArrowRight');
    await page.getByRole('navigation', { name: 'Gdzie jesteś' }).getByRole('button', { name: /^Sekwencja „/ }).click();

    const copies = async () =>
      (await api(page, 'GET', '/clips/')).filter((c) => c.label.includes(String(stamp)) && c.label.includes('krok 2'));
    const save = page.locator('.localbox').getByRole('button', { name: 'Zapisz jako nowy Tor' });
    await save.click();
    await expect.poll(async () => (await copies()).length).toBe(1);
    await save.click();
    await expect.poll(async () => (await copies()).length).toBe(2);

    const made = await copies();
    expect(new Set(made.map((c) => c.slug)).size).toBe(2);
    expect(made.filter((c) => c.label.endsWith(' (2)'))).toHaveLength(1);
    const after = await api(page, 'GET', `/clips/${tracks[1]}/`);
    expect(after.data.waypoints).toEqual(before.data.waypoints);
  });

  test('Ctrl+Z przez wejście w krok 2-way: Figurę da się zapisać, a po wczytaniu Toru spina go, nie dokładając nowego (Review Focus 1)', async ({ page }) => {
    test.slow(); // 44 s w pełnym przebiegu przy limicie 60 s
    figures.push(await makeFigure(page, `E2E F2 ${stamp}`, tracks));
    await openStudio(page); // katalog z Figurą 2-way
    await panelTab(page, 'Sekwencje');
    await page.getByRole('button', { name: 'Nowa sekwencja', exact: true }).click();
    await page.getByRole('button', { name: '+ Dodaj Figurę' }).click();
    await page.getByRole('button', { name: `Dodaj E2E F2 ${stamp} do Sekwencji` }).click();
    await page.getByRole('button', { name: '✎ Otwórz', exact: true }).click();
    await expect(page.getByRole('navigation', { name: 'Gdzie jesteś' })).toContainText('1.');
    await page.keyboard.press('Control+z'); // edytor wraca do 1-way sprzed wejścia
    await expect(page.locator('.editor__title')).toHaveText('Sekwencja');

    // Karta Figury stoi w kroku „Szyk” zwykłej edycji — z widoku Sekwencji wchodzi się do niej okruszkiem „Figura”.
    await page.getByRole('navigation', { name: 'Gdzie jesteś' }).getByRole('button', { name: 'Figura', exact: true }).click();
    const bar = page.locator('#editor');
    await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
    const figura = bar.locator('#card-figure');
    await openSave(page);
    await figura.getByLabel('Nazwa Figury').fill(`E2E F1 ${stamp}`);
    const saveFigure = figura.getByRole('button', { name: 'Zapisz Figurę', exact: true });
    // Zapis Figury nie czeka na zapisany Tor w miejscu: niezapisany zapisze się razem z nią (D2), więc przycisk jest czynny.
    await expect(saveFigure).toBeEnabled();
    await panelTab(page, 'Tory');
    await page.getByRole('button', { name: `E2E A ${stamp}`, exact: true }).click();
    // Karta jest w kolumnie edycji, nie w zakładce biblioteki — wpisana nazwa przeżywa wczytanie Toru.
    await openSave(page);
    await expect(saveFigure).toBeEnabled();
    await saveFigure.click();
    await expect(page.locator('.warning--ok')).toContainText(`Zapisano: Figurę „E2E F1 ${stamp}”`);
    const saved = (await api(page, 'GET', '/formations/')).find((f) => f.label === `E2E F1 ${stamp}`);
    figures.push(saved.slug);
    // Kontrola negatywna: wczytany, czysty Tor nie dostał kopii — Figura wskazuje na niego samego.
    expect(saved.data.flyers.map((f) => f.clipId)).toEqual([tracks[0]]);
  });
});
