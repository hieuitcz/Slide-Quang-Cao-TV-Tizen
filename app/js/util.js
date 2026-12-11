// Pure helpers for the Slide Quảng Cáo TV app — Tizen version
// (slideshow only). Kept free of DOM APIs so `node tests/util.test.js`
// can test them. Shared with the Android TV version of the same app.
//
// The image list comes from ads.json — the same public list the LG
// CleanYourTV app uses:
//   https://raw.githubusercontent.com/hieuitcz/youtube-ads/main/ads.json
// Edit that file to change the images; the TV picks them up on its next
// refresh, no reinstall needed.
'use strict';

/** Default image-list URL — the same public list the LG app uses. */
var DEFAULT_ADS_LIST_URL =
  'https://raw.githubusercontent.com/hieuitcz/youtube-ads/main/ads.json';

/** Default seconds each image stays on screen (same as the LG app). */
var DEFAULT_SECONDS_PER_IMAGE = 10;

/**
 * Bundled fallback photos, shipped INSIDE the .wgt (app/img/).
 * The slideshow starts with these immediately on launch, so the screen
 * is never black even with zero network; the remote list replaces them
 * as soon as it loads. Relative URLs, so they resolve from the installed
 * app (widget://) and from a plain http:// test host alike.
 */
var DEFAULT_FALLBACK_IMAGES = ['img/fallback-1.jpg', 'img/fallback-2.jpg'];

/**
 * Parse an ad image list: a bare array of URLs, or an object with an
 * `images` array of URLs (or { url } entries). Anything else is no list.
 * (Same rules as parseImageList in the webOS app, src/features/ads/index.js.)
 */
function parseImageList(data) {
  var raw = Array.isArray(data) ? data : data && data.images;
  if (!Array.isArray(raw)) return [];
  var out = [];
  for (var i = 0; i < raw.length; i++) {
    var entry = raw[i];
    var url = typeof entry === 'string' ? entry : entry && entry.url;
    if (typeof url === 'string' && /^https?:\/\//.test(url)) out.push(url);
  }
  return out;
}

// ------------------------------------------------- per-store exchange rates --
// The rate board (one slide per cycle) shows buy/sell rates for EUR, USD
// and GBP. The rates are set INSIDE the app (settings screen, long-press
// OK) and stored locally on the TV in localStorage — each store's TV is
// set once with its own rates; nothing is edited in a file on the network.
// Defaults match the Doi-Tien Windows app (tyGiaMacDinh() in
// ~/workspace/Doi-Tien/lib/mo_hinh.dart).

/** Currencies on the rate board, in display order. */
var RATE_CURRENCIES = ['EUR', 'USD', 'GBP'];

/** Default rates: { EUR: { buy, sell }, USD: {...}, GBP: {...} }. */
var DEFAULT_RATES = {
  EUR: { buy: 22, sell: 27 },
  USD: { buy: 19, sell: 25 },
  GBP: { buy: 24, sell: 29 }
};

/** One D-pad step when adjusting a rate; rates are shown with 1 decimal. */
var RATE_STEP = 0.1;
var RATE_MIN = 0;
var RATE_MAX = 999.9;

/** localStorage keys (v1: bump the suffix if the shape ever changes). */
var RATES_STORAGE_KEY = 'slidequangcaotv.rates.v1';
var STORE_STORAGE_KEY = 'slidequangcaotv.store.v1';

/**
 * Store names the user can cycle through in settings (LEFT/RIGHT on the
 * store row). A real text input cannot reliably summon the on-screen
 * keyboard through the app's synthetic-key path, so the name is picked
 * from this list instead — D-pad native, works on any remote. '' means
 * "no store set" and the board just shows SMĚNÁRNA. Add a new shop here
 * (one line) when the user opens one.
 */
var STORE_NAMES = [
  '',
  'Celetna 12',
  'Křižovnická 12',
  'Legerova 27',
  'Mezibranska 11',
  'Opletelova 22',
  'Ve Smečkách 21',
  'Václavské náměstí 40',
  'Václavské náměstí 66 nhỏ',
  'Václavské náměstí 66 to',
  'Václavské náměstí 60 - Đổi tiền',
  'Žitná 43',
  'Smetanovo nábř. 24'
];

/** Clamp a rate to [RATE_MIN, RATE_MAX] and round to 1 decimal. */
function clampRate(v) {
  var n = Number(v);
  if (!isFinite(n)) return RATE_MIN;
  n = Math.round(n * 10) / 10;
  if (n < RATE_MIN) return RATE_MIN;
  if (n > RATE_MAX) return RATE_MAX;
  return n;
}

/** Format a rate with exactly 1 decimal, e.g. 22 -> "22.0", 24.5 -> "24.5". */
function formatRate(v) {
  return clampRate(v).toFixed(1);
}

/** Deep copy of the default rates (so callers never mutate the shared one). */
function defaultRates() {
  var out = {};
  for (var i = 0; i < RATE_CURRENCIES.length; i++) {
    var c = RATE_CURRENCIES[i];
    out[c] = { buy: DEFAULT_RATES[c].buy, sell: DEFAULT_RATES[c].sell };
  }
  return out;
}

/**
 * Validate parsed rates: returns a full rates object, taking valid numbers
 * from `data` and the defaults for anything missing or invalid.
 */
function normalizeRates(data) {
  var out = defaultRates();
  if (!data || typeof data !== 'object') return out;
  for (var i = 0; i < RATE_CURRENCIES.length; i++) {
    var c = RATE_CURRENCIES[i];
    var entry = data[c];
    if (!entry || typeof entry !== 'object') continue;
    if (isFinite(Number(entry.buy))) out[c].buy = clampRate(entry.buy);
    if (isFinite(Number(entry.sell))) out[c].sell = clampRate(entry.sell);
  }
  return out;
}

/**
 * Load rates from a storage object (localStorage, or a {getItem} stub in
 * tests). Garbage / missing data falls back to the defaults — a bad stored
 * value must never break the board.
 */
function loadRates(storage) {
  try {
    if (!storage) return defaultRates();
    var raw = storage.getItem(RATES_STORAGE_KEY);
    if (!raw) return defaultRates();
    return normalizeRates(JSON.parse(raw));
  } catch (e) {
    return defaultRates();
  }
}

function saveRates(storage, rates) {
  try {
    if (!storage) return;
    storage.setItem(RATES_STORAGE_KEY, JSON.stringify(normalizeRates(rates)));
  } catch (e) { /* storage unavailable: rates live in memory this run */ }
}

/** Store name: '' when unset (the board then just shows SMĚNÁRNA). */
function loadStoreName(storage) {
  try {
    if (!storage) return '';
    var raw = storage.getItem(STORE_STORAGE_KEY);
    if (typeof raw !== 'string') return '';
    return raw.slice(0, 40);
  } catch (e) {
    return '';
  }
}

function saveStoreName(storage, name) {
  try {
    if (!storage) return;
    storage.setItem(STORE_STORAGE_KEY, String(name == null ? '' : name).slice(0, 40));
  } catch (e) { /* storage unavailable: name lives in memory this run */ }
}

/**
 * Safe localStorage access: returns the real localStorage when available,
 * or null (callers fall back to an in-memory store) when it is missing or
 * throws — e.g. in the Node test sandbox or a locked-down WebView.
 */
function storageOrNull() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch (e) { /* fall through */ }
  return null;
}

// Also expose the helpers as globals: the TV loads this file with a plain
// <script> (where top-level `var` is already global, but being explicit
// costs nothing), and the Node smoke test requires it (where `var` stays
// module-scoped, so app.js would otherwise not see the names).
(function (root) {
  root.DEFAULT_ADS_LIST_URL = DEFAULT_ADS_LIST_URL;
  root.DEFAULT_SECONDS_PER_IMAGE = DEFAULT_SECONDS_PER_IMAGE;
  root.DEFAULT_FALLBACK_IMAGES = DEFAULT_FALLBACK_IMAGES;
  root.parseImageList = parseImageList;
  root.RATE_CURRENCIES = RATE_CURRENCIES;
  root.DEFAULT_RATES = DEFAULT_RATES;
  root.RATE_STEP = RATE_STEP;
  root.RATE_MIN = RATE_MIN;
  root.RATE_MAX = RATE_MAX;
  root.RATES_STORAGE_KEY = RATES_STORAGE_KEY;
  root.STORE_STORAGE_KEY = STORE_STORAGE_KEY;
  root.STORE_NAMES = STORE_NAMES;
  root.clampRate = clampRate;
  root.formatRate = formatRate;
  root.defaultRates = defaultRates;
  root.normalizeRates = normalizeRates;
  root.loadRates = loadRates;
  root.saveRates = saveRates;
  root.loadStoreName = loadStoreName;
  root.saveStoreName = saveStoreName;
  root.storageOrNull = storageOrNull;
})(typeof globalThis !== 'undefined' ? globalThis : this);

// Export for node tests; in the TV the file is loaded with a plain <script>.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DEFAULT_ADS_LIST_URL: DEFAULT_ADS_LIST_URL,
    DEFAULT_SECONDS_PER_IMAGE: DEFAULT_SECONDS_PER_IMAGE,
    DEFAULT_FALLBACK_IMAGES: DEFAULT_FALLBACK_IMAGES,
    parseImageList: parseImageList,
    RATE_CURRENCIES: RATE_CURRENCIES,
    DEFAULT_RATES: DEFAULT_RATES,
    RATE_STEP: RATE_STEP,
    RATE_MIN: RATE_MIN,
    RATE_MAX: RATE_MAX,
    RATES_STORAGE_KEY: RATES_STORAGE_KEY,
    STORE_STORAGE_KEY: STORE_STORAGE_KEY,
    STORE_NAMES: STORE_NAMES,
    clampRate: clampRate,
    formatRate: formatRate,
    defaultRates: defaultRates,
    normalizeRates: normalizeRates,
    loadRates: loadRates,
    saveRates: saveRates,
    loadStoreName: loadStoreName,
    saveStoreName: saveStoreName,
    storageOrNull: storageOrNull
  };
}
