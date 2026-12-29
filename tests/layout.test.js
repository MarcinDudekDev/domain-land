import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gridFor, makeLand } from '../src/layout.js';
import { check } from './helpers.js';
import { LANDS, place } from '../src/places.js';

const list = (n, f = () => ({})) => Array.from({ length: n }, (_, i) => ({ d: `site${i}.example`, visitors: (i * 7919) % 5000, ...f(i) }));

for (const n of [1, 2, 3, 12, 22, 40]) test(`${n} domains all get land`, () => check(makeLand(list(n), (e) => e.visitors), n));
test('no numbers at all: equal plots, no fog', () => { const l = makeLand(list(5), () => null); check(l, 5); assert.ok(l.sites.every((s) => s.known)); });
test('one unknown number is in fog', () => { const l = makeLand(list(4), (e) => (e.d === 'site2.example' ? null : 10)); assert.deepEqual(l.sites.map((s) => s.known), [true, true, false, true]); });
test('one giant leaves room for the rest', () => check(makeLand(list(20), (e) => (e.d === 'site0.example' ? 5e6 : 1)), 20));
for (const land of Object.keys(LANDS)) test(`only ${land}`, () => check(makeLand(list(3, () => ({ land })), (e) => e.visitors), 3));
test('adding a domain at the end moves nobody', () => { const g = Array.from({ length: 600 }, (_, i) => [(i % 30) * 2 - 30, Math.floor(i / 30) * 1.9 - 19]); assert.deepEqual(place(list(30), g).slice(0, 29), place(list(29), g)); });
test('a normal list keeps the normal map', () => { for (const n of [1, 3, 12, 20]) assert.equal(gridFor(0.8 / n).scale, 1); });
test('a crowded list gets a bigger map, up to a limit', () => { const s = [30, 60, 120, 1000].map((n) => gridFor(0.4 / n).scale); assert.ok(s[0] > 1 && s[1] > s[0] && s[2] > s[1] && s[3] === 3.5, `${s}`); });
test('a score sizes the land directly, and a missing one gets the smallest piece', () => {
  const score = [2.5, 2, 1.5, 1, 0.8, null], l = makeLand(list(6, (i) => ({ score: score[i] })), (e) => e.score, (v) => v), a = l.sites.map((s) => s.area);
  check(l, 6); assert.ok(Math.abs(a[0] / a[3] - 2.5) < 0.4 && Math.abs(a[0] / a[1] - 1.25) < 0.2, `${a}`);
  assert.equal(Math.min(...a), a[5]); assert.deepEqual(l.sites.map((s) => s.known), [true, true, true, true, true, false]);
});
