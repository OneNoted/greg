import subprocess
import wave

import numpy as np

RATE = 44_100
SLOW = 64
CUES = {}
SILENT = {'turn', 'hush', 'drop', 'end'}
DRY = {'tick', 'type', 'pop', 'glitch', 'swish'}
WET = {'playful': (0.18, 0.12), 'bright': (0.26, 0.2), 'drive': (0.26, 0.12), 'night': (0.45, 0.35), 'tense': (0.45, 0.25), 'calm': (0.55, 0.35)}
MOODS = {
    'calm': {'bpm': 80, 'root': 50, 'chords': [(0, 7, 14, 16, 21), (-3, 4, 12, 14, 19), (-7, 0, 9, 14, 16), (-5, 2, 9, 14, 19)], 'layers': ['keys', 'pad', 'sub', 'air', 'soft'], 'end': (0, 7, 14, 16, 21, 26)},
    'bright': {'bpm': 112, 'root': 53, 'chords': [(0, 7, 14, 16, 21), (4, 7, 11, 14, 19), (-3, 4, 12, 16, 19), (-7, 2, 9, 12, 19)], 'layers': ['pluck', 'bass', 'house', 'stab', 'pad'], 'end': (0, 7, 12, 16, 19, 26)},
    'playful': {'bpm': 118, 'root': 48, 'chords': [(0, 7, 12, 16, 21), (-3, 4, 12, 16, 19), (2, 9, 14, 17, 21), (-5, 5, 11, 14, 19)], 'layers': ['bounce', 'snaps', 'bass', 'pluck'], 'end': (0, 7, 12, 16, 21)},
    'drive': {'bpm': 124, 'root': 45, 'chords': [(0, 7, 14, 15, 22), (-4, 3, 8, 15, 19), (-9, 3, 7, 14, 19), (-2, 5, 10, 14, 17)], 'layers': ['run', 'off', 'four', 'pad', 'stab'], 'end': (0, 7, 12, 14, 15, 22)},
    'night': {'bpm': 100, 'root': 42, 'chords': [(0, 7, 14, 15, 19), (-4, 8, 12, 15, 19), (-9, 3, 7, 14, 19), (-2, 5, 10, 14, 17)], 'layers': ['pad', 'eights', 'gate', 'run', 'stab'], 'end': (0, 7, 14, 15, 19, 26)},
    'tense': {'bpm': 90, 'root': 48, 'chords': [(0, 7, 12, 15, 20), (0, 6, 12, 15, 20), (-4, 3, 8, 15, 18), (-1, 6, 11, 14, 19)], 'layers': ['throb', 'clock', 'dark', 'drums'], 'end': (0, 6, 12, 13, 15)},
}


def pitch(note):
    return 440 * 2 ** ((note - 69) / 12)


def span(seconds):
    return np.arange(int(seconds * RATE)) / RATE


def swept(frequencies):
    return np.sin(2 * np.pi * np.cumsum(frequencies) / RATE)


def shape(time, attack, hold, release):
    return np.minimum(1, time / max(attack, 1e-4)) ** 1.4 * np.where(time < hold, 1, np.exp(-(time - hold) / max(release, 1e-4)))


def rich(note, seconds, cutoff, voices=3, spread=7, bite=0.0, odd=False):
    base, size = pitch(note), int(seconds * RATE)
    slow = np.arange(0, size + SLOW, SLOW) / RATE
    path = np.maximum(60, cutoff(slow))
    time = np.arange(size, dtype=np.float32) / RATE
    out = np.zeros((size, 2), np.float32)
    seed = np.random.default_rng(int(note * 7))
    for voice in range(voices):
        side = 0 if voices == 1 else voice / (voices - 1) * 2 - 1
        tone, freq = np.zeros(size, np.float32), base * 2 ** (side * spread / 1_200)
        for part in range(1, min(60, int(10_500 / freq)) + 1, 2 if odd else 1):
            away = part * freq / path
            loud = 1 / np.sqrt(1 + away ** 4) + bite * np.exp(-(np.log2(away) / 0.3) ** 2)
            if loud.max() / part < 0.0015:
                break
            tone += (np.interp(time, slow, loud) * np.sin(2 * np.pi * (part * freq * time + seed.random()))).astype(np.float32) / part
        out[:, 0] += tone * (1 - 0.42 * side)
        out[:, 1] += tone * (1 + 0.42 * side)
    return out / voices ** 0.6


def noise_band(seconds, path, width, noise):
    size, hop = 1_024, 256
    window, hiss = np.hanning(size), noise.standard_normal(int(seconds * RATE) + size * 2)
    out, bins = np.zeros(len(hiss)), np.fft.rfftfreq(size, 1 / RATE)
    for at in range(0, len(hiss) - size, hop):
        middle = path(min(1, at / RATE / seconds))
        out[at:at + size] += np.fft.irfft(np.fft.rfft(hiss[at:at + size] * window) * np.exp(-0.5 * (np.log2(np.maximum(bins, 20) / middle) / width) ** 2)) * window
    out = out[:int(seconds * RATE)]
    return out / max(1e-9, np.abs(out).max())


def filtered(sound, low=None, high=None):
    size = 2 ** int(np.ceil(np.log2(len(sound) + 1)))
    bins = np.fft.rfftfreq(size, 1 / RATE)
    curve = np.ones(len(bins))
    if low:
        curve /= np.sqrt(1 + (bins / low) ** 4)
    if high:
        curve *= np.sqrt((bins / high) ** 4 / (1 + (bins / high) ** 4))
    return np.fft.irfft(np.fft.rfft(sound, size, axis=0) * (curve[:, None] if sound.ndim == 2 else curve), size, axis=0)[:len(sound)]


def room(sound, seconds, noise, warm=3_200, early=0.018):
    time = span(seconds * 1.4)
    size = 2 ** int(np.ceil(np.log2(len(sound) + len(time))))
    out = np.zeros_like(sound)
    for side in (0, 1):
        hiss = noise.standard_normal(len(time))
        tail = filtered(hiss, low=warm) * np.exp(-time * 6.9 / seconds) + 0.35 * filtered(hiss, low=warm * 2.6) * np.exp(-time * 16 / seconds)
        tail = np.concatenate([np.zeros(int(early * RATE)), tail])[:len(time)]
        out[:, side] = np.fft.irfft(np.fft.rfft(sound[:, side], size) * np.fft.rfft(tail / np.sqrt((tail ** 2).sum()), size), size)[:len(sound)]
    return out


def echo(sound, seconds, again=0.42, times=4):
    out, step = np.zeros_like(sound), int(seconds * RATE)
    for n in range(1, times + 1):
        if n * step >= len(sound):
            break
        side = sound[:-n * step, ::-1] if n % 2 else sound[:-n * step]
        out[n * step:] += filtered(side, low=3_600 / n ** 0.5) * again ** n
    return out


def plan(seconds, mood, marks):
    beat, many = 60 / MOODS[mood]['bpm'], len(MOODS[mood]['layers'])
    beats = seconds / beat
    snapped = [(round(one['at'] / beat * 2) / 2, one['name']) for one in marks if one['name'] in SILENT]
    ends = [at for at, name in snapped if name == 'end' and at <= beats - 1]
    last = max(ends) if ends else max(0, 4 * int((beats - 3) // 4))
    inner = sorted({at: name for at, name in snapped if name != 'end' and 1 <= at < last}.items())
    if not inner:
        return last, [(0, None)]
    parts, level = [(0, 1)], 1
    for n, (at, name) in enumerate(inner):
        left = len([1 for _, other in inner[n:] if other == 'turn'])
        level = 0 if name == 'hush' else many if name == 'drop' else min(many, max(level, 1) + max(1, round((many - max(level, 1)) / max(1, left))))
        parts.append((at, level))
    return last, parts


def score(seconds, mood, cues):
    told, loud = [], {'hit', 'boom', 'ding', *SILENT}
    if mood in MOODS:
        beat, (last, parts) = 60 / MOODS[mood]['bpm'], plan(seconds, mood, cues)
        many = len(MOODS[mood]['layers'])
        how = lambda level: 'grows by itself' if level is None else 'hushed' if level == 0 else 'full' if level == many else f'{level} of {many} layers'
        told.append(f'{mood}: {MOODS[mood]["bpm"]} beats a minute, a bar is {4 * beat:.2f} s. ' + ', '.join(f'{at * beat:.1f} s {how(level)}' for at, level in parts) + f', final chord at {last * beat:.1f} s')
        off = [one for one in cues if one['name'] in loud and abs(one['at'] / beat * 2 - round(one['at'] / beat * 2)) * beat / 2 > 0.05]
        if off:
            told.append('Beside the beat: ' + ', '.join(f'{one["name"]} at {one["at"]:.2f}' for one in off[:5]))
        if seconds - last * beat < 1.8:
            told.append(f'Only {seconds - last * beat:.1f} s are left after the final chord, 2.5 to 3.5 let it ring')
    for one in cues:
        if one['name'] == 'rise' and not any(abs(other['at'] - one['at']) < 0.12 for other in cues if other['name'] in loud):
            told.append(f'The rise at {one["at"]:.2f} s leads to nothing: put a hit, boom, turn, drop or end on that second')
    return told


class Band:
    def __init__(self, seconds, mood, marks, seed):
        self.name, self.mood, self.noise = mood, MOODS[mood], np.random.default_rng(seed)
        self.beat, self.seconds = 60 / self.mood['bpm'], seconds
        self.beats, self.size = seconds / self.beat, int((seconds + 4) * RATE)
        self.buses = {name: np.zeros((self.size, 2)) for name in ('keys', 'pad', 'low', 'drum', 'dry')}
        self.kicks, self.made = [], {}
        self.last, self.parts = plan(seconds, mood, marks)

    def put(self, bus, sound, at, loud=1.0):
        start = int((at * self.beat + self.noise.uniform(0, 0.005)) * RATE)
        end = min(self.size, start + len(sound))
        if 0 <= start < end:
            self.buses[bus][start:end] += (sound[:end - start] if sound.ndim == 2 else sound[:end - start, None]) * loud

    def once(self, key, make):
        if key not in self.made:
            self.made[key] = make()
        return self.made[key]

    def kick(self, at, loud=0.9, hard=True):
        if at > self.last + 0.01:
            return
        def make():
            time = span(0.42)
            return np.tanh((swept(47 + (125 if hard else 70) * np.exp(-time * 34)) * np.exp(-time * (10.5 if hard else 8.5))) * 1.6) + (0.16 * filtered(self.noise.standard_normal(len(time)), low=3_000) * np.exp(-time * 240) if hard else 0)
        self.put('drum', self.once(('kick', hard), make), at, loud * 0.62)
        self.kicks.append(at * self.beat)

    def hat(self, at, loud, length=0.035):
        if at < self.last:
            sound = self.once(('hat', length), lambda: filtered(self.noise.standard_normal(int(0.3 * RATE)), high=5_800) * np.exp(-span(0.3) / length))
            self.put('drum', np.stack([sound * 0.8, sound * 1.1], 1), at, loud * 0.26)

    def clap(self, at, loud=0.8):
        def make():
            time, out = span(0.34), 0
            for wait in (0, 0.011, 0.021):
                out = out + np.where(time >= wait, np.exp(-(time - wait) * (190 if wait < 0.02 else 19)), 0)
            return filtered(filtered(self.noise.standard_normal((len(time), 2)), low=6_500), high=700) * out[:, None]
        if at < self.last:
            self.put('drum', self.once('clap', make), at, loud * 0.44)

    def snare(self, at, loud=0.9):
        def make():
            time = span(0.5)
            body = 0.85 * swept(195 + 75 * np.exp(-time * 55)) * np.exp(-time * 17)
            return filtered(self.noise.standard_normal((len(time), 2)), low=6_000, high=420) * np.where(time < 0.11, np.exp(-time * 3.2), np.exp(-0.35 - (time - 0.11) * 60))[:, None] * 0.5 + body[:, None]
        if at < self.last:
            self.put('drum', self.once('snare', make), at, loud * 0.42)

    def tom(self, at, note, loud):
        def make():
            time = span(1.1)
            return np.tanh(1.5 * swept(pitch(note) * (1 + 0.9 * np.exp(-time * 26))) * np.exp(-time * 6)) * 0.8 + 0.38 * filtered(self.noise.standard_normal(len(time)), low=1_800) * np.exp(-time * 40)
        self.put('drum', self.once(('tom', note), make), at, loud * 0.62)

    def click(self, at, loud, tone=1_050):
        time = span(0.05)
        wood = 0.35 * filtered(self.noise.standard_normal(len(time)), low=4_000, high=1_200) * np.exp(-time * 380)
        self.put('dry', (np.sin(2 * np.pi * tone * time) + 0.15 * np.sin(2 * np.pi * tone * 2.31 * time)) * np.exp(-time * 240) + wood, at, loud * 0.14)

    def ep(self, note, at, length, loud):
        def make():
            time, base = span(length * self.beat + 1.4), pitch(note)
            warm = np.sin(2 * np.pi * base * time + (0.35 + 1.25 * loud * np.exp(-time * 3.4)) * np.sin(2 * np.pi * base * time)) * np.exp(-time * 0.9)
            tine = 0.09 * loud * np.sin(2 * np.pi * base * 14 * time) * np.exp(-time * 16) if base * 14 < 15_000 else 0
            sway = 0.16 * np.sin(2 * np.pi * 4.6 * time)
            body = (warm + tine) * shape(time, 0.006, length * self.beat, 0.24)
            return np.stack([body * (1 - sway), body * (1 + sway)], 1)
        self.put('keys', self.once(('ep', note, length, round(loud, 1)), make), at, loud * 0.17)

    def pluck(self, note, at, loud, open_=1.0, bus='keys', decay=6.5):
        def make():
            seconds = 0.75
            time = span(seconds)
            return rich(note, seconds, lambda t: 260 + 3_100 * open_ * np.exp(-t * 15), 2, 9, 0.25) * (np.exp(-time * decay) * np.minimum(1, time / 0.003))[:, None]
        self.put(bus, self.once(('pluck', note, round(open_, 1), decay), make), at, loud * 0.15)

    def pad(self, notes, at, length, open_=1.0, loud=0.8, attack=0.45):
        seconds = length * self.beat
        time = span(seconds + 1.5)
        env = shape(time, attack, seconds, 0.45)[:, None]
        for note in notes:
            self.put('pad', rich(note, seconds + 1.5, lambda t: (520 + 620 * open_) * (1 + 0.22 * np.sin(t * 1.1 + note)), 3, 11) * env, at, loud * 0.062)

    def deep(self, note, at, length, loud, drive=1.4):
        time = span(length * self.beat + 0.12)
        while note > 45:
            note -= 12
        while note < 33:
            note += 12
        wave_ = np.sin(2 * np.pi * pitch(note) * time) + 0.3 * np.sin(4 * np.pi * pitch(note) * time) + 0.14 * np.sin(6 * np.pi * pitch(note) * time)
        self.put('low', np.tanh(wave_ * drive) * shape(time, 0.008, length * self.beat, 0.035), at, loud * 0.3)

    def bar(self, layer, start, bar, left, open_, level):
        root, chord = self.mood['root'], self.mood['chords'][bar % 4]
        notes, breath = [root + step for step in chord], bar % 4 == 3
        low, arch = notes[0], (0.92, 1.0, 1.06, 0.94)[bar % 4]
        ok = lambda at: at < left - 0.01
        room_ = lambda length: min(length, left)
        high = [note + 12 for note in notes[1:]]
        if layer == 'keys':
            for note in notes[1:4]:
                self.ep(note, start, room_(3.6), 0.58 * arch)
            for at, step in ((1, 3), (1.5, 4), (2.5, 2), *(() if breath else ((3.5, 4),))):
                if ok(at):
                    self.ep(notes[step] + (12 if at == 2.5 else 0), start + at, 1.2, 0.46 * arch)
        elif layer == 'air' and ok(2):
            for at, step in ((0.5, 1), (1.25, 2), (3, 0)) if bar % 2 == 0 else ((1, 3),):
                if ok(at):
                    self.ep(high[step] + 12, start + at, 1.6, 0.34)
        elif layer == 'soft':
            for at in (0, 2.5):
                if ok(at):
                    self.kick(start + at, 0.55, False)
            for at in np.arange(0.5, 4, 1):
                if ok(at):
                    self.hat(start + at, 0.34, 0.05)
        elif layer == 'pad':
            self.pad(notes[1:], start, room_(4), open_, 0.8)
        elif layer == 'dark':
            self.pad(notes[:4], start, room_(4), 0.35 * open_, 1.0, 1.1)
            self.pad([notes[4]], start + min(1, left / 2), room_(3), 0.6, 0.5, 1.0)
        elif layer == 'sub':
            self.deep(low, start, room_(3.9), 0.75)
        elif layer == 'pluck':
            for at, step, loud in ((0, 1, 1), (0.75, 2, 0.7), (1.5, 3, 0.85), (2.25, 2, 0.75), (2.75, 4, 0.6), *(() if breath else ((3.5, 3, 0.7),))):
                if ok(at):
                    self.pluck(notes[step] + 12, start + at, loud * arch, 0.5 + 0.5 * open_)
        elif layer == 'bounce':
            for at, step, loud in ((0, 0, 1), (1, 2, 0.6), (1.5, 3, 0.7), (2, 1, 0.9), (3, 2, 0.6), *(() if breath else ((3.5, 4, 0.7),))):
                if ok(at):
                    self.pluck(notes[step] + (12 if step == 0 else 0), start + at, loud * arch, 0.6, 'keys', 10.5)
        elif layer == 'snaps':
            for at in (1, 3):
                if ok(at):
                    self.clap(start + at, 0.42)
            for at in (0, 2.5):
                if ok(at):
                    self.kick(start + at, 0.5, False)
            for at in (0, 0.75, 2, 2.75, 3.5):
                if ok(at):
                    self.click(start + at, 0.8 if at in (0, 2) else 0.5, 900 if at in (0, 2) else 1_250)
        elif layer == 'bass':
            for at, length in ((0, 0.7), (1.5, 0.45), (2.5, 0.9)):
                if ok(at):
                    self.deep(low, start + at, length, 0.85 if at == 0 else 0.7)
        elif layer == 'stab':
            for at in (0.5, 2, 3.25) if not breath else (0.5, 2):
                if ok(at):
                    for note in notes[2:]:
                        self.pluck(note + 12, start + at, 0.5, 0.6 + 0.6 * open_, 'pad')
        elif layer == 'house':
            for at in range(4):
                if ok(at):
                    self.kick(start + at, 0.72, False)
                    self.hat(start + at + 0.5, 0.6, 0.05)
            for at in (1, 3):
                if ok(at):
                    self.clap(start + at, 0.5)
        elif layer == 'four':
            for at in range(4):
                if ok(at):
                    self.kick(start + at)
                    self.hat(start + at + 0.5, 0.95, 0.07)
            for at in (1, 3):
                if ok(at):
                    self.clap(start + at, 0.75)
            for at in np.arange(0.25, 4, 0.5):
                if ok(at):
                    self.hat(start + at, 0.4)
        elif layer == 'off':
            for at in range(4):
                if ok(at):
                    self.deep(low, start + at + 0.5, 0.42, 0.95, 1.7)
        elif layer == 'eights':
            for at in np.arange(0, 4, 0.5):
                if ok(at):
                    self.deep(low + (12 if at in (1.5, 3.5) else 0), start + at, 0.4, 0.9 if at % 1 == 0 else 0.66, 1.6)
        elif layer == 'run':
            order = (1, 3, 2, 4, 3, 1, 4, 2)
            for n, at in enumerate(np.arange(0, 4 if not breath else 3.25, 0.25)):
                if ok(at):
                    self.pluck(notes[order[n % 8]] + 12, start + at, (0.72 if n % 4 == 0 else 0.46) * arch, 0.15 + 0.85 * open_ * (0.6 + 0.4 * n / 16))
        elif layer == 'gate':
            for at in (0, 1.75, 2.5):
                if ok(at):
                    self.kick(start + at)
            for at in (1, 3):
                if ok(at):
                    self.snare(start + at)
            for at in np.arange(0, 4, 0.5):
                if ok(at):
                    self.hat(start + at, 0.55 if at % 1 == 0 else 0.4)
        elif layer == 'throb':
            for n, at in enumerate(np.arange(0, 4, 0.5)):
                if ok(at):
                    self.pluck(low + (0 if n not in (3, 6) else 3), start + at, 1.0 if n in (0, 3, 6) else 0.62, 0.16 + 0.24 * open_)
            self.deep(low, start, room_(3.9), 0.5)
        elif layer == 'clock':
            for n, at in enumerate(np.arange(0, 4, 0.5)):
                if ok(at):
                    self.click(start + at, 0.95 if n % 2 == 0 else 0.55, 1_250 if n % 2 == 0 else 980)
        elif layer == 'drums':
            for at, note, loud in ((0, 33, 1), (1.5, 36, 0.6), (2, 33, 0.8), (3, 40, 0.62), (3.5, 38, 0.7)):
                if ok(at) and start + at < self.last:
                    self.tom(start + at, note, loud * (0.75 if self.name == 'tense' else 1))

    def sound(self):
        layers, ends = self.mood['layers'], [*[start for start, _ in self.parts[1:]], self.last]
        for (start, level), end in zip(self.parts, ends):
            bar, at = 0, start
            while at < end - 0.01:
                now = level if level is not None else min(len(layers), 1 + bar // 2)
                if now == 0:
                    self.pad([self.mood['root'] + step for step in self.mood['chords'][bar % 4][1:4]], at, min(4, end - at), 0.1, 0.6, 0.8)
                for layer in layers[:now]:
                    self.bar(layer, at, bar, end - at, 0.08 + 0.92 * at / max(1, self.last) if now else 0.1, now)
                bar, at = bar + 1, at + 4
        tonic, left = [self.mood['root'] + step for step in self.mood['end']], self.beats - self.last
        self.pad(tonic, self.last, left + 2, 0.45 if self.name == 'tense' else 1.1, 0.85, 0.06)
        if self.name in {'drive', 'bright', 'night'}:
            time = span(1.6)
            self.put('drum', filtered(self.noise.standard_normal((len(time), 2)), high=3_800) * np.exp(-time * 3.8)[:, None], self.last, 0.07)
            self.kick(self.last, 0.85, self.name != 'bright')
        self.deep(tonic[0], self.last, left + 1, 0.7)
        if self.name in {'calm', 'playful', 'bright'}:
            for n, note in enumerate(tonic):
                self.ep(note + (12 if n > 3 else 0), self.last + n * 0.06, left, 0.6)
        if self.name in {'night', 'tense'}:
            self.tom(self.last, 31, 0.95)
        time, duck = np.arange(self.size) / RATE, np.ones(self.size)
        for at in self.kicks if self.mood['bpm'] >= 96 else []:
            part = (time > at - 0.006) & (time < at + 0.26)
            since = time[part] - at
            duck[part] = np.minimum(duck[part], np.where(since < 0, 1 + since / 0.006 * 0.0 - (since + 0.006) / 0.006 * 0.5, 0.5 + 0.5 * np.clip(since / 0.26, 0, 1) ** 0.8))
        keys, pad, low = (self.buses[name] * duck[:, None] for name in ('keys', 'pad', 'low'))
        wide = room(keys * 0.5 + pad * 0.55 + echo(keys, self.beat * 0.75) * 0.5, 2.6, self.noise)
        hall = room(self.buses['drum'] * (0.4 if self.name == 'tense' else 0.12), 1.7 if self.name == 'tense' else 0.7, self.noise)
        far, again = WET[self.name]
        hall += 0.15 * room(self.buses['dry'], 0.45, self.noise, 2_200) if self.name == 'tense' else 0
        mix = keys + echo(keys, self.beat * 0.75) * again + pad + low + self.buses['drum'] + self.buses['dry'] + wide * far + hall * 0.8
        return filtered(mix, low=13_500, high=28)[:int(self.seconds * RATE)]


def cue(before):
    def keep(make):
        CUES[make.__name__.rstrip('_')] = (make, before)
        return make
    return keep


def both(body, loud):
    return np.stack([body, body], 1) * loud


def bell(base, seconds, noise):
    time = span(seconds)
    return sum(loud * np.sin(2 * np.pi * base * part * time) * np.exp(-time * (2.2 + part * 2.4)) for part, loud in ((1, 1), (2.76, 0.28), (5.4, 0.1), (8.93, 0.03)) if base * part < 18_000) * np.minimum(1, time / 0.004)


@cue(0.38)
def whoosh(key, noise):
    time = span(0.95) / 0.95
    left, right = (noise_band(0.95, lambda at: 220 * 5 ** np.sin(np.pi * min(1, at * 1.1)), 1.05, noise) + 0.35 * noise_band(0.95, lambda at: 600 * 5 ** np.sin(np.pi * min(1, at * 1.1)), 0.85, noise) for _ in range(2))
    return np.stack([left * (1.1 - 0.7 * time), right * (0.4 + 0.7 * time)], 1) * (np.sin(np.pi * time ** 0.75) ** 2.2)[:, None] * 0.22


@cue(0.1)
def swish(key, noise):
    time = span(0.32) / 0.32
    return both(noise_band(0.32, lambda at: 800 + 2_400 * at, 0.6, noise) * np.sin(np.pi * time) ** 2, 0.2)


@cue(0)
def pop(key, noise):
    time = span(0.16)
    return both(swept((380 + 560 * np.minimum(1, time / 0.032)) * noise.uniform(0.9, 1.12)) * np.exp(-time * 34) * np.minimum(1, time / 0.001), 0.3)


@cue(0)
def tick(key, noise):
    time = span(0.06)
    tone = noise.uniform(0.9, 1.12)
    return both((np.sin(2 * np.pi * 950 * tone * time) + 0.45 * np.sin(2 * np.pi * 2_150 * tone * time)) * np.exp(-time * 190) * np.minimum(1, time / 0.0006), 0.3)


@cue(0)
def type_(key, noise):
    time = span(0.09)
    late = np.maximum(0, time - 0.013)
    body = noise_band(0.09, lambda at: 3_600 - 1_800 * at, 0.7, noise) * np.exp(-time * 420) * 0.8
    body += np.where(time > 0.013, (0.7 * np.sin(2 * np.pi * noise.uniform(400, 560) * late) + 0.5 * noise_band(0.09, lambda at: 1_300 - 600 * at, 0.8, noise)) * np.exp(-late * 150), 0)
    side = noise.uniform(0.4, 0.6)
    return np.stack([body * side, body * (1 - side)], 1) * 0.62


@cue(0)
def hit(key, noise):
    time = span(1.1)
    body = swept(47 + 135 * np.exp(-time * 32)) * np.exp(-time * 4.4) + 0.3 * noise_band(1.1, lambda at: 2_600 * 0.2 ** at, 0.9, noise) * np.exp(-time * 60) + 0.28 * swept(110 + 180 * np.exp(-time * 45)) * np.exp(-time * 12)
    return both(np.tanh(body * 1.8), 0.46)


@cue(0)
def boom(key, noise):
    time = span(2.6)
    body = np.tanh(2.3 * (swept(31 + 60 * np.exp(-time * 10)) * np.exp(-time * 1.8) + 0.35 * swept(45 + 95 * np.exp(-time * 60)) * np.exp(-time * 38)))
    rumble = noise_band(2.6, lambda at: 380 * 0.35 ** at, 0.9, noise) * np.exp(-time * 2.6) * 0.3
    return np.stack([body + rumble, body + np.roll(rumble, 90)], 1) * 0.46


@cue(1.7)
def rise(key, noise):
    time = span(1.8) / 1.8
    along = np.minimum(1, time * 1.8 / 1.7)
    seconds, sides = span(1.8), []
    for away in (2 ** (4 / 1_200), 2 ** (-4 / 1_200)):
        body = 0.6 * noise_band(1.8, lambda at: 220 * 11 ** min(1, at * 1.05), 0.55, noise) * along ** 2.6
        sides.append(body + 0.2 * (np.sin(2 * np.pi * key * 2 * away * seconds) + 0.6 * np.sin(2 * np.pi * key * 3 * away * seconds)) * along ** 3)
    return np.stack(sides, 1) * np.minimum(1, (1 - time) / 0.075)[:, None] * 0.34


@cue(0)
def shimmer(key, noise):
    out = np.zeros((int(2.4 * RATE), 2))
    for n, step in enumerate((0, 4, 7, 11, 14, 16, 19)):
        note, side = bell(key * 4 * 2 ** (step / 12), 1.6, noise), noise.uniform(0.25, 0.75)
        at = int((n * 0.042 + noise.uniform(0, 0.012)) * RATE)
        out[at:at + len(note)] += np.stack([note * side, note * (1 - side)], 1) * (1 - 0.07 * n)
    return out * 0.17


@cue(0)
def ding(key, noise):
    return both(bell(key * 4, 2.2, noise) + 0.4 * bell(key * 6, 2.2, noise), 0.17)


@cue(0)
def glitch(key, noise):
    parts = []
    for _ in range(11):
        time = span(noise.uniform(0.008, 0.024))
        edge = np.minimum(1, np.minimum(time, time[::-1]) / 0.0015)
        if noise.random() < 0.2:
            body = np.sin(2 * np.pi * noise.choice([160, 320, 640, 1_280]) * time + 3 * np.sin(2 * np.pi * noise.choice([90, 330]) * time))
        else:
            hold = int(noise.choice([6, 12, 24, 48]))
            body = 0.55 * np.repeat(noise.standard_normal(len(time) // hold + 1), hold)[:len(time)]
        parts.append(edge * body * noise.choice([0, 1, 1, 1]))
    body = np.concatenate(parts)
    return np.stack([body, np.roll(body, 60)], 1) * 0.18


def heard(path, seconds):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(path), '-ar', str(RATE), '-ac', '2', '-t', str(seconds), '/tmp/own.wav'], check=True)
    with wave.open('/tmp/own.wav') as file:
        return np.frombuffer(file.readframes(file.getnframes()), np.int16).reshape(-1, 2) / 32_768


def level(sound):
    parts = np.sqrt((sound[:len(sound) // 4_410 * 4_410].reshape(-1, 4_410, 2) ** 2).mean((1, 2))) if len(sound) > 8_820 else np.array([np.sqrt((sound ** 2).mean())])
    return max(1e-6, np.sqrt((parts[parts > parts.max() * 0.2] ** 2).mean()))


def compose(seconds, mood, cues, out, own=None, seed=7, voice=None, front=False):
    noise, size = np.random.default_rng(seed), int(seconds * RATE)
    mix = np.zeros((size, 2))
    if mood in MOODS:
        music = Band(seconds, mood, cues, seed).sound()
        mix += music * 0.155 / level(music)
    elif own:
        sound = heard(own, seconds)
        mix[:len(sound)] += sound[:size] * (0.2 if front else 0.16) / level(sound)
    root = pitch(MOODS.get(mood, MOODS['calm'])['root'] % 12 + 48)
    dry, wet = np.zeros((size + RATE * 3, 2)), np.zeros((size + RATE * 3, 2))
    for one in cues:
        if one['name'] in SILENT:
            continue
        make, before = CUES[one['name']]
        sound, at = make(root, noise) * float(one.get('volume') or 1), int((one['at'] - before) * RATE)
        sound, at = sound[max(0, -at):], max(0, at)
        if at < size:
            (dry if one['name'] in DRY else wet)[at:at + len(sound)] += sound[:len(dry) - at]
    mix += (dry + wet + 0.22 * room(wet, 1.4, noise, 2_200, 0.014))[:size]
    rest = seconds - plan(seconds, mood, cues)[0] * 60 / MOODS[mood]['bpm'] if mood in MOODS else 1.5
    fade = min(size, int(min(1.6, max(0.4, rest * 0.4)) * RATE))
    mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 1.5
    if voice is not None:
        said = np.zeros(size)
        said[:min(size, len(voice))] = voice[:size]
        window = int(0.08 * RATE)
        loud = np.convolve(np.abs(said), np.ones(window) / window, 'same')
        mix *= (1 - 0.6 * np.clip(loud / (loud.max() + 1e-9) * 6, 0, 1))[:, None]
        mix += said[:, None] * 0.3 / level(np.column_stack([said, said]))
    mix = np.tanh(mix * 1.12) * 0.93
    with wave.open(str(out), 'wb') as file:
        file.setnchannels(2)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes((np.clip(mix, -0.985, 0.985) * 32_767).astype(np.int16).tobytes())
