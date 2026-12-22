import assert from 'node:assert/strict';

export const check = (land, n) => {
  assert.equal(land.sites.length, n);
  for (const s of land.sites) {
    for (const k of ['x', 'z', 'y', 'reach', 'area']) assert.ok(Number.isFinite(s[k]), `${s.e.d} ${k} = ${s[k]}`);
    assert.ok(s.area > 0 && land.at(land.shore, s.x, s.z) > 0, `${s.e.d} has dry land`);
  }
  assert.ok(land.height.every(Number.isFinite));
};

const word = (i) => Math.imul(i + 1, 2654435761).toString(36).replace('-', 'm');
export const names = (n, from = 0) => Array.from({ length: n }, (_, i) => `${word(from * 1000 + i)}.example`);
