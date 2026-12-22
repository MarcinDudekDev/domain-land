import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeLand } from '../src/layout.js';
import { check, names } from './helpers.js';

for (let part = 1; part < 4; part += 2) test(`random lists build a whole map, part ${part + 1}`, () => { let rivers = 0; for (let f = part; f < 40; f += 4) { const n = 1 + (f * 7) % 25, l = makeLand(names(n, f).map((d, i) => ({ d, visitors: (i * 7919) % 5000 })), (e) => e.visitors); check(l, n); rivers += l.river.some((v) => v < 0.2); } assert.ok(rivers >= 9, `${rivers} of 10 have a river`); });
