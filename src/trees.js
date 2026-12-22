// Trees made of a dark core and loose leaf triangles: ragged outlines from fewer triangles than smooth balls.
import * as THREE from 'three';
import { random } from './layout.js';
import { rgb } from './paint.js';

const { PI, sin, cos, sqrt } = Math;
class Leaves {
  pos = []; nor = []; col = []; rand = random(5);
  tri(points, normals, hex, light) { const c = rgb(hex); points.forEach((p, i) => { this.pos.push(...p); this.nor.push(...normals[i % normals.length]); this.col.push(...c.map((v) => v * (Array.isArray(light) ? light[i] : light))); }); }
  solid(geo, hex, light) { // light: function of height
    const g = geo.toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, c = rgb(hex);
    for (let i = 0; i < p.count; i++) { this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); this.col.push(...c.map((v) => v * light)); }
  }
  geometry() { const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', this.pos], ['normal', this.nor], ['color', this.col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3)); return g; }
}

export function oak() {
  const t = new Leaves(), r = t.rand, blobs = [[0, 0.39, 0, 0.17], [0.12, 0.3, 0.05, 0.13], [-0.11, 0.32, -0.03, 0.14], [0.01, 0.28, 0.12, 0.12], [0.02, 0.31, -0.12, 0.12]];
  t.solid(new THREE.CylinderGeometry(0.02, 0.04, 0.24, 5, 1, true).translate(0, 0.1, 0), '#5e4430', 0.8);
  for (const [x, y, z, size] of blobs) {
    const core = new THREE.SphereGeometry(size * 0.86, 6, 4).translate(x, y, z); t.solid(core, '#5a763a', 0.62);
    for (let i = 0, n = Math.round(2100 * size * size); i < n; i++) {
      const h = 1 - 1.5 * r(), a = r() * PI * 2, q = sqrt(Math.max(0, 1 - h * h)), d = [q * cos(a), h, q * sin(a)], far = size * (0.86 + r() * 0.26), c = [x + d[0] * far, y + d[1] * far, z + d[2] * far];
      const v = [cos(a + PI / 2), 0, sin(a + PI / 2)], w = [-h * cos(a), q, -h * sin(a)], spin = r() * 6, s = 0.024 + r() * 0.02;
      const pts = [0, 2.2, 4.1].map((k) => { const e = cos(spin + k) * s, f = sin(spin + k) * s, lift = (r() - 0.4) * 0.05; return c.map((o, m) => o + v[m] * e + w[m] * f + d[m] * lift); });
      t.tri(pts, [[d[0] * 0.8 + x * 2, d[1] * 0.8 + 0.25, d[2] * 0.8 + z * 2]], '#6f8a45', 0.55 + 0.4 * (c[1] - 0.18) / 0.4 + r() * 0.25);
    }
  }
  return t.geometry();
}

export function pine() {
  const t = new Leaves(), r = t.rand;
  t.solid(new THREE.CylinderGeometry(0.014, 0.03, 0.24, 5, 1, true).translate(0, 0.09, 0), '#5e4430', 0.8);
  t.solid(new THREE.ConeGeometry(0.115, 0.66, 7, 1, true).translate(0, 0.45, 0), '#3f5a3a', 0.45);
  const tiers = 8;
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers, reach = 0.225 * (1 - f) ** 0.85 + 0.02, y = 0.2 + f * 0.6, n = 10 - (i >> 1);
    for (let b = 0; b < n; b++) {
      const a = (b + r() * 0.5) / n * PI * 2 + i, len = reach * (0.8 + r() * 0.35), wide = 2.1 / n, drop = 0.05 + len * 0.28, at = (q, l, h) => [cos(a + q) * l, y + h, sin(a + q) * l], out = [cos(a) * 0.75, 0.65, sin(a) * 0.75];
      const root = at(0, 0.01, 0.075), left = at(wide * 0.5, len * 0.62, -drop * 0.55), right = at(-wide * 0.5, len * 0.62, -drop * 0.55), tip = at(0, len, -drop), k = 0.75 + r() * 0.3;
      t.tri([root, left, right], [out], '#4d6e45', [k * 0.6, k, k]); t.tri([left, tip, right], [out], '#4d6e45', [k, k * 1.25, k]);
    }
  }
  t.solid(new THREE.ConeGeometry(0.022, 0.14, 5, 1, true).translate(0, 0.85, 0), '#4d6e45', 1);
  return t.geometry();
}
