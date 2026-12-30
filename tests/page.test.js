import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const page = readFileSync(new URL('../src/page.html', import.meta.url), 'utf8'), main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

test('the keyboard reaches the buttons before the names', () => assert.ok(page.indexOf('<nav') < page.indexOf('id="labels"')));

test('the styles and the script agree on what a phone and a low window are', () => {
  const styles = [...page.matchAll(/@media (.+?) \{/g)].map((m) => m[1]), script = [...main.matchAll(/matchMedia\('(\(max-(?:width|height).+?)'\)/g)].map((m) => m[1]);
  assert.equal(script.length, 2);
  assert.deepEqual([...styles].sort(), [...script].sort());
});
