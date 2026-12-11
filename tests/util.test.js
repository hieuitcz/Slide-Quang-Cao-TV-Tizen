// Pure-helper tests for Slide Quảng Cáo TV — Tizen version:
// parseImageList (the live ads.json shape) and the per-store rate
// helpers (defaults, clamp, format, normalize, localStorage round-trip).
// Run: node tests/util.test.js
'use strict';
var assert = require('assert');
var util = require('../app/js/util.js');

assert.deepStrictEqual(
  util.parseImageList({ images: ['https://example.com/a.jpg', 'https://example.com/b.jpg'], version: 5 }),
  ['https://example.com/a.jpg', 'https://example.com/b.jpg'],
  'live ads.json shape parses');
assert.deepStrictEqual(
  util.parseImageList(['https://example.com/a.jpg', { url: 'https://example.com/b.jpg' }, 'ftp://x', 42]),
  ['https://example.com/a.jpg', 'https://example.com/b.jpg'],
  'bare array / {url} entries parse, junk filtered');
assert.deepStrictEqual(util.parseImageList({}), [], 'empty object parses to no images');
assert.strictEqual(util.DEFAULT_SECONDS_PER_IMAGE, 10, '10 seconds per image');
assert.strictEqual(
  util.DEFAULT_ADS_LIST_URL,
  'https://raw.githubusercontent.com/hieuitcz/youtube-ads/main/ads.json',
  'same image list as the LG and Android TV apps');
assert.deepStrictEqual(
  util.DEFAULT_FALLBACK_IMAGES,
  ['img/fallback-1.jpg', 'img/fallback-2.jpg'],
  'two bundled fallback photos');
console.log('ok - parseImageList handles the live ads.json shape');

assert.deepStrictEqual(
  util.defaultRates(),
  { EUR: { buy: 22, sell: 27 }, USD: { buy: 19, sell: 25 }, GBP: { buy: 24, sell: 29 } },
  'default rates match the Doi-Tien app');
assert.strictEqual(util.formatRate(22), '22.0', '22 formats as 22.0');
assert.strictEqual(util.formatRate(24.5), '24.5', '24.5 formats as 24.5');
assert.strictEqual(util.clampRate(-5), 0, 'negative clamps to 0');
assert.strictEqual(util.clampRate(1000), 999.9, 'over-max clamps to 999.9');
assert.strictEqual(util.clampRate(NaN), 0, 'NaN clamps to 0');
assert.strictEqual(util.clampRate(22.04), 22, 'rounds to 1 decimal (22.04 -> 22)');
assert.strictEqual(util.clampRate(22.05), 22.1, 'rounds to 1 decimal (22.05 -> 22.1)');
assert.deepStrictEqual(
  util.normalizeRates({ EUR: { buy: 5000 } }),
  { EUR: { buy: 999.9, sell: 27 }, USD: { buy: 19, sell: 25 }, GBP: { buy: 24, sell: 29 } },
  'partial rates: valid fields kept (clamped), missing ones default');
assert.deepStrictEqual(
  util.normalizeRates({ USD: { buy: 'abc', sell: 25 } }),
  util.defaultRates(),
  'non-numeric buy falls back to the default');
assert.deepStrictEqual(util.normalizeRates('junk'), util.defaultRates(), 'non-object rates fall back to defaults');
assert.deepStrictEqual(util.normalizeRates(null), util.defaultRates(), 'null rates fall back to defaults');
console.log('ok - rate helpers: defaults, clamp, format, normalize');

assert.strictEqual(util.STORE_NAMES[0], '', 'first store entry is empty (no store set)');
assert.ok(util.STORE_NAMES.indexOf('Legerova 27') !== -1, 'known stores are in the cycle list');
assert.ok(util.STORE_NAMES.indexOf('Václavské náměstí 66 to') !== -1, '66 to is in the cycle list');
assert.ok(util.STORE_NAMES.indexOf('Václavské náměstí 60 - Đổi tiền') !== -1, '60 Đổi tiền is in the cycle list');
assert.strictEqual(util.STORE_NAMES.length, 13, '12 stores + empty entry');
console.log('ok - store name list: 12 known stores + empty');

function makeStorage(seed) {
  var m = {};
  if (seed) {
    Object.keys(seed).forEach(function (k) { m[k] = seed[k]; });
  }
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
    setItem: function (k, v) { m[k] = String(v); }
  };
}

var storage = makeStorage();
assert.deepStrictEqual(util.loadRates(storage), util.defaultRates(), 'empty storage loads defaults');
util.saveRates(storage, { EUR: { buy: 22.5, sell: 27 }, USD: { buy: 19, sell: 25 }, GBP: { buy: 24, sell: 29 } });
assert.strictEqual(util.loadRates(storage).EUR.buy, 22.5, 'saved rate loads back');
assert.strictEqual(util.loadStoreName(storage), '', 'empty storage loads empty store name');
util.saveStoreName(storage, 'Opletelova 22');
assert.strictEqual(util.loadStoreName(storage), 'Opletelova 22', 'saved store name loads back');
var bad = makeStorage({ 'slidequangcaotv.rates.v1': 'not json{' });
assert.deepStrictEqual(util.loadRates(bad), util.defaultRates(), 'garbage stored rates fall back to defaults');
console.log('ok - rates and store name round-trip through storage');

console.log('\nUtil test passed.');
process.exit(0);
