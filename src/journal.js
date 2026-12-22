// What moved between the numbers seen on the last visit and the newest ones in map-data.js.
import { date, t } from './strings.js';

import demo from './demo.js';

export const data = globalThis.DOMAIN_LAND ?? demo;
export const history = data.days;
// The path is part of the key: pages opened from disk share one storage, so two maps would mix up their visits.
const KEY = `domain-land-visit:${data.demo ? 'demo' : globalThis.location?.pathname}`, today = new Date().toISOString();

// Reloading, or changing the land size, must not wipe the news: the comparison moves on only when a newer day arrives.
export function lastVisit(newest) {
  let seen = null;
  try { seen = JSON.parse(localStorage.getItem(KEY)); } catch { /* private window: no memory, no comparison */ }
  if (!newest) return null;
  if (seen?.day !== newest) seen = { day: newest, at: today, from: seen && seen.day < newest ? { day: seen.day, at: seen.at } : null };
  else seen.at = today;
  try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch { /* as above */ }
  return seen.from;
}

// Small wobbles stay out: visitors must move by 5% and 10 people, response time by half and 100 ms.
export function changes(old, now) {
  const out = [], say = (d, kind, rank, v) => out.push({ d, kind, rank, text: t(kind, { d, ...v }) });
  for (const [d, b] of Object.entries(now)) {
    const a = old[d]; if (!a) continue;
    if (a.up && !b.up) say(d, 'cOff', 0); if (!a.up && b.up) say(d, 'cOn', 1);
    if (a.expires && b.expires && b.expires > a.expires) say(d, 'cNew', 2, { when: date(b.expires) });
    if (a.ttfb && b.ttfb && Math.abs(b.ttfb - a.ttfb) >= 100) { if (b.ttfb >= a.ttfb * 1.5) say(d, 'cSlow', 3, { a: a.ttfb, b: b.ttfb }); if (a.ttfb >= b.ttfb * 1.5) say(d, 'cFast', 5, { a: a.ttfb, b: b.ttfb }); }
    if (a.visitors === null && b.visitors !== null) say(d, 'cSeen', 4); if (a.visitors !== null && b.visitors === null) say(d, 'cBlind', 1.5);
    const move = a.visitors === null || b.visitors === null ? 0 : b.visitors - a.visitors;
    if (Math.abs(move) >= Math.max(10, a.visitors * 0.05)) say(d, move > 0 ? 'cMore' : 'cLess', 4 + 1 / Math.abs(move), { a: a.visitors, b: b.visitors });
  }
  return out.sort((x, y) => x.rank - y.rank).slice(0, 10);
}
