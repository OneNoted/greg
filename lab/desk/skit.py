import re

import numpy as np

import voice as speech

RATE = 44_100
SETS = ('stage', 'office', 'street', 'bunker', 'garden', 'tavern', 'shop', 'classroom', 'bedroom', 'castle', 'space', 'void')
TIMES = ('day', 'sunset', 'night')
MOODS = ('neutral', 'happy', 'smug', 'angry', 'sad', 'shocked', 'scared', 'deadpan', 'laughing', 'suspicious', 'crying', 'evil')
ACTIONS = ('waves', 'jumps', 'points', 'nods', 'shakes', 'dances', 'falls', 'spins', 'panics', 'facepalms', 'shrugs', 'bows', 'sneaks', 'types', 'explodes')
SOUNDS = {'boom': 0, 'hit': 0, 'ding': 0, 'glitch': 0, 'pop': 0, 'whoosh': 0, 'shimmer': 0, 'tick': 0}
HAIR = ('short', 'long', 'curly', 'spiky', 'bun', 'bald', 'cap', 'beanie', 'crown', 'helmet', 'wizard', 'hood', 'ears', 'topper')
CAMERAS = ('wide', 'close', 'medium', 'two', 'over', 'low', 'top', 'behind')
COLOURS = {'red': '#c8372d', 'orange': '#e2682a', 'yellow': '#eeb62b', 'green': '#3f8f4f', 'teal': '#1f8a86', 'blue': '#2f62b5', 'navy': '#263a63', 'purple': '#7a4fc0', 'pink': '#e57aa8', 'white': '#ece9e2', 'grey': '#7d8087', 'gray': '#7d8087', 'black': '#2a2a30', 'brown': '#6b4429', 'blond': '#e3b85a', 'blonde': '#e3b85a', 'gold': '#d9a520', 'silver': '#c5cad2', 'lightblue': '#86c5e8', 'ginger': '#c2592a', 'cream': '#ead9b5'}
SKINS = {'light': '#f5b588', 'pale': '#fbd2b4', 'tan': '#d79b6c', 'brown': '#9b6440', 'dark': '#6a4129', 'yellow': '#f5cd30', 'green': '#74b35a', 'grey': '#9aa0a8', 'blue': '#6fa8dc'}
PEOPLE = ('guy', 'sassy', 'villain', 'british', 'kid', 'woman', 'deep', 'grandma', 'cartoon', 'chill')
TONES = {'happy': 'cheerful', 'smug': 'smug', 'angry': 'furious', 'sad': 'sad, quiet', 'shocked': 'in shock', 'scared': 'terrified, trembling', 'deadpan': 'deadpan', 'laughing': 'laughing', 'suspicious': 'suspicious, slow', 'crying': 'sobbing', 'evil': 'low, menacing'}
TURNS = [('robot', 0), ('deep', 0), ('squeaky', 0), ('british', 0), ('old', 0), ('robot', 22), ('deep', 14)]
LONGEST = 42
KINDS = ('guy', 'chill', 'deep', 'villain', 'warrior', 'british', 'aussie', 'sarcastic', 'grandpa', 'kid', 'cartoon', 'pirate', 'trailer', 'announcer', 'news', 'woman', 'sassy', 'heroine', 'valley', 'grandma')


class Wrong(Exception):
    pass


def colour(said, known=COLOURS):
    said = said.strip().lower().replace(' ', '')
    if re.fullmatch(r'#[0-9a-f]{6}', said):
        return said
    if said not in known:
        raise Wrong(f'There is no colour {said}. Take {", ".join(known)}, or #rrggbb')
    return known[said]


def cast_of(line, number, human=()):
    found = re.match(r'(?i)cast\s+([\w.-]+)\s*:?\s*(.*)', line)
    name, (kind, height) = found[1], TURNS[number % len(TURNS)]
    one = {'name': name, 'shirt': ['#e2682a', '#2f62b5', '#3f8f4f', '#7a4fc0', '#eeb62b', '#c8372d', '#1f8a86'][number % 7], 'trousers': '#2b3a5c', 'skin': SKINS['light'], 'hair': ['short', 'curly', 'spiky', 'long', 'beanie', 'bun', 'cap'][number % 7], 'hairColour': ['#3b2519', '#6b4429', '#c2592a', '#2a2a30', '#c8372d', '#e3b85a', '#263a63'][number % 7], 'label': '', 'face': '', 'robot': False, 'size': 1.0, 'voice': kind, 'height': height, 'human': PEOPLE[number % len(PEOPLE)]}
    for part in filter(None, (piece.strip() for piece in found[2].split(','))):
        key, _, value = part.partition(' ')
        key, value = key.lower(), value.strip()
        if key == 'avatar':
            one['face'] = f'{re.sub(r"[^0-9]", "", value)}.png'
        elif key == 'robot':
            one['robot'], one['human'] = True, 'robot'
        elif key in {'shirt', 'trousers'}:
            one[key] = colour(value)
        elif key == 'skin':
            one['skin'] = colour(value, {**COLOURS, **SKINS})
        elif key == 'hair':
            words = value.lower().split()
            one['hair'] = next((word for word in words if word in HAIR), one['hair'])
            shade = next((word for word in words if word in COLOURS or word.startswith('#')), None)
            one['hairColour'] = colour(shade) if shade else one['hairColour']
            wrong = [word for word in words if word not in HAIR and word not in COLOURS and not word.startswith('#')]
            if wrong:
                raise Wrong(f'hair {wrong[0]}: take one of {", ".join(HAIR)}, with a colour')
        elif key == 'voice':
            kind = value.lower().split()[-1] if value else ''
            if kind in human:
                one['human'] = kind
            elif kind in speech.VOICES or kind in KINDS:
                one['voice'], one['height'], one['human'] = speech.STAND_IN.get(kind, kind if kind in speech.VOICES else one['voice']), 0, 'robot'
            else:
                raise Wrong(f'There is no voice {value}. Take {", ".join(sorted({*(human or KINDS), "robot"}))}')
        elif key == 'label':
            one['label'] = value.strip('"')[:12]
        elif key in {'small', 'big'}:
            one['size'] = 0.72 if key == 'small' else 1.25
        else:
            raise Wrong(f'cast {name}: I don\'t know “{part}”. There are avatar ID, robot, shirt, trousers, skin, hair, label, voice, small, big')
    return one


def written(text, human=()):
    cast, scenes = {}, []
    for number, raw in enumerate(text.replace('\r', '').split('\n'), 1):
        line = raw.strip()
        if not line or line.startswith('//'):
            continue
        try:
            if re.match(r'(?i)cast\s', line):
                one = cast_of(line, len(cast), human)
                cast[one['name'].lower()] = one
                continue
            if re.match(r'(?i)scene\s', line):
                parts = [part.strip() for part in line[6:].split(',')]
                place = next((part.lower() for part in parts if part.lower() in SETS), None)
                if not place:
                    raise Wrong(f'the set has to be one of {", ".join(SETS)}')
                sign = next((re.sub(r'(?i)^sign\s+', '', part).strip('"') for part in parts if part.lower().startswith('sign ')), '')
                scenes.append({'set': place, 'time': next((part.lower() for part in parts if part.lower() in TIMES), 'day'), 'sign': sign[:22], 'who': [name.lower() for part in parts if part.lower().startswith('with ') for name in re.split(r'\s+and\s+|\s+', part[5:]) if name.lower() != 'and'], 'beats': []})
                for name in scenes[-1]['who']:
                    cast.setdefault(name, cast_of(f'cast {name}', len(cast)))
                continue
            if not scenes:
                scenes.append({'set': 'void', 'time': 'day', 'sign': '', 'who': [], 'beats': []})
            beats = scenes[-1]['beats']
            if line.startswith('[') and line.endswith(']'):
                beats += [directed(part.strip(), cast) for part in line.strip('[]').split(';') if part.strip()]
                continue
            found = re.match(r'([\w.-]+)\s*(?:\(([^)]*)\))?\s*:\s*(.+)', line)
            if not found:
                raise Wrong(f'“{line[:50]}” is neither SCENE, CAST, [direction] nor NAME (mood): words. A name is one word')
            if found[1].lower() not in cast and found[1].lower() != 'narrator':
                cast[found[1].lower()] = cast_of(f'cast {found[1]}: {"robot" if found[1].lower() in {"greg", "bot", "robot", "clanker"} else ""}', len(cast))
            hints = [hint.strip().lower() for hint in (found[2] or '').split(',') if hint.strip()]
            for hint in hints:
                if hint not in MOODS and hint not in ACTIONS and hint.split()[0] not in CAMERAS:
                    raise Wrong(f'({hint}): moods are {", ".join(MOODS)}; actions are {", ".join(ACTIONS)}; cameras are {", ".join(CAMERAS)}')
            beats.append({'do': 'say', 'who': found[1].lower(), 'text': found[3].strip(), 'mood': next((hint for hint in hints if hint in MOODS), ''), 'action': next((hint for hint in hints if hint in ACTIONS), ''), 'camera': next((hint for hint in hints if hint.split()[0] in CAMERAS), '')})
        except Wrong as wrong:
            raise Wrong(f'Line {number}: {wrong}')
    if not any(beat['do'] == 'say' for scene in scenes for beat in scene['beats']):
        raise Wrong('Nobody says anything')
    return cast, scenes


def directed(said, cast):
    low = said.lower()
    words = low.split()
    if words[0] == 'pause':
        return {'do': 'pause', 'for': min(3.0, float(words[1]) if len(words) > 1 else 0.6)}
    if words[0] in SOUNDS or words[0] == 'silence':
        return {'do': 'sound', 'name': words[0]}
    if words[0] == 'show':
        return {'do': 'show', 'file': said.split(None, 1)[1].strip()}
    if words[0] in CAMERAS:
        who = [word for word in words[1:] if word in cast]
        return {'do': 'camera', 'kind': words[0], 'who': who}
    if words[0] == 'prop' and len(words) > 1:
        return {'do': 'prop', 'emoji': said.split()[1], 'at': next((word for word in words if word in {'left', 'right', 'middle', 'back'}), 'back')}
    if words[0] in cast and len(words) > 1:
        who, what = words[0], ' '.join(words[1:])
        if words[1] in {'enters', 'leaves'}:
            return {'do': words[1], 'who': who, 'side': next((word for word in words if word in {'left', 'right'}), '')}
        if words[1] == 'holds':
            return {'do': 'holds', 'who': who, 'emoji': said.split(None, 2)[2].strip() if len(words) > 2 else ''}
        mood = next((mood for mood in MOODS if mood in words[1:]), '')
        action = next((action for action in ACTIONS if action in words[1:]), '')
        if mood or action:
            return {'do': 'acts', 'who': who, 'mood': mood, 'action': action, 'what': what}
    raise Wrong(f'[{said}]: there are [NAME enters left], [NAME leaves right], [NAME holds 📄], [NAME {"/".join(ACTIONS[:4])}…], [NAME shocked], [close NAME], [prop 🗼 left], [show FILE.png], [pause 0.6], [boom], [silence]')


EMOJI = re.compile('[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D]+')


def spoken_in(text):
    return re.sub(r'\s+', ' ', EMOJI.sub(' ', text)).strip()


def script(text, files, people, human):
    cast, scenes = prepared(text, files, people, human)
    lines = [(beat, cast.get(beat['who'], {'human': 'trailer'})) for scene in scenes for beat in scene['beats'] if beat['do'] == 'say']
    for beat, _ in lines:
        if not re.search(r'\w', speech.without_directions(spoken_in(beat['text']))):
            raise Wrong(f'“{beat["text"][:40]}” has no word to say')
    return lines


def prepared(text, files, people=(), human=()):
    names = {name.lower() for name in re.findall(r'^\s*([\w.-]+)\s*(?:\([^)]*\))?\s*:', text, re.M)}
    text = re.sub(r'(?m)^\s*\[([\w.-]+)(?= )', lambda found: found[0] if found[1].lower() not in names else found[0].lower(), text)
    robots = {'greg', 'bot', 'robot', 'clanker'}
    ahead = [f'CAST {name}{": robot" if name in robots else ""}' for name in dict.fromkeys(found.lower() for found in re.findall(r'^\s*([\w.-]+)\s*(?:\([^)]*\))?\s*:', text, re.M)) if name not in {'narrator', 'scene', 'cast'} and not re.search(rf'(?im)^\s*cast\s+{re.escape(name)}\b', text)]
    cast, scenes = written(human=human, text='\n'.join([*(line for line in text.split('\n') if re.match(r'(?i)\s*cast\s', line)), *ahead, *('// ' if re.match(r'(?i)\s*cast\s', line) else line for line in text.split('\n'))]))
    free = [one for one in cast.values() if not one['face'] and not one['robot']]
    for one, person in zip(free, people):
        one['face'] = f'{person}.png'
    for one in cast.values():
        if one['face'] and one['face'] not in files:
            one['face'] = ''
    return cast, scenes


def directing(text, language, files, people=(), human=(), talk=None, song=None):
    cast, scenes = prepared(text, files, people, human)
    talk, line, held = iter(talk or ()), 0, bool(song)
    now, sound, words, events, shots, stages, cues = 0.0, [], [], [], [], [], []
    turn = 0
    for scene in scenes:
        began, sat = now, []
        for beat in scene['beats']:
            for who in [beat.get('who')] if isinstance(beat.get('who'), str) else beat.get('who') or []:
                if who in cast and who not in sat:
                    sat.append(who)
        names = [*scene['who'], *(who for who in sat if who not in scene['who'])]
        late = {beat['who'] for beat in scene['beats'] if beat['do'] == 'enters'}
        stage = {'set': scene['set'], 'time': scene['time'], 'sign': scene['sign'], 'from': now, 'cast': names, 'late': sorted(late), 'props': []}
        stages.append(stage)
        wanted, last = None, None
        for place, beat in enumerate(scene['beats']):
            kind = beat['do']
            if kind == 'pause':
                now += 0 if held else beat['for']
            elif kind == 'sound':
                cues.append({'name': 'hush' if beat['name'] == 'silence' else beat['name'], 'at': round(now, 3), 'volume': 1})
                now += 0 if held else 0.12 if beat['name'] != 'silence' else 0
            elif kind == 'camera':
                wanted = beat
            elif kind == 'prop':
                stage['props'].append({'emoji': beat['emoji'], 'at': beat['at'], 'from': now})
            elif kind == 'show':
                if beat['file'] not in files:
                    raise Wrong(f'[show {beat["file"]}]: there is no such file')
                events.append({'do': 'show', 'file': beat['file'], 'at': now, 'to': now + 2.2})
                cues.append({'name': 'pop', 'at': round(now, 3), 'volume': 0.7})
                if not any(later['do'] == 'say' for later in scene['beats'][place + 1:place + 2]):
                    now += 0 if held else 1.6
            elif kind in {'enters', 'leaves'}:
                events.append({**beat, 'at': now, 'to': now + 0.75})
                cues.append({'name': 'whoosh', 'at': round(now + 0.2, 3), 'volume': 0.35})
                shots.append({'kind': 'wide', 'who': [], 'from': now})
                now += 0 if held else 0.8
            elif kind == 'holds':
                events.append({**beat, 'at': now})
            elif kind == 'acts':
                events.append({**beat, 'at': now, 'to': now + (1.5 if beat['action'] == 'explodes' else 1.1 if beat['action'] else 0.8)})
                shots.append({'kind': 'medium' if beat['action'] else 'close', 'who': [beat['who']], 'from': now})
                if beat['action'] in {'falls', 'explodes'}:
                    cues.append({'name': 'boom', 'at': round(now + 0.35, 3), 'volume': 0.9})
                now += 0 if held else 1.5 if beat['action'] == 'explodes' else 1.0 if beat['action'] else 0.7
            else:
                who = beat['who']
                one = cast.get(who, {'voice': 'british', 'height': 0})
                spoken = speech.without_directions(spoken_in(beat['text']))
                if song:
                    mine, line = song[line], line + 1
                    now = max(began, min(now + 0.6, mine[0]['from'] - 0.06) if place and scene['beats'][place - 1]['do'] != 'say' else mine[0]['from'] - 0.06)
                    until = song[line][0]['from'] - 0.06 if line < len(song) else mine[-1]['to'] + 0.5
                    timed = [{**word, 'from': word['from'] - now, 'to': word['to'] - now} for word in mine]
                    lasts = max(0.3, until - now)
                else:
                    voiced, timed = next(talk) if human and one.get('human', 'trailer') != 'robot' else speech.spoken([spoken], one['voice'], language, gap=0.05, lift=one['height'])
                    sound.append((int(now * RATE), speech.even(voiced)))
                    lasts = len(voiced) / RATE
                words += [{**word, 'from': round(now + word['from'], 3), 'to': round(now + word['to'], 3), 'who': who, 'line': len(events)} for word in timed]
                events.append({'do': 'say', 'who': who, 'at': now, 'to': now + lasts, 'mood': beat['mood'], 'action': beat['action']})
                others = [name for name in names if name != who]
                if beat['camera']:
                    chosen = [{'kind': beat['camera'].split()[0], 'who': [who, *others[:1]]}]
                elif wanted:
                    chosen = [{'kind': wanted['kind'], 'who': wanted['who'] or [who, *others[:1]]}]
                elif who == 'narrator':
                    chosen = [{'kind': 'wide', 'who': []}]
                elif place == 0 or now == began:
                    chosen = [{'kind': 'wide' if len(names) != 1 else 'medium', 'who': [who]}]
                else:
                    turn += 1
                    ways = ['close', 'over', 'close', 'medium', 'low'] if others else ['close', 'medium', 'low']
                    chosen = [{'kind': ways[turn % len(ways)] if who != last else ('medium' if turn % 2 else 'close'), 'who': [who, *others[:1]]}]
                shots.append({**chosen[0], 'from': now})
                if lasts > 2.1 and not wanted and not beat['camera'] and who != 'narrator':
                    breaks = [word['to'] for word in timed if re.search(r'[.,!?…:;]$', word['text']) and 0.7 < word['to'] < lasts - 0.6]
                    cuts = breaks[:3] or [timed[len(timed) // 2]['from']]
                    for n, cut in enumerate(cuts):
                        react = others and n % 2 == 0 and lasts > 2.6 and len(cuts) > 1
                        shots.append({'kind': 'close', 'who': [others[(turn + n) % len(others)] if react else who], 'from': now + cut} if react or shots[-1]['kind'] != 'close' else {'kind': 'medium', 'who': [who, *others[:1]], 'from': now + cut})
                for word in words[-len(timed):]:
                    letters = re.sub(r'[^\w]', '', word['text'])
                    if not song and len(letters) > 2 and letters.isupper() and not letters.isdigit():
                        cues.append({'name': 'boom', 'at': word['from'], 'volume': 0.75})
                wanted, last = None, who
                now += lasts + (0 if song else 0.1)
        now += 0 if song else 0.18
        stage['to'] = now
        if not any(abs(shot['from'] - began) < 0.01 for shot in shots):
            shots.append({'kind': 'wide', 'who': [], 'from': began})
    now += 1.2 if song else 0.35
    stages[-1]['to'] = now
    if now > LONGEST:
        raise Wrong(f'It would take {now:.0f} seconds, and {LONGEST} are the most. Cut {(now - LONGEST) * 2.6:.0f} words or more')
    track = np.zeros(int(now * RATE) + RATE)
    for start, voiced in sound:
        track[start:start + len(voiced)] += voiced[:len(track) - start]
    shots.sort(key=lambda shot: shot['from'])
    kept = []
    for shot in shots:
        if kept and shot['from'] - kept[-1]['from'] < 0.45:
            kept[-1] = {**shot, 'from': kept[-1]['from']}
        else:
            kept.append(shot)
    return {'cast': list(cast.values()), 'stages': stages, 'shots': kept, 'events': events, 'words': words, 'seconds': round(now, 2)}, track, cues
