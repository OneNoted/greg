import ctypes
import re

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
