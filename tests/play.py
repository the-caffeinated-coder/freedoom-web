#!/usr/bin/env python3
"""Headless checks for the game page (site/play.html): each Freedoom phase loads, reaches the
title loop and a level, keys and touch reach the engine, settings and saves go to browser storage,
and nothing is requested from other sites.

    python3 tests/play.py [outdir]        (serves ../site on a free port)

Needs Python Playwright and Chrome (CHROME=/path, default /usr/bin/google-chrome).
"""
import sys, os, threading, functools, http.server, time
from playwright.sync_api import sync_playwright
root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'site')
out = sys.argv[1] if len(sys.argv) > 1 else 'play-shots'; os.makedirs(out, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=root)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://localhost:{port}'
fails = []
def ok(n, c, i=''): print(('PASS ' if c else 'FAIL ') + n, i if not c else ''); c or fails.append(n)
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']

def wait_for(pg, js, secs):
    for _ in range(int(secs * 10)):
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(100)
    return False

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=ARGS)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768})
    for game, iwad, warp in (('1', 'freedoom1.wad', 'E1M1'), ('2', 'freedoom2.wad', 'MAP01')):
        pg = ctx.new_page()
        logs, errs, ext, bad = [], [], [], []
        pg.on('console', lambda m: logs.append(m.text)); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('request', lambda r: not r.url.startswith(base) and not r.url.startswith('data:') and not r.url.startswith('blob:') and ext.append(r.url))
        pg.on('response', lambda r: r.status >= 400 and bad.append(r.url))
        pg.goto(f'{base}/play.html'); pg.wait_for_load_state('networkidle')
        ok(f'{game}: title screen and pixel font', pg.is_visible('#title') and pg.evaluate("document.fonts.check('16px PS2P')"))
        if game == '1': pg.screenshot(path=f'{out}/title.png')
        t0 = time.time(); pg.click(f'.pick[data-game="{game}"]')
        ok(f'{game}: engine running', wait_for(pg, 'window.Module && Module._web_state && document.getElementById("loading").classList.contains("hidden")', 60), logs[-5:])
        print(f'   loaded in {time.time() - t0:.1f}s')
        ok(f'{game}: {iwad} loaded', wait_for(pg, f"(() => {{ try {{ return Module.FS.stat('/{iwad}').size > 28e6 }} catch (e) {{ return false }} }})()", 5))
        pg.wait_for_timeout(3000)
        ok(f'{game}: OPL music started', any("OPL_Init: Using driver 'SDL'" in l for l in logs), [l for l in logs if 'OPL' in l])
        ok(f'{game}: game identified', any(('Phase 1' if game == '1' else 'Phase 2') in l for l in logs))
        ok(f'{game}: settings files written', pg.evaluate("Module.FS.readdir('/libsdl/doom-ws-wasm').filter(f => f.endsWith('.cfg')).length") == 2, pg.evaluate("Module.FS.readdir('/libsdl/doom-ws-wasm')"))
        ok(f'{game}: our key layout loaded', pg.evaluate("/^key_up\\s+17$/m.test(Module.FS.readFile('/libsdl/doom-ws-wasm/default.cfg', {encoding: 'utf8'}))"))
        # the menu: Escape opens it, the page sees it
        pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
        ok(f'{game}: Escape opens the menu (web_state)', pg.evaluate('Module._web_state() & 1') == 1, pg.evaluate('Module._web_state()'))
        pg.screenshot(path=f'{out}/menu-{game}.png')
        # New game: Enter (New Game), [Phase 1: Enter for the episode], Enter on the default skill
        for _ in range(3 if game == '1' else 2):
            pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
        ok(f'{game}: a new game reaches a level', wait_for(pg, '(Module._web_state() & 9) === 8', 8), pg.evaluate('Module._web_state()'))
        pg.wait_for_timeout(1500)
        pg.screenshot(path=f'{out}/level-{game}.png')
        # walking: hold W for a second and the view changes
        shot = lambda: pg.evaluate("document.getElementById('canvas').toDataURL('image/jpeg', 0.5).length")
        a = pg.screenshot(); pg.keyboard.down('w'); pg.wait_for_timeout(900); pg.keyboard.up('w'); pg.wait_for_timeout(200); bb = pg.screenshot()
        ok(f'{game}: W walks (the view changes)', a != bb)
        # the page's own hooks: turn, and a key press
        a = pg.screenshot(); pg.evaluate('Module._web_turn(1500)'); pg.wait_for_timeout(300); bb = pg.screenshot()
        ok(f'{game}: web_turn turns', a != bb)
        # saving: F2 opens Save, Enter picks slot 1, type a name, Enter
        pg.keyboard.press('F2'); pg.wait_for_timeout(400); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
        pg.keyboard.type('TEST'); pg.keyboard.press('Enter'); pg.wait_for_timeout(800)
        saves = pg.evaluate(f"(() => {{ try {{ return Module.FS.readdir('/libsdl/doom-ws-wasm/savegames/{iwad}') }} catch (e) {{ return [] }} }})()")
        ok(f'{game}: a saved game is written', any(s.endswith('.dsg') for s in saves), saves)
        pg.wait_for_timeout(4500)  # the page syncs to IndexedDB every 4 s
        ok(f'{game}: no requests to other sites', not ext, ext[:3]); ok(f'{game}: no 4xx', not bad, bad[:3]); ok(f'{game}: no page errors', not errs, errs[:3])
        pg.close()
    # the saved game is still there after a reload (IndexedDB)
    pg = ctx.new_page(); pg.goto(f'{base}/play.html'); pg.wait_for_load_state('networkidle'); pg.click('.pick[data-game="2"]')
    wait_for(pg, 'window.Module && Module._web_state && Module.FS', 60); pg.wait_for_timeout(1500)
    saves = pg.evaluate("(() => { try { return Module.FS.readdir('/libsdl/doom-ws-wasm/savegames/freedoom2.wad') } catch (e) { return [] } })()")
    ok('saves survive a reload', any(s.endswith('.dsg') for s in saves), saves)
    cached = pg.evaluate("caches.open('freedoom-web').then(c => c.keys()).then(k => k.map(r => new URL(r.url).pathname))")
    ok('engine and WADs cached', len(cached) == 3, cached)
    pg.close()
    # touch: a phone in landscape
    tc = b.new_context(viewport={'width': 844, 'height': 390}, has_touch=True, is_mobile=True, device_scale_factor=2)
    pg = tc.new_page(); pg.goto(f'{base}/play.html'); pg.wait_for_load_state('networkidle')
    pg.screenshot(path=f'{out}/phone-title.png')
    pg.tap('.pick[data-game="1"]')
    wait_for(pg, 'window.Module && Module._web_state && document.getElementById("loading").classList.contains("hidden")', 60); pg.wait_for_timeout(2500)
    ok('touch: controls shown', pg.is_visible('#t-fire') and pg.is_visible('#t-menu'))
    pg.tap('#t-menu'); pg.wait_for_timeout(500)
    ok('touch: MENU opens the menu, FIRE turns into OK', pg.evaluate('Module._web_state() & 1') == 1 and pg.inner_text('#t-fire') == 'OK')
    for _ in range(3): pg.tap('#t-fire'); pg.wait_for_timeout(500)
    ok('touch: OK starts a game', wait_for(pg, '(Module._web_state() & 9) === 8', 8), pg.evaluate('Module._web_state()'))
    pg.wait_for_timeout(1200)
    a = pg.screenshot()
    pg.evaluate("""(() => { const z = document.getElementById('zstick'), r = z.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height * .6;
      const ev = (t, yy) => z.dispatchEvent(new PointerEvent(t, {pointerId: 7, clientX: x, clientY: yy, bubbles: true, pointerType: 'touch'}));
      ev('pointerdown', y); ev('pointermove', y - 30); ev('pointermove', y - 60); window.__stickUp = () => ev('pointerup', y - 60); })()""")
    pg.wait_for_timeout(900); pg.evaluate('window.__stickUp()'); pg.wait_for_timeout(200)
    bb = pg.screenshot(path=f'{out}/phone-level.png')
    ok('touch: the stick walks', a != bb)
    # saving with no keyboard: MENU, down to Save Game, OK, OK on the first slot, OK on its suggested name
    pg.tap('#t-menu'); pg.wait_for_timeout(400)
    for _ in range(3): pg.evaluate('Module._web_key(0xaf, 1); Module._web_key(0xaf, 0)'); pg.wait_for_timeout(150)
    pg.tap('#t-fire'); pg.wait_for_timeout(400); pg.tap('#t-fire'); pg.wait_for_timeout(400)
    pg.screenshot(path=f'{out}/phone-save-name.png'); pg.tap('#t-fire'); pg.wait_for_timeout(800)
    saves = pg.evaluate("(() => { try { return Module.FS.readdir('/libsdl/doom-ws-wasm/savegames/freedoom1.wad').filter(f => f.endsWith('.dsg')) } catch (e) { return [] } })()")
    name = pg.evaluate("(() => { try { return new TextDecoder().decode(Module.FS.readFile('/libsdl/doom-ws-wasm/savegames/freedoom1.wad/' + Module.FS.readdir('/libsdl/doom-ws-wasm/savegames/freedoom1.wad').filter(f => f.endsWith('.dsg'))[0]).slice(0, 24)).replace(/\\0.*/, '') } catch (e) { return '' } })()")
    ok('touch: OK saves with the map name filled in (no keyboard)', len(saves) >= 1 and name.startswith('E1M'), (saves, name))
    pg.close(); b.close()
srv.shutdown()
print('RESULT', 'OK' if not fails else 'FAILED ' + ', '.join(fails))
sys.exit(1 if fails else 0)
