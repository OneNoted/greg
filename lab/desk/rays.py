from math import asin, cos, degrees, isinf, radians, sin, tan

import matplotlib.pyplot as plt

IN, OUT, BACK, SOFT, TEXT = '#111111', '#b3261e', '#1b6e3c', '#6e6e6e', '#111111'


def _sheet(title):
    figure, axes = plt.subplots()
    axes.set_aspect('equal')
    axes.axis('off')
    if title:
        axes.set_title(title)
    return figure, axes


def _ray(axes, start, end, colour, dashed=False, arrow=True):
    axes.plot([start[0], end[0]], [start[1], end[1]], color=colour, linestyle='--' if dashed else '-', solid_capstyle='round', linewidth=1.4 if dashed else 2.4)
    if arrow and not dashed:
        half = [(a + 0.55 * (b - a)) for a, b in zip(start, end)]
        less = [(a + 0.53 * (b - a)) for a, b in zip(start, end)]
        axes.annotate('', half, less, arrowprops={'arrowstyle': '-|>', 'color': colour, 'lw': 2.4, 'mutation_scale': 18})


def _arc(axes, at, start, end, size, label, colour):
    steps = [radians(start + (end - start) * n / 30) for n in range(31)]
    axes.plot([at[0] + size * cos(a) for a in steps], [at[1] + size * sin(a) for a in steps], color=colour, linewidth=1.5)
    middle = radians((start + end) / 2)
    axes.text(at[0] + size * 1.32 * cos(middle), at[1] + size * 1.32 * sin(middle), label, color=colour, ha='center', va='center', fontsize=14)


def layers(file='rays.png', angle=40, film=1.33, above=1.0, below=1.0, names=('air', 'film', 'air'), beams=('X', 'Y', 'Z'), foot=False, flips=True, title=''):
    inside = asin(above * sin(radians(angle)) / film)
    beyond = film * sin(inside) / below
    tilt, high, far = radians(angle), 1.15, 2 * tan(inside)
    a, b, c = (0, 0), (tan(inside), -1), (far, 0)
    figure, axes = _sheet(title)
    left, right = -high * tan(tilt) - 0.35, far + high * tan(tilt) + 0.75
    axes.axhspan(-1, 0, color='#ececec', linewidth=0)
    for y in (0, -1):
        axes.plot([left, right], [y, y], color=SOFT, linewidth=1.2)
    _ray(axes, (-high * tan(tilt), high), a, IN)
    _ray(axes, a, (high * tan(tilt), high), OUT)
    _ray(axes, a, b, BACK)
    _ray(axes, b, c, BACK)
    _ray(axes, c, (far + high * tan(tilt), high), BACK)
    if beyond < 1:
        _ray(axes, b, (b[0] + 0.62 * tan(asin(beyond)), -1.62), SOFT)
        axes.text(b[0] + 0.62 * tan(asin(beyond)) + 0.07, -1.6, beams[2], color=SOFT, fontsize=15, weight='bold')
    axes.text(high * tan(tilt), high + 0.07, beams[0], color=OUT, fontsize=16, weight='bold', ha='center')
    axes.text(far + high * tan(tilt), high + 0.07, beams[1], color=BACK, fontsize=16, weight='bold', ha='center')
    axes.text(-high * tan(tilt), high + 0.07, 'one beam in', color=IN, ha='center')
    axes.plot([0, 0], [-0.62, 0.85], color=SOFT, linestyle=':', linewidth=1.4)
    _arc(axes, a, 90, 90 + angle, 0.5, r'$\theta$', IN)
    _arc(axes, a, -90, -90 + degrees(inside), 0.42, r'$\theta_r$', BACK)
    for (x, y), letter, down in ((a, 'A', -1), (b, 'B', -1), (c, 'C', -1)):
        axes.plot(x, y, 'o', color=TEXT, markersize=4)
        axes.text(x - 0.11 if letter != 'C' else x + 0.1, y + 0.12 * down, letter, ha='center', va='center')
    if foot:
        along = far * sin(tilt)
        d = (along * sin(tilt), along * cos(tilt))
        _ray(axes, c, d, TEXT, dashed=True)
        axes.text(d[0] - 0.12, d[1] + 0.05, 'D')
    x = right - 0.22
    axes.annotate('', (x, 0), (x, -1), arrowprops={'arrowstyle': '<->', 'color': TEXT, 'lw': 1.4})
    axes.text(x - 0.09, -0.5, '$t$', ha='right', va='center', fontsize=15)
    for y, name, n in ((0.16, names[0], above), (-0.86, names[1], film), (-1.2, names[2], below)):
        axes.text(left + 0.05, y, f'{name}, $n = {n:g}$', color=TEXT, fontsize=11)
    if flips:
        notes = [f'{beams[0]} {"is flipped by half a wave" if film > above else "is not flipped"} at A', f'{beams[1]} {"is flipped by half a wave" if below > film else "is not flipped"} at B']
        axes.text((left + right) / 2, -1.86, ',  '.join(notes), ha='center', color=SOFT, fontsize=11)
    axes.set_xlim(left, right)
    axes.set_ylim(-1.95, high + 0.28)
    figure.savefig(file)
    plt.close(figure)
    return {'theta_r': degrees(inside), 'AB': 1 / cos(inside), 'AC': far, 'AD': far * sin(tilt), 'path_difference': 2 * film * cos(inside), 'unit': 't'}


def lens(file='lens.png', f=10.0, u=25.0, h=4.0, title=''):
    v = float('inf') if u == f else 1 / (1 / f - 1 / u)
    if isinf(v):
        raise ValueError('With the object exactly at F the rays leave parallel and there is no image')
    size, tall = -v / u, h
    figure, axes = _sheet(title)
    left, right = -max(u, 2 * abs(f), abs(min(v, 0))) * 1.12, max(v, 2 * abs(f)) * 1.15
    deep = max(h, abs(size * h)) * 1.25
    axes.plot([left, right], [0, 0], color=SOFT, linewidth=1)
    axes.annotate('', (0, deep), (0, -deep), arrowprops={'arrowstyle': '<->' if f > 0 else ']-[', 'color': '#444444', 'lw': 3})
    for x, name in ((-2 * abs(f), '2F'), (-abs(f), 'F'), (abs(f), 'F′'), (2 * abs(f), '2F′')):
        axes.plot(x, 0, 'o', color=TEXT, markersize=4)
        axes.text(x, -0.07 * deep, name, ha='center', va='top', bbox={'facecolor': 'white', 'edgecolor': 'none', 'pad': 1})
    tip, image = (-u, tall), (v, size * tall)
    hits = [(tall, OUT), (0.0, BACK), (tall * -f / (u - f) if u != f else tall, IN)]
    for y, colour in hits:
        _ray(axes, tip, (0, y), colour)
        slope = (image[1] - y) / image[0]
        _ray(axes, (0, y), (right, y + slope * right), colour)
        if v < 0:
            _ray(axes, (0, y), image, colour, dashed=True)
    for (x, y), name, colour in ((tip, 'object', TEXT), (image, 'image, ' + ('real' if v > 0 else 'virtual'), '#6b4c9a')):
        axes.annotate('', (x, y), (x, 0), arrowprops={'arrowstyle': '-|>', 'color': colour, 'lw': 3, 'mutation_scale': 18, 'shrinkA': 0, 'shrinkB': 0})
        axes.text(x, y + (0.07 if y > 0 else -0.07) * deep, name, color=colour, ha='center', va='bottom' if y > 0 else 'top', bbox={'facecolor': 'white', 'edgecolor': 'none', 'pad': 1, 'alpha': 0.8})
    axes.set_xlim(left, right)
    axes.set_ylim(-deep * 1.2, deep * 1.2)
    axes.set_aspect('auto')
    figure.savefig(file)
    plt.close(figure)
    return {'image_distance': v, 'magnification': size, 'image': f'{"real, inverted" if v > 0 else "virtual, upright"}, {abs(size):.2f} times as high'}
