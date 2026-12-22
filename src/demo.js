// Made-up domains, shown until map-data.js exists. ".example" can never be registered.
const DAY = 86400000, iso = (days) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
const rows = [ // name, visitors now, 30 days before, pages, age in days, days to expiry, ms, rating
  ['northwind-studio.example', 8200, 5600, 1840, 2900, 210, 160, 58], ['harbourlight.example', 5400, 5900, 620, 4100, 95, 210, 47],
  ['mill-and-meadow.example', 2100, 1500, 240, 1500, 300, 130, 31], ['ironworks.example', 1650, 1700, 88, 800, 19, 180, 22],
  ['watchpost.example', 940, 610, 61, 2300, 400, 140, 18], ['fairstall.example', 720, 760, 410, 600, 120, 690, 12],
  ['old-library.example', 510, 480, 1300, 5200, 640, 240, 35], ['emberpeak.example', 380, 140, 12, 200, 165, 110, null],
  ['greenfold.example', 210, 260, 34, 1900, 77, 150, 9], ['ringside.example', 95, 60, 18, 450, 280, 200, null],
  ['stargazer.example', null, null, 45, 1200, 510, 170, null], ['grainstore.example', 0, 0, 7, 90, 275, 190, null],
];
const lands = [['castle', 'portfolio, consult'], ['harbour', 'launch'], ['windmills', 'energy'], ['forge', 'software'], ['tower', 'monitor'], ['market', 'shop'], ['library', 'book'], ['volcano', 'music'], ['farm', 'garden'], ['arena', 'game'], ['observatory', 'research'], ['granary', 'archive']];
const row = ([d, visitors, before, pages, age, left, ttfb, rating], i) => [d, { land: lands[i][0], why: lands[i][1].split(', '), up: true, visitors, before, pages, created: iso(-age), expires: iso(left), ttfb, rating }];
export default { demo: true, domains: rows.map(([domain]) => ({ domain })), days: [{ day: iso(0), domains: Object.fromEntries(rows.map(row)) }] };
