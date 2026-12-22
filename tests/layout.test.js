import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeLand } from '../src/layout.js';
import { check } from './helpers.js';
import { LANDS, place } from '../src/places.js';

const list = (n, f = () => ({})) => Array.from({ length: n }, (_, i) => ({ d: `site${i}.example`, visitors: (i * 7919) % 5000, ...f(i) }));

for (const n of [1, 2, 3, 12, 22, 40, 60]) test(`${n} domains all get land`, () => check(makeLand(list(n), (e) => e.visitors), n));
test('no numbers at all: equal plots, no fog', () => { const l = makeLand(list(5), () => null); check(l, 5); assert.ok(l.sites.every((s) => s.known)); });
test('one unknown number is in fog', () => { const l = makeLand(list(4), (e) => (e.d === 'site2.example' ? null : 10)); assert.deepEqual(l.sites.map((s) => s.known), [true, true, false, true]); });
test('one giant leaves room for the rest', () => check(makeLand(list(20), (e) => (e.d === 'site0.example' ? 5e6 : 1)), 20));
for (const land of Object.keys(LANDS)) test(`only ${land}`, () => check(makeLand(list(3, () => ({ land })), (e) => e.visitors), 3));
test('adding a domain at the end moves nobody', () => { const g = Array.from({ length: 600 }, (_, i) => [(i % 30) * 2 - 30, Math.floor(i / 30) * 1.9 - 19]); assert.deepEqual(place(list(30), g).slice(0, 29), place(list(29), g)); });
