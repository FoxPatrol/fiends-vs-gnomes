"""Builds fiend_recall.sfx.json: the hunter digs his Recall tunnel, then breaks out at the Pit. Needs the sfx-skill plugin, its FSD50K recordings
and the raw ElevenLabs takes fiend-dig_1 and fiend-dig_2, which stay outside this repository.

  python3 fiend_recall.py && python3 <skill>/scripts/sfx.py render fiend_recall.sfx.json --output render_N
"""
import random
import sys
from pathlib import Path

HERE = Path(__file__).parent
kits = sorted(Path.home().glob('.claude/plugins/cache/sfx-skill/sfx-skill/*/skills/sound-effects/scripts/sfxkit.py'),
              key=lambda p: [int(n) for n in p.parts[-5].split('.')])
if not kits:
    sys.exit('sfx-skill plugin not found')
sys.path.insert(0, str(kits[-1].parent))
from sfxkit import bp, hp, lands, lp, noise, rec, rumble, save, sound, thump  # noqa: E402

DEV = 'fsd50k-dev'
SWIPES = [0.19, 0.39, 0.59]  # DIG.contacts in src/client/consts.ts, in seconds of the 1 s cast
BREAK, LAND = 0.2, 0.5  # the climb out: just before DIG.surface, and DIG.settle, in seconds after he arrives
PULL = 0.03  # the claws touch the dirt this long before the pull is loudest
GRAVEL = [0.441, 0.823, 1.583]  # running steps on gravel
SOIL = [0.895, 1.290, 2.391]  # running steps in soil
SPRAY = [1.10, 1.32, 1.52]  # a wheel throwing gravel
# One ElevenLabs swipe for each: file, offset, loudest moment, length. Never alone: its terms want it mixed.
CLAWS = [('fiend-dig_1', 0.35, 0.404, 0.2), ('fiend-dig_2', 0.42, 0.519, 0.26), ('fiend-dig_1', 0.35, 0.404, 0.2)]
rng = random.Random(1207)


def sand(first, length, count, gain):
    """Loose grains: tiny noise ticks, thick at first and then thinning out as they settle."""
    layers = []
    for _ in range(count):
        x = rng.random() ** 1.8
        n = rng.uniform(0.004, 0.012)
        layers.append(noise(first + length * x, n, 'white', env=[[0, 0], [0.001, 1, 'db'], [n, 0.01]],
                            gain=gain - 18 * x + rng.uniform(-7, 2), filt=bp(rng.uniform(1300, 5200), 1.4)))
    return layers


def swipe(i, at):
    """Claws bite, dirt is dragged out, sand flies. Each one digs deeper: lower, longer, heavier."""
    file, offset, peak, n = CLAWS[i]
    cents = -300 - 120 * i
    drag = 0.18 + 0.02 * i
    return [
        rec('elevenlabs', file, lands(peak, offset, cents, at), n, offset=offset, cents=cents, gain=-3 + i,
            env=[[0, 0], [0.015, 1], [n * 0.6, 1], [n, 0]], filt=lp(3000)),
        rec(DEV, '166510', at - 0.004, 0.24, offset=0.036, cents=cents, gain=-4 + i),
        rec(DEV, '401346', at - PULL, drag, offset=GRAVEL[i], cents=cents - 100, gain=4 + i,
            env=[[0, 0], [PULL, 1], [drag * 0.6, 0.6], [drag, 0]], filt=hp(250)),
        rec(DEV, '278930', at - 0.012, 0.17, offset=SOIL[i], cents=cents - 200, gain=1 + i, filt=bp(600, 0.5)),
        rec(DEV, '152657', at - PULL, drag, offset=SPRAY[i], cents=cents, gain=5 + 3 * i,
            env=[[0, 0], [PULL * 2, 1], [drag, 0]], filt=bp(1700 - 150 * i, 0.8)),
        thump(at - 0.005, 115 - 10 * i, 52 - 4 * i, 0.12 + 0.02 * i, gain=-19 + 1.5 * i),
        *sand(at - 0.01, 0.2, 34, i),
    ]



def climb():
    """Muffled claws come up from below, the ground bursts, he lands, and the thrown dirt rains back into the hole."""
    under = {'type': 'lowpass', 'cutoff': [[0, 350], [0.2, 2600]]}  # the earth above him gets thinner
    file, offset, peak, n = CLAWS[1]
    return [
        rumble(0, 140, 0.4, gain=-9, attack=0.16),
        rec(DEV, '401346', 0.0, 0.2, offset=GRAVEL[0], cents=-500, gain=4, env=[[0, 0], [0.18, 1], [0.2, 0]], filt=under),
        rec(DEV, '152657', 0.0, 0.22, offset=SPRAY[0], cents=-400, gain=2, env=[[0, 0], [0.2, 1], [0.22, 0]], filt=under),
        # the burst
        rec('elevenlabs', file, lands(peak, offset, -500, BREAK), n, offset=offset, cents=-500, gain=-2,
            env=[[0, 0], [0.015, 1], [n * 0.6, 1], [n, 0]], filt=lp(3000)),
        rec(DEV, '166510', BREAK - 0.004, 0.3, offset=0.036, cents=-600, gain=0),
        rec(DEV, '278930', BREAK - 0.012, 0.17, offset=SOIL[0], cents=-700, gain=3, filt=bp(500, 0.5)),
        rec(DEV, '152657', BREAK - 0.02, 0.36, offset=SPRAY[1], cents=-200, gain=13,
            env=[[0, 0], [0.04, 1], [0.36, 0.1]], filt=bp(1700, 0.7)),
        thump(BREAK - 0.005, 110, 45, 0.2, gain=-15),
        *sand(BREAK, 0.36, 90, 2),
        # both feet
        rec(DEV, '278930', LAND - 0.012, 0.09, offset=SOIL[2], cents=-900, gain=3, filt=bp(600, 0.5)),
        rec(DEV, '166510', LAND + 0.02, 0.28, offset=0.036, cents=-900, gain=0),
        thump(LAND, 95, 42, 0.2, gain=-12),
        # what he threw up comes down and fills the hole
        rec(DEV, '152657', LAND - 0.1, 0.55, offset=1.3, cents=-350, gain=6, env=[[0, 0], [0.12, 1], [0.3, 0.45], [0.55, 0]],
            filt=bp(1500, 0.8)),
        *sand(LAND - 0.08, 0.42, 110, 1),
    ]


save(str(HERE / 'fiend_recall.sfx.json'), 'Fiend Recall', [
    sound('recall_dig', 'foley', 'Three claw swipes in dirt and sand, each deeper, then loose earth runs into the hole.', [
        *(layer for i, at in enumerate(SWIPES) for layer in swipe(i, at)),
        rec(DEV, '152657', 0.70, 0.42, offset=1.9, cents=-400, gain=9, env=[[0, 0], [0.08, 1], [0.42, 0]], filt=bp(1400, 0.6)),
        *sand(0.72, 0.32, 60, 0),
    ], chain={'room': {'size': 0.6, 'decay': 0.2, 'mix': 0.07}, 'eq': {'high_shelf': {'hz': 6000, 'gain_db': -3}}},
        trim_db=-4, variants=1),
    sound('recall_rise', 'foley', 'He claws up from below, bursts out of the ground, lands heavily, and dirt rains back.', climb(),
          chain={'room': {'size': 0.6, 'decay': 0.2, 'mix': 0.07}, 'eq': {'high_shelf': {'hz': 6000, 'gain_db': -3}}},
          trim_db=-4, variants=1),
], flows=[{'name': 'Recall', 'sounds': ['recall_dig', 'recall_rise'], 'gap': 0}],
    seed=1207, level={'mode': 'match', 'ceiling_dbtp': -1, 'limit_db': 4, 'target_lufs': -15}, style={'tilt_db': -1.5})
