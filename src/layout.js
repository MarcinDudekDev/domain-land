// The flat map as plain numbers: who owns which ground, how high it is, where rivers and roads run.
import { LAND, makeCoast } from './coast.js';
import { clamp, fbm, noise, random, smooth } from './math.js';
import { place } from './places.js';

const HALF = [30, 19], MIN_PLOT = 36, MAX_SCALE = 3.5; // half the size of a normal map; the room the smallest land needs for its town

// A map grows until its smallest land has enough room, so a long list gives a country to travel, not a crowd.
export function gridFor(smallest) { // smallest: the share of the land that the smallest place gets
  const scale = min(MAX_SCALE, max(1, sqrt(MIN_PLOT / (smallest * LAND * 4 * HALF[0] * HALF[1])))), CELL = 0.1 * max(1, scale / 2); // very big maps get coarser ground, to stay quick
  const nx = Math.round(HALF[0] * scale / CELL), nz = Math.round(HALF[1] * scale / CELL);
  return scale === 1 ? { scale, CELL, W: 601, H: 381, X0: -30, Z0: -19 } : { scale, CELL, W: 2 * nx + 1, H: 2 * nz + 1, X0: -nx * CELL, Z0: -nz * CELL };
}
const mix = (a, b, t) => a + (b - a) * t;
const { hypot, min, max, floor, abs, sqrt, PI } = Math;
export { clamp, fbm, noise, random, smooth };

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

const DX8 = [-1, 0, 1, -1, 1, -1, 0, 1], DY8 = [-1, -1, -1, 0, 0, 1, 1, 1], STEP8 = [Math.SQRT2, 1, Math.SQRT2, 1, 1, Math.SQRT2, 1, Math.SQRT2];
function dijkstra(cost, w, h, from, done, [x0, y0, x1, y1] = [0, 0, w - 1, h - 1]) { // the last one: the part of the grid it may use
  const dist = new Float32Array(w * h).fill(Infinity), back = new Int32Array(w * h).fill(-1), size = (x1 - x0 + 1) * (y1 - y0 + 1) * 8 + 2, heapD = new Float64Array(size), heapN = new Int32Array(size);
  let heapSize = 1; heapD[0] = 0; heapN[0] = from; dist[from] = 0;
  while (heapSize) {
    const d = heapD[0], c = heapN[0], tailD = heapD[--heapSize], tailN = heapN[heapSize];
    if (heapSize) {
      let i = 0;
      for (;;) {
        let child = i * 2 + 1;
        if (child >= heapSize) break;
        if (child + 1 < heapSize && heapD[child + 1] < heapD[child]) child++;
        if (heapD[child] >= tailD) break;
        heapD[i] = heapD[child]; heapN[i] = heapN[child]; i = child;
      }
      heapD[i] = tailD; heapN[i] = tailN;
    }
    if (d > dist[c]) continue;
    if (done(c)) { const path = []; for (let k = c; k >= 0; k = back[k]) path.push(k); return path.reverse(); }
    const x = c % w, y = (c / w) | 0;
    for (let q = 0; q < 8; q++) {
      const nx = x + DX8[q], ny = y + DY8[q];
      if (nx < x0 || ny < y0 || nx > x1 || ny > y1) continue;
      const n = ny * w + nx, nd = d + cost[n] * STEP8[q];
      if (nd < dist[n]) {
        dist[n] = nd; back[n] = c;
        let i = heapSize++;
        while (i) { const p = (i - 1) >> 1; if (heapD[p] <= nd) break; heapD[i] = heapD[p]; heapN[i] = heapN[p]; i = p; }
        heapD[i] = nd; heapN[i] = n;
      }
    }
  }
  return [];
}
const chaikin = (p) => p.length < 3 ? p : [p[0], ...p.slice(1).flatMap((b, i) => { const a = p[i]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }), p.at(-1)];

export function makeLand(domains, measure, weigh = sqrt) {
  // Area follows the square root of the chosen number, or the number itself when it is a score already; places without that number get the smallest plot.
  const values = domains.map(measure), roots = values.map((v) => weigh(v ?? 0)), known = values.some((v) => v !== null);
  const floorArea = max(max(...roots) * 0.1, roots.reduce((a, b) => a + b, 0) / roots.length * 0.35) || 1; // || 1: nothing known yet, so equal plots
  const shares = roots.map((v) => max(floorArea, v)), total = shares.reduce((a, b) => a + b, 0);
  const grid = gridFor(min(...shares) / total), { W, H, CELL, X0, Z0, scale } = grid;
  const step = 0.5 * min(2, scale), pts = [], coastAt = makeCoast(domains.map((e) => e.d), -X0, -Z0, scale);
  for (let z = Z0; z <= -Z0; z += step) for (let x = X0; x <= -X0; x += step) if (coastAt(x, z) > 0.3) pts.push([x, z]);
  const sites = place(domains, pts, scale).map((p, i) => ({ ...p, e: domains[i], r: 0, share: shares[i], known: !known || values[i] !== null })); // fog marks the odd ones out, not a map without the number
  const sea = (x, z) => abs(x) < -X0 - 1 && abs(z) < -Z0 - 1 && coastAt(x, z) < 0;
  const open = sites.some((s) => s.landmark === 'harbour') ? new Set(pts.filter(([x, z]) => coastAt(x, z) < 1 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => [1.6, 3, 4.5].every((r) => sea(x + dx * r, z + dz * r))))) : new Set(); // shore with open sea in front
  const world2 = (n) => n * step * step; // cells to square map units
  const openAt = new Uint8Array(pts.length), sx = new Float64Array(sites.length), sz = new Float64Array(sites.length), sr = new Float64Array(sites.length), sum = new Float64Array(sites.length * 4);
  pts.forEach((p, i) => { openAt[i] = open.has(p) ? 1 : 0; });

  for (let round = 0; round < 140; round++) { // grow or shrink each region until its area is right
    sites.forEach((s, i) => { sx[i] = s.x; sz[i] = s.z; sr[i] = s.r; }); sum.fill(0);
    for (let p = 0; p < pts.length; p++) {
      const x = pts[p][0], z = pts[p][1];
      let best = Infinity, who = 0;
      for (let i = 0; i < sites.length; i++) { const d = (x - sx[i]) ** 2 + (z - sz[i]) ** 2 - sr[i]; if (d < best) { best = d; who = i; } }
      const q = who * 4; sum[q]++; sum[q + 1] += x; sum[q + 2] += z; if (openAt[p]) sum[q + 3]++;
    }
    sites.forEach((s, i) => {
      const q = i * 4, n = sum[q], want = (s.share / total) * pts.length;
      s.r += (want - n) * step * step * 0.22;
      let mx = n && sum[q + 1] / n, mz = n && sum[q + 2] / n;
      if (s.landmark === 'harbour' && open.size && sum[q + 3] < 6) { // a harbour that lost its shore heads back to the sea
        let best = Infinity;
        for (const [x, z] of open) { const d = (x - s.x) ** 2 + (z - s.z) ** 2; if (d < best) { best = d; mx = x; mz = z; } }
      }
      if (n) { s.x += (mx - s.x) * 0.25; s.z += (mz - s.z) * 0.25; s.area = n / pts.length; s.reach = Math.sqrt(world2(n) / Math.PI); }
    });
  }

  for (const [i, s] of sites.entries()) if (coastAt(s.x, s.z) < 1.8) { // the middle of a bent land can be water: build on its nearest good ground
    let best = Infinity, spot = null;
    for (const [x, z] of pts) {
      const d = hypot(x - s.x, z - s.z) + 6 * max(0, 1.8 - coastAt(x, z));
      if (d < best && sites.every((o, j) => j === i || (x - s.x) ** 2 + (z - s.z) ** 2 - s.r <= (x - o.x) ** 2 + (z - o.z) ** 2 - o.r)) { best = d; spot = [x, z]; }
    }
    s.home = spot;
  }

  const owner = new Uint16Array(W * H), edge = new Float32Array(W * H), height = new Float32Array(W * H), shore = new Float32Array(W * H);
  const river = new Float32Array(W * H).fill(9), road = new Float32Array(W * H).fill(9);
  const mixes = { count: min(4, sites.length), site: new Uint16Array(W * H * 4), edge: new Float32Array(W * H * 4) }; // up to four nearest lands of every cell
  const TILE = 3, tiles = new Map(), everyone = sites.map((_, i) => i);
  const around = (x, z) => { // the lands that can be among the four nearest anywhere in this tile; the rest cannot catch up within its size
    if (sites.length < 9) return everyone;
    const tx = floor(x / TILE), tz = floor(z / TILE), key = tx * 4096 + tz;
    let list = tiles.get(key);
    if (!list) {
      const cx = (tx + 0.5) * TILE, cz = (tz + 0.5) * TILE, d = sites.map((s) => (cx - s.x) ** 2 + (cz - s.z) ** 2 - s.r), order = [...everyone].sort((a, b) => d[a] - d[b]);
      list = everyone.filter((i) => {
        let ahead = 0;
        for (const j of order) {
          if (d[j] >= d[i]) break;
          if (d[i] - d[j] > TILE * 1.4143 * hypot(sites[i].x - sites[j].x, sites[i].z - sites[j].z) && ++ahead > 3) return false;
        }
        return true;
      });
      tiles.set(key, list);
    }
    return list;
  };
  const nearI = new Uint16Array(4), nearB = new Float64Array(4), nearId = new Uint16Array(sites.length), nearD = new Float64Array(sites.length);
  const near = (x, z) => { // nearest regions with the distance to their shared border
    const wx = x + (fbm(x * 0.28, z * 0.28) - 0.5) * 3.4, wz = z + (fbm(x * 0.28 + 50, z * 0.28) - 0.5) * 3.4, list = around(wx, wz), len = list.length;
    for (let q = 0; q < len; q++) { const i = list[q]; nearId[q] = i; nearD[q] = (wx - sites[i].x) ** 2 + (wz - sites[i].z) ** 2 - sites[i].r; }
    for (let q = 1; q < len; q++) {
      const i = nearId[q], d = nearD[q];
      let p = q - 1;
      for (; p >= 0 && nearD[p] > d; p--) { nearId[p + 1] = nearId[p]; nearD[p + 1] = nearD[p]; }
      nearId[p + 1] = i; nearD[p + 1] = d;
    }
    const a = sites[nearId[0]], count = min(4, len);
    for (let q = 0; q < count; q++) { const i = nearId[q]; nearI[q] = i; nearB[q] = q ? (nearD[q] - nearD[0]) / (2 * max(0.5, hypot(sites[i].x - a.x, sites[i].z - a.z))) : 0; }
    return count;
  };
  const relief = (x, z, count) => {
    let h = 0, t = 0;
    const roll = fbm(x * 0.2, z * 0.2) - 0.35, rock = (1 - abs(2 * fbm(x * 0.24 + 9, z * 0.24, 5) - 1)) ** 3;
    for (let q = 0; q < count; q++) { const i = nearI[q], w = 1 - smooth(0, 2.6, nearB[q]), m = BIOMES[sites[i].biome]; if (w) { h += w * (m.base + m.hill * roll + m.ridge * rock); t += w; } }
    return h / t;
  };
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
    const x = X0 + i * CELL, z = Z0 + j * CELL, count = near(x, z), c = coastAt(x, z);
    owner[k] = nearI[0]; edge[k] = count > 1 ? nearB[1] : 9; shore[k] = c;
    for (let q = 0; q < count; q++) { mixes.site[k * 4 + q] = nearI[q]; mixes.edge[k * 4 + q] = nearB[q]; }
    height[k] = c < 0 ? max(-2.4, c * 0.34) - 0.05 : smooth(0, 3.2, c) * relief(x, z, count) + 0.05;
  }
  const at = (field, x, z) => field[clamp(Math.round((z - Z0) / CELL), 0, H - 1) * W + clamp(Math.round((x - X0) / CELL), 0, W - 1)];

  for (const s of sites) if (s.home) [s.x, s.z] = s.home; // only now: the borders above belong to the old middle

  for (const port of sites.filter((s) => s.landmark === 'harbour')) { // the harbour town moves down to its shore and turns its piers to the open sea
    let best = Infinity, spot = null;
    for (let k = 0; k < W * H; k += 3) if (sites[owner[k]] === port && shore[k] > 0.7 && shore[k] < 1) {
      const x = X0 + (k % W) * CELL, z = Z0 + ((k / W) | 0) * CELL;
      for (const turn of [0, PI / 2, PI, -PI / 2]) {
        const dx = -Math.cos(turn), dz = Math.sin(turn), far = [1.6, 3, 4.5].filter((r) => abs(x + dx * r) < -X0 - 1 && abs(z + dz * r) < -Z0 - 1 && at(shore, x + dx * r, z + dz * r) < 0).length;
        const d = hypot(x - port.x, z - port.z) + (3 - far) * 6 + 4 * max(0, 5 - min(-X0 - abs(x), -Z0 - abs(z))); // the edge of the map is dark
        if (far && at(shore, x + dx * 1.6, z + dz * 1.6) < 0 && d < best) { best = d; spot = { x, z, turn }; }
      }
    }
    if (spot) Object.assign(port, spot); else port.landmark = 'market'; // no sea on this land, so no ships
  }

  // Rivers and roads are found on a coarse grid. Rivers like borders and low ground, roads avoid climbing.
  const S = 4, cw = floor((W - 1) / S) + 1, ch = floor((H - 1) / S) + 1, cell = (x, z) => clamp(Math.round((z - Z0) / CELL / S), 0, ch - 1) * cw + clamp(Math.round((x - X0) / CELL / S), 0, cw - 1);
  const world = (c) => [X0 + (c % cw) * CELL * S, Z0 + ((c / cw) | 0) * CELL * S];
  const pick = (f) => Float32Array.from({ length: cw * ch }, (_, c) => { const [x, z] = world(c); return f(x, z); });
  const draw = (field, path, reach, spring = 0) => { let p = path.map(world); for (let i = 0; i < 3; i++) p = chaikin(p); for (const [n0, [x, z]] of p.entries()) {
    const thin = spring * max(0, 1 - n0 / (p.length * 0.3)); // a river starts as a trickle
    const ci = (x - X0) / CELL, cj = (z - Z0) / CELL, n = reach / CELL;
    for (let j = max(0, floor(cj - n)); j <= min(H - 1, cj + n); j++) for (let i = max(0, floor(ci - n)); i <= min(W - 1, ci + n); i++) { const d = hypot(i - ci, j - cj) * CELL + thin, k = j * W + i; if (d < field[k]) field[k] = d; }
  } return p; };
  const siteGap = (x, z) => min(...sites.map((s) => hypot(x - s.x, z - s.z)));
  const wet = pick((x, z) => 0.3 + min(3, at(edge, x, z)) * 1.4 + max(0, at(height, x, z)) * 0.8 + (siteGap(x, z) < 2.4 ? 14 : 0) + noise(x * 0.8, z * 0.8) * 1.6);
  const isSea = (c) => { const [x, z] = world(c); return at(shore, x, z) < -0.6; };
  const inland = pts.filter(([x, z]) => coastAt(x, z) > 3.5 && siteGap(x, z) > 2.6), springs = []; // two springs on a normal map, far from the sea and from each other
  for (let i = 0; i < Math.round(2 * scale) && inland.length; i++) {
    const worth = ([x, z]) => coastAt(x, z) + (i ? min(16, ...springs.map((s) => hypot(x - s[0], z - s[1]))) * (i > 1 ? 3 : 1) : 0);
    springs.push(inland.reduce((a, b) => (worth(b) > worth(a) ? b : a)));
  }
  for (const [x, z] of springs) { const path = dijkstra(wet, cw, ch, cell(x, z), (c) => isSea(c) || at(river, ...world(c)) < 0.3); draw(river, path, 2.2, 0.6); }
  for (let k = 0; k < W * H; k++) if (river[k] < 2.2 && shore[k] > -0.6) height[k] = mix(-0.34, height[k], smooth(0.22, 1.9, river[k] + (noise(k % W * 0.09, (k / W | 0) * 0.09) - 0.5) * 0.3));

  for (const s of sites) { // level building ground
    s.y = s.landmark === 'volcano' ? at(height, s.x, s.z) : max(0.28, at(height, s.x, s.z)) + (s.landmark === 'throne' ? 0.9 : s.landmark === 'castle' ? 0.6 : 0);
    const R = s.landmark === 'harbour' ? 1.9 : 2.5, n = R / CELL, ci = (s.x - X0) / CELL, cj = (s.z - Z0) / CELL;
    for (let j = max(0, floor(cj - 45)); j <= min(H - 1, cj + 45); j++) for (let i = max(0, floor(ci - 45)); i <= min(W - 1, ci + 45); i++) { // 45 cells: always more than any building ground
      const k = j * W + i, d = hypot(i - ci, j - cj) * CELL;
      if (s.landmark === 'volcano') { if (d < 3.6) height[k] += 3.5 * (1 - smooth(0, 3.6, d + noise(i * 0.12, j * 0.12) * 0.5)) - 1.7 * (1 - smooth(0.15, 0.75, d)); } else if (d < R && shore[k] > 0.25 && river[k] > 0.5) height[k] = mix(s.y, height[k], smooth(R * 0.45, R, d));
    }
  }

  const climb = pick((x, z) => { const h = at(height, x, z); return 1 + abs(at(height, x + 0.5, z) - h) * 7 + abs(at(height, x, z + 0.5) - h) * 7 + (at(shore, x, z) < 0.5 ? 60 : 0) + (h < 0.05 ? 7 : 0); });
  const linked = [sites.find((s) => s.landmark === 'castle') ?? sites[0]], left = sites.filter((s) => s !== linked[0]);
  while (left.length) { // join the closest unlinked place first
    let pair = [Infinity];
    for (const a of linked) for (const b of left) { const d = hypot(a.x - b.x, a.z - b.z); if (d < pair[0]) pair = [d, a, b]; }
    const [, a, b] = pair, goal = cell(b.x, b.z), from = cell(a.x, a.z), there = (c) => c === goal, M = Math.ceil(10 / CELL / S), [ax, ay, bx, by] = [from % cw, floor(from / cw), goal % cw, floor(goal / cw)];
    const nearby = [max(0, min(ax, bx) - M), max(0, min(ay, by) - M), min(cw - 1, max(ax, bx) + M), min(ch - 1, max(ay, by) + M)]; // neighbours need no detour across a big map
    const path = scale > 1 ? dijkstra(climb, cw, ch, from, there, nearby) : dijkstra(climb, cw, ch, from, there);
    draw(road, path, 0.6);
    path.forEach((c) => { climb[c] *= 0.5; }); // later roads join earlier ones
    linked.push(b); left.splice(left.indexOf(b), 1);
  }
  const box = pts.reduce((b, [x, z]) => [min(b[0], x), max(b[1], x), min(b[2], z), max(b[3], z)], [Infinity, -Infinity, Infinity, -Infinity]); // for the camera
  return { grid, sites, box, owner, edge, height, shore, river, road, mixes, at };
}
