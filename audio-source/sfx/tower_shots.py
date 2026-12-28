"""Builds tower_shots.sfx.json: the crystal on each tower model casts wind, lightning or ice. Needs the sfx-skill plugin,
its FSD50K recordings, and the surge_takes folder beside this script.

  python3 tower_shots.py && python3 <skill>/scripts/sfx.py render tower_shots.sfx.json --output render_tower_N
"""
import json
import random
import sys
from pathlib import Path

HERE = Path(__file__).parent
kits = sorted(Path.home().glob('.claude/plugins/cache/sfx-skill/sfx-skill/*/skills/sound-effects/scripts/sfxkit.py'),
              key=lambda p: [int(n) for n in p.parts[-5].split('.')])
if not kits:
    sys.exit('sfx-skill plugin not found')
sys.path.insert(0, str(kits[-1].parent))
from sfxkit import bp, hp, lp, rec, save, sound, take  # noqa: E402

DEV, EVAL = 'fsd50k-dev', 'fsd50k-eval'
D5, A5, D6 = 74, 81, 86  # MIDI notes: D major, the key of the music


def ev(file, offset, gain=0):
    """A take from the other pack."""
    return take(file, offset, gain, library=EVAL)


def fall(length, attack=0.001):
    """A ring that is heard for its whole length. The kit's decay() is gone after a third of it."""
    return [[0, 0], [attack, 1], [length * 0.5, 0.45], [length, 0]]


def crystal(start, note, length, gain, cut=5000, attack=0.002):
    """The magic all towers share: one glassy bell from Surge XT."""
    layer = {'source': {'type': 'surge', 'patch': 'rozzer/bells/enchanted', 'notes': [[0, note, 0.12, 100]], 'tail': 0.6},
             'start': start, 'length': length, 'gain_db': gain, 'filter': lp(cut), 'env': fall(length, attack)}
    return layer


# Wind
GUST = [ev('427823', 0.175), ev('352719', 0.11, 5), take('372899', 0.005, -2), take('60001', 0.055, 2)]  # a stick swung in the air
PUSH = [take('75543', 0.08), take('75540', 0.11), take('75542', 0.09), take('75536', 0.05)]  # a net on a pole, slow and low


def push(gain):
    """The weight of the moving air."""
    return rec(DEV, PUSH, 0, 0.16, cents=300, gain=gain, env=[[0, 0, 'cos'], [0.03, 1], [0.08, 0.7], [0.16, 0]],
               filt={'type': 'bandpass', 'cutoff': 170, 'q': 0.7})


def past(high, low, length, q=0.6):
    """A band that falls as the air rushes away."""
    return {'type': 'bandpass', 'q': q, 'cutoff': [[0, high * 0.7], [0.03, high], [length, low]]}


# Lightning
CRACK = [ev('399656', 0.398), ev('399656', 0.778), ev('399656', 0.988), ev('399656', 0.655, 2)]  # thunder, close
BITE = [take('348937', 0.31), ev('119452', 0.591, -4), take('348937', 0.31, 1), ev('119452', 0.693, -4)]
CRACKLE = [ev('135445', 0.077, 4), ev('119452', 0.575, -2), ev('135445', 0.259, 6), ev('135445', 0.346)]  # ice cracks unevenly
RIP = [take('389805', 0.488), take('389805', 0.748), take('221678', 0.80), take('221678', 0.70)]  # cloth tears
ROLL = [ev('347853', 1.028), ev('347853', 2.146), ev('347854', 1.205), ev('347853', 1.085)]  # thunder, low
ARC = [take('341612', 1.0), take('341612', 1.62), take('341612', 2.35), take('341612', 3.05, 5)]  # a real electric arc


def zigzag(gain):
    """The arc in short jagged pieces, each at its own height and level, so it spits and never holds a note."""
    rng, layers, at = random.Random(5), [], 0.006
    while at < 0.25:
        n = rng.uniform(0.016, 0.042)
        x = at / 0.25
        layers.append(rec(DEV, [{**t, 'offset': round(t['offset'] + at * 2, 4)} for t in ARC], at, n,
                          cents=round(900 + rng.uniform(-350, 350)), gain=gain - 9 * x ** 1.5 + rng.uniform(-5, 1),
                          env=[[0, 0], [0.002, 1], [n - 0.006, 0.8], [n, 0]], filt=bp(2300, 0.4)))
        at += n + rng.choice((-0.003, -0.003, 0.008, 0.016))
    return layers


def zap():
    """A small bright bolt: sparks spit over the arc, and the thunder is only a short push without a drum hit."""
    return [
        rec(DEV, CRACK, 0, 0.12, cents=300, gain=-6, env=[[0, 0], [0.002, 1], [0.03, 0.7], [0.12, 0]], filt=hp(450)),
        rec(DEV, BITE, 0, 0.03, cents=-200, gain=3, env=[[0, 1], [0.012, 1], [0.03, 0]], filt=lp(6500)),
        rec(DEV, CRACKLE, 0.015, 0.25, cents=-300, gain=1, env=[[0, 1], [0.15, 0.8], [0.25, 0]], filt=bp(2400, 0.6)),
        rec(DEV, RIP, 0.004, 0.09, cents=-400, gain=-1, env=[[0, 0], [0.004, 1], [0.05, 0.6], [0.09, 0]], filt=bp(2300, 0.6)),
        rec(DEV, ROLL, 0.008, 0.16, cents=300, gain=-8, env=[[0, 0], [0.012, 1], [0.08, 0.6], [0.16, 0]], filt=bp(190, 0.6)),
        *zigzag(20),
        crystal(0.004, D5, 0.22, -12),
    ]


# Ice, six takes because it plays five times a second
SNAP = [ev('119452', 0.591, -4), ev('135445', 0.079, 1), take('329744', 1.105, 4), ev('119452', 0.693, -3), ev('135445', 0.589, 4), ev('135445', 1.968)]
CHUNK = [take('406076', 0.006), take('406073', 0.014, 5), take('406076', 0.008), take('406073', 0.018, 5), take('406076', 0.005), take('406073', 0.016, 5)]
STREAK = [take('60001', 0.06, 3), ev('394004', 0.235, -2), take('372899', 0.012, -1), ev('427823', 0.19, 4), ev('394004', 0.485, -3), take('60001', 0.075, 7)]
TICK = [take('51038', 0.388), ev('390330', 0.052), take('51038', 0.719), ev('245858', 0.039, -3), take('51038', 0.0, -5), ev('390330', 0.054)]


def icicle():
    return [
        rec(DEV, SNAP, 0, 0.022, cents=-300, gain=-3, env=[[0, 1], [0.01, 1], [0.022, 0]], filt=lp(6000)),
        rec(DEV, CHUNK, 0, 0.08, cents=-400, gain=1, env=fall(0.08), filt=bp(480, 0.6)),
        rec(DEV, STREAK, 0.008, 0.085, cents=900, gain=-3, env=[[0, 0], [0.012, 1], [0.04, 0.5], [0.085, 0]],
            filt={'type': 'bandpass', 'q': 1.6, 'cutoff': [[0, 3200], [0.085, 1700]]}),
        rec(DEV, TICK, 0.055, 0.04, cents=-200, gain=-1, env=[[0, 1], [0.012, 1], [0.04, 0]], filt=lp(6000)),
        crystal(0.002, D6, 0.11, -6, 5500),
    ]


CHAIN = {'room': {'size': 0.6, 'decay': 0.16, 'mix': 0.12}, 'eq': {'low_cut_hz': 70, 'high_shelf': {'hz': 5000, 'gain_db': -4}}}  # TIGHT in build.py
VARY = {'pitch_cents': 45, 'time_pct': 4, 'cutoff_cents': 120, 'gain_db': 1}
WIND = {'chain': CHAIN, 'trim_db': -13, 'variants': 4, 'vary': VARY}
LIGHTNING = {'chain': CHAIN, 'trim_db': -11, 'variants': 4, 'vary': VARY}
ICE = {'chain': CHAIN, 'trim_db': -13, 'variants': 6, 'vary': {**VARY, 'pitch_cents': 30}}

# Only for the audition page: the claws the towers must stay under
CLAW = next(s for s in json.loads((HERE / 'fiend_claw.sfx.json').read_text())['sounds'] if s['id'] == 'claw_i_grunt')

# Shipped as tower_wind, tower_lightning and tower_ice. The ids seed the variation, so other names change the takes the user approved.
save(str(HERE / 'tower_shots.sfx.json'), 'Tower shots', [
    sound('wind_b', 'magic', 'Wind: the air rushes out and sweeps past.', [
        rec(DEV, GUST, 0, 0.28, cents=-200, gain=0, env=[[0, 0, 'cos'], [0.03, 1], [0.14, 0.7], [0.28, 0]], filt=past(1500, 420, 0.28)),
        push(6), crystal(0.01, A5, 0.24, -13, 4500, 0.03),
    ], **WIND),
    sound('lightning_e', 'magic', 'Lightning: a high, ragged bzzzt that spits sparks.', zap(), **LIGHTNING),
    sound('ice_b', 'magic', 'Ice: a softer snap that rings like glass.', icicle(), **ICE),
    CLAW,
], flows=[
    {'name': 'Four wind towers', 'sounds': ['wind_b'] * 16, 'gap': 0},
    {'name': 'Lightning alone', 'sounds': ['lightning_e'] * 5, 'gap': 0.65},
    {'name': 'Ice stream', 'sounds': ['ice_b'] * 15, 'gap': 0},
    {'name': 'All towers and the claws', 'sounds': ['wind_b', 'lightning_e', 'claw_i_grunt', *['ice_b'] * 5] * 4, 'gap': 0}],
    seed=1207, level={'mode': 'match', 'ceiling_dbtp': -1, 'limit_db': 4, 'target_lufs': -15}, style={'tilt_db': -1.5})
