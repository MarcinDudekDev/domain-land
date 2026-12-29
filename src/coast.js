// The outline of the country, made from the domain names. Every name adds its own small set of waves
// to the four shores, so other names give another country, the same names always the same one, and
// one more name on a long list bends the shore a little instead of redrawing it.
import { fbm, random } from './math.js';

const WAVES = 4, SIDES = 4, PER_SIDE = 1 + 2 * WAVES; // per side: how far in the sea comes, then the waves
export const LAND = 0.7; // share of the map that is dry, the same for everyone

const seed = (name) => { let h = 2166136261; for (const c of name) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h ^ (h >>> 15); };

export function outline(names) { // about normally distributed numbers, whatever the length of the list
  const sum = new Float64Array(SIDES * PER_SIDE);
  for (const name of [...names].sort()) {
    const rand = random(seed(name));
    for (let i = 0; i < sum.length; i++) sum[i] += Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  }
  return sum.map((v) => v / Math.sqrt(names.length));
}

// Returns (x, z) => above zero is land, roughly in map units from the shore. hx, hz: half the size of the map;
// scale: how much bigger than normal it is. A bigger map keeps its shape.
export function makeCoast(names, hx, hz, scale = 1) {
  const p = outline(names);
  const reached = Array.from({ length: SIDES }, () => new Map());
  const reach = (side, along, most) => { // how far the sea comes in from this side; most keeps the country in one piece
    const cache = reached[side];
    if (cache.has(along)) return cache.get(along);
    const at = side * PER_SIDE;
    let v = 3 + 4.5 * p[at];
    for (let k = 1; k <= WAVES; k++) { const a = along * Math.PI * k * 0.9; v += (3.6 / k ** 0.8) * (p[at + 2 * k - 1] * Math.cos(a) + p[at + 2 * k] * Math.sin(a)); }
    const out = scale * most * Math.tanh(v / most);
    cache.set(along, out);
    return out;
  };
  const raw = (x, z) => {
    const u = x / hx, v = z / hz;
    const inset = Math.min(x + hx - reach(0, v, 17), hx - x - reach(1, v, 17), z + hz - reach(2, u, 11), hz - z - reach(3, u, 11));
    return inset + (fbm(x * 0.2 + 3, z * 0.2) - 0.5) * 5 * Math.sqrt(scale);
  };
  const all = [];
  for (let z = -hz; z <= hz; z += scale) for (let x = -hx; x <= hx; x += scale) all.push(raw(x, z));
  const level = all.sort((a, b) => b - a)[Math.floor(all.length * LAND)];
  return (x, z) => raw(x, z) - level;
}
