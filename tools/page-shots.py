#!/usr/bin/env python3
"""Shoot screenshots of the game for the landing page: each pose warps into a map through
play.html?warp=..., turns and walks, then saves #box at 1280x960, scaled to 640x480 JPEG.
    python3 tools/page-shots.py <outdir> [name ...]     (serves ../site on a free port)"""
import sys, os, threading, functools, http.server, io
from playwright.sync_api import sync_playwright
from PIL import Image
root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'site')
out = sys.argv[1]; os.makedirs(out, exist_ok=True); only = sys.argv[2:]
# name: (game, warp, [(action, amount), ...]); actions: turn (units, 8192 = a full turn), walk (ms), wait (ms)
POSES = {
    'phase1': ('1', '1,1', [('wait', 1500)]),
    'phase1b': ('1', '1,2', [('wait', 1200), ('turn', 900)]),
    'phase1c': ('1', '2,1', [('wait', 1200)]),
    'phase2': ('2', '1', [('wait', 1500)]),
    'phase2b': ('2', '2', [('wait', 1200), ('turn', -1200)]),
    'phase2c': ('2', '7', [('wait', 1200)]),
}
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=root)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),
                          args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 1280, 'height': 960})
    for name, (game, warp, acts) in POSES.items():
        if only and name not in only: continue
        pg = ctx.new_page(); pg.goto(f'http://localhost:{port}/play.html?warp={warp}'); pg.wait_for_load_state('networkidle')
        pg.click(f'.pick[data-game="{game}"]')
        pg.wait_for_function('document.getElementById("loading").classList.contains("hidden") && (Module._web_state() & 8)', timeout=60000)
        pg.add_style_tag(content='#fs{display:none!important}')
        for a, n in acts:
            if a == 'wait': pg.wait_for_timeout(n)
            elif a == 'turn': pg.evaluate(f'Module._web_turn({n})'); pg.wait_for_timeout(300)
            elif a == 'walk': pg.keyboard.down('w'); pg.wait_for_timeout(n); pg.keyboard.up('w'); pg.wait_for_timeout(300)
        im = Image.open(io.BytesIO(pg.locator('#box').screenshot())).convert('RGB').resize((640, 480), Image.LANCZOS)
        im.save(f'{out}/{name}.jpg', quality=86); print('shot', name); pg.close()
    b.close()
srv.shutdown()
