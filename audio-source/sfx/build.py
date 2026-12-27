"""Builds thornhold.json, the first Thornhold sound pack. Needs the sfx-skill plugin.

  python3 build.py && python3 <skill>/scripts/sfx.py render thornhold.json --output render_N
"""
import random
import sys
from pathlib import Path

HERE = Path(__file__).parent
kits = sorted(Path.home().glob('.claude/plugins/cache/sfx-skill/sfx-skill/*/skills/sound-effects/scripts/sfxkit.py'),
              key=lambda p: [int(n) for n in p.parts[-5].split('.')])  # 0.10 is newer than 0.5
if not kits:
    sys.exit('sfx-skill plugin not found')
sys.path.insert(0, str(kits[-1].parent))
from sfxkit import bp, call, crack, hp, lp, modal, noise, rumble, save, sound, thump, tone, whoosh  # noqa: E402

# The music loop (glade.mp3) is in D major, so horns and chimes use its notes. lose turns to D minor.
# Knocks, stones and hammer taps are tuned by material, not by key.
D2, A2, D3, F3, A3, D4, FS4, A4, D5, FS5, A5, D6 = (
    73.42, 110.0, 146.83, 174.61, 220.0, 293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66)

# One iron bell, reused at different sizes: hum, prime, minor third, fifth, nominal and upper partials.
BELL = [1, 2.01, 2.37, 2.94, 4.07, 5.43, 6.79, 8.21]
SPACE = {'size': 0.6, 'decay': 0.45, 'mix': 0.12}
TIGHT = {'size': 0.6, 'decay': 0.16, 'mix': 0.12}  # the same room, closed sooner for the shortest sounds
# The roar swells, then sinks away, so it reads as far off.
ROAR = [[0, 0, 'cos'], [0.2, 1], [0.55, 0.85, 'cos'], [1.15, 0]]


def ring(layer):
    """Lets a long ring fade to nothing, so it never stops while still sounding."""
    n = layer['length']
    return {**layer, 'env': [[0, 1], [n * 0.35, 1, 'cos'], [n, 0]]}


def bell(start, length, hum, t_d, hardness=0.7, gain=0, low_cut=None):
    layer = ring(modal(start, length, hum, t_d, modes=len(BELL), hardness=hardness, gain=gain, detune=0, ratios=BELL))
    return {**layer, 'filter': hp(low_cut)} if low_cut else layer


def wood(start, length, hz, t_d=4, hardness=0.5, gain=0):
    return modal(start, length, hz, t_d, modes=5, hardness=hardness, gain=gain)


def horn(start, length, hz, gain=0, bright=6, attack=0.09, hold=0.5, scoop=0.96):
    """Two slightly detuned reeds that open as they swell and close as they fade."""
    layers = []
    for cents in (-5, 6):
        f = hz * 2 ** (cents / 1200)
        layers.append(tone(
            start, length, [[0, f * scoop], [attack * 1.4, f]], wave='saw', gain=gain,
            env=[[0, 0, 'cos'], [attack, 1], [length * hold, 0.8, 'db'], [length, 0]],
            filt={'type': 'lowpass', 'q': 0.8, 'cutoff': [
                [0, hz * 1.5], [attack * 2, hz * bright], [length * hold, hz * bright * 0.7], [length, hz * 1.5]]}))
    return layers


def rubble(first, last, count, seed):
    """Stones and beams landing: rough noise chunks over dull weight, since clear pitches sound like toy blocks."""
    rng, layers = random.Random(seed), []
    for i in range(count):
        x = i / (count - 1)
        at = first + (last - first) * x ** 1.2 + rng.uniform(0, 0.03)
        big = rng.random() < 0.4
        n = rng.uniform(0.09, 0.16) if big else rng.uniform(0.03, 0.07)
        gain = -9 * x + rng.uniform(-6, 1)
        layers.append(noise(at, n, 'pink', env=[[0, 0], [0.002, 1, 'db'], [n, 0.003]], gain=gain + (10 if big else 6),
                            filt=bp(rng.uniform(220, 520) if big else rng.uniform(700, 2100), 0.8)))
        if big:
            layers.append(thump(at, rng.uniform(95, 140), rng.uniform(45, 60), 0.12, gain=gain - 7))
    return layers


sounds = [
    sound('alarm', 'impact', 'My building is under attack: three fast strikes on an iron bell.', [
        # low_cut thins the hum: the music fills 150-500 Hz, so the bell has to speak above it
        bell(0.00, 0.40, 292, 175, 0.8, -2, 750),
        bell(0.17, 0.40, 294.5, 175, 0.8, -1, 750),
        bell(0.34, 1.00, D4, 255, 0.82, 0, 750),
        *[modal(t, 0.09, 820, 12, hardness=0.75, gain=-10) for t in (0, 0.17, 0.34)],
        *[wood(t, 0.1, 210, 5, 0.5, -16) for t in (0, 0.17, 0.34)],
    ], trim_db=2),

    sound('hunt_start', 'impact', 'The Ravager is released: a deep war horn, then a far roar and its echo.', [
        *horn(0, 2.0, D2, -5, bright=9, attack=0.16, hold=0.7),
        *horn(0.03, 1.95, D3, -6, bright=7, attack=0.2, hold=0.7),
        *horn(0.06, 1.9, A2, -11, bright=7, attack=0.2, hold=0.7),
        noise(0, 0.5, 'pink', env=[[0, 0], [0.08, 1], [0.5, 0]], filt=bp(500, 1), gain=-22),
        {**call('ravager', 'attack', 1.72, 4), 'filter': lp(1100), 'env': ROAR},
        {**call('ravager', 'attack', 1.98, -6), 'filter': lp(550), 'env': ROAR},
        noise(1.75, 1.6, 'pink', env=[[0, 0, 'cos'], [0.25, 1, 'cos'], [1.6, 0]], filt=bp(380, 1.2), gain=-8),
        rumble(1.75, 130, 1.5, gain=-8, attack=0.25),
    ]),

    sound('win', 'magic', 'Wardens or Ravager win: horns climb a D major chord, iron chimes ring on top.', [
        *horn(0.00, 0.42, D3, -8, attack=0.05),
        *horn(0.24, 0.42, A3, -8, attack=0.05),
        *horn(0.48, 0.46, D4, -8, attack=0.05),
        *horn(0.76, 2.3, D3, -9, attack=0.08, hold=0.45),
        *horn(0.76, 2.3, FS4, -11, attack=0.08, hold=0.45),
        *horn(0.76, 2.3, A3, -11, attack=0.08, hold=0.45),
        *horn(0.76, 2.3, D4, -10, attack=0.08, hold=0.45),
        *[ring(modal(t, 1.2, f, 260, modes=3, hardness=0.5, gain=g + 2, detune=0))
          for t, f, g in ((0, D4, -11), (0.24, A4, -11), (0.48, D5, -10))],
        *[ring(modal(t, 2.4, f, 420, modes=3, hardness=0.55, gain=g + 2, detune=0))
          for t, f, g in ((0.76, FS5, -9), (0.84, A5, -11), (0.92, D6, -13))],
        thump(0.76, 110, D2, 0.5, gain=-8),
    ]),

    sound('lose', 'magic', 'Defeat: a low bell tolls, dark horns sink through D minor and close.', [
        bell(0, 2.4, D3, 200, 0.35, -7),
        *horn(0.05, 1.0, A3, -9, bright=5.5, attack=0.15),
        *horn(0.80, 1.0, F3, -8, bright=5.5, attack=0.15),
        *horn(1.55, 2.0, D3, -6, bright=6, attack=0.18, hold=0.35),
        *horn(1.55, 2.0, D2, -9, bright=7, attack=0.18, hold=0.35),
        tone(1.55, 2.0, [[0, F3], [0.9, F3], [2.0, F3 * 0.94]], wave='triangle', gain=-13,
             env=[[0, 0, 'cos'], [0.25, 1], [0.8, 0.7, 'db'], [2.0, 0]]),
        thump(1.55, 95, 42, 0.8, gain=-5),
        rumble(1.55, 110, 1.6, gain=-12, attack=0.05),
    ]),

    sound('claw_hit', 'impact', 'Heavy claws rake a stone and wood wall: three claws a few ms apart.', [
        *[modal(t, 0.16, hz, 7, modes=6, hardness=0.5, gain=g, detune=40)
          for t, hz, g in ((0, 620, 1), (0.017, 830, -1), (0.038, 540, 0))],
        wood(0.002, 0.22, 165, 6, 0.5, -3),
        thump(0, 125, 52, 0.2, gain=-9),
        noise(0.004, 0.2, 'pink', env=[[0, 0], [0.012, 1, 'db'], [0.2, 0]], gain=11,
              filt={'type': 'bandpass', 'q': 1, 'cutoff': [[0, 1700], [0.2, 650]]}),
    ], variants=4, vary={'pitch_cents': 70, 'time_pct': 8, 'cutoff_cents': 200, 'gain_db': 2},
        chain={'room': {**SPACE, 'decay': 0.3}, 'eq': {'high_shelf': {'hz': 4000, 'gain_db': -4}}}, trim_db=-8),

    sound('building_break', 'impact', 'A building falls: beams splinter, the wall gives way, heavy rubble pours down.', [
        *[noise(t, n, 'white', env=[[0, 0], [0.001, 1, 'db'], [n, 0.003]], gain=g, filt=bp(hz, 0.7))
          for t, n, g, hz in ((0, 0.06, 13, 1300), (0.028, 0.035, 7, 2000), (0.05, 0.07, 11, 1000), (0.085, 0.09, 9, 750))],
        modal(0, 0.16, 190, 3, modes=8, hardness=0.7, gain=-3, detune=60, ratios=[1, 1.37, 1.83, 2.6, 3.4, 4.7, 6.1, 7.9]),
        thump(0.085, 105, 36, 0.6, gain=0),
        noise(0.08, 1.15, 'pink', env=[[0, 0], [0.05, 1, 'db'], [0.5, 0.35, 'db'], [1.15, 0.003]], gain=4,
              filt={'type': 'lowpass', 'cutoff': [[0, 2200], [1.15, 380]]}),
        rumble(0.08, 170, 1.15, gain=-3, attack=0.04),
        *rubble(0.16, 1.05, 34, seed=7),
    ], chain={'saturation': {'drive': 0.35, 'mix': 0.6}}, crackle=True, trim_db=-2),

    sound('tower_shot', 'magic', 'A tower casts its bolt: a breath of air, a warm glow that lifts, a small chime.', [
        whoosh(0, 0.24, 500, 1900, gain=5, peak=0.35),
        *[tone(0, 0.26, [[0, hz * 0.84], [0.07, hz]], gain=g, vibrato={'rate_hz': 11, 'depth_cents': 18},
               env=[[0, 0, 'cos'], [0.02, 1, 'db'], [0.26, 0.004]])
          for hz, g in ((D4, -13), (D4 * 1.008, -15), (A4, -11), (D5, -12))],
        ring(modal(0.035, 0.24, D5, 90, modes=2, hardness=0.45, gain=-5, detune=0)),
        ring(modal(0.065, 0.22, A5, 110, modes=2, hardness=0.45, gain=-7, detune=0)),
        thump(0, 150, 80, 0.09, gain=-10),
    ], variants=4, vary={'pitch_cents': 45, 'time_pct': 7, 'cutoff_cents': 180, 'gain_db': 1.5},
        chain={'room': TIGHT}, trim_db=-11),

    sound('upgrade_done', 'impact', 'Upgrade finished: one hammer tap on iron, then a warm two-note chime.', [
        modal(0, 0.12, 620, 14, hardness=0.6, gain=-5),
        wood(0, 0.12, 190, 5, 0.5, -3),
        ring(modal(0.17, 0.65, D5, 150, modes=3, hardness=0.35, gain=-3, detune=0)),
        ring(modal(0.25, 0.6, A5, 190, modes=2, hardness=0.35, gain=-6, detune=0)),
        tone(0.17, 0.6, D4, gain=-13),
    ], chain={'room': {**SPACE, 'decay': 0.3}}, trim_db=-4),

    sound('stun', 'impact', 'Stunned: a sharp snap, then a small bell that wobbles and sinks.', [
        crack(0, -5, 2200, 0.008),
        wood(0, 0.1, 480, 4, 0.8, 0),
        thump(0, 170, 80, 0.12, gain=-6),
        *[tone(0.06, 0.95, [[0, hz], [0.95, hz * 0.89]], gain=g, vibrato={'rate_hz': 6.5, 'depth_cents': 55},
               env=[[0, 0, 'cos'], [0.03, 1, 'db'], [0.95, 0.004]])
          for hz, g in ((A4, -14), (A4 * 2.01, -10), (A4 * 2.035, -12), (A4 * 2.4, -17), (A4 * 4.03, -24))],
    ], trim_db=-3),

    sound('error', 'ui', 'Cannot do that: one soft, low knock on hollow wood.', [
        {**layer, 'env': [[0, 0, 'cos'], [0.005, 1], [layer['length'] * 0.6, 1, 'cos'], [layer['length'], 0]]}  # felted
        for layer in (wood(0, 0.13, 235, 8, 0.3, 0), wood(0, 0.15, 155, 9, 0.25, -5),
                      modal(0, 0.1, 480, 12, modes=2, hardness=0.35, gain=-9))
    ], chain={'room': TIGHT}, trim_db=-8),
]

save(str(HERE / 'thornhold.json'), 'Thornhold first pack', sounds, variants=1, seed=1207,
     level={'mode': 'match', 'ceiling_dbtp': -1, 'limit_db': 4, 'target_lufs': -15},
     style={'space': SPACE, 'tilt_db': -1.5},
     voices={'ravager': {'kind': 'human', 'size': 2.3, 'pitch': 82, 'range': 5, 'rate': 2.6, 'breath': 0.35, 'rough': 0.8}},
     flows=[
         {'name': 'wall under attack', 'gap': 0.2,
          'sounds': ['claw_hit', 'claw_hit', 'tower_shot', 'alarm', 'claw_hit', 'tower_shot', 'building_break']},
         {'name': 'tower fight', 'gap': 0.15, 'sounds': ['tower_shot', 'tower_shot', 'claw_hit', 'tower_shot', 'stun']},
         {'name': 'win then lose', 'gap': 0.8, 'sounds': ['win', 'lose']}])
