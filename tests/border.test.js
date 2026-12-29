import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strip } from '../src/border.js';
import { makeLand } from '../src/layout.js';

const AROUND = Array.from({ length: 11 }, (_, i) => i - 5); // half a map unit: near some corners the distance changes slowly

for (const n of [1, 2, 12, 40]) test(`the line runs round its own land only, ${n} domains`, () => {
  const land = makeLand(Array.from({ length: n }, (_, i) => ({ d: `site${i}.example`, visitors: (i * 7919) % 5000 })), (e) => e.visitors), { W, CELL, X0, Z0 } = land.grid;
  land.sites.forEach((s, index) => {
    const { position, distance, faces } = strip(land, index), mine = (k) => land.owner[k] === index && land.shore[k] > 0;
    assert.ok(faces.length && faces.every((p) => p < distance.length) && position.every(Number.isFinite), `${s.e.d} has a border`);
    const cell = (p) => Math.round((position[p * 3 + 2] - Z0) / CELL) * W + Math.round((position[p * 3] - X0) / CELL);
    distance.forEach((d, p) => assert.equal(d > 0, mine(cell(p)), `${s.e.d}: only its own dry land is inside`));
    // The line is drawn where the distance passes zero: every such square must hold both its own ground and something else.
    let crossed = 0;
    for (let i = 0; i < faces.length; i += 3) { const d = faces.slice(i, i + 3).map((p) => distance[p]); if (Math.min(...d) <= 0 && Math.max(...d) > 0) crossed++; }
    assert.ok(crossed > 20, `${s.e.d}: ${crossed} pieces of line`);
    const alone = distance.filter((d, p) => { const k = cell(p); return d > -CELL * 0.2 && d <= 0 && !AROUND.some((a) => AROUND.some((b) => mine(k + a * W + b))); });
    assert.equal(alone.length, 0, `${s.e.d}: no line away from its land`);
  });
});
