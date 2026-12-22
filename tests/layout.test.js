import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeLand } from '../src/layout.js';
import { LANDS, place } from '../src/places.js';

const list = (n, f = () => ({})) => Array.from({ length: n }, (_, i) => ({ d: `site${i}.example`, visitors: (i * 7919) % 5000, ...f(i) }));
const check = (land, n) => {
  assert.equal(land.sites.length, n);
  for (const s of land.sites) {
    for (const k of ['x', 'z', 'y', 'reach', 'area']) assert.ok(Number.isFinite(s[k]), `${s.e.d} ${k} = ${s[k]}`);
    assert.ok(s.area > 0 && land.at(land.shore, s.x, s.z) > 0, `${s.e.d} has dry land`);
  }
  assert.ok(land.height.every(Number.isFinite));
};

for (const n of [1, 2, 3, 12, 22, 40, 60]) test(`${n} domains all get land`, () => check(makeLand(list(n), (e) => e.visitors), n));
test('no numbers at all: equal plots, no fog', () => { const l = makeLand(list(5), () => null); check(l, 5); assert.ok(l.sites.every((s) => s.known)); });
test('one unknown number is in fog', () => { const l = makeLand(list(4), (e) => (e.d === 'site2.example' ? null : 10)); assert.deepEqual(l.sites.map((s) => s.known), [true, true, false, true]); });
test('one giant leaves room for the rest', () => check(makeLand(list(20), (e) => (e.d === 'site0.example' ? 5e6 : 1)), 20));
for (const land of Object.keys(LANDS)) test(`only ${land}`, () => check(makeLand(list(3, () => ({ land })), (e) => e.visitors), 3));
test('adding a domain at the end moves nobody', () => { const g = [[0, 0], [5, 5], [20, 1], [-9, 9]]; assert.deepEqual(place(list(30), g).slice(0, 29), place(list(29), g)); });
