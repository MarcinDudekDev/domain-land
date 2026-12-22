// The flat map as plain numbers: who owns which ground, how high it is, where rivers and roads run.
import { place } from './places.js';

export const W = 601, H = 381, CELL = 0.1, X0 = -30, Z0 = -19;
const { hypot, min, max, floor, exp, abs, sin, cos, sqrt } = Math;
export const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export function noise(x, y) {
  const i = floor(x), j = floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return mix(mix(hash(i, j), hash(i + 1, j), a), mix(hash(i, j + 1), hash(i + 1, j + 1), a), b);
}
export const fbm = (x, y, n = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += a * noise(x, y); t += a; a /= 2; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / t; };
export function random(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Ground per kind of land. hill = rolling, ridge = rock, tree = density, pine = share of conifers.
export const BIOMES = {
  coast: { base: 0.35, hill: 0.5, ridge: 0, tree: 0.42, pine: 0.3, a: '#7f9a4c', b: '#a3a95e', fields: 0.6 },
  plains: { base: 0.4, hill: 0.4, ridge: 0, tree: 0.13, pine: 0, a: '#8aa24c', b: '#b0ae5c', fields: 1 },
  woods: { base: 0.55, hill: 0.9, ridge: 0, tree: 0.95, pine: 0.45, a: '#4f7338', b: '#6b8543' },
  oldwoods: { base: 0.6, hill: 1.1, ridge: 0.3, tree: 1, pine: 0.9, a: '#3d5f3a', b: '#58703f' },
  highland: { base: 1.1, hill: 1.9, ridge: 0.7, tree: 0.28, pine: 0.8, a: '#7f9152', b: '#a39c66' },
  mountain: { base: 1.5, hill: 1.2, ridge: 3.4, tree: 0.4, pine: 1, a: '#6d7c58', b: '#8a8871' },
  ash: { base: 0.8, hill: 0.7, ridge: 1.1, tree: 0.05, pine: 1, a: '#554b45', b: '#6d5d50' },
  marsh: { base: 0.02, hill: 0.24, ridge: 0, tree: 0.3, pine: 0.1, a: '#5d6638', b: '#74713f' },
  meadow: { base: 0.45, hill: 0.6, ridge: 0, tree: 0.2, pine: 0.1, a: '#7fa04e', b: '#a2b361', flowers: 1 },
  heath: { base: 0.8, hill: 0.9, ridge: 0.5, tree: 0.15, pine: 0.6, a: '#85855a', b: '#94775c' },
};

const coastAt = (x, z) => { // above zero is land, roughly in map units from the shore
  const west = x + 19.5 - 8 * exp(-((z - 4) ** 2) / 26) + (fbm(x * 0.13 + 3, z * 0.13) - 0.5) * 11;
  const south = 21.5 - z - 0.16 * x + (fbm(x * 0.11, z * 0.11 + 40) - 0.5) * 9;
  return min(west, south);
};

function dijkstra(cost, w, h, from, done) {
  const dist = new Float32Array(w * h).fill(Infinity), back = new Int32Array(w * h).fill(-1), heap = [[0, from]];
  dist[from] = 0;
  const push = (n) => { let i = heap.push(n) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= n[0]) break; heap[i] = heap[p]; i = p; } heap[i] = n; };
  const pop = () => { const top = heap[0], n = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= n[0]) break; heap[i] = heap[c]; i = c; } heap[i] = n; } return top; };
  while (heap.length) {
    const [d, c] = pop();
    if (d > dist[c]) continue;
    if (done(c)) { const path = []; for (let k = c; k >= 0; k = back[k]) path.push(k); return path.reverse(); }
    const x = c % w, y = (c / w) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx, nd = d + cost[n] * hypot(dx, dy);
      if (nd < dist[n]) { dist[n] = nd; back[n] = c; push([nd, n]); }
    }
  }
  return [];
}
const chaikin = (p) => p.length < 3 ? p : [p[0], ...p.slice(1).flatMap((b, i) => { const a = p[i]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }), p.at(-1)];

export function makeLand(domains, measure) {
  // Area follows the square root of the chosen number; places without that number get the smallest plot.
  const values = domains.map(measure), roots = values.map((v) => sqrt(v ?? 0)), known = values.some((v) => v !== null);
  const floorArea = max(max(...roots) * 0.1, roots.reduce((a, b) => a + b, 0) / roots.length * 0.35) || 1; // || 1: nothing known yet, so equal plots
  const step = 0.5, pts = [];
  for (let z = Z0; z <= -Z0; z += step) for (let x = X0; x <= -X0; x += step) if (coastAt(x, z) > 0.3) pts.push([x, z]);
  const sites = place(domains, pts).map((p, i) => ({ ...p, e: domains[i], r: 0, share: max(floorArea, roots[i]), known: !known || values[i] !== null })); // fog marks the odd ones out, not a map without the number
  const world2 = (n) => n * step * step; // cells to square map units
  const total = sites.reduce((s, a) => s + a.share, 0);

  for (let round = 0; round < 140; round++) { // grow or shrink each region until its area is right
    const sum = sites.map(() => [0, 0, 0]);
    for (const [x, z] of pts) {
      let best = Infinity, who = 0;
      sites.forEach((s, i) => { const d = (x - s.x) ** 2 + (z - s.z) ** 2 - s.r; if (d < best) { best = d; who = i; } });
      sum[who][0]++; sum[who][1] += x; sum[who][2] += z;
    }
    sites.forEach((s, i) => {
      const [n, sx, sz] = sum[i], want = (s.share / total) * pts.length;
      s.r += (want - n) * step * step * 0.22;
      if (n) { s.x += (sx / n - s.x) * 0.25; s.z += (sz / n - s.z) * 0.25; s.area = n / pts.length; s.reach = Math.sqrt(world2(n) / Math.PI); }
    });
  }

  const owner = new Uint8Array(W * H), edge = new Float32Array(W * H), height = new Float32Array(W * H), shore = new Float32Array(W * H);
  const river = new Float32Array(W * H).fill(9), road = new Float32Array(W * H).fill(9), mixes = [];
  const near = (x, z) => { // nearest regions with the distance to their shared border
    const wx = x + (fbm(x * 0.28, z * 0.28) - 0.5) * 3.4, wz = z + (fbm(x * 0.28 + 50, z * 0.28) - 0.5) * 3.4;
    const all = sites.map((s, i) => ({ i, d: (wx - s.x) ** 2 + (wz - s.z) ** 2 - s.r })).sort((a, b) => a.d - b.d);
    const a = sites[all[0].i];
    return all.slice(0, 4).map(({ i, d }, k) => ({ i, b: k ? (d - all[0].d) / (2 * max(0.5, hypot(sites[i].x - a.x, sites[i].z - a.z))) : 0 }));
  };
  const relief = (x, z, near4) => {
    let h = 0, t = 0;
    const roll = fbm(x * 0.2, z * 0.2) - 0.35, rock = (1 - abs(2 * fbm(x * 0.24 + 9, z * 0.24, 5) - 1)) ** 3;
    for (const { i, b } of near4) { const w = 1 - smooth(0, 2.6, b), m = BIOMES[sites[i].biome]; if (w) { h += w * (m.base + m.hill * roll + m.ridge * rock); t += w; } }
    return h / t;
  };
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
    const x = X0 + i * CELL, z = Z0 + j * CELL, n = near(x, z), c = coastAt(x, z);
    owner[k] = n[0].i; edge[k] = n[1]?.b ?? 9; shore[k] = c; mixes.push(n);
    height[k] = c < 0 ? max(-2.4, c * 0.34) - 0.05 : smooth(0, 3.2, c) * relief(x, z, n) + 0.05;
  }
  const at = (field, x, z) => field[clamp(Math.round((z - Z0) / CELL), 0, H - 1) * W + clamp(Math.round((x - X0) / CELL), 0, W - 1)];

  for (const port of sites.filter((s) => s.landmark === 'harbour')) { // the harbour town moves down to its shore, its piers face west
  let bestPort = Infinity;
  for (let k = 0; k < W * H; k += 3) if (sites[owner[k]] === port && shore[k] > 0.7 && shore[k] < 1) {
    const x = X0 + (k % W) * CELL, z = Z0 + ((k / W) | 0) * CELL, d = hypot(x - port.x, z - port.z);
    if (d < bestPort && at(shore, x - 1.6, z) < 0) { bestPort = d; port.px = x; port.pz = z; }
  }
  if (port.px !== undefined) { port.x = port.px; port.z = port.pz; } else port.landmark = 'market'; // no sea on this land, so no ships
  }

  // Rivers and roads are found on a coarse grid. Rivers like borders and low ground, roads avoid climbing.
  const S = 4, cw = floor((W - 1) / S) + 1, ch = floor((H - 1) / S) + 1, cell = (x, z) => clamp(Math.round((z - Z0) / CELL / S), 0, ch - 1) * cw + clamp(Math.round((x - X0) / CELL / S), 0, cw - 1);
  const world = (c) => [X0 + (c % cw) * CELL * S, Z0 + ((c / cw) | 0) * CELL * S];
  const pick = (f) => Float32Array.from({ length: cw * ch }, (_, c) => { const [x, z] = world(c); return f(x, z); });
  const draw = (field, path, reach) => { let p = path.map(world); for (let i = 0; i < 3; i++) p = chaikin(p); for (const [x, z] of p) {
    const ci = (x - X0) / CELL, cj = (z - Z0) / CELL, n = reach / CELL;
    for (let j = max(0, floor(cj - n)); j <= min(H - 1, cj + n); j++) for (let i = max(0, floor(ci - n)); i <= min(W - 1, ci + n); i++) { const d = hypot(i - ci, j - cj) * CELL, k = j * W + i; if (d < field[k]) field[k] = d; }
  } return p; };
  const siteGap = (x, z) => min(...sites.map((s) => hypot(x - s.x, z - s.z)));
  const wet = pick((x, z) => 0.3 + min(3, at(edge, x, z)) * 1.4 + max(0, at(height, x, z)) * 0.8 + (siteGap(x, z) < 2.4 ? 14 : 0) + noise(x * 0.8, z * 0.8) * 1.6);
  const isSea = (c) => { const [x, z] = world(c); return at(shore, x, z) < -0.6; };
  for (const [x, z] of [[14, -17], [28, -1]]) { const path = dijkstra(wet, cw, ch, cell(x, z), (c) => isSea(c) || at(river, ...world(c)) < 0.3); draw(river, path, 2.2); }
  for (let k = 0; k < W * H; k++) if (river[k] < 2.2 && shore[k] > -0.6) height[k] = mix(-0.34, height[k], smooth(0.22, 1.9, river[k] + (noise(k % W * 0.09, (k / W | 0) * 0.09) - 0.5) * 0.3));

  for (const s of sites) { // level building ground
    s.y = s.landmark === 'volcano' ? at(height, s.x, s.z) : max(0.28, at(height, s.x, s.z)) + (s.landmark === 'throne' ? 0.9 : s.landmark === 'castle' ? 0.6 : 0);
    const R = s.landmark === 'harbour' ? 1.9 : 2.5, n = R / CELL, ci = (s.x - X0) / CELL, cj = (s.z - Z0) / CELL;
    for (let j = max(0, floor(cj - 45)); j <= min(H - 1, cj + 45); j++) for (let i = max(0, floor(ci - 45)); i <= min(W - 1, ci + 45); i++) {
      const k = j * W + i, d = hypot(i - ci, j - cj) * CELL;
      if (s.landmark === 'volcano') { if (d < 3.6) height[k] += 3.5 * (1 - smooth(0, 3.6, d + noise(i * 0.12, j * 0.12) * 0.5)) - 1.7 * (1 - smooth(0.15, 0.75, d)); } else if (d < R && shore[k] > 0.25 && river[k] > 0.5) height[k] = mix(s.y, height[k], smooth(R * 0.45, R, d));
    }
  }

  const climb = pick((x, z) => { const h = at(height, x, z); return 1 + abs(at(height, x + 0.5, z) - h) * 7 + abs(at(height, x, z + 0.5) - h) * 7 + (at(shore, x, z) < 0.5 ? 60 : 0) + (h < 0.05 ? 7 : 0); });
  const linked = [sites.find((s) => s.landmark === 'castle') ?? sites[0]], left = sites.filter((s) => s !== linked[0]);
  while (left.length) { // join the closest unlinked place first
    let pair = [Infinity];
    for (const a of linked) for (const b of left) { const d = hypot(a.x - b.x, a.z - b.z); if (d < pair[0]) pair = [d, a, b]; }
    const [, a, b] = pair, goal = cell(b.x, b.z), path = dijkstra(climb, cw, ch, cell(a.x, a.z), (c) => c === goal);
    draw(road, path, 0.6);
    path.forEach((c) => { climb[c] *= 0.5; }); // later roads join earlier ones
    linked.push(b); left.splice(left.indexOf(b), 1);
  }
  return { sites, owner, edge, height, shore, river, road, mixes, at };
}
