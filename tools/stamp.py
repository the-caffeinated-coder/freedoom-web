#!/usr/bin/env python3
"""Stamp cache-busting versions into the page: ENGINE_V in js/play.js (from the engine's
wasm, or kept as is if no wasm is given) and ?v= on js/play.js in play.html (from play.js).
    python3 tools/stamp.py <site> [engine.wasm]"""
import sys, re, hashlib
site = sys.argv[1]
h = lambda b: hashlib.sha256(b).hexdigest()[:10]
js = open(f'{site}/js/play.js', encoding='utf-8').read()
if len(sys.argv) > 2:
    js, n = re.subn(r"const ENGINE_V = '[^']*';", f"const ENGINE_V = '{h(open(sys.argv[2], 'rb').read())}';", js); assert n == 1
    open(f'{site}/js/play.js', 'w', encoding='utf-8').write(js)
html = open(f'{site}/play.html', encoding='utf-8').read()
html, n = re.subn(r'js/play\.js\?v=[^"]*"', f'js/play.js?v={h(js.encode())}"', html); assert n == 1
open(f'{site}/play.html', 'w', encoding='utf-8').write(html)
print('stamped', re.search(r"ENGINE_V = '([^']*)'", js).group(1), h(js.encode()))
