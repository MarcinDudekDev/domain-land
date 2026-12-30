import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { find } from './find.js';
import { makeLand } from './layout.js';
import { build, terrain, water } from './world.js';
import { makeLook } from './look.js';
import { changes, data, history, lastVisit } from './journal.js';
import { date, locale, t, tn } from './strings.js';

const $ = (id) => document.getElementById(id), DAY = 86400000, query = new URLSearchParams(location.search), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const latest = history.at(-1), EMPTY = { up: true, visitors: null, before: null, pages: null, created: null, expires: null, ttfb: null, rating: null, power: null, place: null, looked: true };
const domains = data.domains.map((e) => ({ ...EMPTY, ...latest.domains[e.domain], d: e.domain, n: e.name ?? e.domain, land: e.land ?? latest.domains[e.domain]?.land, why: e.land ? [] : latest.domains[e.domain]?.why ?? [] })).map((e) => ({ ...e, age: e.created ? (Date.now() - Date.parse(e.created)) / DAY / 365.25 : null, left: e.expires ? Math.ceil((Date.parse(e.expires) - Date.now()) / DAY) : null }));
const MEASURES = { visitors: (e) => e.visitors, rating: (e) => e.rating, pages: (e) => e.pages, age: (e) => e.age, power: (e) => e.power };
const tracked = domains.some((e) => e.visitors !== null), known = Object.keys(MEASURES).filter((k) => domains.some((e) => MEASURES[k](e) !== null)), usable = known.length ? known : ['pages'];
const by = usable.includes(query.get('by')) ? query.get('by') : usable.find((k) => domains.some((e) => MEASURES[k](e))) ?? usable[0];

const renderer = new THREE.WebGLRenderer({ antialias: false, depth: false, powerPreference: 'low-power' });
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
$('stage').prepend(renderer.domElement);
const land = makeLand(domains, MEASURES[by], by === 'power' ? (v) => v : undefined), { scale } = land.grid; // scale: 1 for a normal map, more for a long list
const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 160 * scale);
const world = build(scene, land), sea = water(land); // towns first: they decide where the ground is lit
world.sea = sea; scene.add(terrain(land), sea);
const look = makeLook(renderer, scene, camera, land, world);

// Fixed isometric view: the map can be dragged and zoomed, never turned.
const EYE = new THREE.Vector3(0.12, 0.92, 1).normalize().multiplyScalar(80 * scale), ORIGIN = new THREE.Vector3(), HOME = new THREE.Vector3(), START = { to: new THREE.Vector3(), zoom: 1 }, corner = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
camera.position.copy(HOME).add(EYE); camera.lookAt(HOME);
const controls = new MapControls(camera, $('stage'));
Object.assign(controls, { enableRotate: false, enableDamping: !calm, minZoom: 0.9, maxZoom: 9 * scale, zoomToCursor: true, maxTargetRadius: 42 * scale }); controls.target.copy(HOME);
let flight = null, chosen = null, names = true, touched = false, unit = 1; // unit: map units per CSS pixel at zoom 1
const tall = matchMedia('(max-width: 759px) and (min-height: 560px), (max-width: 759px) and (min-height: 360px) and (orientation: portrait)'), low = matchMedia('(max-height: 559px) and (orientation: landscape), (max-height: 359px)'), phone = () => tall.matches, tight = () => phone() || low.matches || innerWidth < 1000; // same limits as in page.html
controls.addEventListener('start', () => { flight = null; touched = true; wake(); });
controls.addEventListener('change', () => { moved = true; wake(); });
const fly = (to, zoom) => { flight = { to: to.clone(), zoom }; wake(); };
const slide = (v, x, y) => { v.addScaledVector(right, x).addScaledVector(up, y); return v.addScaledVector(EYE, -v.y / EYE.y); }; // move on screen, then along the view back to the ground

document.documentElement.lang = locale; document.title = t('title');
document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); }); for (const id of ['close', 'l-close']) $(id).setAttribute('aria-label', t('close')); $('move').setAttribute('aria-label', t('move'));
const radio = (box, keys, now, pick) => keys.forEach((k) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t(k) }); b.setAttribute('aria-pressed', k === now); b.onclick = () => { box.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', o === b)); pick(k); }; box.append(b); });
radio($('sizes'), usable, by, (k) => { query.set('by', k); location.search = query; }); // the land is rebuilt from the other number
const equal = !known.length; if (equal) $('sizes').remove(); // no number at all: equal plots, nothing to choose
else $('sizes').classList.toggle('single', usable.length === 1);
const ranking = data.ranking ?? null; // {release, domains}: the Common Crawl ranking the places come from
const some = (k) => domains.some((e) => e[k] !== null), shows = { lSize: true, lMark: true, lHouse: some('pages'), lTree: some('age'), lFire: some('left'), lStorm: some('ttfb'), lFog: land.sites.some((s) => !s.known) }; // the legend explains only what this map can show
for (const k of Object.keys(shows).filter((k) => shows[k])) $('l-rows').append(Object.assign(document.createElement('dt'), { textContent: t(k) }), Object.assign(document.createElement('dd'), { textContent: t(k !== 'lSize' ? `${k}Is` : equal ? 'lSizeSame' : by === 'power' ? 'lSizePower' : 'lSizeIs', ranking ? { n: ranking.domains.toLocaleString(locale), r: ranking.release } : {}) }));

const change = (e) => (e.visitors !== null && e.before >= 20 ? Math.round((e.visitors / e.before - 1) * 100) : null);
const events = [];
for (const e of domains) {
  const c = change(e), say = (k, v, rank) => events.push({ e, text: k === 'eExpire' ? tn(k, v.n, { d: e.n }) : t(k, { d: e.n, ...v }), rank, kind: k });
  if (!e.up) say('eOff', {}, 0.5);
  if (e.left !== null && e.left <= 30) say(e.left < 0 ? 'eExpired' : 'eExpire', { n: e.left }, 0);
  if (e.visitors === 0 && e.before === 0) say('eZero', {}, 1);
  if (c !== null && c >= 25) say('eUp', { n: c }, 3 - Math.min(0.9, e.visitors / 9000)); if (c !== null && c <= -10) say('eDown', { n: -c }, 2);
}
const slow = domains.reduce((a, b) => ((b.ttfb ?? 0) > (a.ttfb ?? 0) ? b : a)); if (slow.ttfb && domains.length > 1) events.push({ e: slow, text: t('eSlow', { d: slow.n, n: slow.ttfb }), rank: 1.5, kind: 'eSlow' });
const list = (box, items) => items.forEach((ev) => { const li = document.createElement('li'), b = Object.assign(document.createElement('button'), { type: 'button', textContent: ev.text, className: ev.kind }); b.onclick = () => { select(land.sites.find((s) => s.e === ev.e)); }; li.append(b); box.append(li); });
list($('events'), events.sort((a, b) => a.rank - b.rank).slice(0, 9));
const from = lastVisit(history.at(-1)?.day), before = from && history.findLast((h) => h.day <= from.day), news = before ? changes(before.domains, latest.domains).map((c) => ({ ...c, e: domains.find((e) => e.d === c.d) })).map((c) => ({ ...c, text: c.text.replace(c.d, () => c.e?.n ?? c.d) })) : [];
$('since').textContent = before ? t('since', { when: date(from.at) }) : t('first'); $('quiet').textContent = before ? t('quiet') : t('wait'); $('quiet').hidden = news.length > 0; list($('changes'), news);
const stale = Date.now() - Date.parse(latest.day) > 3 * DAY; $('asof').textContent = t(stale ? 'old' : 'asof', { when: date(latest.day) }); $('asof').className = stale ? 'old' : '';
const foggy = domains.filter((e) => e.visitors === null).length; $('fog').hidden = !tracked || !foggy; $('fog').textContent = tn('eFog', foggy); $('demo').hidden = !data.demo; if (data.demo) $('asof').hidden = true;
if (data.title) document.title = $('title').textContent = data.title;
// The Domain Rating licence asks for this exact credit, as a link, wherever the number is shown.
const credit = () => Object.assign(document.createElement('a'), { textContent: t('dr'), href: 'https://ahrefs.com/', target: '_blank', rel: 'noopener' });
$('journal').hidden = !!data.still; // a map without daily numbers has no news
const source = () => Object.assign(document.createElement('a'), { textContent: t('place'), href: 'https://commoncrawl.org/web-graphs', target: '_blank', rel: 'noopener' });
$('rated').hidden = by !== 'rating' && by !== 'power'; $('rated').append(by === 'power' ? source() : credit());
if (phone() || low.matches) $('journal').open = false;
for (const m of [tall, low]) m.addEventListener('change', () => { if (m.matches) $('journal').open = false; });

const years = new Intl.NumberFormat(locale, { style: 'unit', unit: 'year', unitDisplay: 'short' }), amount = (v) => (by !== 'age' ? v.toLocaleString(locale) : v < 1 ? `< ${years.format(1)}` : years.format(Math.floor(v)));
const urgent = (e) => Number(e.left !== null && e.left <= 30); // its name is never the one to hide
const labels = land.sites.map((s) => { const el = Object.assign(document.createElement('button'), { type: 'button', textContent: s.e.n }); el.onclick = (e) => { if (!e.detail) select(s); }; const v = MEASURES[by](s.e); if (v && by !== 'power') el.append(' ', Object.assign(document.createElement('small'), { textContent: amount(v) })); $('labels').append(el); return { s, el, v: v ?? -1 }; }).sort((a, b) => urgent(b.s.e) - urgent(a.s.e) || b.v - a.v);
let opener = null;
const onScreen = (el) => !!el && el !== document.body && el.checkVisibility({ visibilityProperty: true }), resting = () => ($('journal').hidden ? $('whole') : $('journal').firstElementChild); // where the keyboard waits when what it was on is gone
function select(s) {
  const inside = $('card').contains(document.activeElement);
  if (s && !inside) opener = document.activeElement;
  if (s) legend(false); if (s && tight()) $('journal').open = false;
  if (s !== chosen) world.mark(s); chosen = s; $('card').hidden = !s; document.documentElement.toggleAttribute('data-card', !!s); moved = true; wake();
  if (!s && inside) (onScreen(opener) ? opener : resting()).focus({ preventScroll: true }); // hand the keyboard back, once the bottom bar is there again
  if (!s) return;
  const e = s.e, num = (v) => (v === null || v === undefined ? t('none') : v.toLocaleString(locale)), c = change(e);
  $('c-name').textContent = e.n; $('c-link').href = `https://${e.d}`;
  const facts = [...(tracked ? [['month', num(e.visitors) + (c === null ? '' : ` (${c > 0 ? '+' : '−'}${Math.abs(c)}%)`)], ['prev', num(e.before)]] : []), ...(e.pages === null ? [] : [['pages', num(e.pages)]]), ...(e.ttfb === null ? [] : [['resp', t('ms', { n: e.ttfb })]]), ...(e.rating === null ? [] : [['dr', num(e.rating)]]), ...(ranking ? [['place', e.place === null ? t(e.looked ? 'unranked' : 'unlooked') : t('placeOf', { n: num(e.place), all: num(ranking.domains) })]] : []), ...(e.created ? [['created', date(e.created)]] : []), ...(e.expires ? [['expires', date(e.expires)]] : []), ['land', t(s.landmark) + (e.why.length && s.landmark === e.land ? ` (${e.why.join(', ')})` : '')], ...(equal ? [] : [['area', `${(s.area * 100).toLocaleString(locale, { maximumFractionDigits: 1 })}%`]])];
  $('c-facts').replaceChildren(...facts.map(([k, v]) => { const row = document.createElement('div'); const name = document.createElement('dt'); name.append(k === 'dr' ? credit() : k === 'place' ? source() : t(k)); row.append(name, Object.assign(document.createElement('dd'), { textContent: v })); return row; }));
  $('close').focus({ preventScroll: true });
  const close = 3.6 * scale, px = unit / close, aside = phone() ? [0, -($('card').offsetHeight - 60) / 2 * px] : tight() ? [-$('card').getBoundingClientRect().right / 2 * px, 0] : [0, 0]; // centre it in the space the card leaves free
  fly(slide(new THREE.Vector3(s.x, s.y, s.z), ...aside), close);
}
// Plain HTML over the map: only the names move out of its way, the land is not redrawn. On a phone it covers the bottom bar, like the card.
function legend(open) {
  if (open === !$('legend').hidden) return;
  if (open && chosen) select(null); if (open && tight()) $('journal').open = false;
  const inside = $('legend').contains(document.activeElement);
  $('legend').hidden = !open; $('key').setAttribute('aria-expanded', open); document.documentElement.toggleAttribute('data-card', open);
  if (open) { $('legend').scrollTop = 0; $('l-close').focus({ preventScroll: true }); } else if (inside) $('key').focus({ preventScroll: true });
  drawLabels();
}
$('key').onclick = () => legend($('legend').hidden); $('l-close').onclick = () => legend(false);
const whole = () => { select(null); fly(HOME, 1); }, home = () => { select(null); fly(START.to, START.zoom); };
$('close').onclick = () => (phone() ? select(null) : home()); $('whole').onclick = whole; $('names').onclick = () => { names = !names; $('names').setAttribute('aria-pressed', names); drawLabels(); };
$('journal').ontoggle = () => { if ($('journal').open && tight()) legend(false); moved = true; wake(); };
if (scale > 1) { // on a map bigger than the screen a place has to be found first
  const box = $('find-name'), names = domains.map((e) => e.n), go = () => {
    const d = find(names, box.value) ?? domains.find((e) => e.d === box.value.trim().toLowerCase())?.n;
    if (d) { box.value = ''; select(land.sites.find((s) => s.e.n === d)); } else if (box.value.trim()) { box.setCustomValidity(t('lost', { q: box.value.trim() })); box.reportValidity(); }
  };
  $('find').hidden = false; box.placeholder = t('find'); box.setAttribute('aria-label', t('find'));
  $('find-all').append(...[...names].sort().map((d) => Object.assign(document.createElement('option'), { value: d })));
  $('find').onsubmit = (e) => { e.preventDefault(); go(); };
  box.oninput = (e) => { box.setCustomValidity(''); if ((!e.inputType || e.inputType === 'insertReplacementText') && names.includes(box.value)) go(); }; // a suggestion was picked, not typed
  box.onkeydown = (e) => { if (e.key === 'Enter') { box.setCustomValidity(''); e.preventDefault(); go(); } }; // an old warning would block the form
}
function step(go, by2 = 1) {
  const to = (flight?.to ?? controls.target).clone(), zoom = THREE.MathUtils.clamp((flight?.zoom ?? camera.zoom) * by2, controls.minZoom, controls.maxZoom); touched = true;
  if (go) slide(to, go[0] * 110 * unit / zoom, go[1] * 110 * unit / zoom); fly(to.clampLength(0, 40 * scale), zoom);
}
const KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target === $('find-name')) return; // typing a name must not move the map
  if (e.key === 'Escape') { if ($('legend').hidden) home(); else legend(false); return; }
  if ($('legend').contains(document.activeElement)) return; // the arrows scroll the legend
  const go = KEYS[e.key], by2 = '+='.includes(e.key) ? 1.3 : e.key === '-' ? 1 / 1.3 : 1; if (!go && by2 === 1) return;
  e.preventDefault(); step(go, by2);
});
// The same moves with a plain click, for people who cannot drag, pinch or use a wheel.
for (const [key, sign, go, by2] of [['closer', '+', null, 1.5], ['farther', '−', null, 1 / 1.5], ['west', '←', [-2, 0]], ['north', '↑', [0, 2]], ['south', '↓', [0, -2]], ['east', '→', [2, 0]]]) {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: sign, title: t(key), onclick: () => step(go, by2) });
  b.setAttribute('aria-label', t(key)); $('move').append(b);
}
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.5), hit = new THREE.Vector3();
let down = null, fingers = 0;
$('stage').addEventListener('pointerdown', (e) => { down = e.button === 0 && ++fingers === 1 ? [e.clientX, e.clientY, labels.find((l) => l.el.contains(e.target))] : null; }, true); // capture: before the controls take the pointer
addEventListener('pointercancel', () => { fingers = 0; down = null; });
$('stage').addEventListener('pointerup', (e) => { fingers = 0; if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; if (down[2]) { select(down[2].s); return; } ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); if (ray.ray.intersectPlane(plane, hit) && land.at(land.shore, hit.x, hit.z) > 0 && Math.abs(hit.x) < -land.grid.X0 && Math.abs(hit.z) < -land.grid.Z0) select(land.sites[land.at(land.owner, hit.x, hit.z)]); });

function resize() {
  const ratio = Math.min(devicePixelRatio, 1.5), a = innerWidth / innerHeight, side = phone() || low.matches || data.still ? 0 : 330; // room kept free for the journal
  let half = 1;
  Object.assign(camera, { left: -a, right: a, top: 1, bottom: -1 }); const z0 = camera.zoom; camera.zoom = 1; camera.position.copy(ORIGIN).add(EYE); camera.lookAt(ORIGIN); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  let [l, r, b, u] = [9, -9, 9, -9]; for (const x of land.box.slice(0, 2)) for (const z of land.box.slice(2)) { corner.set(x, 0, z).applyMatrix4(camera.matrixWorldInverse); l = Math.min(l, corner.x); r = Math.max(r, corner.x); b = Math.min(b, corner.y); u = Math.max(u, corner.y); }
  const free = [innerWidth - side, innerHeight - 90]; half = Math.max((r - l) / free[0], (u - b) / free[1]) * innerHeight / 2;
  unit = 2 * half / innerHeight; right.set(1, 0, 0).applyQuaternion(camera.quaternion); up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  slide(HOME.copy(ORIGIN), (l + r) / 2 + side / 2 * unit, (b + u) / 2 - 34 * unit);
  START.zoom = phone() ? THREE.MathUtils.clamp(0.95 * free[1] * unit / (u - b), 1, 3.4) : 1; if (phone()) slide(START.to.copy(ORIGIN), (l + r) / 2, (b + u) / 2 - 24 * unit / START.zoom); else START.to.copy(HOME); // a phone starts close enough to read, on the middle of the land
  if (scale > 1) { START.zoom *= scale; const s = labels.reduce((a, b) => (b.v > a.v ? b : a)).s; const px = unit / START.zoom, v = new THREE.Vector3(s.x, s.y, s.z), inside = (at, lo, hi, half) => (lo + half > hi - half ? (lo + hi) / 2 : THREE.MathUtils.clamp(at, lo + half, hi - half));
    slide(START.to.copy(ORIGIN), inside(v.dot(right), l, r, free[0] / 2 * px) + side / 2 * px, inside(v.dot(up), b, u, free[1] / 2 * px)); } // a big map starts as close as a normal one, near its biggest place but filled with land
  camera.zoom = z0; if (!chosen && !touched) { controls.target.copy(START.to); camera.zoom = START.zoom; } camera.position.copy(controls.target).add(EYE);
  Object.assign(camera, { left: -half * a, right: half * a, top: half, bottom: -half }); camera.updateProjectionMatrix();
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight); look.size(innerWidth, innerHeight, ratio); labels.forEach((l) => { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }); moved = true; wake();
}
const v = new THREE.Vector3(), SPOTS = [[0, 0], [0, 14], [0, -14], [0, 26], [0, -26], [0.6, 0], [-0.6, 0], [0.6, 26], [-0.6, 26], [0, 42], [0, -44], [0.9, 14], [-0.9, 14]];
function drawLabels() {
  const taken = [...document.querySelectorAll('.panel')].map((el) => el.getBoundingClientRect()).filter((b) => b.width).map((b) => [b.left - 2, b.top - 2, b.right + 2, b.bottom + 2]); // a name never slides under a panel
  for (const l of [...labels].sort((a, b) => (b.s === chosen) - (a.s === chosen))) {
    v.set(l.s.x, l.s.y - 0.1, l.s.z + 1.5).project(camera); let x = (v.x + 1) / 2 * innerWidth; const y = (1 - v.y) / 2 * innerHeight;
    l.shown = false; const inside = x > 0 && x < innerWidth; if (inside) x = THREE.MathUtils.clamp(x, l.w / 2 + 4, innerWidth - l.w / 2 - 4); // keep names of visible places on screen
    if (names && x > -20 && x < innerWidth + 20) for (const [dx, dy] of SPOTS) { const b = [x + dx * l.w / 2 - l.w / 2 - 2, y + dy - l.h / 2, x + dx * l.w / 2 + l.w / 2 + 2, y + dy + l.h / 2]; if (b[0] < 0 || b[2] > innerWidth || b[1] < 0 || b[3] > innerHeight) continue; // the keyboard must never reach a name that is not on screen
      if (taken.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue; taken.push(b); l.shown = true; l.el.style.transform = `translate(${x + dx * l.w / 2}px,${y + dy}px) translate(-50%,-50%)`; break; }
    if (!l.shown && l.el === document.activeElement) resting().focus({ preventScroll: true });
    l.el.style.visibility = l.shown ? 'visible' : 'hidden'; l.el.classList.toggle('on', l.s === chosen);
  }
}

// The land is redrawn only while the view moves. At rest just the fires, smoke and sails tick, 15 times a second,
// and nothing at all runs when the window is hidden, not in focus, or reduced motion is asked for.
const TICK = 1000 / 15, QUICK = 9.5; // QUICK: ms. Screens of 120 Hz and more get every other frame: the land is too much work to draw that often
let moved = true, frame = 0, timer = 0, prev = 0;
function wake() { clearTimeout(timer); timer = 0; frame ||= requestAnimationFrame(draw); }
function draw(now) {
  frame = 0; if (now - prev < QUICK && stats.frames) return wake();
  const dt = Math.min(0.1, (now - prev) / 1000); prev = now; if (!calm) world.live.uTime.value += dt;
  if (flight) {
    const k = calm ? 1 : 1 - Math.exp(-dt * 4.5); controls.target.lerp(flight.to, k); camera.zoom += (flight.zoom - camera.zoom) * k; camera.position.copy(controls.target).add(EYE); camera.updateProjectionMatrix(); moved = true;
    if (controls.target.distanceTo(flight.to) < 0.01 && Math.abs(camera.zoom - flight.zoom) < 0.01) flight = null;
  }
  const gliding = controls.update() || flight;
  if (moved) { moved = false; camera.updateMatrixWorld(); look.land(); drawLabels(); stats.land++; }
  world.anim.forEach((f) => f(world.live.uTime.value)); look.frame(); if (!stats.frames++) document.documentElement.dataset.ready = '';
  if (gliding) wake(); else if (!calm && document.hasFocus()) timer = setTimeout(wake, TICK - 8);
}
const stats = { land: 0, frames: 0 };
addEventListener('focus', wake); addEventListener('resize', resize); resize();
window.domainMap = { land, camera, controls, renderer, world, labels, select, home, whole, stats, idle: () => !flight };
