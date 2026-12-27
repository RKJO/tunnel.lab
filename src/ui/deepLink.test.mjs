import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookingUrl, forcedViewer, libraryUrl, otherLanguageQuery, parse, viewerQuery } from './deepLink.js';

test('parse: pierwszy znany parametr w kolejności pose, track, figure, sequence', () => {
  assert.deepEqual(parse('?figure=abc'), { type: 'figure', slug: 'abc' });
  assert.deepEqual(parse('?sequence=s&pose=p'), { type: 'pose', slug: 'p' });
  assert.equal(parse('?x=1'), null);
  assert.equal(parse('?pose='), null);
  assert.equal(parse(''), null);
});

test('bookingUrl: formularz na made4.pl ze źródłem z playera', () => {
  assert.equal(bookingUrl('abc'), 'https://made4.pl/?utm_source=tunnel.lab&utm_medium=player&utm_content=abc#zgloszenie');
  assert.equal(bookingUrl(), 'https://made4.pl/?utm_source=tunnel.lab&utm_medium=player#zgloszenie');
});

test('link ze strony (`player=1`) wymusza widok oglądającego; link z Instagrama nie', () => {
  assert.equal(forcedViewer('?pose=belly-neutral&player=1'), true);
  assert.equal(forcedViewer('?pose=belly-neutral'), false);
  assert.equal(forcedViewer('?pose=belly-neutral&player=0'), false);
});

test('viewerQuery: adres wybranego rekordu, z zachowanym `player=1`', () => {
  assert.equal(viewerQuery('track', 'abc', '?pose=x'), '?track=abc');
  assert.equal(viewerQuery('pose', 'abc', '?track=x&player=1'), '?pose=abc&player=1');
});

test('lang=en zostaje w adresie i prowadzi na angielską stronę', () => {
  assert.equal(viewerQuery('track', 'b', '?pose=a&player=1&lang=en'), '?track=b&player=1&lang=en');
  assert.equal(otherLanguageQuery('?pose=a&player=1'), '?pose=a&player=1&lang=en');
  assert.equal(otherLanguageQuery('?pose=a&player=1&lang=en'), '?pose=a&player=1');
  assert.match(bookingUrl('a', 'en'), /^https:\/\/made4\.pl\/en\/\?.*#zgloszenie$/);
  assert.equal(libraryUrl('back', 'en'), 'https://made4.pl/en/library/#horizontal');
});
