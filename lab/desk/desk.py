import base64
import json
import os
import pathlib
import re
import shutil
import signal
import subprocess
import sys

DESK = pathlib.Path(__file__).parent
HOME = {'HOME': '/root', 'LANG': 'C.UTF-8', 'PYTHONDONTWRITEBYTECODE': '1', 'PYTHONUNBUFFERED': '1', 'MPLCONFIGDIR': '/desk/matplotlib', 'TYPST_PACKAGE_CACHE_PATH': '/desk/packages', 'PLAYWRIGHT_BROWSERS_PATH': '/desk/browser'}
os.environ.update(HOME)
WORK = pathlib.Path('/work')
OUT = pathlib.Path('/tmp/out')
OWN = {pathlib.Path('/tmp', name) for name in ('code.py', 'said', 'job.json', 'look.png')}
SCRAPS = {'partial_movie_files', 'Tex', 'texts', '__pycache__'}
PICTURES = {'.png', '.jpg', '.jpeg', '.gif', '.webp'}
VIDEOS = {'.mp4', '.webm'}
ALLOWED = PICTURES | {'.mp4', '.webm', '.mp3', '.wav', '.ogg', '.pdf', '.svg', '.csv', '.txt', '.md', '.json', '.html', '.py', '.tex', '.typ', '.lean', '.pgn'}
MOST_FILES = 8
MOST_NAMED = 12
MOST_CARDS = 8
MOST_PICTURE = 2_500_000
MOST_BYTES = 8_000_000
MOST_LOOKS = 2
TALL = 1.08
CARD, CUT, EDGE = 960, 24, 36
SAID_FIRST, SAID_LAST = 2_500, 6_000
MOST_HEARD = 4_000_000
MOMENTS = 9
PATIENCE = {'python': 90, 'typst': 20, 'latex': 40, 'html': 100, 'film': 278}
PACKAGES = {folder.name: next(folder.iterdir()).name for folder in pathlib.Path(os.environ['TYPST_PACKAGE_CACHE_PATH'], 'preview').iterdir()}


class Wrong(Exception):
    pass


def run(command, patience, where=WORK, stdin=None):
    with open('/tmp/said', 'w+b') as said:
        process = subprocess.Popen(command, cwd=where, stdin=subprocess.PIPE if stdin else subprocess.DEVNULL, stdout=said, stderr=subprocess.STDOUT, start_new_session=True)
        try:
            process.communicate(stdin, patience)
            code = process.returncode
        except subprocess.TimeoutExpired:
            code = None
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        process.wait()
        said.seek(max(0, said.seek(0, 2) - MOST_HEARD))
        text = '\n'.join(line.rstrip('\r').rsplit('\r', 1)[-1] for line in said.read().decode(errors='replace').split('\n'))
    left_out = len(text) - SAID_FIRST - SAID_LAST
    return code, text if left_out <= 0 else f'{text[:SAID_FIRST]}\n({left_out} characters left out here)\n{text[-SAID_LAST:]}'


def seen():
    places = [WORK, *(place for place in map(pathlib.Path, ['/tmp', '/mnt/data', '/home', '/root']) if place.exists())]
    return {path: path.stat().st_mtime_ns for place in places for path in place.rglob('*') if path.is_file() and not any(part.startswith('.') or part in SCRAPS for part in path.parts) and path not in OWN and OUT not in path.parents}


def smaller(path):
    from PIL import Image
    small = pathlib.Path('/tmp', path.stem + '.jpg')
    with Image.open(path) as picture:
        picture.thumbnail((1800, 1800))
        picture.convert('RGB').save(small, quality=85)
    return small


def plain(name):
    return re.sub(r'[^A-Za-z0-9._-]+', '-', name)[-60:]


def packed(path):
    if path.suffix.lower() == '.svg':
        drawn = pathlib.Path('/tmp', path.stem + '.png')
        code, said = run(['rsvg-convert', '--width', '1200', '--keep-aspect-ratio', '--output', str(drawn), str(path)], 15)
        if code:
            raise Wrong(f'{path.name} is no good SVG: {said[:300]}')
        path = drawn
    if path.stat().st_size > MOST_PICTURE and path.suffix.lower() in {'.png', '.jpg', '.jpeg', '.webp'}:
        path = smaller(path)
    if path.stat().st_size > MOST_BYTES:
        raise Wrong(f'{path.name} is too big to send, {MOST_BYTES // 1_000_000} MB is the most')
    return {'name': plain(path.name), 'body': base64.b64encode(path.read_bytes()).decode()}


def moments(video):
    sheet = pathlib.Path('/tmp', f'{video.stem}.moments.png')
    lasts = float(run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(video)], 10)[1])
    code, said = run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(video), '-vf', f'fps={MOMENTS / lasts:.5f},scale=480:-2,tile=3x3:padding=6', '-frames:v', '1', str(sheet)], 30)
    if code:
        raise Wrong(said)
    return sheet


def looks(paths):
    from PIL import Image
    seen_so = []
    for path in [path for path in paths if path.suffix.lower() in PICTURES | VIDEOS][:MOST_LOOKS]:
        is_video = path.suffix.lower() in VIDEOS
        try:
            still = moments(path) if is_video else path
        except (Wrong, ValueError, ZeroDivisionError):
            continue
        with Image.open(still) as picture:
            picture.seek(getattr(picture, 'n_frames', 1) // 2)
            whole = picture.convert('RGB')
            whole.thumbnail((1460, 1460) if is_video else (1000, 1000))
            whole.save('/tmp/look.png')
        if is_video:
            still.unlink()
        seen_so.append(base64.b64encode(pathlib.Path('/tmp/look.png').read_bytes()).decode())
    return seen_so


def views(paths):
    from PIL import Image
    out = []
    for path in paths:
        small = pathlib.Path('/tmp/look.png')
        with Image.open(path) as picture:
            whole = picture.convert('RGB')
            whole.thumbnail((1100, 1500))
            whole.save(small, 'JPEG', quality=88)
        out.append(base64.b64encode(small.read_bytes()).decode())
    return out


def whole_page(cards):
    from PIL import Image
    pictures = [Image.open(card).convert('RGB') for card in cards]
    columns = 1 if len(pictures) < 3 else 2
    each = -(-len(pictures) // columns)
    parts = [pictures[at:at + each] for at in range(0, len(pictures), each)]
    wide = max(picture.width for picture in pictures)
    sheet = Image.new('RGB', (columns * wide + 40 * (columns - 1), max(sum(picture.height for picture in part) for part in parts)), '#d0d0d0')
    for column, part in enumerate(parts):
        top = 0
        for picture in part:
            sheet.paste(picture, (column * (wide + 40), top))
            top += picture.height
    sheet.thumbnail((1700, 1700))
    sheet.save('/tmp/look.png', 'JPEG', quality=86)
    return base64.b64encode(pathlib.Path('/tmp/look.png').read_bytes()).decode()


def looked_at(source, visible):
    import taste
    from PIL import Image
    if not visible or not re.search(r'manim|PIL|cairo|cv2', source):
        return []
    told = taste.complaints(taste.written_in(source))
    path = pathlib.Path('/tmp/corner.png')
    if visible[0].suffix.lower() in VIDEOS:
        run(['ffmpeg', '-y', '-loglevel', 'error', '-sseof', '-1', '-i', str(visible[0]), '-frames:v', '1', str(path)], 20)
    elif visible[0].suffix.lower() in PICTURES:
        path = visible[0]
    if path.exists():
        with Image.open(path) as picture:
            told += taste.background(picture)
    return told


def python(job):
    before = seen()
    pathlib.Path('/tmp/code.py').write_text(job['text'])
    code, said = run([sys.executable, str(DESK / 'run.py')], PATIENCE['python'])
    if code is None:
        said += f'\nStopped after {PATIENCE["python"]} seconds.'
    now = seen()
    new = sorted((path for path, at in now.items() if before.get(path) != at and path.suffix.lower() in ALLOWED and path.stat().st_size), key=lambda path: path.stat().st_mtime_ns)
    chosen, wanted = new, job.get('show')
    if wanted is not None:
        by_name = {path.name: path for path in sorted(now, key=now.get)}
        wanted = list(dict.fromkeys(pathlib.Path(name).name for name in wanted))
        chosen = [by_name[name] for name in wanted if name in by_name]
        missing = [name for name in wanted if name not in by_name]
        if missing:
            said += f'\nThere is no {" and no ".join(missing)}, so nothing of that name is attached.'
        rest = [path.name for path in new if path not in chosen]
        if rest:
            said += f'\nSaved, but only you can see it: {", ".join(rest[-MOST_NAMED:])}'
    files, kept = [], []
    for path in chosen:
        if len(files) == MOST_FILES:
            said += f'\nOnly the first {MOST_FILES} files are kept.'
            break
        try:
            files.append(packed(path))
            kept.append(path)
        except Wrong as wrong:
            said += f'\n{wrong}'
    for path in new:
        if WORK not in path.parents:
            shutil.copy(path, WORK / path.name)
    visible = [path for path in [*kept, *(path for path in reversed(new) if path not in kept)] if path.suffix.lower() != '.svg']
    said += ''.join(f'\n{one}' for one in looked_at(job['text'], visible))
    if any(path.suffix.lower() in VIDEOS for path in visible[:MOST_LOOKS]):
        said += f'\nOf a video you see {MOMENTS} moments, from left to right and down.'
    return {'failed': code != 0, 'said': said.strip(), 'files': files, 'looks': looks(visible)}


def prose(text):
    text = re.sub(r'^\*\*([^*\n]+?):?\*\*:?[ \t]*$', r'### \1', text, flags=re.M)
    return re.sub(r'(?<!\$)\$[^$\n]+\$(?!\$)', lambda found: found[0].replace('\\dfrac', '\\frac').replace('\\displaystyle', ''), text)


def divided(source):
    whole = re.compile(r'/\s*((?:arc)?(?:sin|cos|tan|cot|sec|csc)h?|ln|log|exp)((?:\^\w+)?)\s+([A-Za-z]+(?:_(?:\w+|\([^()]*\)))?)')
    return re.sub(r'(?<!\\)\$[^$]+\$', lambda found: whole.sub(r'/ (\1\2 \3)', found[0]), source)


def quoted_formulas(source):
    return re.sub(r'\b(mitex|mi|mimath)\("((?:[^"\\]|\\.)*)"', lambda found: f'{found[1]}(`{found[2].replace(chr(92) * 2, chr(92))}`', source)


def without_page(source):
    at = source.find('#set page(')
    if at < 0:
        return source
    depth, end = 0, at + len('#set page')
    for end in range(end, len(source)):
        depth += {'(': 1, ')': -1}.get(source[end], 0)
        if not depth:
            break
    return source if 'auto' in source[at:end] else source[:at] + source[end + 1:]


def formulas(text):
    text = re.sub(r'\\\[(.+?)\\\]', r'$$\1$$', text, flags=re.S)
    text = re.sub(r'\\\((.+?)\\\)', r'$\1$', text, flags=re.S)
    parts = re.split(r'(```.*?```|\$\$.*?\$\$)', text, flags=re.S)
    bare = re.compile(r'\\begin\{(equation|align|alignat|gather|multline|eqnarray)(\*?)\}.*?\\end\{\1\2\}', re.S)
    parts[::2] = [prose(bare.sub(lambda found: f'\n$$\n{found[0]}\n$$\n', part)) for part in parts[::2]]
    return ''.join(parts)


def typst(source, out, *more):
    main = WORK / '.page.typ'
    main.write_text(source)
    code, said = run(['typst', 'compile', '--root', str(WORK), *more, str(main), str(out)], PATIENCE['typst'])
    main.unlink()
    if code is None:
        raise Wrong('It took too long')
    if code:
        offset = (DESK / 'page.typ').read_text().count('\n')
        told = re.sub(r'\.page\.typ:(\d+)', lambda at: f'line {max(1, int(at[1]) - offset)}', said)
        raise Wrong('\n'.join(line for line in told.splitlines() if 'warning' not in line)[:2_500])


def trimmed(path, paper=None):
    from PIL import Image, ImageChops
    with Image.open(path) as whole:
        whole = whole.convert('RGB')
        empty = Image.new('RGB', whole.size, paper or whole.getpixel((0, 0)))
        box = ImageChops.difference(whole, empty).getbbox()
        if not box:
            path.unlink()
            return
        edge = 42
        if paper:
            whole = whole.crop((0, 0, whole.width, min(whole.height, box[3] + edge)))
        else:
            whole = whole.crop((max(0, box[0] - edge), max(0, box[1] - edge), min(whole.width, box[2] + edge), min(whole.height, box[3] + edge)))
        whole.save(path, optimize=True)


def without_border(path):
    from PIL import Image, ImageChops
    with Image.open(path) as picture:
        if picture.mode not in {'RGB', 'RGBA'}:
            return
        whole = Image.new('RGB', picture.size, 'white')
        whole.paste(picture, mask=picture.getchannel('A') if picture.mode == 'RGBA' else None)
    box = ImageChops.difference(whole, Image.new('RGB', whole.size, 'white')).point(lambda dot: 255 if dot > 8 else 0).getbbox()
    if box and (box[2] - box[0]) * (box[3] - box[1]) < 0.96 * whole.width * whole.height:
        whole.crop((max(0, box[0] - 12), max(0, box[1] - 12), min(whole.width, box[2] + 12), min(whole.height, box[3] + 12))).save(path)


def divided_up(folder):
    import numpy as np
    from PIL import Image
    sheets = sorted(folder.glob('card*.png'))
    if not sheets:
        return
    whole = Image.open(sheets[0]).convert('RGB')
    dots = np.array(whole).astype(int)
    marks = (dots[:, :, 0] > 200) & (dots[:, :, 1] < 90) & (dots[:, :, 2] > 200)
    marks[:, 60:] = False
    heads = np.flatnonzero(marks.any(axis=1))
    dots[marks] = 255
    whole = Image.fromarray(dots.astype('uint8'))
    blank = (dots.min(axis=2) > 246).all(axis=1)
    edges = np.flatnonzero(np.diff(np.concatenate([[0], blank.astype(int), [0]])))
    gaps = [(int(a), int(b)) for a, b in zip(edges[::2], edges[1::2])]
    first, last = gaps[0][1] if gaps and gaps[0][0] == 0 else 0, gaps[-1][0] if gaps and gaps[-1][1] == len(blank) else len(blank)
    inner = [(a, b) for a, b in gaps if a > first and b < last and b - a >= CUT]
    spots = [first, *((a + b) // 2 for a, b in inner), last]
    after_head = {n + 1 for n, (a, b) in enumerate(inner) if any(top <= a and a - top < 75 for top in heads)}
    best = {0: (0, 0)}
    for end in range(1, len(spots)):
        ways = []
        for start in range(end):
            high = spots[end] - spots[start]
            if start not in best or high > CARD and end - start > 1:
                continue
            cost = best[start][0] + 1 + ((CARD - high) / CARD) ** 2 * 2 + (6 if end in after_head and end < len(spots) - 1 else 0) + (3 if high < CARD / 4 else 0)
            ways.append((cost, start))
        if ways:
            best[end] = min(ways)
    cuts, at = [], len(spots) - 1
    while at:
        cuts.append((spots[best[at][1]], spots[at]))
        at = best[at][1]
    for sheet in sheets:
        sheet.unlink()
    for n, (top, low) in enumerate(cuts[::-1][:MOST_CARDS], 1):
        part = whole.crop((0, top, whole.width, low))
        rows = np.flatnonzero((np.array(part).min(axis=2) <= 246).any(axis=1))
        framed = Image.new('RGB', (whole.width, int(rows[-1] - rows[0]) + 1 + 2 * EDGE), 'white')
        framed.paste(part.crop((0, int(rows[0]), whole.width, int(rows[-1]) + 1)), (0, EDGE))
        framed.save(folder / f'card-{n}.png', optimize=True)


def latex(source):
    if '\\documentclass' not in source:
        source = '\\documentclass[11pt]{article}\n\\usepackage[margin=22mm]{geometry}\n\\usepackage{amsmath,amssymb,amsthm,mathtools,siunitx,tikz,pgfplots,booktabs,graphicx}\n\\pgfplotsset{compat=newest}\n\\pagestyle{empty}\n\\begin{document}\n' + source + '\n\\end{document}\n'
    (OUT / 'page.tex').write_text(source)
    command = ['pdflatex' if not re.search(r'fontspec|unicode-math|luacode', source) else 'lualatex', '-interaction=nonstopmode', '-halt-on-error', '-no-shell-escape', '-output-directory', str(OUT), str(OUT / 'page.tex')]
    for again in range(2 if re.search(r'\\(ref|eqref|cite|tableofcontents)|remember picture', source) else 1):
        code, said = run(command, PATIENCE['latex'])
        if code is None:
            raise Wrong('It took too long')
        if code:
            log = (OUT / 'page.log').read_text(errors='replace') if (OUT / 'page.log').exists() else said
            at = re.search(r'^!', log, re.M)
            raise Wrong(log[at.start() if at else -1_500:][:1_500])
    run(['pdftoppm', '-png', '-r', '180', '-l', str(MOST_CARDS), str(OUT / 'page.pdf'), str(OUT / 'card')], 20)
    for card in OUT.glob('card*.png'):
        trimmed(card)


def html(job):
    pathlib.Path('/tmp/job.json').write_text(json.dumps(job))
    code, said = run([sys.executable, str(DESK / 'browse.py')], PATIENCE['html'])
    card = next(OUT.glob('card-1.*'), None)
    if code is None or not card:
        raise Wrong('It took too long' if code is None else said[-1_500:])
    if card.suffix == '.png':
        from PIL import Image
        with Image.open(card) as picture:
            wide, high = picture.size
        if high > wide * TALL:
            raise Wrong(f'It came out {800} wide and {800 * high // wide} high, and the chat shrinks something so tall until nobody can read it. Make it 800 x 500, or 800 x 800 at most. Text and formulas to read belong on a markdown page')
    look = OUT / 'look.png'
    return {'failed': False, 'said': '\n'.join(json.loads(said.strip().splitlines()[-1])), 'cards': [packed(card)], 'files': [], 'pages': 1, 'used': named(job['text']), 'looks': looks([look if look.exists() else card])}


def film(job):
    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir()
    pathlib.Path('/tmp/job.json').write_text(json.dumps(job))
    code, said = run([sys.executable, str(DESK / 'browse.py')], PATIENCE['film'])
    card, told = next(OUT.glob('card-1.*'), None), said.strip().splitlines()
    if code is None or code or not (card or (OUT / 'draft').exists()):
        raise Wrong('It took too long: fewer seconds, or something lighter to draw' if code is None else '\n'.join(told)[-2_500:])
    return {'failed': False, 'said': '\n'.join(json.loads(told[-1])), 'cards': [packed(card)] if card else [], 'files': [], 'pages': 0, 'source': pathlib.Path('/tmp/film.html').read_text(), 'used': named(pathlib.Path('/tmp/film.html').read_text()), 'looks': [base64.b64encode(path.read_bytes()).decode() for path in sorted(OUT.glob('look-*.jpg'))]}


def brainrot(job):
    import numpy as np
    import voice
    kind, language = (job.get('voice') or 'robot').lower(), (job.get('language') or 'english').lower()
    if kind not in voice.VOICES or language not in voice.LANGUAGES:
        raise Wrong(f'voice is {", ".join(voice.VOICES)}; language is {", ".join(voice.LANGUAGES)}')
    picture = re.compile('[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF][\uFE0F\u200D\U0001F000-\U0001FAFF\u2600-\u27BF]*')
    title, lines, emoji = picture.sub('', job.get('title') or '').strip(), [], {}
    for line in [title, *re.split(r'\n+|(?<=[.!?])\s+', job['text'])]:
        found, plain_line = picture.search(line), re.sub(r'\s+', ' ', picture.sub(' ', line)).strip()
        if re.search(r'\w', plain_line):
            if found:
                emoji[len(lines)] = found[0]
            lines.append(plain_line)
        elif found and lines:
            emoji.setdefault(len(lines) - 1, found[0])
    if sum(len(line.split()) for line in lines) > 140:
        raise Wrong('140 words are the most, title included. Tell it shorter')
    if job.get('voices') and not job.get('sound'):
        return {'failed': False, 'said': '', 'needs': {'lines': [{'text': line, 'voice': 'guy'} for line in lines], 'song': '', 'language': language}}
    if job.get('sound'):
        parts, words, now = [], [], 0.0
        for number, (piece, timed) in enumerate(voice.cut_up(job['sound'])):
            words += [{**word, 'from': round(word['from'] + now, 3), 'to': round(word['to'] + now, 3), 'line': number} for word in timed]
            parts += [piece, np.zeros(4_000)]
            now += (len(piece) + 4_000) / 44_100
        sound = np.concatenate(parts)
    else:
        sound, words = voice.spoken(lines, kind, language)
    seconds = round(len(sound) / 44_100 + 1.9, 2)
    np.save('/tmp/voice.npy', sound)
    faces = [f'{person}.png' for person in job.get('people') or [] if (WORK / f'{person}.png').is_file()]
    story = {'words': words, 'seconds': seconds, 'title': title, 'name': job.get('name') or '', 'faces': faces, 'look': (job.get('style') or 'obby sky').split()[-1], 'seed': sum(map(ord, job['text'])) % 9973, 'emoji': emoji}
    page_text = f'<style>body{{background:#000}}canvas{{display:block}}</style><canvas width="720" height="1280"></canvas><script>window.__story = {json.dumps(story).replace("</", "<\\/")}</script><script>{(DESK / "obby.js").read_text()}</script>'
    made = film({'do': 'film', 'text': page_text, 'seconds': seconds, 'look': [], 'swap': [], 'music': job.get('music') or 'playful', 'shape': 'tall', 'voice': '/tmp/voice.npy', 'title': ''})
    broken = [line for line in made['said'].splitlines() if line.startswith('Error')]
    return {**made, 'said': '\n'.join(broken) or f'{seconds:.0f} seconds', 'looks': [], 'source': ''}


def skit(job):
    import numpy as np
    import skit as theatre
    import voice
    language = (job.get('language') or 'english').lower()
    if language not in voice.LANGUAGES:
        raise Wrong(f'language is {", ".join(voice.LANGUAGES)}')
    human, given, sings = job.get('voices') or (), job.get('sound'), (job.get('song') or '').strip()
    files, people = {path.name for path in WORK.iterdir()}, job.get('people') or []
    try:
        lines = theatre.script(job['text'], files, people, human)
        words = [voice.without_directions(theatre.spoken_in(beat['text'])) for beat, _ in lines]
        if human and not given:
            asked = [{'text': text, 'voice': ''} for text in words] if sings else [{'text': f'[{theatre.TONES[beat["mood"]]}] {theatre.spoken_in(beat["text"])}' if beat['mood'] in theatre.TONES else theatre.spoken_in(beat['text']), 'voice': one['human']} for beat, one in lines if one['human'] != 'robot']
            if sum(len(text.split()) for text in words) > 125:
                raise Wrong('125 words are the most. Cut it shorter')
            if asked:
                return {'failed': False, 'said': '', 'needs': {'lines': asked, 'song': sings, 'language': language}}
        song = voice.sung_lines(words, voice.without_intro(given)) if given and sings else None
        if given and sings and not song:
            raise Wrong('The singer did not follow the lines. Make them simpler and try once more')
        play, sound, cues = theatre.directing(job['text'], language, files, people, human if given else (), voice.cut_up(given) if given and not sings else None, song)
    except theatre.Wrong as wrong:
        raise Wrong(str(wrong))
    if not song:
        np.save('/tmp/voice.npy', sound)
    play['booms'] = [cue['at'] for cue in cues if cue['name'] in {'boom', 'hit'}]
    script = '\n'.join(f'cue({json.dumps(cue["name"])}, {cue["at"]}, {cue["volume"]})' for cue in cues)
    text = '<style>body{background:#000}canvas{display:block}</style><canvas width="720" height="1280"></canvas>' + f'<script>window.__ready = new Promise(done => {{ window.__go = done }}); window.__skit = {json.dumps(play).replace("</", "<\\/")}; {script}</script><script type="module">{(DESK / "skit.js").read_text()}</script>'
    made = film({'do': 'film', 'text': text, 'seconds': play['seconds'], 'look': job.get('look') or [], 'swap': [], 'music': 'song.mp3' if song else job.get('music') or 'playful', 'shape': 'tall', 'voice': '' if song else '/tmp/voice.npy', 'title': ''})
    broken = [line for line in made['said'].splitlines() if line.startswith('Error')]
    return {**made, 'said': '\n'.join(broken) or (made['said'] if job.get('look') else f'{play["seconds"]:.0f} seconds'), 'looks': made['looks'] if job.get('look') else [], 'source': ''}


def named(text):
    return [plain(pathlib.Path(found).with_suffix('.png').name if found.endswith('.svg') else pathlib.Path(found).name) for found in re.findall(r'[\w./-]+\.(?:png|jpe?g|gif|svg|webp)', text)]


def page(job):
    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir()
    if job.get('kind') == 'html':
        return html(job)
    text, kind, title = job['text'], job.get('kind') or 'markdown', job.get('title') or ''
    for name in named(text):
        if name.endswith('.png') and (WORK / name).is_file():
            without_border(WORK / name)
    head = (DESK / 'page.typ').read_text()
    if kind == 'latex':
        latex(text)
    else:
        if kind == 'typst':
            text = re.sub(r'@preview/([a-z0-9-]+):[\d.]+', lambda found: f'@preview/{found[1]}:{PACKAGES.get(found[1], "0.0.0")}', text)
            text, start = divided(quoted_formulas(text)), f'#show: sheet.with(title: {json.dumps(title, ensure_ascii=False)})\n'
            chat = without_page(text)
            own = '#set page' in chat
            source = f'{head}{"" if own else start}{chat}'
            paper = f'{head}{text}' if '#set page' in text else source
        else:
            (WORK / '.page.md').write_text(formulas(text))
            source = f'{head}#sheet(title: {json.dumps(title, ensure_ascii=False)}, markdown(read(".page.md")))\n'
            own, paper = False, source
        typst(source, OUT / 'card-{0p}.png', '--input', 'card=1', '--ppi', '216', '--pages', f'1-{MOST_CARDS}')
        typst(paper, OUT / 'page.pdf')
        for card in OUT.glob('card*.png'):
            trimmed(card, None if own else (255, 255, 255))
        if not own:
            divided_up(OUT)
    cards = sorted(OUT.glob('card*.png'))
    if not cards:
        raise Wrong('The page is empty')
    name = re.sub(r'[^a-z0-9]+', '-', title.lower()).strip('-')[:40] or 'page'
    (OUT / 'page.pdf').rename(OUT / f'{name}.pdf')
    pages = int(re.search(r'Pages:\s+(\d+)', run(['pdfinfo', str(OUT / f'{name}.pdf')], 10)[1])[1])
    used = named(job['text'])
    return {'failed': False, 'said': '', 'cards': [packed(card) for card in cards], 'files': [packed(OUT / f'{name}.pdf')], 'pages': pages, 'used': used, 'looks': [whole_page(cards)] if kind == 'markdown' else looks(cards), 'views': views(cards)}


def main():
    WORK.mkdir(exist_ok=True)
    job = json.load(sys.stdin)
    for file in job.pop('inputs', []):
        (WORK / plain(file['name'])).write_bytes(base64.b64decode(file['body']))
    try:
        answer = {'python': python, 'page': page, 'film': film, 'brainrot': brainrot, 'skit': skit}[job['do']](job)
    except Wrong as wrong:
        answer = {'failed': True, 'said': str(wrong)}
    json.dump(answer, sys.stdout)


main()
