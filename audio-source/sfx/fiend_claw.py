"""Builds fiend_claw.sfx.json: a demon's claws hit a building like a fist on a heavy wooden door. Needs the sfx-skill plugin, and its
FSD50K recordings.

  python3 fiend_claw.py && python3 <skill>/scripts/sfx.py render fiend_claw.sfx.json --output render_claw_N
"""
import sys
from pathlib import Path

HERE = Path(__file__).parent
kits = sorted(Path.home().glob('.claude/plugins/cache/sfx-skill/sfx-skill/*/skills/sound-effects/scripts/sfxkit.py'),
              key=lambda p: [int(n) for n in p.parts[-5].split('.')])
if not kits:
    sys.exit('sfx-skill plugin not found')
sys.path.insert(0, str(kits[-1].parent))
from sfxkit import bp, hp, lp, rec, save, sound, take, thump  # noqa: E402

DEV = 'fsd50k-dev'
HIT = 0.012  # every part of the blow peaks here
LEAD = 0.006  # each take starts this long before its own peak


def takes(file, peaks, gains=(0, 0, 0, 0)):
    """One strike of a recording for each of the four variants."""
    return [take(file, round(p - LEAD, 4), g) for p, g in zip(peaks, gains)]


POUND = takes('336391', (0.327, 0.544, 0.752, 1.157))  # a fist pounding a door
KNOCK = takes('349287', (0.175, 0.362, 0.548, 0.737), (0, 2.7, 1, 3.4))  # knuckles on a wooden door
CHOP = [take('386223', 0), take('386223', 0.4, 3.8), take('386224', 0), take('386223', 0.4, 3.8)]  # an axe in wood
SCRAPE = takes('104008', (0.424, 0.47, 0.424, 0.50))  # a tool dragged over wood, close
SPLIT = takes('164472', (0.173, 0.251, 0.173, 0.251), (0, 6.9, 0, 6.9))  # a branch cracks
BARK = [take('420447', 0.105), take('420448', 0.135), take('420449', 0.06), take('420450', 0.09)]  # one dog


def blow(gain=0):
    """The fist and the hollow door behind it."""
    return [
        rec(DEV, POUND, HIT - LEAD, 0.19, cents=-100, gain=gain, env=[[0, 0], [0.002, 1], [0.08, 0.8], [0.19, 0]], filt=hp(130)),
        rec(DEV, KNOCK, HIT - LEAD, 0.18, cents=-350, gain=gain, filt=hp(110)),
        rec(DEV, '256857', HIT - LEAD, 0.2, offset=0.457, cents=-100, gain=gain - 5,
            env=[[0, 0], [0.002, 1], [0.06, 0.6], [0.2, 0]], filt=hp(160)),  # the recording booms at 55 Hz
        thump(HIT - 0.005, 120, 55, 0.13, gain=gain - 17),
    ]


def rake(gain=0):
    """Three claws bite a few ms apart, then drag down the planks."""
    return [
        *[rec(DEV, CHOP, HIT - 0.002 + late, 0.07, cents=cents, gain=gain + g, filt=bp(hz, 0.7))
          for late, cents, g, hz in ((0, -200, 0, 1500), (0.019, 100, -3, 2100), (0.041, -400, -2, 1200))],
        rec(DEV, SCRAPE, HIT, 0.24, cents=-500, gain=gain + 8, env=[[0, 0], [0.02, 1], [0.1, 0.7], [0.24, 0]], filt=bp(1500, 0.6)),
    ]


def grunt(gain=0):
    """A big dog, an octave and more down."""
    return rec(DEV, BARK, HIT, 0.34, cents=-1500, gain=gain, env=[[0, 0], [0.04, 1], [0.16, 0.7], [0.34, 0]], filt=lp(2200))


CHAIN = {'room': {'size': 0.6, 'decay': 0.16, 'mix': 0.08}, 'eq': {'high_shelf': {'hz': 5000, 'gain_db': -4}}}

save(str(HERE / 'fiend_claw.sfx.json'), 'Fiend claw attack', [
    # Shipped as claw_hit. The id seeds the variation, so another name changes the takes the user approved.
    sound('claw_i_grunt', 'impact', 'A fist and three claws on a hard wooden door, the wood cracks, and a beast grunts behind it.', [
        *blow(-1), *rake(-3),
        rec(DEV, SPLIT, HIT + 0.012, 0.1, cents=-300, gain=-1, filt=lp(5000)),
        grunt(-6),
    ], chain=CHAIN, trim_db=-8, variants=4, vary={'pitch_cents': 50, 'time_pct': 4, 'cutoff_cents': 120, 'gain_db': 1}),
], flows=[{'name': 'Four hits', 'sounds': ['claw_i_grunt'] * 4, 'gap': 0.5}],
    seed=1207, level={'mode': 'match', 'ceiling_dbtp': -1, 'limit_db': 4, 'target_lufs': -15}, style={'tilt_db': -1.5})
