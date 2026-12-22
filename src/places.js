// Which land each domain gets, and where on the map it starts. A list only ever grows at its end
// without moving the places before it, so the map stays familiar.
export const LANDS = { // landmark: ground, first guess of its position
  castle: ['meadow', 1, 3], harbour: ['coast', -11, 3], windmills: ['highland', 5, -9], forge: ['plains', 12, 0], tower: ['woods', -3, -11],
  market: ['plains', 4, 11], library: ['oldwoods', -12, -13], volcano: ['ash', 15, -13], farm: ['meadow', -6, -4], arena: ['heath', 26, 11],
  observatory: ['mountain', 23, -14], granary: ['plains', -12, 14], wreck: ['marsh', 18, 6], stones: ['heath', 20, -2], hall: ['meadow', 10, 8],
  throne: ['heath', 26, -7], inn: ['plains', 10, 15], pavilion: ['meadow', 24, 3], alchemist: ['woods', 23, 16],
};
const ONCE = new Set(['castle', 'harbour', 'volcano', 'throne']); // the rest may appear many times on a long list
const names = Object.keys(LANDS), many = names.filter((n) => !ONCE.has(n));

// domains: [{ land? }]; ground: [[x, z], ...] every spot that is dry. Returns [{ landmark, biome, x, z }].
export function place(domains, ground) {
  const asked = domains.map((e) => (LANDS[e.land] ? e.land : null)), used = new Set(asked.filter(Boolean)), free = names.filter((n) => !used.has(n));
  const spots = [], taken = new Set();
  let extra = 0;
  return domains.map((_, i) => {
    const landmark = asked[i] ?? free.shift() ?? many[extra++ % many.length], [biome, ax, az] = LANDS[landmark];
    let x = ax, z = az;
    if (taken.has(landmark)) { // its own spot is gone: take the dry spot furthest from everyone
      let best = -1;
      for (const [gx, gz] of ground) {
        const gap = Math.min(...spots.map((s) => (s[0] - gx) ** 2 + (s[1] - gz) ** 2));
        if (gap > best) { best = gap; x = gx; z = gz; }
      }
    }
    const empty = (gx, gz) => spots.every((s) => s[0] !== gx || s[1] !== gz);
    [x, z] = ground.filter(([gx, gz]) => empty(gx, gz)).reduce((a, g) => ((g[0] - x) ** 2 + (g[1] - z) ** 2 < (a[0] - x) ** 2 + (a[1] - z) ** 2 ? g : a)); // never in the sea
    taken.add(landmark); spots.push([x, z]);
    return { landmark, biome, x, z };
  });
}
