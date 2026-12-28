"""Builds interface.sfx.json: opening the tray, choosing an option, buying and selling. Needs the sfx-skill plugin, and its
FSD50K recordings.

  python3 interface.py && python3 <skill>/scripts/sfx.py render interface.sfx.json --output render_interface_N
"""
import sys
from pathlib import Path

HERE = Path(__file__).parent
kits = sorted(Path.home().glob('.claude/plugins/cache/sfx-skill/sfx-skill/*/skills/sound-effects/scripts/sfxkit.py'),
              key=lambda p: [int(n) for n in p.parts[-5].split('.')])
if not kits:
    sys.exit('sfx-skill plugin not found')
sys.path.insert(0, str(kits[-1].parent))
from sfxkit import bp, decay, hp, lp, modal, rec, save, sound, take  # noqa: E402

DEV = 'fsd50k-dev'
TIGHT = {'room': {'size': 0.6, 'decay': 0.16, 'mix': 0.1}, 'eq': {'high_shelf': {'hz': 5000, 'gain_db': -4}}}

PAT = [take('137084', 0.555), take('137084', 0.291, 2.2), take('137084', 0.02, 5.4)]  # a hand pats wood
COIN = [take('349281', 0.142), take('349278', 0.097, -6), take('349280', 0.11)]  # one coin falls on others
TABLE = [take('391951', 0.227), take('391951', 1.698, 0.8), take('391951', 2.815)]  # coins fall on wood


def pat(start, cents=0, gain=0.0, length=0.09):
    return rec(DEV, PAT, start, length, cents=cents, gain=gain, env=decay(length), filt=hp(140))


def coin(start, takes, cents=0, gain=0.0, length=0.2):
    return rec(DEV, takes, start, length, cents=cents, gain=gain, env=decay(length), filt=lp(5000))


def buy():
    """Coins go down on the counter, then a knock closes the deal."""
    return [
        rec(DEV, TABLE, 0, 0.11, gain=-6, env=[[0, 0], [0.002, 1], [0.05, 0.7], [0.11, 0]], filt=hp(200)),
        coin(0.055, COIN, -200, -3, 0.16),
        pat(0.15, -500, 1, 0.13),
        modal(0.15, 0.12, 210, 6, modes=4, hardness=0.4, gain=-17),
    ]


CHING = 0.08  # the bell answers the lever this long after it
END = 0.31  # as short as buying


def ka():
    """The till's lever: one short, dry clunk of wood and iron."""
    return [
        pat(0, -300, 12, 0.075),
        rec(DEV, '386204', 0, 0.03, cents=-500, gain=3, env=[[0, 1], [0.02, 1], [0.03, 0]], filt=bp(1800, 0.6)),
    ]


def ching():
    """The bell bursts out bright, rings, and is gone by END. Its 1249 Hz partial becomes D6."""
    n = END - CHING
    return rec('fsd50k-eval', '433596', CHING, n, offset=0.028, cents=-107, gain=5,
               env=[[0, 1], [0.08, 0.8], [0.16, 0.4], [n, 0]], filt=lp(5000))


def clash():
    """Coins jump in the drawer on the same moment: the "ch" of the ching."""
    return rec(DEV, COIN, CHING, 0.1, cents=200, gain=3, env=decay(0.1), filt=hp(1500))


# The bell keeps its top, so no high shelf
TIGHT_BRIGHT = {'room': {'size': 0.6, 'decay': 0.1, 'mix': 0.06}}
VARY = {'pitch_cents': 40, 'time_pct': 4, 'cutoff_cents': 100, 'gain_db': 1}

# Shipped as ui_open, ui_select, buy and sell. The id seeds the variation, so another name changes the takes the user approved.
save(str(HERE / 'interface.sfx.json'), 'Interface', [
    sound('ui_open_a', 'ui', 'The tray opens: a wooden drawer slides out and stops.', [
        rec(DEV, '319635', 0, 0.26, offset=0.175, cents=200, gain=4, env=[[0, 0], [0.004, 1], [0.14, 0.8], [0.26, 0]], filt=bp(1100, 0.6)),
        pat(0.13, -200, 1, 0.12),
    ], chain=TIGHT, trim_db=-10, variants=1),
    sound('ui_select_a', 'ui', 'Any option is chosen: one soft tap on wood.', [
        pat(0, 300, 0, 0.07),
        modal(0, 0.05, 620, 5, modes=3, hardness=0.45, gain=-19),
    ], chain=TIGHT, trim_db=-13, variants=3, vary=VARY),
    sound('buy_a', 'ui', 'Bought: coins go down on a wooden counter, and a knock closes the deal.', buy(),
          chain=TIGHT, trim_db=-8, variants=3, vary=VARY),
    sound('sell_i', 'ui', 'Sold, ka-ching: a wooden clunk, then a small bright bell and coins.', [
        *ka(), ching(), clash(),
    ], chain=TIGHT_BRIGHT, trim_db=-8, variants=3, vary=VARY),
], flows=[
    {'name': 'Open, choose, buy', 'sounds': ['ui_open_a', 'ui_select_a', 'ui_select_a', 'buy_a'], 'gap': 0.4},
    {'name': 'Buy, then sell', 'sounds': ['buy_a', 'sell_i'], 'gap': 0.6}],
    seed=1207, level={'mode': 'match', 'ceiling_dbtp': -1, 'limit_db': 4, 'target_lufs': -15}, style={'tilt_db': -1.5})
