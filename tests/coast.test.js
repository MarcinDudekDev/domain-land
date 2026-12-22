import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeCoast } from '../src/coast.js';
import { names } from './helpers.js';

const mask = (list) => { const c = makeCoast(list, 30, 19), out = []; for (let z = -19; z <= 19; z++) for (let x = -30; x <= 30; x++) out.push(c(x, z) > 0); return out; };
const differ = (a, b) => a.filter((v, i) => v !== b[i]).length / a.length;
const pieces = (m) => { // size of the biggest piece of land as a share of all land
  const seen = new Set(); let top = 0;
  m.forEach((dry, s) => { if (!dry || seen.has(s)) return; const todo = [s]; let n = 0; seen.add(s); while (todo.length) { const k = todo.pop(), x = k % 61; n++; for (const [q, ok] of [[k - 1, x > 0], [k + 1, x < 60], [k - 61, true], [k + 61, true]]) if (ok && m[q] && !seen.has(q)) { seen.add(q); todo.push(q); } } top = Math.max(top, n); });
  return top / m.filter(Boolean).length;
};
test('the same names give the same coast, in any order', () => { const l = names(12); assert.deepEqual(mask(l), mask([...l].reverse())); });
test('other names give another coast', () => { const all = [1, 3, 12, 60].flatMap((n) => [0, 1, 2, 3, 4].map((f) => mask(names(n, f + n * 10)))); all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(differ(a, b) > 0.05, `only ${differ(a, b)}`))); });
test('one more name on a long list bends the coast, it does not redraw it', () => { for (let f = 0; f < 20; f++) { const l = names(23, f), d = differ(mask(l.slice(0, 22)), mask(l)); assert.ok(d > 0 && d < 0.15, `${d}`); } });
test('400 coasts: always one country with enough land', () => { for (let f = 0; f < 400; f++) { const m = mask(names(1 + (f % 30), f)); assert.ok(pieces(m) > 0.95, `list ${f}: ${pieces(m)}`); const share = m.filter(Boolean).length / m.length; assert.ok(share > 0.6 && share < 0.8, `${share}`); } });
