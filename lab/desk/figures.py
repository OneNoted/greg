from math import asin, atan, atan2, cos, degrees, hypot, inf, isinf, pi, radians, sin, tan

import matplotlib.pyplot as plt
import numpy as np
from matplotlib import patheffects
from matplotlib.patches import Circle, Polygon

INK, GREY, RED, GREEN, BLUE, VIOLET = '#111111', '#666666', '#b3261e', '#1b6e3c', '#2f55a4', '#6b4c9a'
GLASS, SOLID, PALE = '#dfe9f0', '#e6e3dc', '#f3f3f3'
SIZE = 15
WAYS = {'right': 0, 'up': 90, 'left': 180, 'down': 270}


def math(label):
    label = str(label)
    return f'${label}$' if label and '$' not in label and '°' not in label and (len(label) < 4 or any(sign in label for sign in '\\_^')) else label


class Board:
    def __init__(self, high=5.0, wide=10.0):
        self.wide, self.high, self.letters = wide, high, []
        self.figure = plt.figure(figsize=(7.2, 7.2 * high / wide), layout='none')
        self.axes = self.figure.add_axes((0, 0, 1, 1))
        self.axes.set_xlim(0, wide)
        self.axes.set_ylim(0, high)
        self.axes.set_aspect('equal')
        self.axes.axis('off')

    def text(self, at, said, colour=INK, ha='center', va='center', size=SIZE, weight='normal', turn=0):
        if not said:
            return
        if '$' in str(said) or ' ' not in str(said):
            self.letters.append(str(said).replace('$', ''))
        self.axes.text(*at, said, color=colour, ha=ha, va=va, fontsize=size, weight=weight, zorder=9, linespacing=1.15, rotation=turn, rotation_mode='anchor', path_effects=[patheffects.withStroke(linewidth=3.5, foreground='white')])

    def line(self, *points, colour=INK, width=1.6, style='-'):
        self.axes.plot(*zip(*points), color=colour, linewidth=width, linestyle=style, solid_capstyle='round', solid_joinstyle='round', zorder=4)

    def shape(self, points, fill=GLASS, edge=INK, width=1.4):
        self.axes.add_patch(Polygon(points, closed=True, facecolor=fill, edgecolor=edge, linewidth=width, zorder=2))

    def disc(self, at, radius, fill='white', edge=INK, width=1.4, z=3):
        self.axes.add_patch(Circle(at, radius, facecolor=fill, edgecolor=edge, linewidth=width, zorder=z))

    def dot(self, at, colour=INK, radius=0.06):
        self.disc(at, radius, colour, colour, z=6)

    def _head(self, tip, way, colour, size):
        side = (-way[1], way[0])
        self.axes.add_patch(Polygon([tip, *((tip[0] - size * way[0] + s * 0.38 * size * side[0], tip[1] - size * way[1] + s * 0.38 * size * side[1]) for s in (1, -1))], closed=True, facecolor=colour, edgecolor=colour, linewidth=0.5, zorder=5))

    def ray(self, *points, colour=INK, width=2.0, at=0.55, size=0.28, style='-'):
        self.line(*points, colour=colour, width=width, style=style)
        for a, b in zip(points, points[1:]):
            long = hypot(b[0] - a[0], b[1] - a[1])
            if long > 1.6 * size:
                way = ((b[0] - a[0]) / long, (b[1] - a[1]) / long)
                far = at * long + size / 2
                self._head((a[0] + far * way[0], a[1] + far * way[1]), way, colour, size)

    def arrow(self, start, end, label='', colour=INK, width=2.4, side='end', style='-', size=0.32, gap=0.3):
        long = hypot(end[0] - start[0], end[1] - start[1])
        way = ((end[0] - start[0]) / long, (end[1] - start[1]) / long)
        self.line(start, (end[0] - 0.7 * size * way[0], end[1] - 0.7 * size * way[1]), colour=colour, width=width, style=style)
        self._head(end, way, colour, size)
        if side == 'end':
            self.text((end[0] + gap * way[0], end[1] + gap * way[1]), math(label), colour, ha='left' if way[0] > 0.6 else 'right' if way[0] < -0.6 else 'center', va='bottom' if way[1] > 0.6 else 'top' if way[1] < -0.6 else 'center')
        else:
            turn = 1 if side == 'left' else -1
            self.text(((start[0] + end[0]) / 2 - turn * gap * way[1], (start[1] + end[1]) / 2 + turn * gap * way[0]), math(label), colour)

    def size(self, a, b, label, off=0.0, colour=INK, gap=0.27):
        long = hypot(b[0] - a[0], b[1] - a[1])
        way = ((b[0] - a[0]) / long, (b[1] - a[1]) / long)
        out = (-way[1] * off, way[0] * off)
        start, end = (a[0] + out[0], a[1] + out[1]), (b[0] + out[0], b[1] + out[1])
        if off:
            over = 1 + 0.12 / abs(off)
            for p in (a, b):
                self.line((p[0] + 0.12 * out[0] / abs(off), p[1] + 0.12 * out[1] / abs(off)), (p[0] + over * out[0], p[1] + over * out[1]), colour=GREY, width=0.8)
        head = min(0.24, long / 3.2)
        self.line(start, end, colour=colour, width=1.2)
        self._head(end, way, colour, head)
        self._head(start, (-way[0], -way[1]), colour, head)
        turn = 1 if off >= 0 else -1
        side = (-way[1] * turn, way[0] * turn)
        self.text(((start[0] + end[0]) / 2 + gap * side[0], (start[1] + end[1]) / 2 + gap * side[1]), math(label), colour, ha='left' if side[0] > 0.7 else 'right' if side[0] < -0.7 else 'center')

    def angle(self, at, start, end, label='', radius=0.7, colour=INK, gap=0.3):
        steps = np.radians(np.linspace(start, end, 40))
        self.line(*zip(at[0] + radius * np.cos(steps), at[1] + radius * np.sin(steps)), colour=colour, width=1.2)
        middle = radians((start + end) / 2)
        self.text((at[0] + (radius + gap) * cos(middle), at[1] + (radius + gap) * sin(middle)), math(label), colour)

    def square(self, at, one, two, size=0.25, colour=INK):
        a, b = radians(one), radians(two)
        p, q = (at[0] + size * cos(a), at[1] + size * sin(a)), (at[0] + size * cos(b), at[1] + size * sin(b))
        self.line(p, (p[0] + q[0] - at[0], p[1] + q[1] - at[1]), q, colour=colour, width=1.0)

    def note(self, at, said, to, colour=INK, ha='left'):
        self.line(at, to, colour=GREY, width=0.8)
        self.text((at[0] + (0.08 if ha == 'left' else -0.08), at[1]), said, colour, ha=ha)

    def into(self, at, radius=0.16, colour=GREY, z=4):
        for s in (1, -1):
            self.axes.plot([at[0] - radius, at[0] + radius], [at[1] - s * radius, at[1] + s * radius], color=colour, linewidth=1.3, zorder=z)

    def out(self, at, radius=0.06, colour=GREY):
        self.dot(at, colour, radius)

    def save(self, file, said=''):
        self.figure.savefig(file)
        plt.close(self.figure)
        letters = list(dict.fromkeys(self.letters))
        if said:
            print(f'{file} shows: {said}{" Letters and names on it: " + ", ".join(letters) + ". The page uses the same ones." if letters else ""}')


def _flip(first, second):
    return 'phase change of π' if second > first else 'no phase change'


def film(file='film.png', angle=30, n=(1.0, 1.38, 1.5), names=('air', 'coating', 'glass'), thickness='d', beams=('X', 'Y'), phase=True, foot=False):
    within, beyond = asin(n[0] * sin(radians(angle)) / n[1]), n[0] * sin(radians(angle)) / n[2]
    tilt, top, low, tall = radians(angle), 3.15, 1.45, 1.95
    deep = top - low
    a = (3.9, top)
    b, c = (a[0] + deep * tan(within), low), (a[0] + 2 * deep * tan(within), top)
    over = tall * tan(tilt)
    board = Board(5.55)
    board.shape([(0, low), (10, low), (10, top), (0, top)], GLASS, 'none')
    board.shape([(0, 0), (10, 0), (10, low), (0, low)], SOLID if n[2] > 1.05 else 'white', 'none')
    for y in (top, low):
        board.line((0, y), (10, y), colour=GREY, width=1.2)
    if angle < 8:
        x = 3.5
        board.ray((x, top + tall), (x, low), at=0.25)
        board.ray((x, low), (x, low - 1.1), colour=GREY)
        for aside, start, colour, name in ((0.55, top, RED, beams[0]), (1.1, low, GREEN, beams[1])):
            board.ray((x + aside, start), (x + aside, top + tall), colour=colour, at=0.7)
            board.dot((x + aside, start), colour)
            board.text((x + aside, top + tall + 0.22), name, colour, weight='bold')
        board.text((x - 0.15, top + tall + 0.22), 'light')
    else:
        board.ray((a[0] - over, top + tall), a)
        board.ray(a, (a[0] + over, top + tall), colour=RED)
        board.ray(a, b, c, colour=GREEN)
        board.ray(c, (c[0] + over, top + tall), colour=GREEN)
        if beyond < 1:
            board.ray(b, (b[0] + 1.1 * tan(asin(beyond)), low - 1.1), colour=GREY)
        board.line((a[0], top - 0.9), (a[0], top + 1.15), colour=GREY, width=1.0, style=':')
        board.text((a[0] - over, top + tall + 0.22), 'light', INK)
        board.text((a[0] + over, top + tall + 0.22), beams[0], RED, weight='bold')
        board.text((c[0] + over, top + tall + 0.22), beams[1], GREEN, weight='bold')
    for y, name, index in ((top + 0.32, names[0], n[0]), ((top + low) / 2, names[1], n[1]), (low - 0.35, names[2], n[2])):
        board.text((0.2, y), f'{name}, $n = {index:g}$', ha='left', size=13.5)
    board.size((6.75, low), (6.75, top), thickness, gap=-0.25)
    if phase:
        board.text((7.15, top + 0.32), f'{beams[0]}: {_flip(n[0], n[1])}', RED, ha='left', size=13.5)
        board.text((7.15, low + 0.32), f'{beams[1]}: {_flip(n[1], n[2])}', GREEN, ha='left', size=13.5)
    if foot:
        along = (c[0] - a[0]) * sin(tilt)
        d = (a[0] + along * sin(tilt), top + along * cos(tilt))
        board.line(c, d, style='--', width=1.2)
        for point, letter, by in ((a, 'A', (-0.22, -0.25)), (b, 'B', (0, -0.28)), (c, 'C', (0.25, -0.25)), (d, 'D', (-0.25, 0.1))):
            board.dot(point)
            board.text((point[0] + by[0], point[1] + by[1]), letter, size=13.5)
    board.save(file, f'one beam of light comes in from {names[0]}. At the top surface a part is reflected ({beams[0]}, {_flip(n[0], n[1])}), the rest goes through the {names[1]}, is reflected at the bottom surface ({_flip(n[1], n[2])}) and leaves as {beams[1]}, parallel to {beams[0]}. {"They are drawn side by side but lie on top of each other: the light comes straight down, and" if angle < 8 else "The slant is only there to tell the beams apart: the formulas are for light that comes straight down, where"} the optical path difference is 2 × n × {thickness}.')
    return {'angle_inside': degrees(within), 'optical_path_difference_in_thicknesses': 2 * n[1] * cos(within)}


def wedge(file='wedge.png', length='l', gap='d', at='t', spacing=r'\Delta x', spacer='thin wire', plates=('upper glass plate', 'lower glass plate'), fringes=True, rays=True, dark=8):
    low = 2.15 if fringes else 0.95
    left, thick, slope = 0.55, 0.42, radians(8.5)
    contact, wire = (left, low + thick), 8.35
    r = (wire - left) * tan(slope / 2)
    board = Board(low + 4.05)
    end = 9.0
    along, up = (cos(slope), sin(slope)), (-sin(slope), cos(slope))
    far = (end - left) / cos(slope)
    face = lambda x: contact[1] + (x - left) * tan(slope)
    corner = lambda s, t: (contact[0] + s * along[0] + t * up[0], contact[1] + s * along[1] + t * up[1])
    board.shape([(left, low), (end, low), (end, contact[1]), contact], GLASS)
    board.shape([corner(0, 0), corner(far, 0), corner(far, thick), corner(0, thick)], GLASS)
    board.disc((wire, contact[1] + r), r, '#8a8a8a')
    board.size((end + 0.45, contact[1]), (end + 0.45, contact[1] + 2 * r), gap, gap=-0.22)
    for y in (contact[1], contact[1] + 2 * r):
        board.line((wire if y > contact[1] else end, y), (end + 0.6, y), colour=GREY, width=0.8)
    board.size((left, low), (wire, low), length, off=-0.38)
    board.text((0.85, low + thick / 2 - 0.02), plates[1], ha='left', size=12.5)
    board.text(corner(0.32, thick / 2 - 0.02), plates[0], ha='left', size=12.5, turn=degrees(slope))
    board.text((6.3, contact[1] + 0.33), 'air', size=13.5)
    board.note((7.2, face(7.2) + 1.25), spacer, (wire - 0.3 * r, contact[1] + 1.4 * r), ha='right')
    if rays:
        x, high = 4.35, low + 3.72
        first, second = (x + 0.32, face(x + 0.32)), (x + 0.64, contact[1])
        board.ray((x, high), (x, contact[1]), at=0.24)
        board.ray(first, (first[0], high), colour=RED, at=0.62)
        board.ray(second, (second[0], high), colour=GREEN, at=0.72)
        for spot, colour in ((first, RED), (second, GREEN)):
            board.dot(spot, colour)
        board.text((x - 0.15, high - 0.1), 'light', ha='right')
        board.text((second[0] + 0.25, high - 0.12), 'reflected at the upper plate: no phase change', RED, ha='left', size=12.5)
        board.text((second[0] + 0.25, high - 0.52), 'reflected at the lower plate: phase change of π', GREEN, ha='left', size=12.5)
    if at:
        board.size((3.7, contact[1]), (3.7, face(3.7)), at, gap=0.2)
    if fringes:
        across = np.linspace(0, 1, 1600)
        bright = np.sin(pi * dark * across) ** 2
        board.axes.imshow(np.tile(1 - 0.85 * (1 - bright), (2, 1)), cmap='gray', vmin=0, vmax=1, extent=(left, wire, 0.72, 1.32), aspect='auto', zorder=3)
        board.line((left, 0.72), (wire, 0.72), (wire, 1.32), (left, 1.32), (left, 0.72), width=1.0)
        step = (wire - left) / dark
        board.size((left + 3 * step, 0.72), (left + 4 * step, 0.72), spacing, off=-0.2)
        board.text((wire + 0.15, 1.02), 'seen from\nabove', ha='left', size=12.5)
        board.axes.set_aspect('equal')
        board.axes.set_xlim(0, 10)
        board.axes.set_ylim(0, board.high)
    board.save(file, f'the lower glass plate lies flat, the upper one is tilted, both have a thickness. They touch on the left, and on the right a {spacer} of diameter {gap} holds them apart. {length} runs along the flat plate from the line of contact to the {spacer}. The light comes straight down; one part is reflected at the lower face of the upper plate (glass to air, no phase change), the other at the upper face of the lower plate (air to glass, phase change of π). They are drawn side by side but lie on top of each other, and the angle is drawn far too large.{f" Below are the fringes from above: evenly spaced by {spacing}, and dark at the line of contact." if fringes else ""}')
    return {'spacing': f'{spacing} = lambda {length} / (2 {gap})'}


def microscope(file='microscope.png', spacer='thin wire', source='sodium light'):
    board, x, low = Board(7.6), 4.6, 0.75
    left, thick, slope = 2.0, 0.26, radians(5)
    contact, wire, end = (left, low + thick), 7.0, 7.45
    r = (wire - left) * tan(slope / 2)
    along, up = (cos(slope), sin(slope)), (-sin(slope), cos(slope))
    corner = lambda s, t: (contact[0] + s * along[0] + t * up[0], contact[1] + s * along[1] + t * up[1])
    far = (end - left) / cos(slope)
    board.shape(block(left, low, end - left, thick), GLASS)
    board.shape([corner(0, 0), corner(far, 0), corner(far, thick), corner(0, thick)], GLASS)
    board.disc((wire, contact[1] + r), r, '#8a8a8a')
    middle, top = 3.05, 4.4
    board.ray((1.3, middle), (x, middle), at=0.5)
    board.ray((x - 0.05, middle), (x - 0.05, contact[1] + 0.02), at=0.42)
    board.ray((x + 0.05, contact[1] + 0.02), (x + 0.05, top), at=0.82, colour=RED)
    board.shape([(x - 0.75 - 0.05, middle + 0.75 - 0.05), (x - 0.75 + 0.05, middle + 0.75 + 0.05), (x + 0.75 + 0.05, middle - 0.75 + 0.05), (x + 0.75 - 0.05, middle - 0.75 - 0.05)], GLASS)
    board.shape([(x - 0.22, top), (x + 0.22, top), (x + 0.42, top + 0.3), (x + 0.42, top + 2.0), (x - 0.42, top + 2.0), (x - 0.42, top + 0.3)], PALE)
    board.arrow((x, top + 2.35), (x + 1.1, top + 2.35), size=0.24, width=1.6)
    board.arrow((x, top + 2.35), (x - 1.1, top + 2.35), size=0.24, width=1.6)
    view, wide = (7.9, top + 1.35), 1.0
    for n in range(-4, 5):
        middle_of = view[0] + n * 0.24
        half = 0.06
        edges = [min(max(e, view[0] - wide), view[0] + wide) for e in (middle_of - half, middle_of + half)]
        if edges[0] < edges[1]:
            tall = [max(0, wide ** 2 - (e - view[0]) ** 2) ** 0.5 for e in edges]
            board.shape([(edges[0], view[1] - tall[0]), (edges[0], view[1] + tall[0]), (edges[1], view[1] + tall[1]), (edges[1], view[1] - tall[1])], '#7d7d7d', 'none')
    board.axes.add_patch(Circle(view, wide, facecolor='none', edgecolor=INK, linewidth=1.4, zorder=5))
    board.line((view[0] - 0.7, view[1]), (view[0] + 0.7, view[1]), width=1.2)
    board.line((view[0], view[1] - 0.7), (view[0], view[1] + 0.7), width=1.2)
    for y in (1, -1):
        board.line((x + 0.42, top + 1.7), (view[0] - 0.55, view[1] + y * 0.83), colour=GREY, width=0.9, style='--')
    board.text((1.2, middle), source, ha='right') if len(source) < 6 else board.text((1.3, middle + 0.3), source, ha='left')
    board.note((x + 1.5, middle + 0.35), 'beam splitter at 45°', (x + 0.45, middle - 0.35))
    board.text((x - 0.6, top + 1.15), 'travelling\nmicroscope', ha='right')
    board.text((view[0], view[1] - 1.3), 'what it sees')
    board.note((1.7, 1.75), 'glass plates', corner(0.7, thick * 0.7), ha='right')
    board.note((wire + 1.0, contact[1] + 0.55), spacer, (wire + 0.6 * r, contact[1] + 1.4 * r))
    board.text((left, 0.42), 'line of contact', size=13)
    board.save(file, f'{source} comes from the left, a part of it is reflected straight down by the beam splitter at 45° onto the air wedge between the two glass plates, which a {spacer} holds apart. The light that both faces of the air gap reflect goes straight up through the beam splitter into the travelling microscope, which moves sideways across the fringes and sees them as evenly spaced bars, parallel to the line of contact, with cross-wires.')


def slits(file='slits.png', separation='d', distance='D', spacing=r'\Delta x', order=1):
    board, middle, wall, screen, apart, step = Board(5.6), 2.95, 2.3, 7.7, 1.1, 0.86
    top, bottom, p = (wall, middle + apart / 2), (wall, middle - apart / 2), (screen, middle + order * step)
    for x in np.arange(0.35, wall - 0.2, 0.32):
        board.line((x, 1.35), (x, 4.55), colour=GREY, width=0.9)
    board.arrow((0.35, 4.95), (1.75, 4.95), size=0.24, width=1.6)
    board.text((0.35, 5.3), 'light', ha='left')
    for low, high in ((0.75, bottom[1] - 0.09), (bottom[1] + 0.09, top[1] - 0.09), (top[1] + 0.09, 5.15)):
        board.shape([(wall - 0.05, low), (wall + 0.05, low), (wall + 0.05, high), (wall - 0.05, high)], INK)
    board.line((wall, middle), (screen, middle), colour=GREY, width=1.0, style='--')
    board.ray(top, p, colour=RED)
    board.ray(bottom, p, colour=GREEN)
    near, far = hypot(p[0] - top[0], p[1] - top[1]), hypot(p[0] - bottom[0], p[1] - bottom[1])
    foot = (bottom[0] + (far - near) / far * (p[0] - bottom[0]), bottom[1] + (far - near) / far * (p[1] - bottom[1]))
    board.line(bottom, foot, colour=VIOLET, width=4.5)
    board.line(top, foot, style='--', width=1.1)
    board.note((3.5, 1.45), f'path difference = {"" if order == 1 else order}λ', ((bottom[0] + foot[0]) / 2, (bottom[1] + foot[1]) / 2), VIOLET)
    board.size((wall - 0.3, top[1]), (wall - 0.3, bottom[1]), separation, gap=-0.24)
    board.size((wall, 0.75), (screen, 0.75), distance, off=-0.18)
    heights = np.linspace(0.95, 4.95, 900)
    bright = np.cos(pi * (heights - middle) / step) ** 2
    board.axes.imshow(bright[::-1, None].repeat(2, 1), cmap='gray', vmin=0, vmax=1, extent=(screen, screen + 0.55, 0.95, 4.95), aspect='auto', zorder=3)
    board.line((screen, 0.75), (screen, 5.15), width=2.2)
    board.axes.set_xlim(0, 10)
    board.axes.set_ylim(0, board.high)
    board.axes.set_aspect('equal')
    board.dot(p, INK, 0.07)
    board.text((screen - 0.16, p[1] + 0.3), 'P')
    board.size((screen + 0.85, middle + step), (screen + 0.85, middle), spacing, gap=0.2)
    for y in (middle, middle + step):
        board.line((screen + 0.55, y), (screen + 1.0, y), colour=GREY, width=0.8)
    board.text((screen + 0.7, middle - 0.12), 'central\nbright fringe', ha='left', va='top', size=12)
    board.text((screen, 5.38), 'screen', size=13.5)
    board.save(file, f'plane waves meet two slits, {separation} apart. The two waves meet at P on the screen, {distance} away, in the {["central", "first", "second", "third"][order]} bright fringe, where the path difference is {order}λ. The fringes are evenly spaced by {spacing}, and the central one is bright.')
    return {'spacing': f'{spacing} = lambda {distance} / {separation}'}


def _wobble(board, a, b, dots, bars, colour):
    long = hypot(b[0] - a[0], b[1] - a[1])
    way = ((b[0] - a[0]) / long, (b[1] - a[1]) / long)
    marks = [(0.18 + 0.64 * n / 5) for n in range(6)]
    for n, part in enumerate(marks):
        at = (a[0] + part * (b[0] - a[0]), a[1] + part * (b[1] - a[1]))
        if n % 2 == 0 and dots:
            board.dot(at, colour, 0.075)
        if n % 2 and bars:
            half = 0.3 * bars
            ends = [(at[0] - s * half * way[1], at[1] + s * half * way[0]) for s in (1, -1)]
            board.line(*ends, colour=colour, width=1.3)
            for s, tip in zip((1, -1), ends):
                board._head(tip, (-s * way[1], s * way[0]), colour, 0.15)


def brewster(file='brewster.png', n=1.5, names=('air', 'glass'), angle='i_p', refracted='r'):
    polar = atan(n)
    inner = pi / 2 - polar
    board, o, tall = Board(5.6), (4.6, 2.7), 2.35
    board.shape([(0, 0), (10, 0), (10, o[1]), (0, o[1])], GLASS, 'none')
    board.line((0, o[1]), (10, o[1]), colour=GREY, width=1.3)
    board.line((o[0], 0.35), (o[0], 5.2), colour=GREY, width=1.0, style=':')
    long = 3.9
    start, back = (o[0] - long * sin(polar), o[1] + long * cos(polar)), (o[0] + long * sin(polar), o[1] + long * cos(polar))
    down = (o[0] + 2.8 * sin(inner), o[1] - 2.8 * cos(inner))
    board.ray(start, o, at=0.5, width=1.8)
    board.ray(o, back, at=0.5, width=1.8, colour=RED)
    board.ray(o, down, at=0.5, width=1.8, colour=GREEN)
    _wobble(board, start, o, True, 1, INK)
    _wobble(board, o, back, True, 0, RED)
    _wobble(board, o, down, True, 1, GREEN)
    board.angle(o, 90, 90 + degrees(polar), angle, 0.75)
    board.angle(o, 90 - degrees(polar), 90, angle, 0.75)
    board.angle(o, 270, 270 + degrees(inner), refracted, 0.85)
    board.square(o, 90 - degrees(polar), 270 + degrees(inner), 0.32)
    board.text((start[0] + 0.15, start[1] + 0.35), 'unpolarised', ha='left')
    board.text((back[0], back[1] + 0.35), 'plane-polarised', RED)
    board.text((down[0] + 0.25, down[1] + 0.25), 'partly polarised', GREEN, ha='left')
    board.text((0.2, o[1] + 0.3), names[0], ha='left', size=13.5)
    board.text((0.2, o[1] - 0.32), f'{names[1]}, $n = {n:g}$', ha='left', size=13.5)
    board.save(file, f'unpolarised light meets {names[1]} at the Brewster angle, {degrees(polar):.1f}°. The reflected and the refracted ray are at right angles. The reflected ray is polarised at right angles to the page (dots only), the refracted ray is partly polarised.')
    return {'i_p': degrees(polar), 'r': degrees(inner)}


def _edges(body):
    points = body['shape']
    return list(zip(points, points[1:] + points[:1]))


def _inside(point, points):
    x, y, found = *point, False
    for (x1, y1), (x2, y2) in zip(points, points[1:] + points[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            found = not found
    return found


def trace(file='rays.png', bodies=(), beams=(), outside=1.0, high=5.5, angles=True, most=6):
    board = Board(high)
    bodies = [{**body, 'shape': [tuple(map(float, p)) for p in body['shape']]} for body in bodies]
    for body in bodies:
        board.shape(body['shape'], GLASS)
    index = lambda p: next((body['n'] for body in bodies if _inside(p, body['shape'])), outside)
    told, placed, walked = [], [], []
    for number, beam in enumerate(beams):
        at, turn = tuple(map(float, beam['start'])), radians(beam['angle'])
        way, colour = (cos(turn), sin(turn)), beam.get('colour', [INK, RED, GREEN, BLUE][number % 4])
        if beam.get('label'):
            board.text((at[0], at[1] + 0.25), beam['label'], colour)
        for hop in range(most + 1):
            best = None
            for body in bodies:
                for (x1, y1), (x2, y2) in _edges(body):
                    ex, ey = x2 - x1, y2 - y1
                    cross = way[0] * ey - way[1] * ex
                    if abs(cross) < 1e-12:
                        continue
                    far = ((x1 - at[0]) * ey - (y1 - at[1]) * ex) / cross
                    part = ((x1 - at[0]) * way[1] - (y1 - at[1]) * way[0]) / cross
                    if far > 1e-6 and -1e-9 <= part <= 1 + 1e-9 and (best is None or far < best[0]):
                        best = (far, (-ey / hypot(ex, ey), ex / hypot(ex, ey)))
            edge = min(((10 - at[0]) if way[0] > 0 else -at[0]) / way[0] if way[0] else inf, ((high - at[1]) if way[1] > 0 else -at[1]) / way[1] if way[1] else inf)
            if best is None or best[0] > edge or hop == most:
                board.ray(at, (at[0] + edge * way[0], at[1] + edge * way[1]), colour=colour)
                walked.append((at, (at[0] + edge * way[0], at[1] + edge * way[1])))
                break
            far, normal = best
            hit = (at[0] + far * way[0], at[1] + far * way[1])
            board.ray(at, hit, colour=colour)
            walked.append((at, hit))
            if normal[0] * way[0] + normal[1] * way[1] > 0:
                normal = (-normal[0], -normal[1])
            before, behind = index((hit[0] - 1e-4 * way[0], hit[1] - 1e-4 * way[1])), index((hit[0] - 1e-4 * normal[0], hit[1] - 1e-4 * normal[1]))
            c1 = -(normal[0] * way[0] + normal[1] * way[1])
            s1 = (max(0, 1 - c1 * c1)) ** 0.5
            s2 = before * s1 / behind
            total = s2 > 1
            if total:
                new = (way[0] + 2 * c1 * normal[0], way[1] + 2 * c1 * normal[1])
            else:
                ratio, c2 = before / behind, (1 - s2 * s2) ** 0.5
                new = (ratio * way[0] + (ratio * c1 - c2) * normal[0], ratio * way[1] + (ratio * c1 - c2) * normal[1])
            one, two = degrees(asin(min(1, s1))), degrees(asin(s1 if total else s2))
            told.append(f'at ({hit[0]:.2f}, {hit[1]:.2f}) {one:.1f}° to the normal in n = {before:g}, then {"totally reflected at " if total else ""}{two:.1f}°{"" if total else f" in n = {behind:g}"}')
            if angles and s1 > 0.02:
                board.line((hit[0] - 0.75 * normal[0], hit[1] - 0.75 * normal[1]), (hit[0] + 0.75 * normal[0], hit[1] + 0.75 * normal[1]), colour=GREY, width=1.0, style=':')
                for base, to, value in ((normal, (-way[0], -way[1]), one), (normal if total else (-normal[0], -normal[1]), new, two)):
                    start = degrees(atan2(base[1], base[0]))
                    swing = (degrees(atan2(to[1], to[0])) - start + 180) % 360 - 180
                    middle = radians(start + swing / 2)
                    spot = lambda gap: (hit[0] + (0.45 + gap) * cos(middle), hit[1] + (0.45 + gap) * sin(middle))
                    gap = next((gap for gap in (0.28, 0.42) if all(hypot(spot(gap)[0] - x, spot(gap)[1] - y) > 0.5 for x, y in placed)), 0.28)
                    placed.append(spot(gap))
                    board.angle(hit, start, start + swing, '', 0.45, colour)
                    board.text(spot(gap), f'{value:.0f}°', colour, size=12.5)
            at, way = hit, new
    lines = [np.linspace(a, b, 40) for a, b in walked]
    taken = np.concatenate([*lines, np.array(placed or [(-9, -9)])]) if lines else np.array([(-9, -9)])
    for body in bodies:
        points = np.array(body['shape'])
        low, top = points.min(axis=0), points.max(axis=0)
        free = [(x, y) for x in np.linspace(low[0], top[0], 40) for y in np.linspace(low[1], top[1], 24) if all(_inside((x + side, y + up), body['shape']) for side in (-0.95, 0.95) for up in (-0.2, 0.2))]
        spot = max(free, key=lambda p: min(2.5, np.min(np.hypot((taken[:, 0] - p[0]) / 1.6, taken[:, 1] - p[1])))) if free else points.mean(axis=0)
        board.text(body.get('label_at', spot), f'{body.get("name", "")}{", " if body.get("name") else ""}$n = {body["n"]:g}$', size=13.5)
    board.save(file, 'rays worked out with the law of refraction: ' + '; '.join(told) + '.')
    return told


def block(x, y, wide, high):
    return [(x, y), (x + wide, y), (x + wide, y + high), (x, y + high)]


def prism(x, y, side, apex=60):
    return [(x, y), (x + side, y), (x + side / 2, y + side / 2 / tan(radians(apex / 2)))]


def lens(file='lens.png', f=10.0, u=25.0, h=4.0, names=('object', 'image')):
    if u == f:
        raise ValueError('With the object exactly at F the rays leave parallel and there is no image')
    v = 1 / (1 / f - 1 / u)
    if isinf(v):
        raise ValueError('There is no image')
    m, reach = -v / u, 2 * abs(f)
    left, right = -max(u, reach, abs(min(v, 0))) * 1.1, max(v, reach) * 1.14
    deep = max(abs(h), abs(m * h)) * 1.3
    board = Board(5.2)
    x, y = lambda a: 10 * (a - left) / (right - left), lambda b: 2.6 + 2.3 * b / deep
    at = lambda a, b: (x(a), y(b))
    board.line(at(left, 0), at(right, 0), colour=GREY, width=1.2)
    lenses = np.linspace(-1, 1, 40)
    bulge = (0.22 * (1 - lenses ** 2)) if f > 0 else (0.07 + 0.16 * lenses ** 2)
    board.shape([(x(0) + w, 2.6 + 2.3 * t) for w, t in zip(bulge, lenses)] + [(x(0) - w, 2.6 + 2.3 * t) for w, t in zip(bulge[::-1], lenses[::-1])], GLASS)
    board.line(at(0, -deep), at(0, deep), colour=GREY, width=0.8, style=':')
    for a, name in ((-reach, '2F'), (-abs(f), 'F'), (abs(f), 'F'), (reach, '2F')):
        board.dot(at(a, 0))
        board.text((x(a), 2.6 - 0.3), name, size=13.5)
    tip, image = (-u, h), (v, m * h)
    for height, colour in ((h, RED), (0.0, GREEN), (-f * h / (u - f), BLUE)):
        if abs(height) > deep:
            continue
        board.ray(at(*tip), at(0, height), colour=colour, width=1.7)
        slope = (image[1] - height) / image[0]
        end = min([right, *((s * deep - height) / slope for s in (1, -1) if slope and (s * deep - height) / slope > 0)])
        board.ray(at(0, height), at(end, height + slope * end), colour=colour, width=1.7)
        if v < 0:
            board.line(at(0, height), at(*image), colour=colour, width=1.1, style='--')
    for (a, b), name, colour in ((tip, names[0], INK), (image, names[1], VIOLET)):
        board.arrow(at(a, 0), at(a, b), colour=colour, width=3)
        board.text((x(a), y(b) + (0.26 if b > 0 else -0.26)), name, colour)
    board.save(file, f'the image is {"real and inverted, on the other side" if v > 0 else "virtual and upright, on the same side"}, {abs(m):.2f} times as high, {abs(v):.3g} from the lens. Real rays are solid, their backward extensions dashed. Heights and lengths have different scales.')
    return {'image_distance': v, 'magnification': m}


def _way(direction, slope):
    named = {**WAYS, 'normal': 90 + slope, 'uphill': slope, 'downhill': 180 + slope}
    return named[direction] if isinstance(direction, str) else float(direction)


def forces(file='forces.png', forces=(), body='block', slope=0, components=False, resultant='', angle='', longest=2.0, label=''):
    lean, angle = radians(slope), angle or (r'\theta' if components else f'{slope:g}°')
    sizes = [size for _, size, _ in forces]
    scale = longest / max(sizes)
    total = [sum(size * turn(radians(_way(way, slope))) for _, size, way in forces) for turn in (cos, sin)]
    reach = [[size * scale * turn(radians(_way(way, slope))) for _, size, way in forces] + [0, scale * total[n] if resultant else 0] for n, turn in enumerate((cos, sin))]
    base = 0.6 if body != 'point' else 0
    half = {'block': 0.5, 'ball': 0.55, 'car': 0.55, 'point': 0.0}[body]
    below, above = max(1.0, -min(reach[1]) + 0.75), max(1.0, max(reach[1]) + 0.75)
    if slope and body != 'point':
        long, run = 8.4, 8.4 * cos(lean)
        start, rise = ((10 - run) / 2, 0.35), 8.4 * sin(lean)
        part = 0.56
        foot = (start[0] + part * run, start[1] + part * rise)
        centre = (foot[0] - half * sin(lean), foot[1] + half * cos(lean))
        lift = max(0, below - centre[1])
        start, foot, centre = (start[0], start[1] + lift), (foot[0], foot[1] + lift), (centre[0], centre[1] + lift)
        board = Board(max(start[1] + rise + 0.3, centre[1] + above))
        board.shape([start, (start[0] + run, start[1]), (start[0] + run, start[1] + rise)], SOLID)
        board.angle(start, 0, slope, angle, 1.3)
    else:
        centre = (5.0, max(below, base + 0.6))
        board = Board(centre[1] + above)
        if body != 'point':
            board.shape(block(1.2, centre[1] - half - 0.22, 7.6, 0.22), SOLID)
    along, up = (cos(lean), sin(lean)), (-sin(lean), cos(lean))
    corner = lambda a, b: (centre[0] + a * along[0] + b * up[0], centre[1] + a * along[1] + b * up[1])
    if body == 'block':
        board.shape([corner(-0.75, -half), corner(0.75, -half), corner(0.75, half), corner(-0.75, half)], PALE)
    elif body == 'ball':
        board.disc(centre, half, PALE)
    elif body == 'car':
        board.shape([corner(a, b) for a, b in ((-0.85, -0.3), (0.85, -0.3), (0.85, 0.12), (0.55, 0.17), (0.4, 0.55), (-0.4, 0.55), (-0.55, 0.17), (-0.85, 0.12))], PALE)
        for a in (-0.6, 0.6):
            board.shape([corner(a - 0.16, -half), corner(a + 0.16, -half), corner(a + 0.16, -0.2), corner(a - 0.16, -0.2)], '#444444')
    if label:
        board.text(corner(-0.45 if body == 'block' else 0, 0.27 if body == 'block' else 0.3), math(label), size=12.5)
    used = {}
    for n, (name, size, way) in enumerate(forces):
        turn = radians(_way(way, slope))
        same = used.setdefault(round(degrees(turn)) % 360, [])
        aside = 0.22 * len(same)
        same.append(name)
        begin = (centre[0] - aside * sin(turn), centre[1] + aside * cos(turn))
        board.arrow(begin, (begin[0] + size * scale * cos(turn), begin[1] + size * scale * sin(turn)), name, [RED, BLUE, GREEN, VIOLET, INK][n % 5])
        if components and way == 'down' and slope:
            down, press = size * scale * sin(lean), size * scale * cos(lean)
            board.arrow(centre, corner(-down, 0), '', GREY, 1.8, style='--', size=0.24)
            board.arrow(centre, corner(0, -press), '', GREY, 1.8, style='--', size=0.24)
            board.text(corner(-down - 0.15, 0.36), math(rf'{name}\,\sin {angle}'), GREY, ha='right')
            board.text(corner(0.25, -press - 0.1), math(rf'{name}\,\cos {angle}'), GREY, ha='left')
            board.angle(centre, 270, 270 + slope, angle, 0.95, GREY)
    net = hypot(*total)
    if resultant and net > 1e-6 * max(sizes):
        board.arrow(centre, (centre[0] + total[0] * scale, centre[1] + total[1] * scale), resultant, INK, 3.4, style='--')
    board.dot(centre)
    balance = 'they balance' if net < 0.01 * max(sizes) else f'the resultant is {net:.3g} at {degrees(atan2(total[1], total[0])) % 360:.0f}° (0° is to the right, 90° up)'
    board.save(file, f'{", ".join(f"{name} = {size:.3g} at {_way(way, slope) % 360:.0f}°" for name, size, way in forces)}, drawn to scale from the centre of the body: {balance}.{" The dashed arrows are the components of " + next(name for name, _, way in forces if way == "down") + ", not extra forces." if components and slope else ""}')
    return {'resultant': net, 'direction': degrees(atan2(total[1], total[0])) % 360 if net else None}


def conical(file='conical.png', angle=30, length='l', radius='r', tension='T', weight='mg', turn=r'\theta'):
    lean, long = radians(angle), 4.4
    top = (4.6, 6.0)
    bob = (top[0] + long * sin(lean), top[1] - long * cos(lean))
    centre = (top[0], bob[1])
    board = Board(6.5)
    board.shape(block(top[0] - 1.4, top[1], 2.8, 0.22), SOLID)
    around = np.linspace(0, 2 * pi, 120)
    r = bob[0] - centre[0]
    board.line(*zip(centre[0] + r * np.cos(around), centre[1] + 0.24 * r * np.sin(around)), colour=GREY, width=1.2, style='--')
    board.line(top, centre, colour=GREY, width=1.0, style=':')
    board.line(top, bob)
    board.size(centre, bob, radius, gap=0.24)
    board.angle(top, 270, 270 + angle, turn, 1.0)
    board.text((top[0] + 0.45 * long * sin(lean) + 0.28, top[1] - 0.45 * long * cos(lean) + 0.18), math(length))
    pull, heavy = 1.35 / cos(lean), 1.35
    board.arrow(bob, (bob[0] - pull * sin(lean), bob[1] + pull * cos(lean)), '', RED)
    board.text((bob[0] - pull * sin(lean) - 0.3, bob[1] + pull * cos(lean) - 0.12), math(tension), RED)
    board.arrow(bob, (bob[0], bob[1] - heavy), weight, BLUE, side='right', gap=-0.42)
    board.disc(bob, 0.2, '#444444', z=6)
    board.save(file, f'the bob goes round in a horizontal circle of radius {radius}. Only two forces act on it: the tension {tension} along the string and the weight {weight}. The vertical part of {tension} balances {weight}, and the horizontal part points to the centre and is the centripetal force.')
    return {'tan': f'tan({turn}) = v^2 / ({radius} g)'}


def circle(file='circle.png', radius='r', speed='v', force='F', centre='', body='', angle=35, clockwise=False, field='', charge=0):
    board, o, r = Board(5.8), (4.6, 2.9), 2.0
    if field:
        clockwise = (charge > 0) == (field == 'out')
        for x in np.arange(0.5, 9.0, 0.95):
            for y in np.arange(0.4, 5.6, 0.95):
                (board.into if field == 'in' else board.out)((x, y), colour='#a8a8a8')
        board.text((9.45, 5.2), '$B$', GREY)
    around = np.linspace(0, 2 * pi, 200)
    board.line(*zip(o[0] + r * np.cos(around), o[1] + r * np.sin(around)), colour=GREY, width=1.3, style='--')
    turn = radians(angle)
    at, sense = (o[0] + r * cos(turn), o[1] + r * sin(turn)), -1 if clockwise else 1
    board.dot(o)
    board.text((o[0] - 0.25, o[1] - 0.28), centre)
    other = radians(angle + 200)
    board.size(o, (o[0] + r * cos(other), o[1] + r * sin(other)), radius)
    board.arrow(at, (at[0] - sense * 1.6 * sin(turn), at[1] + sense * 1.6 * cos(turn)), speed, BLUE)
    board.arrow(at, (at[0] - 1.25 * cos(turn), at[1] - 1.25 * sin(turn)), force, RED, side='left' if sense > 0 else 'right')
    board.disc(at, 0.24 if charge else 0.17, 'white' if charge else '#444444', z=6)
    if charge:
        board.axes.text(*at, '+' if charge > 0 else '−', ha='center', va='center', fontsize=15, zorder=10)
    if body:
        board.text((at[0] + 0.5 * cos(turn), at[1] + 0.5 * sin(turn)), math(body))
    told = f' The field points {"into" if field == "in" else "out of"} the page and the charge is {"positive" if charge > 0 else "negative"}.' if field else ''
    board.save(file, f'motion in a circle, {"clockwise" if clockwise else "anticlockwise"}. {speed} is along the tangent, {force} points to the centre and is at right angles to {speed}.{told}')
    return {'clockwise': clockwise}


def _follow(flow, start, sense, box, sinks, most=6000):
    path, at = [start], np.array(start, float)
    for _ in range(most):
        step = 0.035 * max(1, hypot(at[0] - 5, at[1] - 2.75) / 6)
        half = at + 0.5 * step * sense * _unit(flow(*at))
        at = at + step * sense * _unit(flow(*half))
        path.append(tuple(at))
        if not (box[0] < at[0] < box[1] and box[2] < at[1] < box[3]):
            break
        if any(hypot(at[0] - x, at[1] - y) < 0.2 for x, y in sinks):
            break
    return path


def _unit(v):
    return np.array(v) / (hypot(*v) or 1)


def _with_arrows(board, path, colour, sense=1, every=2.6, width=1.4):
    seen = []
    for p in [*path, None]:
        if p and -0.2 < p[0] < board.wide + 0.2 and -0.2 < p[1] < board.high + 0.2:
            seen.append(p)
        elif seen:
            _with_heads(board, seen, colour, sense, every, width)
            seen = []


def _with_heads(board, seen, colour, sense, every, width):
    if len(seen) < 12:
        return
    board.line(*seen, colour=colour, width=width)
    far = np.cumsum([0, *(hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(seen, seen[1:]))])
    count = max(1, round(far[-1] / every))
    for n in range(count):
        at = int(np.searchsorted(far, far[-1] * (n + 0.5) / count))
        at = min(max(at, 3), len(seen) - 4)
        a, b = seen[at - 3], seen[at + 3]
        way = _unit((sense * (b[0] - a[0]), sense * (b[1] - a[1])))
        if 0.3 < seen[at][0] < board.wide - 0.3 and 0.3 < seen[at][1] < board.high - 0.3:
            board._head((seen[at][0] + 0.12 * way[0], seen[at][1] + 0.12 * way[1]), way, colour, 0.24)


def field(file='field.png', charges=((3.4, 2.75, 1), (6.6, 2.75, -1)), kind='electric', potentials=False, lines=14, names=()):
    if kind == 'gravity':
        charges = [(x, y, -abs(q)) for x, y, q in charges]
    board = Board(5.5)

    def flow(x, y):
        ex = ey = 0.0
        for cx, cy, q in charges:
            r = hypot(x - cx, y - cy) or 1e-9
            ex, ey = ex + q * (x - cx) / r ** 3, ey + q * (y - cy) / r ** 3
        return ex, ey

    plus, minus = sum(q for *_, q in charges if q > 0), -sum(q for *_, q in charges if q < 0)
    sense = 1 if plus >= minus else -1
    starts, most = [c for c in charges if c[2] * sense > 0], max(abs(q) for *_, q in charges)
    ends = [(x, y) for x, y, q in charges if q * sense < 0]
    colour, big = RED if kind == 'electric' else INK, [(x, y) for x, y, _ in starts]
    for ours, against, way in ([c for c in charges if c[2] * sense < 0], big, -sense), (starts, ends, sense):
        for x, y, q in ours:
            count = max(4, round(lines * abs(q) / most))
            others = [(cx, cy) for cx, cy, _ in charges if (cx, cy) != (x, y)]
            shift = atan2(others[0][1] - y, others[0][0] - x) if others else 0
            for n in range(count):
                turn = shift + 2 * pi * (n + 0.5) / count
                path = _follow(flow, (x + 0.3 * cos(turn), y + 0.3 * sin(turn)), way, (-400, 410, -400, 405), against)
                if way == sense and any(hypot(path[-1][0] - cx, path[-1][1] - cy) < 0.25 for cx, cy in against):
                    continue
                _with_arrows(board, path, colour, way)
    if potentials:
        gx, gy = np.meshgrid(np.linspace(0, 10, 400), np.linspace(0, 5.5, 220))
        v = sum(q / np.maximum(np.hypot(gx - x, gy - y), 0.05) for x, y, q in charges)
        levels = sorted({s * most * k for k in (0.25, 0.4, 0.65, 1.1, 2.0) for s in (1, -1)} | ({0.0} if plus and minus else set()))
        board.axes.contour(gx, gy, v, levels=levels, colors=BLUE, linestyles='--', linewidths=1.1)
    for n, (x, y, q) in enumerate(charges):
        if kind == 'gravity':
            board.disc((x, y), 0.3 * (abs(q) / most) ** (1 / 3) + 0.08, '#8a8a8a', z=6)
        else:
            board.disc((x, y), 0.3, '#f6d5d2' if q > 0 else '#d3def3', z=6)
            board.axes.text(x, y, '+' if q > 0 else '−', ha='center', va='center', fontsize=17, zorder=10)
        if n < len(names):
            board.text((x, y - 0.62), math(names[n]))
    board.save(file, f'{"gravitational field lines, which run into the masses" if kind == "gravity" else "electric field lines, which leave positive charges and end on negative ones"}, worked out from the law, closer together where the field is stronger. They never cross.{" The dashed lines are equipotentials, at right angles to the field lines." if potentials else ""}')


def plates(file='plates.png', gap='d', voltage='V', particle='', speed='v', field='E'):
    board = Board(4.6)
    left, right, top, low = 2.0, 8.0, 3.6, 1.0
    board.shape(block(left, top, right - left, 0.16), '#8a8a8a')
    board.shape(block(left, low - 0.16, right - left, 0.16), '#8a8a8a')
    for x in np.linspace(left + 0.45, right - 0.45, 8):
        board.axes.text(x, top + 0.36, '+', ha='center', va='center', fontsize=15)
        board.axes.text(x, low - 0.42, '−', ha='center', va='center', fontsize=15)
    for n, x in enumerate(np.linspace(left + 0.4, right - 0.4, 7)):
        board.ray((x, top), (x, low), colour=RED if not particle else '#d9a19c', width=1.4, at=0.3 if particle else 0.5, size=0.24)
    board.text((right + 0.35, 3.0), math(field), RED, ha='left')
    board.size((left - 0.5, low), (left - 0.5, top), '' if particle else gap, gap=0.22)
    if particle:
        board.text((left - 0.75, top - 0.5), math(gap))
    board.text((right + 0.35, 1.6), f'p.d. {math(voltage)}', ha='left')
    if particle:
        sign = -1 if particle in ('electron', '-', '−') else 1
        middle = (top + low) / 2
        xs = np.linspace(left, right, 60)
        ys = middle - sign * 0.98 * ((xs - left) / (right - left)) ** 2
        slope = -sign * 2 * 0.98 / (right - left)
        board.arrow((0.35, middle), (1.3, middle), speed, BLUE, side='left', size=0.26)
        board.line((1.3, middle), (left, middle), colour=BLUE, width=2.2)
        board.line(*zip(xs, ys), colour=BLUE, width=2.2)
        board.ray((right, ys[-1]), (9.7, ys[-1] + slope * (9.7 - right)), colour=BLUE, width=2.2)
        board.disc((0.35, middle), 0.13, BLUE, BLUE, z=6)
        board.text((0.2, middle - 0.38), particle, BLUE, ha='left', size=13.5)
    way = '' if not particle else f' The {particle} goes in at right angles to the field, follows a parabola towards the {"positive" if particle in ("electron", "-", "−") else "negative"} plate, and goes on in a straight line after the plates.'
    board.save(file, f'the uniform field {field} between two charged plates, from the positive to the negative one, with evenly spaced parallel lines.{way}')


def _flux(x, y, loops):
    from scipy.special import ellipe, ellipk
    total = np.zeros_like(x)
    for cx, cy, a, turn, current in loops:
        along = (x - cx) * cos(turn) + (y - cy) * sin(turn)
        rho = np.abs(-(x - cx) * sin(turn) + (y - cy) * cos(turn)) + 1e-9
        k2 = np.clip(4 * a * rho / ((a + rho) ** 2 + along ** 2), 0, 1 - 1e-12)
        k = np.sqrt(k2)
        total += current * np.sqrt(a * rho) / k * ((1 - k2 / 2) * ellipk(k2) - ellipe(k2)) * np.where(k > 0, 1, 0)
    return total


def _coil(x, y, long, wide, turn=0.0, turns=24):
    return [(x + s * cos(turn), y + s * sin(turn), wide / 2, turn, (-1 if cos(turn) < -0.5 else 1) / turns) for s in np.linspace(-long / 2, long / 2, turns)]


def magnet(file='magnet.png', kind='bar', current=r'I', out=True):
    board = Board(5.8)
    if kind == 'wire':
        o = (5.0, 2.9)
        for r in (0.7, 1.15, 1.75, 2.6):
            around = np.linspace(0, 2 * pi, 160)
            board.line(*zip(o[0] + r * np.cos(around), o[1] + r * np.sin(around)), colour=RED, width=1.4)
            for turn in ((60, 240) if r > 1 else (60,)):
                t, s = radians(turn), 1 if out else -1
                way = (-s * sin(t), s * cos(t))
                board._head((o[0] + r * cos(t) + 0.13 * way[0], o[1] + r * sin(t) + 0.13 * way[1]), way, RED, 0.26)
        board.disc(o, 0.28, 'white', z=6)
        board.dot(o, INK, 0.09) if out else board.into(o, 0.19, INK, 7)
        board.note((8.2, 4.7), f'current {"out of" if out else "into"} the page', (o[0] + 0.2, o[1] + 0.2))
        return board.save(file, f'the magnetic field around a straight wire with the current {"out of" if out else "into"} the page: circles, {"anticlockwise" if out else "clockwise"} by the right-hand grip rule, further apart where the field is weaker.')
    x, y = np.meshgrid(np.linspace(0, 10, 900), np.linspace(0, 5.8, 520))
    bars = {'bar': [(5, 2.9, 3.2, 0.9, 0)], 'solenoid': [(5, 2.9, 4.2, 1.5, 0)], 'attract': [(2.2, 2.9, 2.8, 0.9, 0), (7.8, 2.9, 2.8, 0.9, 0)], 'repel': [(2.2, 2.9, 2.8, 0.9, 0), (7.8, 2.9, 2.8, 0.9, pi)], 'earth': [(5, 2.9, 1.0, 0.5, radians(270 - 11))]}[kind]
    loops = [one for cx, cy, long, wide, turn in bars for one in _coil(cx, cy, long, wide, turn)]
    potential = _flux(x, y, loops)
    signed = np.where(np.ones_like(x, bool), potential, 0)
    level = np.percentile(np.abs(signed), 99.2)
    counts = {'bar': 9, 'solenoid': 9, 'earth': 9}.get(kind, 10)
    if kind == 'solenoid':
        level, counts = float(_flux(np.array([5.0]), np.array([2.9 + 0.62]), loops)[0]), 4
    levels = sorted({s * level * ((n + 0.5) / counts) ** (2 if kind == 'solenoid' else 1.6) for n in range(counts) for s in (1, -1)})
    grid = plt.figure()
    found = grid.add_subplot().contour(x, y, signed, levels=levels)
    segments = [segment for level_segments in found.allsegs for segment in level_segments if len(segment) > 30]
    plt.close(grid)

    def direction(px, py):
        bx = by = 0.0
        for cx, cy, long, wide, turn in bars:
            for s, q in ((long / 2, 1), (-long / 2, -1)):
                dx, dy = px - cx - s * cos(turn), py - cy - s * sin(turn)
                r = max(hypot(dx, dy), 0.05)
                bx, by = bx + q * dx / r ** 3, by + q * dy / r ** 3
        return bx, by

    def is_within(px, py):
        return kind != 'earth' and any(abs((px - cx) * cos(t) + (py - cy) * sin(t)) < long / 2 + 0.05 and abs(-(px - cx) * sin(t) + (py - cy) * cos(t)) < wide / 2 + 0.05 for cx, cy, long, wide, t in bars) or kind == 'earth' and hypot(px - 5, py - 2.9) < 1.25

    for segment in segments:
        parts, part = [], []
        for p in segment:
            if is_within(*p) and kind != 'solenoid':
                parts.append(part)
                part = []
            else:
                part.append(tuple(p))
        for part in [*parts, part]:
            if len(part) < 30:
                continue
            board.line(*part, colour=RED, width=1.3)
            far = np.cumsum([0, *(hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(part, part[1:]))])
            if far[-1] < 1.2:
                continue
            for share in (0.5,) if far[-1] < 6 else (0.14, 0.5, 0.86) if kind == 'solenoid' else (0.25, 0.75):
                n = min(max(int(np.searchsorted(far, share * far[-1])), 4), len(part) - 5)
                px, py = part[n]
                way = _unit((part[n + 4][0] - part[n - 4][0], part[n + 4][1] - part[n - 4][1]))
                inner = kind == 'solenoid' and is_within(px, py)
                b = (1, 0) if inner else direction(px, py)
                way = way if way[0] * b[0] + way[1] * b[1] > 0 else -way
                crowded = kind == 'solenoid' and not inner and 2.6 < px < 7.4 and 1.75 < py < 4.05
                if 0.25 < px < 9.75 and 0.25 < py < 5.55 and not crowded:
                    board._head((px + 0.12 * way[0], py + 0.12 * way[1]), way, RED, 0.24)
    if kind == 'earth':
        board.disc((5, 2.9), 1.25, '#e3edf6', z=5)
        lean = radians(11)
        for turn, long, colour, style in ((0, 2.0, GREY, ':'), (lean, 1.7, INK, '--')):
            board.axes.plot([5 - long * sin(-turn), 5 + long * sin(-turn)], [2.9 - long * cos(turn), 2.9 + long * cos(turn)], color=colour, linestyle=style, linewidth=1.2, zorder=6)
        board.text((5.95, 5.25), 'geographic north', GREY, ha='left', size=12.5)
        board.line((5.9, 5.2), (5.05, 4.85), colour=GREY, width=0.8)
        for s, name in ((1, 'S'), (-1, 'N')):
            board.text((5 - s * 0.8 * sin(lean), 2.9 + s * 0.8 * cos(lean)), name, INK, weight='bold')
        return board.save(file, 'the magnetic field of the Earth, like that of a bar magnet inside it that is tilted by about 11° against the axis. Its magnetic south pole lies in the geographic north, so the field lines leave in the south and come back in the north.')
    for cx, cy, long, wide, turn in bars:
        if kind == 'solenoid':
            for s in np.linspace(-long / 2, long / 2, 11):
                for side in (1, -1):
                    at = (cx + s, cy + side * wide / 2)
                    board.disc(at, 0.15, 'white', z=6)
                    board.into(at, 0.08, INK, 7) if side < 0 else board.dot(at, INK, 0.05)
            for side, name in ((1, 'N'), (-1, 'S')):
                board.disc((cx + side * (long / 2 + 0.75), cy), 0.24, 'white', 'white', z=8)
                board.text((cx + side * (long / 2 + 0.75), cy), name, weight='bold')
        else:
            s = 1 if cos(turn) > 0 else -1
            board.shape(block(cx if s > 0 else cx - long / 2, cy - wide / 2, long / 2, wide), '#f6d5d2')
            board.shape(block(cx - long / 2 if s > 0 else cx, cy - wide / 2, long / 2, wide), '#d3def3')
            board.text((cx + s * long / 4, cy), 'N', weight='bold')
            board.text((cx - s * long / 4, cy), 'S', weight='bold')
    said = {'bar': 'the field of a bar magnet: outside, the lines run from N to S', 'solenoid': 'the field of a solenoid: strong, uniform and parallel inside, from S to N, and outside like that of a bar magnet, from N to S. Dots are currents out of the page, crosses into it', 'attract': 'the field between unlike poles, N and S, which attract: the lines run across from N to S', 'repel': 'the field between like poles, N and N, which repel: the lines bend away from each other and there is a neutral point in the middle'}[kind]
    board.save(file, f'{said}. The lines are worked out from the currents, closer together where the field is stronger, and never cross.')


def standing(file='standing.png', harmonic=3, ends='string', length='L'):
    board = Board(3.9)
    left, right, middle, tall = 1.2, 8.8, 2.35, 0.95
    is_half = ends == 'one closed'
    if is_half and harmonic % 2 == 0:
        raise ValueError('A pipe closed at one end only has odd harmonics')
    waves = harmonic / 4 if is_half else harmonic / 2
    xs = np.linspace(0, 1, 400)
    shape = np.cos if ends == 'open' else np.sin
    ys = shape(2 * pi * waves * xs)
    for s, style, colour in ((1, '-', BLUE), (-1, '--', BLUE)):
        board.line(*zip(left + (right - left) * xs, middle + s * tall * ys), colour=colour, width=2.0, style=style)
    if ends == 'string':
        for x in (left, right):
            board.line((x, middle - 0.55), (x, middle + 0.55), width=4)
    else:
        for y in (middle + tall + 0.12, middle - tall - 0.12):
            board.line((left, y), (right, y), width=2.4)
        if is_half:
            board.line((left, middle - tall - 0.12), (left, middle + tall + 0.12), width=2.4)
    nodes = [n / (2 * waves) for n in range(int(2 * waves) + 1)] if ends != 'open' else [(n + 0.5) / (2 * waves) for n in range(int(2 * waves))]
    nodes = [n for n in nodes if n <= 1 + 1e-9]
    others = [(n + 0.5) / (2 * waves) for n in range(int(2 * waves + 0.51))] if ends != 'open' else [n / (2 * waves) for n in range(int(2 * waves) + 1)]
    others = [n for n in others if n <= 1 + 1e-9]
    spot = lambda n: left + (right - left) * n
    for n in nodes:
        board.dot((spot(n), middle), RED, 0.08)
        board.text((spot(n), middle + tall + 0.42), 'N', RED)
    for n in others:
        board.text((spot(n), middle + tall + 0.42), 'A', GREEN)
    if len(nodes) > 1:
        board.size((spot(nodes[0]), middle - tall - 0.2), (spot(nodes[1]), middle - tall - 0.2), '$\\lambda/2$', off=-0.12, gap=0.3)
    board.size((left, 0.25), (right, 0.25), length, gap=0.24) if len(nodes) < 2 else board.text((right, 0.55), f'{math(length)} = {f"{2 * waves:g}" if not is_half else f"{harmonic}/2"} × λ/2', ha='right')
    board.save(file, f'the {harmonic}{ {1: "st", 2: "nd", 3: "rd"}.get(harmonic, "th")} harmonic {"of a string that is fixed at both ends" if ends == "string" else "in a pipe that is open at both ends" if ends == "open" else "in a pipe that is closed at the left end"}. N are nodes, A antinodes of the displacement; neighbouring nodes are half a wavelength apart. {length} = {waves:g} wavelengths.')
    return {'wavelength': f'{1 / waves:.4g} {length}'}


def stars(file='stars.png', mark=(), sun=True):
    figure, axes = plt.subplots(figsize=(7.2, 4.9))
    axes.set_xscale('log')
    axes.set_yscale('log')
    axes.set_xlim(40_000, 2_300)
    axes.set_ylim(1e-5, 1e7)
    t = np.logspace(np.log10(35_000), np.log10(2_600), 200)
    way = np.interp(np.log10(t), np.log10([2_600, 3_300, 4_400, 5_800, 8_000, 12_000, 20_000, 35_000]), [-3.4, -2.0, -0.7, 0, 1.0, 2.1, 3.6, 5.3])
    axes.fill_between(t, 10 ** (way - 0.55), 10 ** (way + 0.55), color='#cfdcee', linewidth=0)
    halo = [patheffects.withStroke(linewidth=3, foreground='white')]
    for name, x, y, wide, tall, colour in (('giants', 4_100, 2.1, 0.11, 0.75, '#f3d9c4'), ('supergiants', 6_500, 5.0, 0.36, 0.55, '#f0cdc9'), ('white dwarfs', 13_000, -2.6, 0.2, 0.6, '#e4e4e4')):
        around = np.linspace(0, 2 * pi, 100)
        axes.fill(10 ** (np.log10(x) + wide * np.cos(around)), 10 ** (y + tall * np.sin(around)), color=colour, linewidth=0)
        axes.text(x, 10 ** y, name, ha='center', va='center', fontsize=14, path_effects=halo)
    axes.text(16_500, 10 ** 2.25, 'main sequence', ha='center', va='center', fontsize=14, rotation=-38, path_effects=halo)
    for name, temperature, luminosity in [*([('Sun', 5_800, 1)] if sun else []), *mark]:
        axes.plot(temperature, luminosity, 'o', color=RED, markersize=8)
        axes.annotate(name, (temperature, luminosity), (9, -3), textcoords='offset points', color=RED, fontsize=14, va='top', path_effects=halo)
    axes.set_xticks([30_000, 10_000, 6_000, 3_000], ['30 000', '10 000', '6 000', '3 000'])
    axes.minorticks_off()
    axes.set_yticks([1e-4, 1e-2, 1, 1e2, 1e4, 1e6])
    axes.set_xlabel('surface temperature (K)')
    axes.set_ylabel(r'luminosity ($L_\odot$)')
    figure.savefig(file)
    plt.close(figure)
    print(f'{file} shows: a Hertzsprung-Russell diagram. The temperature falls from left to right, so blue stars are on the left and red ones on the right. The regions are drawn roughly.')


def worldlines(file='worldlines.png', space='space', time='time'):
    board = Board(4.8)
    board.arrow((1.6, 0.7), (1.6, 4.4), size=0.26, width=1.8)
    board.arrow((1.6, 0.7), (8.9, 0.7), size=0.26, width=1.8)
    board.text((1.4, 4.2), time, ha='right')
    board.text((8.9, 0.35), space, ha='right')
    board.line((2.7, 0.7), (2.7, 4.0), colour=INK, width=2.4)
    board.text((2.7, 4.25), 'at rest')
    board.line((3.7, 0.7), (5.2, 4.0), colour=BLUE, width=2.4)
    board.text((5.2, 4.25), 'constant velocity', BLUE)
    up = np.linspace(0, 1, 60)
    board.line(*zip(5.9 + 2.2 * up ** 2, 0.7 + 3.3 * up), colour=RED, width=2.4)
    board.text((8.2, 4.25), 'accelerating', RED)
    board.save(file, f'world lines with {time} upwards and {space} to the right: vertical for an object at rest, straight and slanted for constant velocity, curved for an accelerating one, which leans over more and more as it gets faster.')
