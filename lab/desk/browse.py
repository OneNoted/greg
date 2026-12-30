import json
import mimetypes
import pathlib
import re
import subprocess
import sys
import time
from urllib.parse import unquote, urlparse

from playwright.sync_api import sync_playwright

import taste
from PIL import Image

WEB = pathlib.Path('/desk/web')
MODULES = WEB / 'node_modules'
WORK = pathlib.Path('/work')
OUT = pathlib.Path('/tmp/out')
GIF = 15
LONGEST_GIF = 8
TALLEST = 2400
BIGGEST = 7_000_000
BASE = '<style>:root{color-scheme:dark}*{box-sizing:border-box}html{background:#14121f}body{margin:0;color:#f2f0fb;font-family:Inter,"Noto Color Emoji",sans-serif}</style>'
STEP = 'ms => window.__step(ms)'
PATIENCE = 60
job = json.loads(pathlib.Path('/tmp/job.json').read_text())
told = []
ARGUMENTS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--force-color-profile=srgb']


def module(path, is_esm=False):
    found = re.match(r'/(?:npm/|ajax/libs/|v\d+/)?((?:@[^/@]+/)?[^/@]+)(?:@[^/]*)?(/.*)?$', path)
    if not found:
        return
    name, rest = found[1].lower().removesuffix('.js') if found[1].lower() in {'three.js', 'd3.js', 'p5.js'} else found[1], (found[2] or '').lstrip('/')
    home = MODULES / {'chartjs': 'chart.js', 'Chart.js': 'chart.js', 'rough': 'roughjs', 'KaTeX': 'katex'}.get(name, name)
    if not home.is_dir():
        return
    rest = re.sub(r'^\d+(\.\d+)*/', '', rest)
    if (rest or '+esm') == '+esm' and (path.endswith('+esm') or is_esm):
        return WEB / 'esm' / f'{home.name}.js'
    if home.name == 'three' and pathlib.Path(rest).name in {'', 'three.js', 'three.min.js', 'OrbitControls.js'} and 'jsm' not in rest:
        return WEB / 'esm' / 'three.global.js'
    if rest and (home / rest).is_file():
        return home / rest
    about = json.loads((home / 'package.json').read_text())
    if rest and not rest.startswith('+'):
        same = sorted((path for path in home.rglob(pathlib.Path(rest).name) if 'node_modules' not in path.relative_to(home).parts), key=lambda path: len(path.parts))
        if same:
            return same[0]
    for key in ('jsdelivr', 'unpkg', 'browser', 'module', 'main'):
        if isinstance(about.get(key), str) and (home / about[key]).is_file():
            return home / about[key]


def serve(route):
    url = urlparse(route.request.url)
    path = unquote(url.path)
    if url.scheme in {'data', 'blob'}:
        return route.continue_()
    if url.hostname == 'desk':
        file = (WORK / path.lstrip('/')).resolve()
        file = file if file.is_file() and WORK in file.parents else None
    elif url.hostname and url.hostname.startswith('fonts.g'):
        return route.fulfill(status=200, content_type='text/css', body='')
    elif url.hostname == 'cdn.tailwindcss.com':
        file = WEB / 'tailwind.js'
    else:
        file = module(path, url.hostname in {'esm.sh', 'esm.run', 'cdn.skypack.dev', 'local'})
    if not file:
        told.append(f'{route.request.url[:120]} is not here, there is no internet')
        return route.fulfill(status=404, body='')
    route.fulfill(status=200, content_type=mimetypes.guess_type(file.name)[0] or 'text/javascript', body=file.read_bytes(), headers={'access-control-allow-origin': '*'})


def loop(page, seconds, height):
    frames = OUT / 'frames'
    frames.mkdir()
    until = time.monotonic() + PATIENCE
    for at in range(int(seconds * GIF)):
        page.screenshot(path=frames / f'{at:04}.jpg', type='jpeg', quality=95, clip={'x': 0, 'y': 0, 'width': page.viewport_size['width'], 'height': height})
        page.evaluate(STEP, 1000 / GIF)
        if time.monotonic() > until:
            told.append(f'It draws so slowly that only the first {(at + 1) / GIF:.1f} seconds are filmed. Make it lighter')
            break
    source = ['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(GIF), '-i', str(frames / '%04d.jpg')]
    for width, colours in ((800, 160), (640, 128), (480, 96)):
        subprocess.run([*source, '-vf', f"scale='min({width},iw)':-2:flags=lanczos,split[a][b];[a]palettegen=max_colors={colours}:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle", str(OUT / 'card-1.gif')], check=True)
        if (OUT / 'card-1.gif').stat().st_size < BIGGEST:
            break
    last = len(list(frames.iterdir())) - 1
    subprocess.run([*source, '-vf', f"select='eq(n,0)+eq(n,{last // 3})+eq(n,{last * 2 // 3})+eq(n,{last})',scale=440:-2,tile=2x2:padding=6", '-frames:v', '1', '-vsync', '0', str(OUT / 'look.png')], check=True)


with sync_playwright() as playwright:
    if job['do'] == 'film':
        import film
        if len(sys.argv) > 1:
            film.part(playwright, job, serve, int(sys.argv[1]), int(sys.argv[2]), *map(float, sys.argv[3:7]))
            sys.exit(0)
        film.make(playwright, job, serve, told)
        print(json.dumps(list(dict.fromkeys(told))[:10]))
        sys.exit(0)
    MAP = '<script type="importmap">' + json.dumps({'imports': {'three': 'https://unpkg.com/three/build/three.module.js', 'three/addons/': 'https://unpkg.com/three/examples/jsm/', 'three/examples/jsm/': 'https://unpkg.com/three/examples/jsm/', **{name: f'https://local/{name}' for name in ('d3', 'mermaid', 'katex', 'p5', 'roughjs', 'gsap', 'chart.js', 'chart.js/auto')}}}) + '</script>'
    base = BASE + ('' if 'importmap' in job['text'] else MAP)
    text = job['text'] if re.search(r'<(body|html|!doctype)', job['text'], re.I) else f'<body>{job["text"]}</body>'
    wide = re.search(r'<meta[^>]+viewport[^>]+width=(\d+)', text)
    width = max(320, min(1600, int(wide[1]))) if wide else 800
    seconds = min(LONGEST_GIF, max(0, float(job.get('seconds') or 0)))
    head = re.search(r'<head[^>]*>', text, re.I)
    (WORK / '.page.html').write_text(text[:head.end()] + base + text[head.end():] if head else re.sub(r'(<html[^>]*>)?', lambda found: (found[1] or '') + base, text, count=1) if text.lstrip().lower().startswith('<html') else ('<!doctype html><meta charset="utf-8">' + base + re.sub(r'<!doctype[^>]*>', '', text, flags=re.I)))
    browser = playwright.chromium.launch(args=ARGUMENTS)
    page = browser.new_page(viewport={'width': width, 'height': round(width * 0.625)}, device_scale_factor=1 if seconds else max(1, min(2, 1600 / width)))
    page.set_default_timeout(20_000)
    page.on('pageerror', lambda error: told.append(str(error)[:300]))
    page.on('console', lambda said: told.append(said.text[:300]) if said.type == 'error' and 'Failed to load resource' not in said.text else None)
    page.route('**/*', serve)
    if seconds:
        page.add_init_script(path='/desk/clock.js')
    page.goto('http://desk/.page.html', wait_until='load')
    page.evaluate('document.fonts.ready.then(() => true)')
    if seconds:
        page.wait_for_timeout(300)
        page.evaluate(STEP, 1000 / GIF)
    else:
        page.wait_for_timeout(900)
    height = min(TALLEST, max(120, page.evaluate('Math.ceil(Math.max(document.body.getBoundingClientRect().bottom, document.body.scrollHeight))')))
    told += taste.complaints(page.evaluate(taste.READ))
    if seconds:
        loop(page, seconds, height)
    else:
        page.screenshot(path=OUT / 'card-1.png', full_page=True, clip={'x': 0, 'y': 0, 'width': width, 'height': height})
        with Image.open(OUT / 'card-1.png') as picture:
            told += taste.background(picture)
    browser.close()

print(json.dumps(list(dict.fromkeys(told))[:6]))
sys.exit(0)
