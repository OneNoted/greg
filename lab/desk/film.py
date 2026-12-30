import base64
import json
import pathlib
import re
import shutil
import subprocess
import time

import numpy as np
from PIL import Image, ImageDraw, ImageFont

import taste
import tune

DESK = pathlib.Path(__file__).parent
WORK = pathlib.Path('/work')
OUT = pathlib.Path('/tmp/out')
WIDE, HIGH = 1920, 1080
STEP = 'ms => window.__step(ms)'
PARTS = 4
LONGEST = 60
MOST_LOOKS = 8
BYTES = 7_600_000
RATES = (60, 30, 24, 15)
PATIENCE = 205
IN_A_ROW = 12
SPEEDUP = 2.6
ARGUMENTS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--force-color-profile=srgb']
LIGHTER = 'Draw what never changes once, into a picture or a canvas of its own, and leave out what is outside the screen. Smaller canvases and shaders, fewer blurs, shadows and filters'
TOO_SLOW = f'It draws too slowly to film it. {LIGHTER}'
PLUGINS = ('gsap', 'SplitText', 'DrawSVGPlugin', 'MorphSVGPlugin', 'MotionPathPlugin', 'CustomEase', 'CustomBounce', 'CustomWiggle', 'Physics2DPlugin', 'ScrambleTextPlugin', 'TextPlugin', 'Flip')
MAP = {'three': 'https://unpkg.com/three/build/three.module.js', 'three/addons/': 'https://unpkg.com/three/examples/jsm/', **{name: f'https://local/{name}' for name in ('d3', 'p5', 'roughjs', 'gsap')}}
CHECK = '''least => {
  const seen = []
  const opacity = el => { let all = 1; for (let up = el; up; up = up.parentElement) all *= Number(getComputedStyle(up).opacity); return all }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const [node, el] = [walker.currentNode, walker.currentNode.parentElement]
    if (!node.data.trim() || el.closest('script,style') || !el.checkVisibility({ visibilityProperty: true }) || opacity(el) < least) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    let box = range.getBoundingClientRect()
    const whole = box.width * box.height
    for (let up = el; up && up !== document.body; up = up.parentElement) {
      const style = getComputedStyle(up)
      if (style.clipPath !== 'none' || style.maskImage !== 'none') { box = new DOMRect(); break }
      if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
      const edge = up.getBoundingClientRect(), left = Math.max(box.left, edge.left), top = Math.max(box.top, edge.top)
      box = new DOMRect(left, top, Math.max(0, Math.min(box.right, edge.right) - left), Math.max(0, Math.min(box.bottom, edge.bottom) - top))
    }
    if (box.width * box.height < whole * 0.35 || box.width < 2 || box.right < 0 || box.left > innerWidth || box.bottom < 0 || box.top > innerHeight) continue
    const block = el.closest('[aria-label]') ?? el.closest('h1,h2,h3,h4,p,li,td,text,div,section') ?? el
    const size = el instanceof SVGElement ? box.height * 0.8 : parseFloat(getComputedStyle(el).fontSize) * (el.getBoundingClientRect().height / (el.offsetHeight || 1) || 1)
    const same = seen.find(one => one.block === block)
    if (same) { same.text += node.data; same.x = Math.min(same.x, box.x); same.y = Math.min(same.y, box.y); same.right = Math.max(same.right, box.right); same.bottom = Math.max(same.bottom, box.bottom); continue }
    seen.push({ block, text: node.data, x: box.x, y: box.y, right: box.right, bottom: box.bottom, size })
  }
  const [told, name] = [[], one => `“${one.text.replace(/\\s+/g, ' ').trim().slice(0, 34)}”`]
  for (const one of seen) {
    const sides = [one.x < -8 && 'left', one.right > innerWidth + 8 && 'right', one.y < -8 && 'top', one.bottom > innerHeight + 8 && 'bottom'].filter(Boolean)
    if (sides.length) told.push(['cut', `${name(one)} is cut off at the ${sides.join(' and ')}`])
    if (one.size < 36 && one.text.trim().length > 2) told.push(['small', `${name(one)} is only ${Math.round(one.size)} px high`])
  }
  for (let a = 0; a < seen.length; a++) for (let b = a + 1; b < seen.length; b++) {
    const [p, q] = [seen[a], seen[b]]
    if (p.block.contains(q.block) || q.block.contains(p.block)) continue
    const [w, h] = [Math.min(p.right, q.right) - Math.max(p.x, q.x), Math.min(p.bottom, q.bottom) - Math.max(p.y, q.y)]
    const least = Math.min((p.right - p.x) * (p.bottom - p.y), (q.right - q.x) * (q.bottom - q.y))
    if (w > 0 && h > 0 && w * h > least * 0.15) told.push(['over', `${name(p)} and ${name(q)} lie on top of each other`])
  }
  return told
}'''


def sized(job):
    global WIDE, HIGH, RATES
    if job.get('shape') == 'tall':
        WIDE, HIGH, RATES = 720, 1280, (30, 24, 15)


def page_of(job):
    kept = pathlib.Path('/tmp/film.html')
    text = job.get('text') or ''
    if not text.strip():
        if not kept.exists() and job.get('earlier'):
            kept.write_text(job['earlier'])
        if not kept.exists():
            raise SystemExit('There is no film yet to change: give the whole page in text')
        text = kept.read_text()
    swaps = job.get('swap') or []
    if len(swaps) % 2:
        raise SystemExit('swap needs pairs: what is there now, then what takes its place')
    for old, new in zip(swaps[::2], swaps[1::2]):
        if text.count(old) != 1:
            raise SystemExit(f'swap: “{old[:90]}” is in the page {text.count(old)} times and has to be there exactly once. Nothing was changed')
        text = text.replace(old, new)
    kept.write_text(text)
    return text


def opened(browser, text, bpm, seconds, serve, told, name='.film.html'):
    page = browser.new_page(viewport={'width': WIDE, 'height': HIGH})
    page.set_default_timeout(70_000)
    page.on('pageerror', lambda error: told.append(f'Error: {str(error)[:400]}'))
    page.on('console', lambda said: told.append(said.text[:300]) if said.type == 'error' and 'Failed to load resource' not in said.text else None)
    page.route('**/*', serve)
    page.add_init_script(path=DESK / 'clock.js')
    head = ''.join(f'<script src="https://unpkg.com/gsap/dist/{name}.min.js"></script>' for name in PLUGINS)
    given = f'<script>window.__given = {json.dumps({"bpm": bpm, "seconds": seconds})}</script><script>{(DESK / "film.js").read_text()}</script>'
    start = '<!doctype html><html><head><meta charset="utf-8"><script type="importmap">' + json.dumps({'imports': MAP}) + f'</script><style>{(DESK / "film.css").read_text()}html,body{{width:{WIDE}px;height:{HIGH}px}}</style>{head}{given}'
    own = re.sub(r'<!doctype[^>]*>|</?(html|head)[^>]*>|<meta[^>]*>', '', text, flags=re.I)
    own = re.sub(r'<script[^>]+src=["\'][^"\']*gsap[^"\']*["\'][^>]*>\s*</script>', '', own, flags=re.I)
    (WORK / name).write_text(start + ('' if re.search(r'<body', own, re.I) else '</head><body>') + own)
    page.goto(f'http://desk/{name}', wait_until='load')
    page.evaluate('Promise.all([document.fonts.ready, window.__ready]).then(() => true)')
    page.wait_for_timeout(350)
    for _ in range(2):
        page.evaluate(STEP, 0.5)
    shoot = page.context.new_cdp_session(page)
    return page, lambda quality=93: base64.b64decode(shoot.send('Page.captureScreenshot', {'format': 'jpeg', 'quality': quality, 'optimizeForSpeed': True})['data'])


def sheet(stills, across, wide, name):
    high, strip = wide * HIGH // WIDE, 28
    whole = Image.new('RGB', (across * (wide + 8) - 8, -(-len(stills) // across) * (high + strip)), '#202020')
    draw = ImageDraw.Draw(whole)
    font = ImageFont.truetype('/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf', 19)
    for n, (at, still) in enumerate(stills):
        x, y = n % across * (wide + 8), n // across * (high + strip)
        whole.paste(Image.open(still).convert('RGB').resize((wide, high), Image.LANCZOS), (x, y))
        draw.text((x + 4, y + high + 1), f'{at:.1f} s', '#fff', font)
    whole.save(OUT / name, 'JPEG', quality=90)


def moved(page, now, to, pace):
    while now < to - 1e-4:
        began, step = time.monotonic(), to - now if pace['step'] > 0.12 else min(0.25, to - now)
        page.evaluate(STEP, step * 1000)
        pace['step'] = 0.5 * pace['step'] + 0.5 * (time.monotonic() - began)
        now += step
    return now


def stills(page, shoot, times, seconds, told):
    out, now, noticed, slow, pace, until, written, papers = [], 0, {}, [], {'step': 0.05}, time.monotonic() + 70, {}, []
    for at in times:
        if out and time.monotonic() > until:
            told.append(f'Only {len(out)} of {len(times)} pictures were ready in time')
            break
        now = moved(page, now, at, pace)
        file = OUT / f'still-{at:.2f}.jpg'
        file.write_bytes(shoot())
        out.append((at, file))
        for kind, what in page.evaluate(CHECK, 0.6):
            noticed.setdefault((kind, what), []).append(at)
        written.update(page.evaluate(taste.READ))
        with Image.open(file) as picture:
            papers.append(taste.background(picture))
            low, high = zip(*picture.convert('RGB').resize((64, 36)).getextrema())
            if max(b - a for a, b in zip(low, high)) < 14:
                noticed.setdefault(('empty', 'the picture is empty'), []).append(at)
        began = time.monotonic()
        page.evaluate(STEP, 1)
        stepped = time.monotonic() - began
        shoot()
        now += 0.001
        slow.append((time.monotonic() - began, at, stepped))
    told.extend(taste.complaints(list(written.items())))
    if sum(map(bool, papers)) * 2 > len(papers):
        told.extend(papers[-1] or next(filter(None, papers)))
    many = {}
    for (kind, what), at in sorted(noticed.items(), key=lambda one: ('empty', 'over', 'cut', 'small').index(one[0][0])):
        many[kind] = many.get(kind, 0) + 1
        if many[kind] <= 3:
            told.append(f'At {", ".join(f"{one:.1f}" for one in at[:3])} s {what}')
    usual, (worst, when, _) = sum(one[0] for one in slow) / len(slow), max(slow)
    parts = PARTS if sum(one[2] for one in slow) > 0.4 * sum(one[0] for one in slow) else 1
    most = PATIENCE * 0.72 * (SPEEDUP if parts > 1 else 1) / seconds / 30
    if usual > most:
        told.insert(0, f'Too slow to film smoothly: a picture takes {usual * 1000:.0f} ms to draw, {worst * 1000:.0f} at {when:.1f} s, and for {seconds:.0f} seconds it has to be under {most * 1000:.0f}. {LIGHTER}')
    else:
        told.append(f'A picture takes {usual * 1000:.0f} ms to draw, {worst * 1000:.0f} at {when:.1f} s. Up to {most * 1000:.0f} is fine')
    return out, parts


def row(page, shoot, start, end, name, told):
    taken, pace, now, over, still = [], {'step': 0.05}, 0, {}, []
    for n in range(IN_A_ROW):
        at = start + (end - start) * n / (IN_A_ROW - 1)
        now = moved(page, now, at, pace)
        file = OUT / f'row-{name}-{n}.jpg'
        file.write_bytes(shoot())
        taken.append((at, file))
        for kind, what in page.evaluate(CHECK, 0.2):
            if kind == 'over':
                over.setdefault(what, at)
        with Image.open(file) as picture:
            seen = np.asarray(picture.convert('L').resize((480, 270)), float)
        if n and np.abs(seen - before).max() < 5:
            still.append((taken[-2][0], at))
        before = seen
    told.extend(f'At {at:.1f} s {what}' for what, at in list(over.items())[:3])
    if len(still) > 1 and sum(b - a for a, b in still) >= 0.5:
        told.append(f'Nothing at all moves between {still[0][0]:.1f} and {still[-1][1]:.1f} s')
    sheet(taken, 4, 480, f'look-row-{name}.jpg')


def waited(path, until):
    while not path.exists():
        time.sleep(0.03)
        if time.time() > until:
            raise SystemExit('late')


def part(playwright, job, serve, number, bpm, start, end, whole, until):
    sized(job)
    browser = playwright.chromium.launch(args=ARGUMENTS)
    page, shoot = opened(browser, pathlib.Path('/tmp/film.html').read_text(), bpm, whole, serve, [], f'.film-{number}.html')
    page.evaluate(STEP, start * 1000)
    shoot()
    (OUT / f'ready-{number}').touch()
    waited(OUT / 'go', until)
    began = time.monotonic()
    for _ in range(4):
        page.evaluate(STEP, 1)
        shoot()
    (OUT / f'pace-{number}.new').write_text(str((time.monotonic() - began) / 4))
    (OUT / f'pace-{number}.new').rename(OUT / f'pace-{number}')
    waited(OUT / 'rate', until)
    rate = int((OUT / 'rate').read_text())
    frames = round((end - start) * rate)
    with open(OUT / f'part-{number}.mjpeg', 'wb') as reel:
        for at in range(frames + 1):
            picture = shoot(95)
            if at in {0, frames}:
                (OUT / f'edge-{number}-{"first" if at == 0 else "next"}.jpg').write_bytes(picture)
            if at < frames:
                reel.write(picture)
                page.evaluate(STEP, 1000 / rate)
            if time.time() > until:
                raise SystemExit('late')
    browser.close()


def filmed(seconds, bpm, track, count, told):
    marks, until = [round(seconds * n / count) for n in range(count)] + [seconds], time.time() + PATIENCE
    workers = [subprocess.Popen(['python3', str(DESK / 'browse.py'), *map(str, (n, bpm, marks[n], marks[n + 1], seconds, until))], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True) for n in range(count)]
    def all_have(name):
        while all(worker.poll() is None for worker in workers):
            if all((OUT / f'{name}-{n}').exists() for n in range(count)):
                return True
            time.sleep(0.03)
    paces = [OUT / f'pace-{n}' for n in range(count)]
    if all_have('ready'):
        (OUT / 'go').touch()
    if all_have('pace'):
        needs = max(float(path.read_text()) * (marks[n + 1] - marks[n]) for n, path in enumerate(paces)) * 1.12
        left = until - time.time() - 8 - seconds * 1.1
        rate = next((rate for rate in RATES if needs * rate < min(left, 50 if rate == 60 or rate == 30 and HIGH > WIDE else left)), RATES[-1])
        (OUT / 'rate.new').write_text(str(rate))
        (OUT / 'rate.new').rename(OUT / 'rate')
        if rate < 30:
            told.append(f'It draws so slowly that it has only {rate} pictures a second and stutters. {LIGHTER}')
    said = [worker.communicate()[1] for worker in workers]
    if any(worker.returncode for worker in workers):
        raise SystemExit(TOO_SLOW if any(line.strip().endswith('late') for line in said) else 'The filming broke: ' + next(line for line, worker in zip(said, workers) if worker.returncode)[-600:])
    for n in range(1, count):
        with Image.open(OUT / f'edge-{n - 1}-next.jpg') as before, Image.open(OUT / f'edge-{n}-first.jpg') as after:
            away = np.abs(np.asarray(before.convert('L').resize((160, 90)), float) - np.asarray(after.convert('L').resize((160, 90)), float))
        if away.mean() > 2.5 or np.percentile(away, 99.5) > 60:
            told.append(f'The film jumps at {marks[n]:.1f} s: something there grows from frame to frame, instead of depending only on the time')
    film, most = OUT / 'card-1.mp4', int(BYTES * 7.6 / seconds) - 165_000
    sound = ['-i', str(track), '-c:a', 'aac', '-b:a', '160k'] if track else []
    command = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'mjpeg', '-framerate', str(rate), '-i', '-', *sound, '-t', f'{seconds:.3f}', '-c:v', 'libx264', '-preset', 'faster', '-tune', 'animation', '-crf', '17', '-maxrate', str(most), '-bufsize', str(most // 2), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(film)]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for n in range(count):
            with open(OUT / f'part-{n}.mjpeg', 'rb') as reel:
                shutil.copyfileobj(reel, encoder.stdin, 2 ** 20)
        encoder.stdin.close()
    if encoder.returncode:
        raise SystemExit('The film could not be put together')
    return film, rate


def make(playwright, job, serve, told):
    sized(job)
    text = page_of(job)
    seconds = float(job.get('seconds') or 0)
    if not 1 <= seconds <= LONGEST:
        raise SystemExit(f'seconds has to be between 1 and {LONGEST}')
    mood = job.get('music') or ''
    own = WORK / pathlib.Path(mood).name if '.' in mood else None
    if own and not own.is_file():
        told.append(f'There is no {own.name}, so the music is missing. Make it with run_code first')
        own = None
    if mood and '.' not in mood and mood not in tune.MOODS:
        raise SystemExit(f'There is no music called {mood}, only {", ".join(tune.MOODS)}. Every mood has its own beat, so choose it before you time anything')
    bpm = tune.MOODS.get(mood, {'bpm': 100})['bpm']
    wanted = [[min(seconds - 0.02, float(n)) for n in re.findall(r'\d+(?:\.\d+)?', str(at))] for at in job.get('look') or []]
    asked, rows = sorted({at[0] for at in wanted if len(at) == 1})[:MOST_LOOKS], sorted(at[:2] for at in wanted if len(at) > 1 and at[0] < at[1])[:2]
    times = asked or [at for start, end in rows for at in (start, end)] or [0, *(seconds * (n + 0.5) / 11 for n in range(10)), seconds - 0.05]
    browser = playwright.chromium.launch(args=ARGUMENTS)
    began = time.monotonic()
    page, shoot = opened(browser, text, bpm, seconds, serve, told)
    ready = time.monotonic() - began
    taken, count = stills(page, shoot, times, seconds, told)
    if ready > 12:
        told.insert(0, f'It takes {ready:.0f} s until the page is ready, and four of it are loaded for filming. Prepare less at the start')
    cues = [one for one in page.evaluate('window.__film?.cues ?? []') if isinstance(one.get('at'), (int, float))]
    unknown = sorted({one['name'] for one in cues} - set(tune.CUES) - tune.SILENT)
    if unknown:
        told.append(f'There is no sound called {", ".join(unknown)}, only {", ".join([*tune.CUES, *tune.SILENT])}')
        cues = [one for one in cues if one['name'] not in unknown]
    told.extend(tune.score(seconds, mood, cues))
    short = [(one, 0.7 + 0.3 * len(one['text'].split())) for one in page.evaluate('window.__film?.texts ?? []')]
    short = [f'“{one["text"][:40]}” for {max(0, one["to"] - one["from"]):.1f} s and needs {need:.1f}' for one, need in short if one['to'] - one['from'] < need - 0.1]
    if short:
        told.append('Too short to read: ' + ', '.join(short[:5]))
    page.close()
    for n, (start, end) in enumerate(rows):
        page, shoot = opened(browser, text, bpm, seconds, serve, [])
        row(page, shoot, start, end, n, told)
        page.close()
    browser.close()
    if asked or rows:
        if not asked:
            taken = []
        for n in range(0, len(taken), 4):
            sheet(taken[n:n + 4], min(2, len(taken)), 780 if len(taken) > 1 else 1_400, f'look-{n // 4}.jpg')
        (OUT / 'draft').touch()
        return
    broken = [line for line in told if line.startswith('Error')]
    if broken:
        raise SystemExit('\n'.join(broken[:4]))
    sheet(taken, 4, 480, 'look-0.jpg')
    track = None
    if job.get('voice') or mood in tune.MOODS or own or any(one['name'] not in tune.SILENT for one in cues):
        track = OUT / 'track.wav'
        tune.compose(seconds, mood, cues, track, own, voice=np.load(job['voice']) if job.get('voice') else None, front=mood == 'song.mp3')
    film, rate = filmed(seconds, bpm, track, count, told)
    still = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(film), '-vf', 'fps=15,scale=640:-2,freezedetect=n=0.0004:d=0.6', '-an', '-f', 'null', '-'], capture_output=True, text=True).stderr
    starts, ends = re.findall(r'freeze_start: ([\d.]+)', still), re.findall(r'freeze_end: ([\d.]+)', still)
    frozen = [(float(start), float(ends[n]) if n < len(ends) else seconds) for n, start in enumerate(starts)]
    frozen = [(start, end) for start, end in frozen if end < seconds - 0.2 or end - start > 2]
    if frozen:
        told.append('Nothing at all moves ' + ', '.join(f'from {start:.1f} to {end:.1f} s' for start, end in frozen[:6]))
    told.append(f'{seconds:.1f} s, {rate} frames a second{"" if rate == 60 else ", because drawing is too slow for 60"}{", with sound" if track else ", without sound"}')
