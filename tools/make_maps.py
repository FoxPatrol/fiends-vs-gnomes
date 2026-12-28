#!/usr/bin/env python3
"""Source of truth for the maps: writes maps/*.txt, *.json and *.png, then checks them.

Plots are shapes drawn on a coarse grid (SHAPES), then rotated, mirrored, scaled and packed by a
seeded random generator. Change a seed, shape or setting here (not the .txt files) and run:
python3 tools/make_maps.py
Tiles: . ground  T forest  # rock  ~ water  * blue crystal  $ gold crystal  D Den floor  S Warden start
"""
import json, os, random, struct, zlib
from collections import deque

OUT = os.path.join(os.path.dirname(__file__), '..', 'maps')
WALKABLE = '.DS'
NECK = 3    # thickness of a plot's border, so also the length of its door
LANE = 4    # narrowest lane between two plots
MARGIN = 3  # solid edge around the map

SHAPES = {
    'block': ['XX', 'XX'],
    'hall': ['XXX', 'XXX'],
    'long': ['XXXX'],
    'L': ['X..', 'X..', 'XXX'],
    'T': ['XXX', '.X.', '.X.'],
    'U': ['X.X', 'X.X', 'XXX'],
    'C': ['XXX', 'X..', 'XXX'],
    'S': ['XX.', '.X.', '.XX'],
    'step': ['XX.', '.XX'],
    'plus': ['.X.', 'XXX', '.X.'],
    'hook': ['XXXX', 'X...', 'XX..'],
    'P': ['XX', 'XX', 'X.'],
    'corridor': ['XXXXX'],
    'slab': ['XXXX', 'XXXX'],
    'nook': ['X'],
    'J': ['..X', '..X', 'X.X', 'XXX'],
    'G': ['XXXX', 'X...', 'X.XX', 'XXXX'],
    'bottle': ['XX...', 'XXXXX'],
    'notch': ['X..X', 'XXXX'],
    'bend': ['XXXX', '...X', '...X'],
    'zigzag': ['XXX..', '..XXX'],
    'stairs': ['X..', 'XX.', '.XX'],
    'E': ['XXX', 'X..', 'XXX', 'X..', 'XXX'],
    'H': ['X.X', 'XXX', 'X.X'],
    'fork': ['X.X', 'XXX', '.X.'],
}


def turn(rng, rows):
    """A random one of the 8 rotations and mirrorings."""
    if rng.random() < 0.5:
        rows = [r[::-1] for r in rows]
    for _ in range(rng.randrange(4)):
        rows = [''.join(r) for r in zip(*rows[::-1])]
    return rows


def grow(tiles, n):
    return {(x + i, y + j) for x, y in tiles for i in range(-n, n + 1) for j in range(-n, n + 1)}


def place(rng, width, height, taken, tiles):
    """Random position for `tiles` (with their border) that keeps a lane to everything else."""
    w, h = max(x for x, _ in tiles) + 1, max(y for _, y in tiles) + 1
    low = MARGIN + LANE + NECK
    outline = grow(tiles, NECK)  # once, then only shifted
    for _ in range(300):
        if width - low - w <= low or height - low - h <= low:
            return None
        dx, dy = rng.randint(low, width - low - w), rng.randint(low, height - low - h)
        if not any((x + dx, y + dy) in taken for x, y in outline):
            return {(x + dx, y + dy) for x, y in tiles}
    return None


def neck_tile(door, along, depth):
    """Tile at `along` (across the door) and `depth` (outward from the plot)."""
    x, y, ax, ay, ox, oy, _ = door
    return x + ax * along + ox * (1 + depth), y + ay * along + oy * (1 + depth)


def doors(g, tiles, border, width, lanes):
    """Every place on a plot's wall where a door of this width reaches a lane."""
    for x, y in sorted(tiles):
        for ox, oy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ax, ay = abs(oy), abs(ox)
            door = (x, y, ax, ay, ox, oy, width)
            if all((x + ax * a, y + ay * a) in tiles
                   and all(g[j][i] == border for i, j in (neck_tile(door, a, d) for d in range(NECK)))
                   and neck_tile(door, a, NECK) in lanes for a in range(width)):
                yield door


def build(spec):
    width, height = spec['size']
    rng = random.Random(spec['seed'])
    border = spec['border']
    g = [['.'] * width for _ in range(height)]
    for y in range(height):
        for x in range(width):
            if not (MARGIN <= x < width - MARGIN and MARGIN <= y < height - MARGIN):
                g[y][x] = border

    den = [width // 2 - 6, height // 2 - 6, 12, 12]
    plaza = {(x, y) for x in range(den[0] - 6, den[0] + 18) for y in range(den[1] - 6, den[1] + 18)}
    taken = grow(plaza, 0)
    plots = []
    queue = list(SHAPES)
    rng.shuffle(queue)
    for attempt in range(spec['plots'] * 40):
        if len(plots) == spec['plots']:
            break
        name = queue[attempt % len(queue)]
        rows = turn(rng, SHAPES[name])
        cells = sum(r.count('X') for r in rows)
        low, high = (11, 15) if cells < 3 else (7, 9) if cells < 8 else (6, 8)
        kx, ky = rng.randint(low, high), rng.randint(low, high)  # tiles per cell, stretched
        tiles = {(c * kx + i, r * ky + j) for r, row in enumerate(rows) for c, ch in enumerate(row)
                 if ch == 'X' for i in range(kx) for j in range(ky)}
        tiles = place(rng, width, height, taken, tiles)
        if tiles is None:
            continue
        outline = grow(tiles, NECK)
        taken |= grow(outline, LANE)
        for x, y in outline:
            g[y][x] = '.' if (x, y) in tiles else border
        plots.append(dict(shape=name, tiles=tiles))

    # thickets in leftover open space, to break up sight lines and give places to juke
    for _ in range(spec['thickets']):
        blob = {(i, j) for i in range(rng.randint(3, 6)) for j in range(rng.randint(3, 6))}
        blob = place(rng, width, height, taken, blob)
        if blob:
            taken |= grow(blob, LANE)
            for x, y in blob:
                g[y][x] = border

    for y in range(den[1], den[1] + den[3]):
        for x in range(den[0], den[0] + den[2]):
            g[y][x] = 'D'
    for sx, sy in ((den[0] - 2, den[1] - 2), (den[0] + 13, den[1] - 2), (den[0] - 2, den[1] + 13), (den[0] + 13, den[1] + 13)):
        g[sy][sx] = 'S'

    # fill slots too narrow for the Ravager
    wide = {(x + i, y + j) for x, y in reach(g, 2) for i in (0, 1) for j in (0, 1)}
    inside = {t for p in plots for t in p['tiles']}
    for y in range(height):
        for x in range(width):
            if g[y][x] == '.' and (x, y) not in wide and (x, y) not in inside:
                g[y][x] = border

    walk = reach(g, 1)  # lanes only: no plot has a door yet
    cx, cy = width / 2, height / 2
    for p in plots:
        p['doors'] = list(doors(g, p['tiles'], border, 4, walk))
        assert p['doors'], f"no room for a door on a {p['shape']} plot"
        p['near'] = min(p['doors'], key=lambda d: (walk[neck_tile(d, 1, NECK)], d))
    plots.sort(key=lambda p: walk[neck_tile(p['near'], 1, NECK)])
    for k, p in enumerate(plots):
        p['gold'] = k < spec['gold']
        # gold must be easy to attack: its door is the one with the shortest walk from the Den
        door = p['near'] if p['gold'] else rng.choice(p['doors'])
        p['door'] = door
        mouth = [neck_tile(door, a, -1) for a in range(door[6])]
        for a in range(door[6]):
            for d in range(NECK):
                i, j = neck_tile(door, a, d)
                g[j][i] = '.'

        # crystals line the whole inner wall, except around the door
        def from_door(t):
            return min(abs(t[0] - i) + abs(t[1] - j) for i, j in mouth)

        rim = [t for t in p['tiles'] if from_door(t) > 5 and grow({t}, 1) - p['tiles']]
        rim.sort(key=lambda t: (-from_door(t), t))
        richest = set()
        if p['gold']:  # one unbroken seam of 12, as far from the door as possible
            frontier = [rim[0]]
            while frontier and len(richest) < 12:
                t = frontier.pop(0)
                if t not in richest:
                    richest.add(t)
                    frontier += [n for n in rim if abs(n[0] - t[0]) + abs(n[1] - t[1]) == 1]
        for x, y in rim:
            g[y][x] = '$' if (x, y) in richest else '*'
        p['crystals'] = len(rim)
    spec['sites'], spec['den'] = plots, den
    return g


def reach(g, size, blocked=frozenset()):
    """Top-left positions a size x size unit can reach from the Den, with walking distance."""
    height, width = len(g), len(g[0])

    def fits(x, y):
        return 0 <= x <= width - size and 0 <= y <= height - size and all(
            g[y + j][x + i] in WALKABLE and (x + i, y + j) not in blocked
            for j in range(size) for i in range(size))

    start = next((x, y) for y in range(height) for x in range(width) if g[y][x] == 'D')
    seen, q = {start: 0}, deque([start])
    while q:
        x, y = q.popleft()
        for p in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if p not in seen and fits(*p):
                seen[p] = seen[x, y] + 1
                q.append(p)
    return seen


def check(name, spec, g):
    big, small = reach(g, 2), reach(g, 1)
    report = []
    for k, s in enumerate(spec['sites'], 1):
        inside = s['tiles']
        free = sum(all(t in inside and g[t[1]][t[0]] == '.' for t in ((x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1)))
                   for x, y in inside if x % 2 == 0 and y % 2 == 0)
        assert free >= 24, f'{name} site {k}: only {free} building slots'
        assert inside & big.keys(), f'{name} site {k}: Ravager cannot reach it'
        walls = frozenset(neck_tile(s['door'], 1 + a, 1 + d) for a in (0, 1) for d in (0, 1))
        assert all(g[j][i] == '.' for i, j in walls), f'{name} site {k}: wall on bad ground'
        assert not inside & reach(g, 2, walls).keys(), f'{name} site {k}: a wall does not stop the Ravager'
        assert inside & reach(g, 1, walls).keys(), f'{name} site {k}: no way past the wall for a Warden'
        walk = min(small[t] for t in inside if t in small)
        assert walk <= 3.5 * 40, f'{name} site {k}: unreachable within the head start ({walk} tiles)'
        report.append(dict(id=k, shape=s['shape'], door=list(neck_tile(s['door'], 0, 0)), gold=s['gold'], outward=list(s['door'][4:6]),
                           crystals=s['crystals'], building_slots=free, walk_from_den=walk))
    assert len(report) >= spec['plots'] - 2, f'{name}: only {len(report)} plots fitted'
    typical = sorted(r['walk_from_den'] for r in report)[len(report) // 2]
    for r in report:
        assert not r['gold'] or r['walk_from_den'] <= typical, f"{name} site {r['id']}: gold is too far from the Den"
    return report


COLORS = {'.': (150, 160, 130), 'T': (35, 70, 45), '#': (80, 72, 66), '~': (60, 110, 160), '*': (60, 130, 255),
          '$': (255, 180, 20), 'D': (140, 60, 60), 'S': (240, 240, 120)}
PLOT = (90, 140, 80)  # ground inside a plot, so plots stand out from lanes
DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
          '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111']


def png(path, g, spec, z=5, colors=COLORS):
    height, width = len(g), len(g[0])
    img = [[colors[g[y // z][x // z]] for x in range(width * z)] for y in range(height * z)]
    for k, s in enumerate(spec['sites'], 1):
        tiles = s['tiles']
        for x, y in tiles:
            if g[y][x] == '.':
                for py in range(y * z, y * z + z):
                    img[py][x * z:x * z + z] = [PLOT] * z
        mx, my = sum(x for x, _ in tiles) / len(tiles), sum(y for _, y in tiles) / len(tiles)
        roomy = [t for t in tiles if not grow({t}, 2) - tiles]
        x, y = min(roomy, key=lambda t: ((t[0] - mx) ** 2 + (t[1] - my) ** 2, t))
        label = str(k)
        left, top = x * z - len(label) * 8, y * z - 10
        for c, ch in enumerate(label):
            for bit, on in enumerate(DIGITS[int(ch)]):
                if on == '1':
                    for dy in range(4):
                        for dx in range(4):
                            img[top + bit // 3 * 4 + dy][left + c * 16 + bit % 3 * 4 + dx] = (15, 15, 15)
    raw = b''.join(b'\0' + bytes(v for px in row for v in px) for row in img)

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))

    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', width * z, height * z, 8, 2, 0, 0, 0))
                + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


MAPS = {
    'cinder-hollow': dict(size=(128, 112), seed=107, border='#', plots=11, gold=3, thickets=6),
    'blackbriar-basin': dict(size=(160, 144), seed=56, border='T', plots=18, gold=5, thickets=10),
    'drowned-reach': dict(size=(192, 160), seed=20, border='~', plots=22, gold=6, thickets=12),
}

# Menu previews in src/client/icons/map-<index>.png: one pixel per tile, the outer two tiles cut off.
# Ground and solid colour per map, and the same colours for the glyphs of all maps.
PREVIEW = {'cinder-hollow': ((112, 92, 80), (42, 32, 34)), 'blackbriar-basin': ((98, 122, 84), (20, 48, 38)),
           'drowned-reach': ((124, 140, 112), (26, 82, 112))}
PREVIEW_GLYPHS = {'*': (94, 178, 255), '$': (255, 190, 64), 'D': (176, 44, 56), 'S': (230, 90, 70)}
ICONS = os.path.join(os.path.dirname(__file__), '..', 'src', 'client', 'icons')

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for index, (name, spec) in enumerate(MAPS.items()):
        g = build(spec)
        png(f'{OUT}/{name}.png', g, spec)  # before the checks, so a failure can be looked at
        ground, solid = PREVIEW[name]
        tiles = {**COLORS, **PREVIEW_GLYPHS, '.': ground, 'T': solid, '#': solid, '~': solid}
        png(f'{ICONS}/map-{index}.png', [row[2:-2] for row in g[2:-2]], dict(sites=[]), z=1, colors=tiles)
        report = check(name, spec, g)
        with open(f'{OUT}/{name}.txt', 'w') as f:
            f.write('\n'.join(''.join(r) for r in g) + '\n')
        with open(f'{OUT}/{name}.json', 'w') as f:
            json.dump(dict(size=spec['size'], den=spec['den'], sites=report), f, indent=1)
        print(name, 'ok:', len(report), 'plots,', sum(r['gold'] for r in report), 'gold,',
              len({r['shape'] for r in report}), 'shapes, longest walk', max(r['walk_from_den'] for r in report))
