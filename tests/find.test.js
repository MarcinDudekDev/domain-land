import assert from 'node:assert/strict';
import { test } from 'node:test';
import { find } from '../src/find.js';

test('finds a domain by any part of its name, the closest match first', () => {
  const names = ['my-shop.example', 'shop-tools.example', 'shop.example'];
  for (const [typed, want] of [['shop.example', 'shop.example'], ['shop', 'shop-tools.example'], ['y-sh', 'my-shop.example'], [' https://WWW.Shop.example/about?x=1 ', 'shop.example'], ['zebra', null], ['  ', null]]) assert.equal(find(names, typed), want, typed);
});
