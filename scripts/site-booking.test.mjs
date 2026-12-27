// Formularz „Kiedy lecimy?” na made4.pl — czyste funkcje z booking.js (plan strony, Task 9).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  inquiryBody, likesLabel, slotLabel, voucherMessage, waLink, waMessage,
} from '../server/www/static/www/booking.js';

const FIELDS = { name: ' Jan ', phone: '+48 600 000 000', level: 'first', message: '  Hej ', offer: 'aff' };

test('waMessage: pełna wiadomość w kolejności z decyzji 11', () => {
  assert.equal(
    waMessage({ ...FIELDS, slot: 'pt., 24 paź, 17:30' }),
    'Cześć Rafał, chcę umówić zajęcia: przygotowanie do AFF.\n'
      + 'Poziom: pierwszy raz.\n'
      + 'Proponowany termin: pt., 24 paź, 17:30.\n'
      + 'Hej\n'
      + 'Jan, +48 600 000 000',
  );
});

test('waMessage: bez oferty, slotu i wiadomości puste części wypadają', () => {
  const lines = waMessage({ name: 'Ola', phone: '600000000', level: 'few', message: '' }).split('\n');
  assert.deepEqual(lines, ['Cześć Rafał, chcę umówić zajęcia.', 'Poziom: latałem kilka razy.', 'Ola, 600000000']);
});

test('waMessage: nieznany klucz oferty nie trafia do wiadomości', () => {
  assert.match(waMessage({ ...FIELDS, offer: 'tandem' }), /^Cześć Rafał, chcę umówić zajęcia\.\n/);
});

test('waLink: numer i zakodowany tekst, nowa linia jako %0A', () => {
  assert.equal(waLink('a\nb ą'), 'https://wa.me/48531356412?text=a%0Ab%20%C4%85');
});

test('slotLabel: dzień i godzina po polsku, w strefie Warszawy', () => {
  assert.equal(slotLabel('2026-10-23', '17:30'), 'pt., 23 paź, 17:30');
});

test('inquiryBody: slot, UTM i referrer', () => {
  const body = inquiryBody(FIELDS, { date: '2026-10-24', from: '17:30' }, '?utm_source=ig&oferta=aff', 'https://instagram.com/');
  assert.deepEqual(body, {
    name: 'Jan', phone: '+48 600 000 000', level: 'first', offer: 'aff', message: 'Hej', website: '',
    slot_date: '2026-10-24', slot_from: '17:30', utm_source: 'ig', referrer: 'https://instagram.com/',
  });
});

test('inquiryBody: bez slotu idzie wpisany termin, nieznana oferta jest pusta', () => {
  const body = inquiryBody({ ...FIELDS, offer: 'tandem', preferred: ' weekend ' }, null, '', '');
  assert.equal(body.preferred, 'weekend');
  assert.equal(body.offer, '');
  assert.equal('slot_date' in body, false);
  assert.equal('referrer' in body, false);
});

test('likesLabel: polska odmiana licznika serc', () => {
  assert.deepEqual(
    [0, 1, 2, 4, 5, 12, 14, 21, 22, 112, 124].map(likesLabel),
    ['0 polubień', '1 polubienie', '2 polubienia', '4 polubienia', '5 polubień', '12 polubień', '14 polubień',
      '21 polubień', '22 polubienia', '112 polubień', '124 polubienia'],
  );
});

test('voucherMessage: kod, miejsce i termin; bez wyboru sam kod', () => {
  const start = 'Dzień dobry, mam voucher Made4 A. Chcę umówić lot.';
  assert.equal(voucherMessage({ code: 'A' }), start);
  assert.equal(voucherMessage({ code: 'A', place: 'P', date: '2027-01-17', time: 'rano' }), `${start}\nMiejsce: P.\nProponowany termin: niedziela, 17 stycznia 2027, rano.`);
});

test('English page: message, slot and likes in English', () => {
  assert.equal(slotLabel('2026-10-23', '17:30', 'en').replace(',', ''), 'Fri 23 Oct 17:30');
  assert.equal(
    waMessage({ offer: 'aff', level: 'first', slot: '', name: 'Ann', phone: '600', lang: 'en' }),
    'Hi Rafał, I would like to book a session: AFF preparation.\nLevel: first time.\nAnn, 600',
  );
  assert.equal(likesLabel(1, 'en'), '1 like');
  assert.equal(likesLabel(3, 'en'), '3 likes');
});
