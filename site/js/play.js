// Freedoom in the browser: the page around the engine.
// MIT License, Charles Kase. The engine (engine/engine.js, engine.wasm) is
// Chocolate Doom, compiled to WebAssembly from cloudflare/doom-wasm (GPL-2.0).
'use strict';

const ENGINE_V = '66c8d2ed60';   // set by tools/build.sh from the engine's hash
const WAD_V = '0.13.0';            // the Freedoom release in wads/
const CACHE = 'freedoom-web';      // Cache Storage name: the engine and the WADs
const GAMES = { 1: 'freedoom1.wad', 2: 'freedoom2.wad' };
const CFG_DIR = '/libsdl/doom-ws-wasm';   // where the engine keeps its settings and saves
const CFG_V = '1';                        // bump to replace players' settings files
const WARP = new URLSearchParams(location.search).get('warp');   // ?warp=1,3 or ?warp=7: straight into a map (tests, screenshots)

// Engine key codes (doomkeys.h).
const K = { UP: 0xad, DOWN: 0xaf, LEFT: 0xac, RIGHT: 0xae, ESC: 27, ENTER: 13, TAB: 9, BACK: 0x7f,
  FIRE: 0x80 + 0x1d, USE: 32, NEXTW: 93, YES: 121, NO: 110, W: 119, S: 115, A: 97, D: 100 };

// Settings for a first visit. Keys are PC scan codes, as in the engine's own files.
// W A S D move, the arrows turn, Ctrl or the left mouse button fires, Space uses,
// Shift runs (it's always on), [ ] and the mouse wheel change weapons.
const MAIN_CFG = `mouse_sensitivity 5
sfx_volume 8
music_volume 8
show_messages 1
key_right 77
key_left 75
key_up 17
key_down 31
key_strafeleft 30
key_straferight 32
key_fire 29
key_use 57
key_strafe 56
key_speed 42
key_fullscreen 0
use_mouse 1
mouseb_fire 0
mouseb_strafe -1
mouseb_forward -1
use_joystick 0
joyb_speed 29
screenblocks 10
detaillevel 0
snd_channels 8
snd_musicdevice 3
snd_sfxdevice 3
usegamma 0
chatmacro0 "Yes"
chatmacro1 "On my way"
chatmacro2 "I'm OK"
chatmacro3 "Need a hand"
chatmacro4 "Help!"
chatmacro5 "Nice one"
chatmacro6 "Watch out"
chatmacro7 "Over here"
chatmacro8 "I've got it"
chatmacro9 "No"
`;
const EXTRA_CFG = `fullscreen 0
aspect_ratio_correct 1
integer_scaling 0
window_width 1280
window_height 960
startup_delay 0
show_endoom 0
grabmouse 1
novert 1
mouse_acceleration 2.000000
mouse_threshold 10
mouseb_use 1
mouseb_prevweapon 4
mouseb_nextweapon 3
dclick_use 0
key_prevweapon 26
key_nextweapon 27
`;

const $ = id => document.getElementById(id);
const touchy = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
const inFrame = window.self !== window.top;
let M = null;          // the emscripten Module, once a game is running
let started = false;
let ready = false;    // the engine's runtime is up (its exports throw before that)
let lastErr = [];

// ---------- the title screen ----------

document.querySelectorAll('.pick[data-game]').forEach(b => b.addEventListener('click', () => pickGame(b.dataset.game)));
$('wadfile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) pickWad(f); });
document.querySelector('.pick.own').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('wadfile').click(); } });
$('fback').addEventListener('click', () => location.reload());
$('fs').addEventListener('click', () => fullscreen(!document.fullscreenElement));
if (!document.fullscreenEnabled && !document.webkitFullscreenEnabled) $('fs').classList.add('hidden');
{ const g = new URLSearchParams(location.search).get('game'); const b = g && document.querySelector(`.pick[data-game="${g}"]`); if (b) b.focus(); }
if (!('DecompressionStream' in window)) note('This browser is too old to unpack the game files. Try a current Firefox, Chrome or Safari.', true);

function note(t, err) { const n = $('note'); n.textContent = t; n.classList.toggle('err', !!err); }

// Phones in an embedded frame that can't go full screen (iPhone) play on the page itself.
function needsOwnPage() { return inFrame && touchy && !document.fullscreenEnabled; }

function pickGame(n) {
  if (needsOwnPage()) { window.open('play.html?game=' + n, '_top'); return; }
  start({ iwad: GAMES[n], label: n == 1 ? 'PHASE 1' : 'PHASE 2', url: `wads/${GAMES[n]}.gz?v=${WAD_V}` });
}

async function pickWad(file) {
  if (needsOwnPage()) { note('Open the game in its own page to load a WAD: use NEW TAB under the game.', true); return; }
  let bytes;
  try { bytes = await file.arrayBuffer(); } catch (e) { note('Couldn\'t read that file.', true); return; }
  const kind = identifyWad(bytes, file.name);
  if (kind.error) { note(kind.error, true); return; }
  start({ iwad: kind.iwad, label: kind.label, bytes });
}

// The engine recognises a game by its file name, so name the player's file by
// what's inside it (and, for Final Doom and the others, by the name they gave it).
function identifyWad(buf, name) {
  if (buf.byteLength < 12) return { error: 'That file is too small to be a WAD.' };
  const dv = new DataView(buf), sig = String.fromCharCode(...new Uint8Array(buf, 0, 4));
  if (sig === 'PWAD') return { error: 'That\'s a PWAD, a mod for a game. Load the game\'s own IWAD (DOOM.WAD, DOOM2.WAD and so on).' };
  if (sig !== 'IWAD') return { error: 'That isn\'t a WAD file.' };
  const n = dv.getInt32(4, true), dir = dv.getInt32(8, true);
  if (n <= 0 || dir < 12 || dir + n * 16 > buf.byteLength) return { error: 'That WAD looks damaged.' };
  const lumps = new Set(), bytes = new Uint8Array(buf);
  for (let i = 0; i < n; i++) {
    let s = ''; for (let j = 0; j < 8; j++) { const c = bytes[dir + i * 16 + 8 + j]; if (!c) break; s += String.fromCharCode(c); }
    lumps.add(s.toUpperCase());
  }
  const f = name.toLowerCase();
  if (lumps.has('MAP01')) {
    for (const [k, iwad, label] of [['plutonia', 'plutonia.wad', 'PLUTONIA'], ['tnt', 'tnt.wad', 'TNT'], ['freedm', 'freedm.wad', 'FREEDM'], ['freedoom2', 'freedoom2.wad', 'PHASE 2'], ['hacx', 'hacx.wad', 'HACX']])
      if (f.includes(k)) return { iwad, label };
    return { iwad: 'doom2.wad', label: 'DOOM II' };
  }
  if (lumps.has('E1M1')) {
    if (f.includes('chex')) return { iwad: 'chex.wad', label: 'CHEX' };
    if (f.includes('freedoom1')) return { iwad: 'freedoom1.wad', label: 'PHASE 1' };
    if (lumps.has('E2M1')) return { iwad: 'doom.wad', label: 'DOOM' };
    return { iwad: 'doom1.wad', label: 'DOOM SHAREWARE' };
  }
  return { error: 'That WAD has no maps the engine knows.' };
}

// ---------- loading ----------

// Fetch a gzipped file through the browser's cache, report progress, and unpack it.
async function fetchGz(url, onBytes) {
  let cache = null, res = null;
  try { cache = await caches.open(CACHE); res = await cache.match(url); } catch (e) { cache = null; }
  if (!res) {
    res = await fetch(url);
    if (!res.ok) throw new Error(`${url.split('?')[0]}: HTTP ${res.status}`);
    if (cache) cache.put(url, res.clone()).catch(() => {});
  }
  const total = +res.headers.get('Content-Length') || 0, reader = res.body.getReader(), parts = [];
  let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onBytes(got, total); }
  const out = new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(out).arrayBuffer();
}

async function tidyCache(keep) {
  try { const c = await caches.open(CACHE); for (const r of await c.keys()) { const u = new URL(r.url); if (!keep.some(k => u.pathname.endsWith(k.split('?')[0]) && u.search === '?' + k.split('?')[1])) await c.delete(r); } } catch (e) {}
}

async function start(game) {
  if (started) return;
  started = true;
  document.body.classList.add('playing');
  if (touchy) { document.body.classList.add('touch'); fullscreen(true); }
  $('title').classList.add('hidden'); $('loading').classList.remove('hidden');
  $('lt').textContent = 'LOADING ' + game.label;
  const prog = {}; const show = () => {
    let g = 0, t = 0; for (const k in prog) { g += prog[k][0]; t += prog[k][1]; }
    $('lb').style.width = (t ? Math.min(100, 100 * g / t) : 0) + '%';
    $('ls').textContent = t ? `${(g / 1048576).toFixed(1)} of ${(t / 1048576).toFixed(1)} MB` : '';
  };
  const engineUrl = `engine/engine.wasm.gz?v=${ENGINE_V}`;
  try {
    const [wasm, wad] = await Promise.all([
      fetchGz(engineUrl, (g, t) => { prog.e = [g, t]; show(); }),
      game.bytes ? Promise.resolve(game.bytes) : fetchGz(game.url, (g, t) => { prog.w = [g, t]; show(); }),
    ]);
    $('ls').textContent = 'Starting…';
    boot(wasm, game.iwad, wad);
    tidyCache([engineUrl].concat(Object.values(GAMES).map(f => `wads/${f}.gz?v=${WAD_V}`)));
  } catch (e) { fail('The game files didn\'t load. Check the connection and try again.', String(e)); }
}

function boot(wasm, iwad, wad) {
  window.Module = M = {
    wasmBinary: wasm,
    canvas: $('canvas'),
    noInitialRun: true,
    locateFile: p => 'engine/' + p,
    print: t => console.log(t),
    printErr: t => { console.warn(t); lastErr.push(t); if (lastErr.length > 12) lastErr.shift(); },
    setStatus: () => {},
    preRun: [() => {
      const FS = M.FS;
      FS.writeFile('/' + iwad, new Uint8Array(wad)); wad = null;
      FS.mkdir('/libsdl'); FS.mount(FS.filesystems.IDBFS, {}, '/libsdl');
      M.addRunDependency('saves');
      FS.syncfs(true, () => { seedConfig(FS); M.removeRunDependency('saves'); });
    }],
    onRuntimeInitialized: () => {
      ready = true;
      $('loading').classList.add('hidden');
      runMain(['-iwad', iwad, '-window', '-nogui'].concat(WARP ? ['-warp'].concat(WARP.split(',').slice(0, 2)).concat(['-skill', '3']) : []));
      afterStart();
    },
    onExit: code => { sync(() => { if (code) fail('The engine stopped with an error.', lastErr.join('\n')); else location.reload(); }); },
    onAbort: what => fail('The engine crashed.', String(what) + '\n' + lastErr.join('\n')),
  };
  const s = document.createElement('script');
  s.src = 'engine/engine.js?v=' + ENGINE_V;
  s.onerror = () => fail('The engine didn\'t load. Check the connection and try again.', '');
  document.body.appendChild(s);
}

function seedConfig(FS) {
  const has = p => { try { FS.stat(p); return true; } catch (e) { return false; } };
  const mk = p => { if (!has(p)) FS.mkdir(p); };
  mk('/libsdl'); mk(CFG_DIR);
  let v = ''; try { v = FS.readFile(CFG_DIR + '/.web-config', { encoding: 'utf8' }); } catch (e) {}
  if (v !== CFG_V) {
    FS.writeFile(CFG_DIR + '/default.cfg', MAIN_CFG);
    FS.writeFile(CFG_DIR + '/websockets-doom.cfg', EXTRA_CFG);
    FS.writeFile(CFG_DIR + '/.web-config', CFG_V);
  }
}

// callMain, by hand (see engine/src/i_main.c: web_main).
function runMain(args) {
  args = ['freedoom'].concat(args);
  const enc = new TextEncoder();
  const ptrs = args.map(a => { const b = enc.encode(a + '\0'); const p = M._malloc(b.length); M.HEAPU8.set(b, p); return p; });
  const argv = M._malloc(4 * (ptrs.length + 1));
  ptrs.forEach((p, i) => { M.HEAP32[(argv >> 2) + i] = p; });
  M.HEAP32[(argv >> 2) + ptrs.length] = 0;
  try { M._web_main(ptrs.length, argv); } catch (e) { if (e !== 'unwind' && !(e && e.name === 'ExitStatus')) throw e; }
}

function fail(msg, detail) {
  started = true;
  ['title', 'loading', 'touch'].forEach(id => $(id).classList.add('hidden'));
  $('stage').classList.add('hidden');
  $('fm').textContent = msg;
  if (detail) { $('elog').textContent = detail; $('elog').classList.remove('hidden'); }
  $('failed').classList.remove('hidden');
}

// ---------- while it runs ----------

let syncing = false;
function sync(done) {
  if (!ready || syncing) { if (done) done(); return; }
  syncing = true;
  M.FS.syncfs(false, () => { syncing = false; if (done) done(); });
}
const state = () => (ready ? M._web_state() : 0);   // 1 menu, 2 yes/no, 4 map, 8 in a level
const key = (k, down) => { if (ready) M._web_key(k, down ? 1 : 0); };
const tap = k => { key(k, 1); setTimeout(() => key(k, 0), 60); };
function pause() { const s = state(); if ((s & 8) && !(s & 1)) tap(K.ESC); }

function afterStart() {
  setInterval(sync, 4000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    pause(); try { M._web_savecfg(); } catch (e) {} sync();
  });
  window.addEventListener('pagehide', () => { try { M._web_savecfg(); } catch (e) {} sync(); });
  window.addEventListener('message', e => { if (e.origin === location.origin && e.data === 'pause') pause(); });
  if (touchy) setupTouch();
  window.addEventListener('touchstart', () => { if (!document.body.classList.contains('touch')) { document.body.classList.add('touch'); setupTouch(); } }, { once: true, passive: true });
  $('canvas').focus();
}

// Keyboard extras: the up and down arrows walk, E uses, as well as W, S and Space.
// Only in play: in the menus the keys mean what they always do.
const ALIAS = { ArrowUp: K.W, ArrowDown: K.S, KeyE: K.USE };
const aliased = new Map();
function onKey(e, down) {
  if (!ready) return;
  if (/^F([1-9]|10)$/.test(e.key)) e.preventDefault();   // F5 would reload the page
  const a = ALIAS[e.code];
  if (a === undefined) return;
  if (!down && aliased.has(e.code)) { e.stopImmediatePropagation(); e.preventDefault(); key(aliased.get(e.code), 0); aliased.delete(e.code); return; }
  const s = state();
  if (!down || (s & 3) || !(s & 8)) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (!aliased.has(e.code)) { aliased.set(e.code, a); key(a, 1); }
}
window.addEventListener('keydown', e => onKey(e, true), true);
window.addEventListener('keyup', e => onKey(e, false), true);
window.addEventListener('blur', () => { aliased.forEach(k => key(k, 0)); aliased.clear(); });

function fullscreen(on) {
  try {
    if (on && !document.fullscreenElement) {
      const p = document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      if (p && p.then) p.then(() => { if (touchy && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); }).catch(() => {});
    } else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  } catch (e) {}
}

// ---------- touch controls ----------
// Left side: a stick that appears under the thumb (walk and strafe; in the menus, up and down).
// Right side: drag to turn. FIRE also turns while held. USE opens doors and flips switches;
// in the menus FIRE is OK and USE goes back.

let touchReady = false;
function setupTouch() {
  if (touchReady) return; touchReady = true;
  const T = $('touch'), knob = $('knob'), dot = knob.firstElementChild;
  T.classList.remove('hidden');

  let menu = 0;
  setInterval(() => {
    const s = state(), m = s & 1;
    T.classList.toggle('menu', !!m); T.classList.toggle('prompt', !!(s & 2));
    $('t-fire').textContent = m ? 'OK' : 'FIRE'; $('t-use').textContent = m ? 'BACK' : 'USE';
    if (m && !menu) setMove(0, 0);
    menu = m;
  }, 120);

  // the stick
  let stickId = null, ox = 0, oy = 0, held = new Set(), rep = null, repDir = 0;
  const DEAD = 16;
  function setMove(dx, dy) {
    const want = new Set();
    if (!menu) {
      if (dy < -DEAD) want.add(K.W); if (dy > DEAD) want.add(K.S);
      if (dx < -DEAD * 1.4) want.add(K.A); if (dx > DEAD * 1.4) want.add(K.D);
    }
    held.forEach(k => { if (!want.has(k)) key(k, 0); });
    want.forEach(k => { if (!held.has(k)) key(k, 1); });
    held = want;
    // menus: tap up or down, repeating while held
    const dir = menu ? (dy < -28 ? -1 : dy > 28 ? 1 : 0) : 0;
    if (dir !== repDir) {
      clearInterval(rep); rep = null; repDir = dir;
      if (dir) { tap(dir < 0 ? K.UP : K.DOWN); rep = setInterval(() => tap(dir < 0 ? K.UP : K.DOWN), 260); }
    }
  }
  const zs = $('zstick');
  zs.addEventListener('pointerdown', e => {
    if (stickId !== null) return; stickId = e.pointerId; zs.setPointerCapture(e.pointerId);
    ox = e.clientX; oy = e.clientY; knob.style.left = ox + 'px'; knob.style.top = oy + 'px'; dot.style.transform = ''; knob.classList.remove('hidden');
  });
  zs.addEventListener('pointermove', e => {
    if (e.pointerId !== stickId) return;
    let dx = e.clientX - ox, dy = e.clientY - oy; const d = Math.hypot(dx, dy), max = 48;
    if (d > max) { dx *= max / d; dy *= max / d; }
    dot.style.transform = `translate(${dx}px,${dy}px)`; setMove(dx, dy);
  });
  const stickUp = e => { if (e.pointerId !== stickId) return; stickId = null; knob.classList.add('hidden'); setMove(0, 0); };
  zs.addEventListener('pointerup', stickUp); zs.addEventListener('pointercancel', stickUp);

  // turning: a screen width of drag is about half a turn (8192 units per full turn)
  const turners = new Map(); let frac = 0;
  function turnStart(e) { turners.set(e.pointerId, e.clientX); }
  function turnMove(e) {
    if (!turners.has(e.pointerId) || menu) return;
    const dx = e.clientX - turners.get(e.pointerId); turners.set(e.pointerId, e.clientX);
    frac += dx / Math.max(320, innerWidth) * 4600; const n = Math.trunc(frac);
    if (n) { frac -= n; M._web_turn(n); }
  }
  const turnEnd = e => turners.delete(e.pointerId);
  const zl = $('zlook');
  zl.addEventListener('pointerdown', e => { zl.setPointerCapture(e.pointerId); turnStart(e); });
  zl.addEventListener('pointermove', turnMove); zl.addEventListener('pointerup', turnEnd); zl.addEventListener('pointercancel', turnEnd);

  // buttons
  function button(id, onDown, onUp, turns) {
    const b = $(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); if (turns) turnStart(e); onDown(); });
    const up = e => { if (!b.classList.contains('on')) return; b.classList.remove('on'); if (turns) turnEnd(e); if (onUp) onUp(); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    if (turns) b.addEventListener('pointermove', turnMove);
  }
  let fireKey = K.FIRE, useKey = K.USE;
  button('t-fire', () => { fireKey = menu ? K.ENTER : K.FIRE; key(fireKey, 1); }, () => key(fireKey, 0), true);
  button('t-use', () => { useKey = menu ? K.BACK : K.USE; key(useKey, 1); }, () => key(useKey, 0));
  button('t-wpn', () => tap(K.NEXTW));
  button('t-map', () => tap(K.TAB));
  button('t-menu', () => tap(K.ESC));
  button('t-yes', () => tap(K.YES));
  button('t-no', () => tap(K.NO));
  T.addEventListener('contextmenu', e => e.preventDefault());
}
