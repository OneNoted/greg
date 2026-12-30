import base64
import ctypes
import difflib
import pathlib
import re
import subprocess

import numpy as np

import tune

SAMPLES, WORD, END = 2, 1, 0
VOICES = {'robot': ('en-us+m3', 178, 42), 'deep': ('en-us+m7', 160, 12), 'squeaky': ('en-us+f4', 190, 88), 'old': ('en-us+croak', 160, 38), 'british': ('en-gb+m1', 172, 45)}
LANGUAGES = {'english': '', 'german': 'de', 'polish': 'pl', 'swedish': 'sv', 'french': 'fr-fr', 'spanish': 'es', 'italian': 'it', 'dutch': 'nl', 'portuguese': 'pt-br', 'russian': 'ru', 'danish': 'da', 'norwegian': 'nb', 'finnish': 'fi', 'turkish': 'tr'}


class Event(ctypes.Structure):
    _fields_ = [('kind', ctypes.c_int), ('unique', ctypes.c_uint), ('text', ctypes.c_int), ('length', ctypes.c_int), ('audio', ctypes.c_int), ('sample', ctypes.c_int), ('user', ctypes.c_void_p), ('id', ctypes.c_char * 8)]


def spoken(lines, voice='robot', language='english', gap=0.09, lift=0):
    engine = ctypes.CDLL('libespeak-ng.so.1')
    rate = engine.espeak_Initialize(SAMPLES, 200, None, 0)
    name, speed, height = VOICES[voice]
    height = min(99, height + lift)
    if LANGUAGES[language]:
        name = LANGUAGES[language] + ('+' + name.split('+')[1] if '+' in name else '')
    if engine.espeak_SetVoiceByName(name.encode()) != 0:
        engine.espeak_SetVoiceByName((LANGUAGES[language] or 'en-us').encode())
    for number, value in ((1, speed), (3, height), (4, 62)):
        engine.espeak_SetParameter(number, value, 0)
    parts, marks = [], []

    @ctypes.CFUNCTYPE(ctypes.c_int, ctypes.POINTER(ctypes.c_short), ctypes.c_int, ctypes.POINTER(Event))
    def heard(sound, count, events):
        if sound and count:
            parts.append(np.ctypeslib.as_array(sound, (count,)).copy())
        at = 0
        while events[at].kind:
            if events[at].kind == WORD:
                marks.append((events[at].text - 1, events[at].sample / rate))
            at += 1
        return 0

    engine.espeak_SetSynthCallback(heard)
    whole, words, now = [], [], 0.0
    for number, line in enumerate(lines):
        parts.clear()
        marks.clear()
        said = line.encode() + b'\0'
        engine.espeak_Synth(said, len(said), 0, 1, 0, 1, None, None)
        engine.espeak_Synchronize()
        sound = np.concatenate(parts).astype(float) / 32_768 if parts else np.zeros(1)
        loud = np.flatnonzero(np.abs(sound) > 0.004)
        sound = sound[:loud[-1] + int(0.03 * rate)] if len(loud) else sound
        pieces = [(found.start(), found[0]) for found in re.finditer(r'\S+', line)]
        starts = [min((at for place, at in marks if place >= where - 1 and place < where + len(piece)), default=None) for where, piece in pieces]
        lasts = len(sound) / rate
        known = [(n, at) for n, at in enumerate(starts) if at is not None] or [(0, 0.0)]
        starts = np.interp(range(len(pieces)), [n for n, _ in known], [at for _, at in known]) if pieces else []
        for n, (_, piece) in enumerate(pieces):
            until = starts[n + 1] if n + 1 < len(pieces) else lasts
            words.append({'text': piece, 'from': round(now + float(starts[n]), 3), 'to': round(now + float(until), 3), 'line': number})
        whole += [sound, np.zeros(int(gap * rate))]
        now += lasts + int(gap * rate) / rate
    engine.espeak_Terminate()
    sound = np.concatenate(whole) if whole else np.zeros(1)
    times = np.arange(int(len(sound) / rate * tune.RATE)) / tune.RATE
    return np.interp(times, np.arange(len(sound)) / rate, sound), words


DIRECTION = re.compile(r'\s*\[[^\]]*\]\s*')
STAND_IN = {'deep': 'deep', 'kid': 'squeaky', 'cartoon': 'squeaky', 'british': 'british', 'grandpa': 'old', 'grandma': 'old', 'news': 'british', 'trailer': 'deep', 'warrior': 'deep'}


def without_directions(text):
    return DIRECTION.sub(' ', text).strip()


def played(audio, path='/tmp/heard.mp3'):
    pathlib.Path(path).write_bytes(base64.b64decode(audio))
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-ac', '1', '-ar', str(tune.RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def even(sound):
    parts = np.abs(sound[:len(sound) // 2_205 * 2_205]).reshape(-1, 2_205).max(1) if len(sound) > 4_410 else np.abs(sound)
    return sound * 0.5 / max(1e-4, np.percentile(parts, 85))


def words_in(alignment, start, end):
    words, inside = [], False
    letters = zip(alignment['characters'][start:end], alignment['character_start_times_seconds'][start:end], alignment['character_end_times_seconds'][start:end])
    fresh = True
    for letter, begins, ends in letters:
        if letter == '[':
            inside = True
        elif letter == ']':
            inside, fresh = False, True
        elif inside:
            continue
        elif letter.isspace():
            fresh = True
        elif fresh:
            words.append({'text': letter, 'from': begins, 'to': ends})
            fresh = False
        else:
            words[-1]['text'] += letter
            words[-1]['to'] = ends
    return words


def cut_up(given):
    sound, segments = played(given['audio']), sorted(given['segments'], key=lambda one: one['start_time_seconds'])
    lines = {}
    for one in segments:
        own = lines.setdefault(one['dialogue_input_index'], {'from': one['start_time_seconds'], 'to': 0, 'words': []})
        own['to'] = one['end_time_seconds']
        own['words'] += words_in(given['alignment'], one['character_start_index'], one['character_end_index'])
    out = []
    for n in sorted(lines):
        own = lines[n]
        at = int(own['from'] * tune.RATE)
        piece = sound[at:int(own['to'] * tune.RATE)]
        loud = np.flatnonzero(np.abs(piece) > 0.012)
        first, last = (max(0, loud[0] - 1_300), min(len(piece), loud[-1] + 2_600)) if len(loud) else (0, len(piece))
        shift, lasts = own['from'] + first / tune.RATE, (last - first) / tune.RATE
        words = [{'text': word['text'], 'from': max(0, word['from'] - shift), 'to': min(lasts, word['to'] - shift), 'line': 0} for word in own['words']]
        out.append((even(piece[first:last]), words))
    return out


def without_intro(given):
    first = min((one['start_ms'] for one in given['words']), default=0) / 1_000
    skip = max(0.0, first - 0.45)
    pathlib.Path('/tmp/sung.mp3').write_bytes(base64.b64decode(given['audio']))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', f'{skip:.3f}', '-i', '/tmp/sung.mp3', '-af', 'afade=t=in:d=0.12', '-b:a', '192k', '/work/song.mp3'], check=True)
    return [{**one, 'start_ms': one['start_ms'] - skip * 1_000, 'end_ms': one['end_ms'] - skip * 1_000} for one in given['words']]


def sung_lines(lines, stamps):
    bare = lambda text: re.sub(r'[^\w]', '', text.lower())
    wanted = [(n, word) for n, line in enumerate(lines) for word in line.split() if bare(word)]
    heard = [one for one in stamps if bare(one['word'])]
    times = [None] * len(wanted)
    for a, b, size in difflib.SequenceMatcher(None, [bare(word) for _, word in wanted], [bare(one['word']) for one in heard], False).get_matching_blocks():
        for k in range(size):
            times[a + k] = (heard[b + k]['start_ms'] / 1_000, heard[b + k]['end_ms'] / 1_000)
    known = [k for k, time in enumerate(times) if time]
    if len(known) < len(wanted) * 0.5:
        return None
    middle = np.interp(range(len(wanted)), known, [times[k][0] for k in known])
    out = [[] for _ in lines]
    for k, (n, word) in enumerate(wanted):
        begins, ends = times[k] or (float(middle[k]), float(middle[k]) + 0.25)
        out[n].append({'text': word, 'from': begins, 'to': ends, 'line': 0})
    return out
