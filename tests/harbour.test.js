import test from 'node:test';
import assert from 'node:assert/strict';
import { makeLand } from '../src/layout.js';
import { check, names } from './helpers.js';

test('a harbour keeps its shore, whatever the size of the other lands', () => {
  const others = ['market', 'forge', 'library', 'farm', 'inn', 'arena', 'tower'];
  for (const [n, at] of [[2, 0], [12, 5], [22, 3], [22, 17], [40, 8]]) {
    const list = names(n, n + at).map((d, i) => ({ d, land: i === at ? 'harbour' : others[i % 7], visitors: (i * 7919) % 5000 }));
    const land = makeLand(list, (e) => e.visitors);
    check(land, n);
    assert.equal(land.sites[at].landmark, 'harbour', `${n} lands, harbour is number ${at}`);
  }
});
