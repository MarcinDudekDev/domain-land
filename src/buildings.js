// The building kit and one landmark per domain. Everything still is baked into one mesh per place.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint } from './paint.js';

const { PI, sin, cos, hypot, atan2 } = Math;
const STONE = '#a59c8b', DARK = '#6f6a63', WOOD = '#6e4d33', BEAM = '#4a3426', SLATE = '#4d5661', TILE = '#80493a', RED = '#8e2f2b';
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
const gable = (w, h, d) => new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
function slabs(w, h, d, y, thick = 0.03) { // two roof planes meeting at a ridge along z; w is the full width with eaves
  const a = atan2(h, w / 2), long = hypot(w / 2, h), side = (q) => new THREE.BoxGeometry(long, thick, d).rotateZ(-q * a).translate(q * (w / 4 + sin(a) * thick / 2), y + h / 2 + cos(a) * thick / 2, 0);
  return [side(1), side(-1), new THREE.BoxGeometry(thick * 1.6, thick * 1.6, d * 1.02).rotateZ(PI / 4).translate(0, y + h + thick * 0.8, 0)];
}

// A timber-framed cottage, ridge along z, door towards +z. Used once per landmark and instanced for the towns.
export function cottage(w, h, d, wall, chimney = true) {
  const rise = w * 0.68, eave = 1.26, body = [[box(w * 1.05, h * 0.2, d * 1.05), STONE], [box(w, h, d), wall], [gable(w, rise, d).translate(0, h, 0), wall]], post = w * 0.07;
  for (const x of [-1, 1]) for (const z of [-1, 1]) body.push([box(post, h, post, x * w / 2, 0, z * d / 2), BEAM]);
  for (const z of [-1, 1]) body.push([box(w * 1.04, post * 0.8, post * 0.6, 0, h * 0.96, z * d / 2), BEAM], [box(post * 0.8, rise * 0.86, post * 0.6, 0, h, z * d / 2), BEAM], [box(w * 0.5, post * 0.7, post * 0.5, 0, h + rise * 0.42, z * d / 2), BEAM]);
  for (const x of [-1, 1]) body.push([box(post * 0.5, post * 0.8, d, x * w / 2, h * 0.52), BEAM], [box(post * 0.5, h, post * 0.8, x * w / 2, 0), BEAM]);
  body.push([box(w * 0.2, h * 0.62, 0.02, 0, 0, d / 2 + 0.006), WOOD]);
  if (chimney) body.push([box(w * 0.18, rise * 0.95, w * 0.2, w * 0.24, h + rise * 0.22, -d * 0.2), DARK], [box(w * 0.23, rise * 0.1, w * 0.25, w * 0.24, h + rise * 1.13, -d * 0.2), STONE]);
  const pane = w * 0.13, lit = [-0.3, 0.3].map((x) => box(pane, pane * 1.3, 0.02, x * w, h * 0.42, d / 2 + 0.002));
  for (const x of [-1, 1]) for (const z of [-0.26, 0.26]) lit.push(box(0.02, pane * 1.3, pane, x * (w / 2 + 0.002), h * 0.42, z * d));
  lit.push(box(pane * 0.8, pane, 0.02, w * 0.15, h + rise * 0.12, d / 2 + 0.002));
  return { body, lit, roof: slabs(w * eave, rise * eave, d * 1.16, h + rise * (1 - eave)) };
}

export class Kit {
  parts = []; lit = []; fires = []; smoke = []; spin = [];
  put(geo, hex, m) { this.parts.push(paint(geo, hex).applyMatrix4(m)); }
  add(geo, hex, x, y, z, ry = 0, rx = 0, rz = 0) { this.put(geo, hex, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); }
  box(w, h, d, hex, x = 0, y = 0, z = 0, ry = 0) { this.add(new THREE.BoxGeometry(w, h, d), hex, x, y + h / 2, z, ry); }
  cyl(a, b, h, hex, x = 0, y = 0, z = 0, n = 14) { this.add(new THREE.CylinderGeometry(a, b, h, n), hex, x, y + h / 2, z); }
  roof(w, h, d, hex, x, y, z, ry = 0) { const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); this.put(gable(w * 0.94, h * 0.94, d * 0.9), '#8c7c64', m); slabs(w, h, d, 0, Math.min(0.03, w * 0.05)).forEach((g) => this.put(g, hex, m)); }
  win(x, y, z, ry = 0, s = 0.06) { this.lit.push(new THREE.BoxGeometry(s, s * 1.6, 0.02).rotateY(ry).translate(x, y, z)); }
  house(w, h, d, x, z, ry, wall = '#c4b594', roof = TILE) { const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z), c = cottage(w, h, d, wall); c.body.forEach(([g, hex]) => this.put(g, hex, m)); c.roof.forEach((g) => this.put(g, roof, m)); this.lit.push(...c.lit.map((g) => g.applyMatrix4(m))); }
  brazier(x, y, z, s, pole = 0.24) { this.cyl(0.012, 0.02, pole, BEAM, x, y, z, 5); this.cyl(0.055, 0.03, 0.05, '#3a3431', x, y + pole, z, 8); this.fires.push([x, y + pole + 0.03, z, s]); }
  crown(r, x, y, z, stone, n = 8) { for (let i = 0; i < n; i++) { const a = i / n * PI * 2; this.box(r * 0.42, r * 0.4, r * 0.2, stone, x + sin(a) * r, y, z + cos(a) * r, a); } }
  tower(r, h, x, z, stone = STONE, top = SLATE, y = 0) {
    this.cyl(r, r * 1.18, h, stone, x, y, z, 16); this.cyl(r * 1.2, r, h * 0.08, stone, x, y + h * 0.94, z, 16); this.cyl(r * 1.2, r * 1.2, h * 0.06, stone, x, y + h * 1.02, z, 16);
    if (top) { this.cyl(0.004, r * 1.42, r * 3, top, x, y + h * 1.07, z, 14); this.cyl(0.006, 0.01, r * 0.9, BEAM, x, y + h * 1.07 + r * 2.9, z, 4); } else this.crown(r * 1.1, x, y + h * 1.07, z, stone);
    for (let i = 0; i < 4; i++) this.win(x + sin(i * 0.8 - 0.4) * r * 1.09, y + h * (0.3 + i * 0.17), z + cos(i * 0.8 - 0.4) * r * 1.09, i * 0.8 - 0.4, r * 0.24);
  }
  wall(x1, z1, x2, z2, h = 0.56) { const long = hypot(x2 - x1, z2 - z1), a = atan2(-(z2 - z1), x2 - x1), x = (x1 + x2) / 2, z = (z1 + z2) / 2, n = Math.round(long / 0.16); this.box(long, h, 0.15, STONE, x, 0, z, a); this.box(long, 0.05, 0.2, STONE, x, h, z, a); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; this.box(0.085, 0.09, 0.2, STONE, x1 + (x2 - x1) * t, h + 0.05, z1 + (z2 - z1) * t, a); } }
  banner(x, y, z, hex = RED, h = 0.34) { this.box(0.13, h, 0.015, hex, x, y, z); this.box(0.17, 0.02, 0.03, BEAM, x, y + h, z); }
  ship(x, z, a, s) {
    const c = cos(a), q = sin(a), at = (u, v) => [x + (u * c + v * q) * s, z + (-u * q + v * c) * s], y = -this.base, hull = new THREE.SphereGeometry(0.5, 14, 7, 0, PI * 2, PI / 2, PI / 2).scale(s, 0.42 * s, 0.32 * s);
    const sail = (w, h) => { const g = new THREE.BoxGeometry(0.014, h, w, 1, 5, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + 0.16 * w * (1 - (2 * p.getZ(i) / w) ** 2) * (1 - (1.6 * p.getY(i) / h) ** 2 * 0.6)); g.computeVertexNormals(); return g.scale(s, s, s); };
    this.add(hull, '#5b3f2b', x, y + 0.2 * s, z, a); this.box(0.92 * s, 0.03 * s, 0.28 * s, '#8a6a47', x, y + 0.18 * s, z, a); for (const v of [-0.15, 0.15]) { const [rx, rz] = at(0, v); this.box(0.8 * s, 0.07 * s, 0.02 * s, BEAM, rx, y + 0.2 * s, rz, a); }
    const [bx, bz] = at(-0.38, 0), [px, pz] = at(0.58, 0); this.box(0.24 * s, 0.16 * s, 0.26 * s, '#6e4d33', bx, y + 0.2 * s, bz, a); this.add(new THREE.CylinderGeometry(0.008 * s, 0.014 * s, 0.4 * s, 5).rotateZ(-1.2), BEAM, px, y + 0.29 * s, pz, a);
    for (const [u, tall] of [[-0.12, 1.05], [0.24, 0.88]]) { const [mx, mz] = at(u, 0), [sx, sz] = at(u + 0.02, 0); this.cyl(0.01 * s, 0.018 * s, tall * s, BEAM, mx, y + 0.2 * s, mz, 5); for (const [k, w, h] of [[0.42, 0.5, 0.34], [0.8, 0.36, 0.24]]) { this.add(sail(w, h), '#d8ccb0', sx, y + (0.2 + tall * k) * s, sz, a); this.add(new THREE.BoxGeometry(0.02 * s, 0.018 * s, (w + 0.06) * s), BEAM, mx, y + (0.2 + tall * k + h / 2) * s, mz, a); } }
  }
  mill(x, z, s) {
    this.cyl(0.3 * s, 0.36 * s, 0.26 * s, STONE, x, 0, z, 12); this.cyl(0.38 * s, 0.38 * s, 0.03 * s, WOOD, x, 0.26 * s, z, 12); this.cyl(0.18 * s, 0.28 * s, 0.82 * s, '#cbbfa4', x, 0.28 * s, z, 12); this.cyl(0.02, 0.25 * s, 0.28 * s, '#5a4636', x, 1.08 * s, z, 12);
    this.win(x + 0.08 * s, 0.5 * s, z + 0.24 * s); this.win(x + 0.06 * s, 0.82 * s, z + 0.2 * s); this.box(0.12 * s, 0.2 * s, 0.03, BEAM, x - 0.03 * s, 0, z + 0.34 * s);
    const parts = [paint(new THREE.CylinderGeometry(0.035 * s, 0.035 * s, 0.07 * s, 8).rotateX(PI / 2), BEAM)];
    for (let i = 0; i < 4; i++) { const arm = [paint(new THREE.BoxGeometry(0.025 * s, 0.86 * s, 0.025 * s).translate(0, 0.43 * s, 0), WOOD), paint(new THREE.BoxGeometry(0.13 * s, 0.6 * s, 0.01).translate(0.08 * s, 0.53 * s, 0), '#d8ccb0', 0.85)]; for (let q = 0; q < 5; q++) arm.push(paint(new THREE.BoxGeometry(0.15 * s, 0.014 * s, 0.02).translate(0.075 * s, (0.23 + q * 0.15) * s, 0.008), WOOD)); parts.push(...arm.map((g) => g.rotateZ(i * PI / 2))); }
    this.spin.push({ geo: mergeGeometries(parts), at: [x, 1.12 * s, z + 0.3 * s] });
  }
}

export const LANDMARKS = {
  castle(k) {
    k.wall(-1, -0.8, 1, -0.8); k.wall(-1, 0.8, -0.3, 0.8); k.wall(0.3, 0.8, 1, 0.8); k.wall(-1, -0.8, -1, 0.8); k.wall(1, -0.8, 1, 0.8);
    for (const [x, z] of [[-1, -0.8], [1, -0.8], [-1, 0.8], [1, 0.8]]) k.tower(0.21, 0.98, x, z);
    for (const x of [-0.25, 0.25]) k.tower(0.13, 0.78, x, 0.84, STONE, null); k.box(0.42, 0.6, 0.2, STONE, 0, 0, 0.8); k.box(0.22, 0.36, 0.06, BEAM, 0, 0, 0.89); k.crown(0.16, 0, 0.6, 0.8, STONE, 6);
    k.box(0.86, 1.05, 0.66, '#b3a994', 0, 0, -0.18); k.box(0.92, 0.05, 0.72, STONE, 0, 1.03, -0.18); k.roof(0.8, 0.52, 0.98, SLATE, 0, 1.07, -0.18, PI / 2); for (const x of [-0.43, 0, 0.43]) k.box(0.07, 0.8, 0.08, STONE, x, 0, 0.18);
    k.tower(0.18, 1.95, 0.46, -0.45, '#b3a994'); k.tower(0.14, 1.5, -0.46, -0.45, '#b3a994'); k.tower(0.1, 1.3, 0.46, 0.14, '#b3a994');
    for (const x of [-0.3, -0.14, 0.14, 0.3]) { k.win(x, 0.82, 0.155, 0, 0.07); k.win(x, 0.5, 0.155, 0, 0.07); } k.banner(-0.62, 0.14, 0.885); k.banner(0.62, 0.14, 0.885);
    k.house(0.24, 0.17, 0.32, -0.7, 0.3, 1.57); k.house(0.24, 0.17, 0.3, 0.7, 0.35, -0.3); k.brazier(-0.3, 0, 1.08, 0.4); k.brazier(0.3, 0, 1.08, 0.4);
  },
  harbour(k) {
    k.cyl(0.42, 0.5, 0.16, STONE, 0.1, 0, -1.5, 12); k.tower(0.19, 1.6, 0.1, -1.5, '#d6cdb9', null, 0.1); for (const y of [0.5, 1.05]) k.cyl(0.215, 0.22, 0.16, '#8a3f35', 0.1, y, -1.5, 16); k.brazier(0.1, 1.78, -1.5, 0.8, 0.08);
    for (const [z, n] of [[-0.35, 11], [0.55, 14], [1.4, 9]]) { for (let i = 0; i < n * 2; i++) k.box(0.088, 0.035, 0.26, i % 3 ? WOOD : '#7d5c40', -0.65 - i * 0.1, 0.02, z); for (let i = 0; i < n; i += 2) for (const e of [-0.13, 0.13]) k.cyl(0.022, 0.026, 0.62, BEAM, -0.7 - i * 0.2, -0.48, z + e, 5); }
    k.house(0.5, 0.36, 0.85, 0.3, 0, 0.1, '#b39a75', SLATE); k.house(0.46, 0.34, 0.75, 0.3, 1.05, 1.2, '#a58d6c'); k.house(0.36, 0.28, 0.44, 0.95, 0.5, 0.4);
    for (const [x, z, a, s] of [[-2.5, 0.1, 1.5, 1], [-3.1, 1.05, 1.7, 1.25], [-5.2, -1.2, 0.7, 1.3], [-4.6, 3, 2.3, 1], [-7.2, 1.6, 0.3, 1.1]]) if (k.wet(x, z)) k.ship(x, z, a, s);
    for (let i = 0; i < 9; i++) { const x = -0.38 + (i % 3) * 0.15, z = 0.72 + (i % 4) * 0.14; if (i % 3) k.box(0.12, 0.12, 0.12, ['#8a6a44', '#a37b4d'][i % 2], x, i > 6 ? 0.12 : 0, z, i); else k.cyl(0.05, 0.05, 0.13, WOOD, x, 0, z, 8); } k.brazier(-0.62, 0, 0.12, 0.34);
  },
  windmills(k) { for (const [x, z, s] of [[0, 0, 1.15], [-1.7, 0.9, 0.95], [1.5, 1.3, 1]]) k.mill(x, z, s); k.house(0.45, 0.3, 0.6, 0.8, -0.7, 0.4); for (let i = 0; i < 6; i++) k.cyl(0.05, 0.06, 0.1, '#c9b27c', 0.5 + (i % 3) * 0.12, 0, 0.35 + (i >> 1) * 0.1, 7); },
  forge(k) {
    k.box(1.56, 0.14, 0.92, STONE); k.box(1.5, 0.6, 0.85, '#7a6a60'); k.roof(1.02, 0.5, 1.68, '#5b4a42', 0, 0.6, 0, PI / 2); k.house(0.5, 0.36, 0.62, 0.98, 0.42, 0.25, '#a49375', '#5b4a42');
    for (const x of [-0.45, 0.05, 0.5]) { k.cyl(0.085, 0.14, 1.35, '#86594a', x, 0, -0.55, 12); k.cyl(0.115, 0.1, 0.07, DARK, x, 1.33, -0.55, 12); k.cyl(0.125, 0.125, 0.04, DARK, x, 0.7, -0.55, 12); k.smoke.push([x, 1.45, -0.55]); }
    for (const x of [-0.75, -0.25, 0.25, 0.7]) k.box(0.06, 0.6, 0.05, BEAM, x, 0, 0.43); k.box(0.34, 0.42, 0.05, '#2b2321', 0, 0, 0.42); k.fires.push([0, 0.05, 0.5, 0.55]);
    k.add(new THREE.TorusGeometry(0.4, 0.035, 6, 20), WOOD, -0.92, 0.36, 0, PI / 2); k.add(new THREE.TorusGeometry(0.28, 0.02, 5, 18), WOOD, -0.92, 0.36, 0, PI / 2); for (let i = 0; i < 8; i++) k.add(new THREE.BoxGeometry(0.03, 0.42, 0.14).translate(0, 0.21, 0), WOOD, -0.92, 0.36, 0, 0, i * PI / 4);
    for (const x of [-0.5, 0.48]) k.win(x, 0.36, 0.435, 0, 0.13); for (let i = 0; i < 9; i++) k.add(new THREE.IcosahedronGeometry(0.07, 0), '#3b3637', -0.35 - (i % 3) * 0.09, 0.03 + (i > 6 ? 0.08 : 0), 0.7 + (i % 4) * 0.06, i, i);
  },
  tower(k) { k.cyl(0.46, 0.52, 0.14, STONE, 0, 0, 0, 12); k.tower(0.3, 1.7, 0, 0, STONE, null); k.box(0.16, 0.32, 0.06, BEAM, 0.08, 0.1, 0.36, 0.2); k.brazier(0, 1.82, 0, 0.75, 0.08); k.house(0.42, 0.3, 0.55, 0.9, 0.4, 0.5); k.house(0.4, 0.3, 0.5, -0.8, 0.6, -0.4, '#a78c66', '#5a4a34'); for (let i = 0; i < 7; i++) k.add(new THREE.CylinderGeometry(0.035, 0.035, 0.36, 7), WOOD, 0.45, 0.04 + (i > 3 ? 0.06 : 0), 0.75 + (i % 4) * 0.07 + (i > 3 ? 0.035 : 0), 0, 0, PI / 2); },
  market(k) {
    k.cyl(0.26, 0.3, 0.1, STONE, 0, 0, 0.2, 12); k.cyl(0.2, 0.2, 0.05, STONE, 0, 0.1, 0.2, 12); k.brazier(0, 0.12, 0.2, 0.45, 0.26); const cloth = ['#9d3f38', '#c7a24c', '#4a6a7c', '#d3c6a4', '#6c7f4b'];
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2, x = cos(a) * 0.95, z = 0.2 + sin(a) * 0.8; for (const [p, q] of [[-0.13, -0.1], [0.13, -0.1], [-0.13, 0.1], [0.13, 0.1]]) k.cyl(0.01, 0.012, 0.24, WOOD, x + p, 0, z + q, 4); k.roof(0.36, 0.13, 0.3, cloth[i % 5], x, 0.24, z, a); k.box(0.24, 0.1, 0.14, WOOD, x, 0, z, a); for (let q = 0; q < 3; q++) k.box(0.055, 0.04, 0.09, ['#b5562f', '#c9a94e', '#7d8f3e'][(i + q) % 3], x + (q - 1) * 0.07 * cos(a), 0.1, z - (q - 1) * 0.07 * sin(a), a); }
    k.house(0.62, 0.55, 0.8, 0, -0.95, 0, '#bfae8a'); k.tower(0.12, 1.1, 0.48, -0.95, '#bfae8a', TILE);
  },
  granary(k) { for (const x of [-0.7, 0, 0.7]) { k.cyl(0.3, 0.32, 0.06, STONE, x, 0, 0); k.cyl(0.26, 0.28, 0.75, '#b59f78', x, 0.04, 0); for (const y of [0.25, 0.52]) k.cyl(0.285, 0.285, 0.03, BEAM, x, y, 0); k.cyl(0.02, 0.36, 0.35, '#8a744a', x, 0.78, 0); } k.house(0.6, 0.42, 1.3, 0, 0.95, PI / 2, '#8d5c46', '#5b5048'); for (let i = 0; i < 6; i++) k.cyl(0.05, 0.06, 0.1, '#c9b27c', 0.9 + (i % 2) * 0.12, 0, 0.7 + (i >> 1) * 0.11, 7); },
  stones(k) { for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; k.add(new THREE.CylinderGeometry(0.085, 0.115, 0.78 + (i % 3) * 0.12, 5), '#8b8b85', cos(a) * 0.95, 0.35, sin(a) * 0.95, -a + PI / 2, (i % 2) * 0.09); if (i % 2) k.add(new THREE.BoxGeometry(0.75, 0.12, 0.16), '#8b8b85', cos(a + 0.35) * 0.93, 0.8, sin(a + 0.35) * 0.93, -a - 0.35 + PI / 2); } k.portal = [0, 0.1, 0]; k.cyl(0.4, 0.48, 0.07, '#77777a', 0, 0, 0, 9); k.add(new THREE.DodecahedronGeometry(0.16, 0), '#8b8b85', 0.55, 0.05, 1.15, 1); },
  hall(k) { k.box(1.36, 0.1, 0.82, STONE); k.box(1.3, 0.5, 0.75, STONE); k.box(1.24, 0.35, 0.7, '#c4b594', 0, 0.5); for (let i = -3; i <= 3; i++) k.box(0.035, 0.35, 0.02, BEAM, i * 0.2, 0.5, 0.355); k.box(1.28, 0.04, 0.74, BEAM, 0, 0.49); k.roof(0.95, 0.6, 1.45, '#5c6f5a', 0, 0.85, 0, PI / 2); k.box(0.3, 1.25, 0.3, STONE, -0.55, 0, 0.3); k.add(new THREE.ConeGeometry(0.27, 0.55, 4), '#5c6f5a', -0.55, 1.52, 0.3, PI / 4); k.win(-0.55, 1.05, 0.46, 0, 0.08); k.box(0.2, 0.34, 0.04, BEAM, 0.05, 0, 0.38); for (const x of [-0.22, 0.3, 0.5]) { k.win(x, 0.67, 0.36, 0, 0.09); k.win(x, 0.3, 0.385, 0, 0.09); } },
  throne(k) {
    k.cyl(1.05, 1.15, 0.12, STONE, 0, 0, 0, 24); k.cyl(0.75, 0.8, 0.12, STONE, 0, 0.12, 0, 24); k.box(0.4, 0.06, 0.2, STONE, 0, 0.12, 0.85); k.box(0.42, 0.22, 0.36, '#8d8577', 0, 0.24); for (const x of [-0.24, 0.24]) k.box(0.09, 0.38, 0.36, '#8d8577', x, 0.24); k.box(0.46, 0.8, 0.1, '#8d8577', 0, 0.24, -0.18);
    for (const [x, h] of [[-0.19, 0.16], [0, 0.3], [0.19, 0.16]]) k.cyl(0.004, 0.06, h, '#8d8577', x, 1.04, -0.18, 5); k.box(0.3, 0.02, 0.24, RED, 0, 0.46, 0.02);
    [0.95, 0.4, 1, 0.65, 0.3, 0.9, 0.8].forEach((h, i) => { const a = i / 7 * PI * 1.5 + 2.6, x = cos(a) * 0.9, z = sin(a) * 0.9; k.cyl(0.11, 0.12, 0.06, '#b5ab97', x, 0.12, z, 8); k.cyl(0.07, 0.08, h, '#b5ab97', x, 0.15, z, 10); if (h > 0.75) k.box(0.2, 0.06, 0.2, '#b5ab97', x, 0.15 + h, z, a); });
  },
  inn(k) { k.house(0.64, 0.52, 0.95, 0, 0, 1.1, '#c9b68e'); k.house(0.46, 0.38, 0.55, 0.75, 0.45, 0.4, '#b89f76'); k.smoke.push([-0.1, 1.15, -0.2]); for (let i = 0; i < 5; i++) k.cyl(0.055, 0.055, 0.13, WOOD, 0.05 + i * 0.13, 0, 0.82, 8); k.cyl(0.012, 0.015, 0.5, BEAM, -0.45, 0, 0.65, 5); k.box(0.2, 0.14, 0.02, '#a37b4d', -0.36, 0.32, 0.65); k.brazier(-0.7, 0, 0.5, 0.34); },
  library(k) { k.cyl(0.82, 0.9, 0.06, STONE, 0, 0, 0, 28); k.cyl(0.75, 0.8, 0.08, STONE, 0, 0.06, 0, 28); for (let i = 0; i < 14; i++) { const x = cos(i * PI / 7) * 0.63, z = sin(i * PI / 7) * 0.63; k.cyl(0.04, 0.05, 0.56, '#b9b09c', x, 0.14, z, 8); k.box(0.12, 0.04, 0.12, '#b9b09c', x, 0.69, z, -i * PI / 7); } k.cyl(0.45, 0.45, 0.6, '#9d9584', 0, 0.12); k.cyl(0.74, 0.74, 0.1, '#b9b09c', 0, 0.72, 0, 28); k.add(new THREE.SphereGeometry(0.55, 24, 10, 0, PI * 2, 0, PI / 2), '#5f7a68', 0, 0.82, 0); k.cyl(0.09, 0.1, 0.12, '#b9b09c', 0, 1.35, 0, 8); k.cyl(0.004, 0.11, 0.14, '#5f7a68', 0, 1.47, 0, 8); for (let i = 0; i < 6; i++) k.win(cos(i) * 0.46, 0.4, sin(i) * 0.46, -i + PI / 2, 0.09); },
  farm(k) { k.house(0.6, 0.42, 0.85, 0, -0.3, 1.2, '#8a4b38', '#5d5348'); k.house(0.42, 0.3, 0.5, 0.95, 0.2, 0.2); for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2; k.box(0.025, 0.14, 0.025, WOOD, -0.6 + cos(a) * 0.95, 0, 0.85 + sin(a) * 0.55); for (const y of [0.06, 0.11]) k.add(new THREE.BoxGeometry(0.24, 0.016, 0.014), WOOD, -0.6 + cos(a + 0.14) * 0.95, y, 0.85 + sin(a + 0.14) * 0.55, -a - 0.14 + PI / 2); } k.add(new THREE.ConeGeometry(0.17, 0.28, 9), '#bda15a', 0.45, 0.14, 0.85); for (let i = 0; i < 8; i++) { const x = -1.1 + (i * 0.37) % 1.05, z = 0.62 + (i * 0.23) % 0.5; k.add(new THREE.SphereGeometry(0.05, 7, 5).scale(1.25, 0.8, 0.75), i % 3 ? '#ddd5c2' : '#4a4038', x, 0.075, z, i); k.box(0.04, 0.04, 0.035, '#4a4038', x + cos(i) * 0.07, 0.08, z - sin(i) * 0.07, i); } },
  pavilion(k) { k.cyl(0.64, 0.7, 0.05, '#cfc6b3', 0, 0, 0, 8); k.cyl(0.55, 0.58, 0.07, '#cfc6b3', 0, 0.05, 0, 8); for (let i = 0; i < 8; i++) k.cyl(0.026, 0.034, 0.54, '#e0d8c6', cos(i * PI / 4) * 0.46, 0.12, sin(i * PI / 4) * 0.46, 8); k.cyl(0.58, 0.58, 0.05, '#e0d8c6', 0, 0.64, 0, 8); k.cyl(0.03, 0.66, 0.4, '#7d5a78', 0, 0.69, 0, 8); k.cyl(0.004, 0.04, 0.16, '#c19a4b', 0, 1.08, 0, 6); k.house(0.42, 0.34, 0.55, -1, 0.5, 0.6, '#cbb896', '#6b5168'); k.brazier(0.55, 0, 0.7, 0.3); },
  arena(k) { for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 32; i++) { if (ring === 2 && i > 6 && i < 14) continue; const a = i / 32 * PI * 2, r = 0.8 + ring * 0.17; k.add(new THREE.BoxGeometry(0.15, 0.25 + ring * 0.24, r * 0.17), '#b0a288', cos(a) * r, 0.12 + ring * 0.12, sin(a) * r * 0.85, -a); if (ring === 2 && i % 2) k.add(new THREE.BoxGeometry(0.13, 0.12, 0.1), '#b0a288', cos(a) * r, 0.76, sin(a) * r * 0.85, -a); } k.cyl(0.72, 0.72, 0.03, '#c8ad78', 0, 0, 0, 24); k.brazier(1.28, 0, 0.35, 0.45, 0.4); k.brazier(-1.28, 0, 0.35, 0.45, 0.4); },
  alchemist(k) { k.tower(0.25, 1.3, 0, 0, '#7f7a80', '#4b3f63'); k.tower(0.13, 0.8, 0.42, 0.15, '#7f7a80', '#4b3f63'); k.house(0.44, 0.34, 0.55, -0.65, 0.25, 0.3, '#a49375', '#4b3f63'); k.smoke.push([-0.55, 0.8, 0.1]); for (let i = 0; i < 5; i++) k.add(new THREE.SphereGeometry(0.055, 8, 6), ['#5f8a5a', '#7b5a96', '#a8763a'][i % 3], 0.15 + i * 0.11, 0.05, 0.62); },
  observatory(k) { k.cyl(0.58, 0.64, 0.12, STONE, 0, 0, 0, 24); k.cyl(0.5, 0.54, 0.6, '#b7b0a2', 0, 0.08, 0, 24); k.cyl(0.54, 0.54, 0.05, STONE, 0, 0.64, 0, 24); k.add(new THREE.SphereGeometry(0.5, 24, 10, 0, PI * 2, 0, PI / 2), '#8b6a3a', 0, 0.68, 0); for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(0.502, 0.01, 4, 18, PI), '#c19a4b', 0, 0.68, 0, i * PI / 6); k.add(new THREE.CylinderGeometry(0.07, 0.1, 0.8, 12), '#c19a4b', 0.2, 1.08, 0.2, PI / 4, 0.8); for (let i = 0; i < 5; i++) k.win(sin(i * 0.8 - 1) * 0.54, 0.38, cos(i * 0.8 - 1) * 0.54, i * 0.8 - 1, 0.09); },
  wreck(k) { k.box(0.8, 0.45, 0.5, '#5e5646', 0, -0.12); for (const x of [-0.36, -0.1, 0.2]) k.box(0.05, 0.5, 0.03, BEAM, x, -0.12, 0.26, 0.05); slabs(0.62, 0.32, 0.95, 0).forEach((g) => k.add(g, '#4a4436', 0.05, 0.3, 0, PI / 2 + 0.1, 0.18, 0.1)); for (let i = 0; i < 9; i++) k.box(0.2, 0.03, 0.08, WOOD, -0.5 - i * 0.2, i % 4 === 2 ? -0.03 : 0, 0.3 + sin(i) * 0.12, i * 0.2); for (let i = 0; i < 7; i++) k.cyl(0.012, 0.018, 0.25 + (i % 3) * 0.1, BEAM, -0.7 - i * 0.22, -0.1, 0.5 + cos(i * 2) * 0.12, 4); k.win(0.1, 0.2, 0.262); },
  volcano(k) { k.smoke.push([0, 3.4, 0], [0.2, 3.7, 0]); },
};
