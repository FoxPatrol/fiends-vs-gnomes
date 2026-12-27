# Thornhold: Maps

Three original maps in one style: a lopsided grid of walled **plots** (base sites) separated by open lanes, with the Ravager's Den near the middle. [tools/make_maps.py](tools/make_maps.py) generates and checks them.

**Legend for the pictures:** green = inside a plot, grey = lane, dark grey or water = impassable, orange = gold crystals, blue = blue crystals, red = the Den, yellow dots = Warden starts, numbers = sites (ordered by closeness to the middle).

## Rules every map follows

- **Not symmetrical.** Plots differ in size, shape, entrances and neighbours.
- **Crystals line the inside wall** of each plot, facing away from the main entrance.
- **Gold crystals are in the plots nearest the Den** and give Motes twice as much. The richest ground is the most dangerous.
- **Every plot has exactly one entrance, 4 tiles wide.** A wall in the middle keeps the Ravager out and leaves a 1-tile gap on each side for a Warden.
- **A gold plot's entrance faces the Den**, with the gold far from it. The Ravager never has to walk around to get in.
- More plots than Wardens. Wardens may share a plot, at a cost ([game-design.md](game-design.md) 4.4).

The script checks, for every plot: the Ravager can reach it, a wall in the entrance keeps the Ravager out, a Warden can still slip past it, there is room to build, and it is within reach during the head start. No gold plot may be a longer walk from the Den than the typical plot.

| Map | Size (tiles) | Plots | Gold | Shapes | Players | Feel |
|---|---|---|---|---|---|---|
| Cinder Hollow | 128 x 112 | 10 | 3 | 9 | 2 to 4 | Small, fast |
| Blackbriar Basin | 160 x 144 | 16 | 5 | 12 | 5 to 8 | The standard |
| Drowned Reach | 192 x 160 | 21 | 6 | 17 | 6 to 8 | Water between plots, long walks |

## Blackbriar Basin

![Blackbriar Basin](maps/blackbriar-basin.png)

## Cinder Hollow

![Cinder Hollow](maps/cinder-hollow.png)

## Drowned Reach

![Drowned Reach](maps/drowned-reach.png)

## To check in playtests

- Are gold plots worth the danger, or does nobody take them?
- Can one wall in the single entrance turn a plot into an unbeatable turtle?
- Are the lanes wide enough for towers and a fleeing Warden to matter?
- Is room for 4x4 buildings enough? Every plot on the current maps fits at least 6, but the script does not check this.
- No map has been played.
