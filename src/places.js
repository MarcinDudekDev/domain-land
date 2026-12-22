// Which land each domain gets, and where on the map it starts. refresh.py picks the land from the site's
// homepage (lands.py) or config.json names it; only a domain with neither gets the next free one here. A list only ever grows at its end
// without moving the places before it, so the map stays familiar.
export const LANDS = { // landmark: ground, first guess of its position
  castle: ['meadow', 1, 3], harbour: ['coast', -11, 3], windmills: ['highland', 5, -9], forge: ['plains', 12, 0], tower: ['woods', -3, -11],
  market: ['plains', 4, 11], library: ['oldwoods', -12, -13], volcano: ['ash', 15, -13], farm: ['meadow', -6, -4], arena: ['heath', 26, 11],
  observatory: ['mountain', 23, -14], granary: ['plains', -12, 14], wreck: ['marsh', 18, 6], stones: ['heath', 20, -2], hall: ['meadow', 10, 8],
  throne: ['heath', 26, -7], inn: ['plains', 10, 15], pavilion: ['meadow', 24, 3], alchemist: ['woods', 23, 16],
};
const ONCE = new Set(['castle', 'harbour', 'volcano', 'throne']); // the rest may appear many times on a long list
const names = Object.keys(LANDS), many = names.filter((n) => !ONCE.has(n));

// domains: [{ land? }]; ground: [[x, z], ...] every spot that is dry; scale: size of the map, 1 is normal.
// Returns [{ landmark, biome, x, z }].
export function place(domains, ground, scale = 1) {
  const asked = domains.map((e) => (LANDS[e.land] ? e.land : null)), used = new Set(asked.filter(Boolean)), free = names.filter((n) => !used.has(n));
  const gaps = new Float64Array(ground.length).fill(Infinity), taken = new Set(); // gaps: from every spot to the nearest place so far, squared
  let extra = 0;
  return domains.map((_, i) => {
    const landmark = asked[i] ?? free.shift() ?? many[extra++ % many.length], [biome, ax, az] = LANDS[landmark];
    let pick = 0;
    if (taken.has(landmark)) { // its own spot is gone: take the dry spot furthest from everyone
      for (let g = 1; g < ground.length; g++) if (gaps[g] > gaps[pick]) pick = g;
    } else { // the nearest dry spot nobody has
      let best = Infinity;
      for (let g = 0; g < ground.length; g++) { const d = (ground[g][0] - ax * scale) ** 2 + (ground[g][1] - az * scale) ** 2; if (gaps[g] && d < best) { best = d; pick = g; } }
    }
    const [x, z] = ground[pick];
    taken.add(landmark);
    for (let g = 0; g < ground.length; g++) { const d = (ground[g][0] - x) ** 2 + (ground[g][1] - z) ** 2; if (d < gaps[g]) gaps[g] = d; }
    return { landmark, biome, x, z };
  });
}
