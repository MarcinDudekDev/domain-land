import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeLand } from '../src/layout.js';
import { check, names } from './helpers.js';

test('100 domains: the map grows and every place gets room', () => {
  const land = makeLand(names(100).map((d, i) => ({ d, visitors: Math.round(20000 / (i + 1)) })), (e) => e.visitors), { scale } = land.grid;
  check(land, 100);
  assert.ok(scale > 1.4, `scale ${scale}`);
  assert.ok(new Set(land.owner).size === 100, 'nobody loses their land');
  const smallest = Math.min(...land.sites.map((s) => s.area)) * 1596 * scale ** 2;
  assert.ok(smallest > 24, `smallest plot ${smallest}`);
});
