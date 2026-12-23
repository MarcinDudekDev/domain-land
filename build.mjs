// Bundle src/ into one self-contained map.html. Only needed after changing src/.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';

const at = (p) => new URL(p, import.meta.url).pathname;
const out = await build({ entryPoints: [at('src/start.js')], bundle: true, minify: true, format: 'esm', write: false, logLevel: 'warning' });
const page = readFileSync(at('src/page.html'), 'utf8').replace('/*BUNDLE*/', () => out.outputFiles[0].text.replaceAll('</script', '<\\/script'));
writeFileSync(at('map.html'), page);
console.log(`map.html: ${Math.round(page.length / 1024)} KB`);
