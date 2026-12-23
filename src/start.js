// Says that the map is being drawn, or that this browser cannot draw it. The map itself is main.js.
import { data } from './journal.js';
import { locale, t } from './strings.js';

const page = document.documentElement, box = document.getElementById('wait');
page.lang = locale; document.title = data.title ?? t('title'); box.textContent = t('drawing');
const say = (key) => { box.textContent = [t(key), data.below && t('below')].filter(Boolean).join(' '); page.dataset.failed = ''; };
const canDraw = () => { const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; };

if (!canDraw()) say('noDrawing');
else {
  await new Promise((done) => { requestAnimationFrame(() => setTimeout(done)); setTimeout(done, 300); }); // the words must be on screen first: drawing keeps the page busy. No frames come in a hidden window, hence the second one
  try { await import('./main.js'); } catch (e) { say('broken'); throw e; }
}
