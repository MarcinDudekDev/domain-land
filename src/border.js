// The strip of ground along the border of one land, for the line that marks the chosen one.
// Each point knows how far it is from that border, in map units: above zero is inside. The sea is outside.
const REACH = 1.1; // how far inside the strip goes; outside one cell is enough

export function strip(land, index) {
  const { W, H, CELL, X0, Z0 } = land.grid, { mixes } = land, far = new Float32Array(W * H).fill(-REACH);
  for (let k = 0; k < W * H; k++) {
    let own = -REACH;
    if (land.owner[k] === index) own = land.edge[k];
    else for (let m = k * 4 + 1; m < k * 4 + mixes.count; m++) if (mixes.site[m] === index) own = Math.max(-REACH, -mixes.edge[m]); // to this land, not to the nearest other one
    far[k] = Math.min(own, land.shore[k]);
  }
  const position = [], distance = [], faces = [], seen = new Map();
  const point = (k) => {
    if (!seen.has(k)) { seen.set(k, distance.length); position.push(X0 + (k % W) * CELL, Math.max(0, land.height[k]) + 0.03, Z0 + Math.floor(k / W) * CELL); distance.push(far[k]); }
    return seen.get(k);
  };
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const a = j * W + i, square = [a, a + W, a + 1, a + W + 1], d = square.map((k) => far[k]);
    if (Math.max(...d) <= -CELL || Math.min(...d) >= REACH) continue;
    const [p, q, r, s] = square.map(point); faces.push(p, q, r, r, q, s); // cut the same way as the ground
  }
  return { position, distance, faces };
}
