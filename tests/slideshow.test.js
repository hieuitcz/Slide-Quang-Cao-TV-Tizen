// Runtime smoke test for Slide Quảng Cáo TV — Tizen version
// (slideshow only): loads the SHIPPED web app (app/js/util.js + app.js)
// in Node behind a minimal DOM stub and drives the real state machine
// through real keydown/keyup events — the same events a Samsung remote
// delivers — including the Tizen-only bits: BLUE (406) opens settings,
// long-press OK opens settings, double BACK exits via
// tizen.application.getCurrentApplication().exit().
// Timers are faked (virtual clock) so the 10-second advance, the 0.7s
// OK long-press, the 3-second BACK confirm, the 60-second retry
// countdown and the 30-minute list refresh run deterministically.
// Run: node tests/slideshow.test.js
'use strict';
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var APP_DIR = path.join(__dirname, '..', 'app');
var JS_DIR = path.join(APP_DIR, 'js');
var util = require(path.join(JS_DIR, 'util.js'));

// ---------------------------------------------------------- fake clock ---
var realSetTimeout = setTimeout;
var now = 0;
var nextTimerId = 1;
var timers = []; // { id, fn, at }
function fakeSetTimeout(fn, ms) {
  var id = nextTimerId++;
  timers.push({ id: id, fn: fn, at: now + (ms || 0) });
  return id;
}
function fakeClearTimeout(id) {
  timers = timers.filter(function (t) { return t.id !== id; });
}
function flush() {
  return new Promise(function (resolve) { realSetTimeout(resolve, 0); });
}
// Advance virtual time by ms, firing every due timer in order (and flushing
// microtasks after each one, so stubbed fetch promises resolve before their
// 10-second fetch timeout can fire).
async function runTimers(ms) {
  var target = now + ms;
  for (;;) {
    var due = null;
    for (var i = 0; i < timers.length; i++) {
      if (timers[i].at <= target && (!due || timers[i].at < due.at)) due = timers[i];
    }
    if (!due) break;
    timers = timers.filter(function (t) { return t !== due; });
    now = due.at;
    due.fn();
    await flush();
  }
  now = target;
}

// ------------------------------------------------------------ DOM stub ---
// Same minimal stub as the Android TV tests, plus a keyup listener and
// a recursive findById (the settings panel and the rate board are built
// by app.js with createElement, not getElementById).
function makeEl(id) {
  var classes = new Set();
  var el = {
    id: id || '',
    children: [],
    innerHTML: '',
    textContent: '',
    src: '',
    alt: '',
    removed: false,
    classList: {
      add: function (c) { classes.add(c); },
      remove: function (c) { classes.delete(c); },
      contains: function (c) { return classes.has(c); }
    },
    appendChild: function (c) { el.children.push(c); return c; },
    remove: function () { el.removed = true; },
    addEventListener: function () {},
    setAttribute: function () {}
  };
  Object.defineProperty(el, 'className', {
    get: function () { return Array.from(classes).join(' '); },
    set: function (v) {
      classes = new Set(String(v || '').split(/\s+/).filter(Boolean));
    },
    enumerable: true,
    configurable: true
  });
  return el;
}

function findById(root, id) {
  if (!root) return null;
  if (root.id === id) return root;
  for (var i = 0; i < (root.children || []).length; i++) {
    var found = findById(root.children[i], id);
    if (found) return found;
  }
  return null;
}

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

function buildSandbox(fetchMode, storage) {
  var byId = {};
  ['prompt', 'error'].forEach(function (id) {
    byId[id] = makeEl(id);
    byId[id].classList.add('hidden'); // initial HTML state
  });
  var bodyEl = makeEl('body');
  var handlers = {}; // type -> fn
  var exitCalled = false;
  var sandbox = {
    console: console,
    setTimeout: fakeSetTimeout,
    clearTimeout: fakeClearTimeout,
    Date: { now: function () { return now; } },
    Image: function () { this.src = ''; },
    localStorage: storage,
    // Tizen stub: colour/media key registration is a no-op that records
    // the names, getKey returns the standard codes, exit records the call.
    tizen: {
      tvinputdevice: {
        registered: [],
        registerKeyBatch: function (names) { this.registered = names; },
        registerKey: function (name) { this.registered.push(name); },
        getKey: function (name) {
          var codes = {
            ColorF0Red: 403, ColorF1Green: 404, ColorF2Yellow: 405,
            ColorF3Blue: 406, MediaPlayPause: 10252, MediaPlay: 415,
            MediaPause: 19, MediaTrackPrevious: 10232, MediaTrackNext: 10233
          };
          return { code: codes[name] || 0 };
        }
      },
      application: {
        getCurrentApplication: function () {
          return { exit: function () { exitCalled = true; } };
        }
      }
    },
    document: {
      readyState: 'complete',
      hidden: false,
      body: bodyEl,
      getElementById: function (id) { return byId[id] || null; },
      createElement: function (tag) { return makeEl(tag); },
      dispatchEvent: function (evt) {
        var fn = handlers[evt.type];
        if (fn) fn(evt);
      },
      addEventListener: function (type, fn) { handlers[type] = fn; }
    },
    fetch: function (url) {
      if (fetchMode.mode === 'fail') {
        return Promise.resolve({ ok: false, status: 500, json: function () { return Promise.resolve(null); } });
      }
      if (fetchMode.mode === 'pending') {
        return new Promise(function () { /* never resolves: list never loads */ });
      }
      if (String(url).indexOf('ads.json') !== -1) {
        var images = fetchMode.mode === 'ok-v2'
          ? ['https://example.com/new1.jpg', 'https://example.com/new2.jpg']
          : ['https://example.com/a.jpg', 'https://example.com/b.jpg', 'https://example.com/c.jpg'];
        return Promise.resolve({
          ok: true,
          json: function () { return Promise.resolve({ images: images, version: 5 }); }
        });
      }
      return Promise.reject(new Error('unexpected url ' + url));
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  ['util.js', 'app.js'].forEach(function (file) {
    vm.runInContext(fs.readFileSync(path.join(JS_DIR, file), 'utf8'), sandbox, { filename: file });
  });
  function keyEvent(type, code) {
    return {
      type: type,
      keyCode: code,
      charCode: code,
      repeat: false,
      preventDefault: function () {},
      stopPropagation: function () {}
    };
  }
  return {
    sandbox: sandbox,
    byId: byId,
    bodyEl: bodyEl,
    exitCalled: function () { return exitCalled; },
    state: function () { return sandbox.__slideState(); },
    keyDown: function (code) { sandbox.document.dispatchEvent(keyEvent('keydown', code)); },
    keyUp: function (code) { sandbox.document.dispatchEvent(keyEvent('keyup', code)); },
    // A short remote press: keydown + keyup.
    press: function (code) { this.keyDown(code); this.keyUp(code); },
    overlay: function () { return findById(bodyEl, 'ads-overlay'); },
    visibleImg: function () {
      var ov = this.overlay();
      if (!ov) return null;
      return ov.children.filter(function (c) {
        return c.className && c.className.indexOf('ads-visible') !== -1 && c.src;
      })[0] || null;
    },
    rateBoard: function () { return findById(bodyEl, 'rate-board'); },
    boardStoreLine: function () {
      var b = this.rateBoard();
      return b ? b.children[1].textContent : null; // title, store line, table
    },
    boardRates: function () {
      var b = this.rateBoard();
      if (!b) return null;
      var table = b.children[2];
      var out = {};
      ['EUR', 'USD', 'GBP'].forEach(function (c, i) {
        var row = table.children[1 + i]; // header row first
        out[c] = [row.children[1].textContent, row.children[2].textContent];
      });
      return out;
    },
    settingsPanel: function () { return findById(bodyEl, 'settings'); },
    // Settings rows: title, row 0..6, hint. Row value = children[1].
    settingsValue: function (i) {
      var p = this.settingsPanel();
      var row = p ? p.children[1 + i] : null;
      return row ? row.children[1].textContent : null;
    },
    settingsFocused: function (i) {
      var p = this.settingsPanel();
      var row = p ? p.children[1 + i] : null;
      return row ? row.classList.contains('focused') : false;
    }
  };
}

// State objects come from the vm context, so their prototypes differ
// from this file's realm: deepStrictEqual would fail on identical values.
// Normalise through JSON first.
function plainRates(state) { return JSON.parse(JSON.stringify(state.rates)); }

(async function () {
  // 0. No video / music code anywhere in the shipped app.
  ['app/js/util.js', 'app/js/app.js', 'app/index.html', 'app/config.xml'].forEach(function (rel) {
    var src = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
    assert.ok(!/youtube\.com|iframe_api|YT\.Player|music\.json/i.test(src),
      rel + ' must not reference video or music, got a match');
  });
  console.log('ok - shipped app contains no video or music code');

  // 1. Fallback photos show IMMEDIATELY (before the fetch resolves);
  //    the remote list replaces them as soon as it loads.
  var storage = makeStorage();
  var t = buildSandbox({ mode: 'pending' }, storage);
  assert.ok(t.overlay(), 'overlay appears immediately on launch');
  assert.strictEqual(t.visibleImg().src, 'img/fallback-1.jpg', 'first fallback photo showing at once');
  assert.strictEqual(t.state().usingFallback, true, 'using fallback before the list loads');
  assert.strictEqual(t.byId['prompt'].textContent, 'Đang tải ảnh quảng cáo…', 'loading message shown');
  assert.strictEqual(t.state().slideTotal, 3, '2 fallback photos + 1 rate board = 3 slides');
  console.log('ok - fallback photos show immediately, never a black screen');

  // 2. Remote list loads: photos replaced, index resets to the first one.
  t = buildSandbox({ mode: 'ok' }, makeStorage());
  await flush();
  assert.ok(t.overlay(), 'slideshow overlay appears after the list loads');
  assert.strictEqual(t.visibleImg().src, 'https://example.com/a.jpg', 'first remote image showing');
  assert.strictEqual(t.state().index, 0, 'index starts at 0');
  assert.strictEqual(t.state().remoteLoaded, true, 'remote list loaded');
  assert.ok(t.byId['prompt'].classList.contains('hidden'), 'loading message hidden');
  console.log('ok - slideshow auto-starts on launch with the first image');

  // 3. 10 seconds pass -> crossfade to the next image.
  await runTimers(10000);
  assert.strictEqual(t.state().index, 1, 'advanced after 10 seconds');
  assert.strictEqual(t.visibleImg().src, 'https://example.com/b.jpg', 'second image showing');
  console.log('ok - auto-advance after 10 seconds');

  // 4. RIGHT / LEFT step through photos and the rate board, wrapping.
  t.press(39); // RIGHT
  assert.strictEqual(t.state().index, 2, 'RIGHT goes to the next photo');
  t.press(39); // RIGHT -> rate board
  assert.strictEqual(t.state().index, 3, 'RIGHT from the last photo shows the rate board');
  assert.strictEqual(t.state().showingRateBoard, true, 'rate board showing');
  assert.strictEqual(t.visibleImg(), null, 'no photo visible while the board shows');
  assert.deepStrictEqual(
    t.boardRates(),
    { EUR: ['22.0', '27.0'], USD: ['19.0', '25.0'], GBP: ['24.0', '29.0'] },
    'board shows the default rates');
  assert.strictEqual(t.boardStoreLine(), 'SMĚNÁRNA', 'board shows SMĚNÁRNA with no store set');
  t.press(39); // RIGHT wraps to the first photo
  assert.strictEqual(t.state().index, 0, 'RIGHT wraps from the board to the first photo');
  t.press(37); // LEFT wraps to the board
  assert.strictEqual(t.state().index, 3, 'LEFT wraps from the first photo to the rate board');
  t.press(37); // LEFT
  assert.strictEqual(t.state().index, 2, 'LEFT goes to the previous photo');
  console.log('ok - LEFT / RIGHT step through photos and the rate board with wrap-around');

  // 5. Short OK press pauses (keydown + keyup); OK again resumes.
  //    A keydown WITHOUT keyup for 0.7s must NOT pause (it is a long press).
  t.press(13); // OK short press
  assert.strictEqual(t.state().paused, true, 'paused after short OK');
  assert.ok(t.byId['prompt'].textContent.indexOf('tạm dừng') !== -1, 'pause prompt shown');
  await runTimers(10000);
  assert.strictEqual(t.state().index, 2, 'no advance while paused');
  t.press(13); // OK again
  assert.strictEqual(t.state().paused, false, 'resumed after OK');
  assert.ok(t.byId['prompt'].classList.contains('hidden'), 'pause prompt hidden after resume');
  await runTimers(10000);
  assert.strictEqual(t.state().index, 3, 'advance resumes after OK');
  console.log('ok - short OK pauses and resumes the slideshow');

  // 6. Long-press OK opens the settings; the release does nothing, and a
  //    fresh short OK press closes them again.
  t.keyDown(13); // OK held...
  await runTimers(700); // ...past the 0.7s long-press threshold
  assert.strictEqual(t.state().settingsOpen, true, 'long-press OK opens settings');
  assert.ok(!t.settingsPanel().classList.contains('hidden'), 'settings panel visible');
  assert.strictEqual(t.state().paused, false, 'long press does not pause');
  t.keyDown(13); // repeat keydown from the still-held OK: must NOT close
  assert.strictEqual(t.state().settingsOpen, true, 'held OK repeat does not close settings');
  t.keyUp(13); // release
  assert.strictEqual(t.state().settingsOpen, true, 'release after long press keeps settings open');
  assert.strictEqual(t.state().paused, false, 'release after long press does not pause');
  t.press(13); // fresh short OK closes settings
  assert.strictEqual(t.state().settingsOpen, false, 'short OK closes settings');
  assert.ok(t.settingsPanel().classList.contains('hidden'), 'settings panel hidden');
  console.log('ok - long-press OK opens settings, held OK cannot close them, short OK closes');

  // 7. BLUE (406, the Samsung colour key) opens settings; navigate,
  //    adjust, cycle the store name; every change saves immediately.
  t.press(406); // BLUE
  assert.strictEqual(t.state().settingsOpen, true, 'BLUE opens settings');
  assert.strictEqual(t.state().settingsFocus, 0, 'focus starts on the store row');
  assert.strictEqual(t.settingsValue(0), '(chưa đặt)', 'store row shows "not set"');
  assert.strictEqual(t.settingsValue(1), '22.0', 'EUR buy row shows 22.0');
  assert.ok(t.settingsFocused(0), 'store row is focused');
  await runTimers(10000);
  assert.strictEqual(t.state().index, 3, 'slideshow frozen while settings is open');
  t.press(40); // DOWN -> EUR buy
  t.press(40); // DOWN -> EUR sell
  assert.strictEqual(t.state().settingsFocus, 2, 'DOWN moves focus to EUR sell');
  t.press(39); t.press(39); t.press(39); // RIGHT x3 -> +0.3
  assert.strictEqual(t.state().rates.EUR.sell, 27.3, 'RIGHT raises EUR sell by 0.1 per press');
  assert.strictEqual(t.settingsValue(2), '27.3', 'settings row shows the new value');
  t.press(37); // LEFT -> 27.2
  assert.strictEqual(t.state().rates.EUR.sell, 27.2, 'LEFT lowers the rate');
  t.press(38); t.press(38); // UP UP -> store row
  assert.strictEqual(t.state().settingsFocus, 0, 'UP moves focus back to the store row');
  t.press(39); // RIGHT cycles the store name
  assert.strictEqual(t.state().storeName, 'Celetna 12', 'RIGHT cycles the store name');
  assert.strictEqual(t.settingsValue(0), 'Celetna 12', 'store row shows the new name');
  assert.strictEqual(t.boardStoreLine(), 'SMĚNÁRNA — Celetna 12', 'board store line updates');
  assert.deepStrictEqual(t.boardRates().EUR, ['22.0', '27.2'], 'board rates update live');
  // BACK in settings closes it without arming the exit.
  t.press(10009); // BACK
  assert.strictEqual(t.state().settingsOpen, false, 'BACK closes settings');
  assert.strictEqual(t.state().backArmed, false, 'BACK in settings does not arm the exit');
  assert.strictEqual(t.exitCalled(), false, 'BACK in settings does not exit');
  console.log('ok - settings: BLUE opens, navigate, adjust, cycle store, BACK closes without exiting');

  // 8. Persistence: a fresh page load with the same storage keeps the
  //    rates and the store name.
  var t2 = buildSandbox({ mode: 'pending' }, t.sandbox.localStorage);
  assert.strictEqual(t2.state().rates.EUR.sell, 27.2, 'rates survive a restart');
  assert.strictEqual(t2.state().storeName, 'Celetna 12', 'store name survives a restart');
  console.log('ok - rates and store name persist across restarts');

  // 9. BACK once arms the exit; letting the 3 seconds pass disarms it.
  //    BACK twice in a row exits via tizen.application.
  t.press(10009); // BACK
  assert.strictEqual(t.exitCalled(), false, 'exit not called on first BACK');
  assert.ok(t.byId['prompt'].textContent.indexOf('BACK lần nữa') !== -1, 'exit confirm shown');
  await runTimers(3000);
  assert.strictEqual(t.exitCalled(), false, 'exit still not called after the confirm expires');
  assert.ok(t.byId['prompt'].classList.contains('hidden'), 'exit confirm hidden after timeout');
  t.press(10009); // BACK
  t.press(10009); // BACK again
  assert.strictEqual(t.exitCalled(), true, 'double BACK exits via tizen.application');
  console.log('ok - BACK asks once, then exits on the second press');

  // 10. Failed fetch: big error + retry countdown over the fallback
  //     photos; the countdown ticks; the slideshow keeps playing.
  var t3 = buildSandbox({ mode: 'fail' }, makeStorage());
  await flush();
  assert.ok(t3.overlay(), 'overlay showing after a failed fetch');
  assert.strictEqual(t3.visibleImg().src, 'img/fallback-1.jpg', 'fallback photo showing after a failed fetch');
  assert.ok(!t3.byId['error'].classList.contains('hidden'), 'big error visible after a failed fetch');
  assert.ok(t3.byId['error'].textContent.indexOf('60 giây') !== -1,
    'retry countdown starts at 60 seconds, got: ' + t3.byId['error'].textContent);
  await runTimers(5000);
  assert.ok(t3.byId['error'].textContent.indexOf('55 giây') !== -1,
    'retry countdown ticks down, got: ' + t3.byId['error'].textContent);
  await runTimers(10000);
  assert.strictEqual(t3.state().index, 1, 'slideshow keeps playing behind the error');
  console.log('ok - failed fetch shows a big error + countdown, fallback photos keep playing');

  // 11. 30-minute refresh: a failed fetch keeps the old images showing.
  var t4 = buildSandbox({ mode: 'ok' }, makeStorage());
  await flush();
  var before = t4.state().images.slice();
  t4.sandbox.fetch = (function (orig) {
    return function () {
      return Promise.resolve({ ok: false, status: 500, json: function () { return Promise.resolve(null); } });
    };
  })(t4.sandbox.fetch);
  // NOTE: fetchList captured the sandbox `fetch` global at call time, so
  // replacing it here affects the next refresh.
  await runTimers(30 * 60 * 1000);
  assert.deepStrictEqual(t4.state().images, before, 'failed refresh keeps the old images');
  assert.ok(t4.overlay(), 'overlay still showing after a failed refresh');
  console.log('ok - failed 30-minute refresh keeps the old images');

  // 12. The retry a minute later succeeds with a new list: images
  //     replaced, index reset to the first image.
  t4.sandbox.fetch = function (url) {
    return Promise.resolve({
      ok: true,
      json: function () {
        return Promise.resolve({ images: ['https://example.com/new1.jpg', 'https://example.com/new2.jpg'], version: 6 });
      }
    });
  };
  for (var i = 0; i < 6; i++) {
    await runTimers(10 * 1000);
    if (t4.state().images[0] === 'https://example.com/new1.jpg') break;
  }
  assert.deepStrictEqual(
    JSON.parse(JSON.stringify(t4.state().images)),
    ['https://example.com/new1.jpg', 'https://example.com/new2.jpg'],
    'new list replaces the old one');
  assert.strictEqual(t4.state().index, 0, 'index resets to the first image of the new list');
  assert.strictEqual(t4.visibleImg().src, 'https://example.com/new1.jpg', 'new first image showing');
  console.log('ok - successful retry replaces the image list without reinstall');

  console.log('\nSlideshow test passed.');
  process.exit(0);
})().catch(function (err) {
  console.error('SLIDESHOW TEST FAILED:', err);
  process.exit(1);
});
