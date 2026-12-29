---
title: Recipes
summary: "Which files to touch, in order, to add a spell, building, item, command action or snapshot field"
covers:
  - src/shared/model.ts
---

# Recipes

> Which files to touch, in order, to add a spell, building, item, command action or snapshot field

## Purpose

The common additions cross the simulation, the client, the text, the numbers and the tests. Each list below names every place, so nothing is found out late. "Compiler" marks a step that `npm run check` reports when you forget it. The other steps fail silently, so tick them off by hand.

Before any of them: the rule or number must already be in `game-design.md` or `balance.md` (see [AGENTS.md](../AGENTS.md)).

## Invariants and contracts

- Every recipe ends with the checks in the table of [AGENTS.md](../AGENTS.md#commands), the doc that owns the changed code, and a look at it in the game (`node tools/scene.ts`).

## Gotchas

- **Trap: a new `Game.random()` call changes every seeded match.** `npm run test:bots` can then fail with nothing wrong. See [testing.md](testing.md).
- **Trap: old model names.** The gear files of the Pauldron and the Helmet are called `fiend-heart` and `fiend-salve`. `FIEND_GEAR` in `src/client/consts.ts` lists the files, and `src/client/gear.ts` maps their nodes.

## How it works

### A spell

1. `src/shared/balance.ts`: `SpellKey` and `spells` (compiler), `durations` for a timed effect (compiler, unless the key is left out of `Effect`), and `support` or `mobility` if a Gnome can pick it.
2. `src/shared/text.ts`: `TEXT.spells`. It is a loose record, so a missing line shows as an empty hint.
3. `src/sim/spells.ts::startCast`: the target checks. A new key falls into `default`, which aims at open ground in range, as Blink does. `src/sim/spells.ts::finishCast`: the effect.
4. Who gets it: `p.spells` in `src/sim/game.ts` (Fiend, bots) or `src/sim/afterlife.ts::revive` (Spirit, Hound).
5. An effect that lasts needs a field on `Entity` in `src/shared/model.ts`, and its rule in `src/sim/rules.ts` if both the tick and the snapshot use it.
6. What an enemy may see: `src/sim/view.ts::snapshot` hides an enemy's target and unseen spot. Check any new field there.
7. Add a Clockwork tile in `src/client/icons/` as described in [art.md](art.md#clockwork-spells). Set the spell color in `src/client/consts.ts` and draw its channel and lasting effects in `src/client/spellFx.ts`. Check the aim hint in `src/client/deck.ts`, the overhead bar in `src/client/status.ts`, a projectile in `src/client/shots.ts`, the cast pose in `src/client/models.ts` or `src/client/fiend.ts`, and a sound in `src/client/sound.ts`.
8. `src/sim/bots.ts` if bots should cast it. `balance.md`, abilities table. Tests in `test/spells.test.ts`, and `test/vision.test.ts` if it hides or reveals.

### A building

1. `src/shared/balance.ts`: `BuildingKind`, `buildings` and `descriptions` (compiler), and `limits` if there is a cap.
2. What it does each tick: `src/sim/units.ts`. Orders given to it: `src/sim/economy.ts::manage`. What it shows when inspected: `src/sim/view.ts::snapshot`.
3. Add the kind and its key to `BUILD_KEYS` in `src/client/views.ts`.
4. `src/client/shapes.ts`: the color and the shape used until the model is loaded.
5. Model `src/client/models/<kind>.glb` in lower case, named in `UNIT_MODELS` (`src/client/models.ts`), or in `LEVELS_PER_MODEL` (`src/client/consts.ts`) when levels change the look. Picture `src/client/icons/unit-<model>.png`. Both follow [art.md](art.md).
6. The list of kinds in the draw test of `test/models.test.ts`, which is kept by hand. `balance.md`, and a test in `test/economy.test.ts`.

### A Pit item

1. `src/shared/balance.ts`: `ItemName`, and one `line(...)` call that fills `gear`. The compiler does not notice a missing `line`.
2. How copies add up: `src/sim/player.ts::Player.bonus` sums some items and takes the best of the rest. Items that can't be bought twice are listed in `src/sim/economy.ts::shop`.
3. The effect: `src/sim/rules.ts`, so the tick and the snapshot agree.
4. Look: `BONES` and the worn parts in `src/client/gear.ts`, and icons `src/client/icons/<item>-<form>.png`, drawn by `tools/item-icons.ts`.
5. `balance.md`, items table. Worn parts in `test/models.test.ts` and `test/fiend.test.ts`.

### A command action

1. `src/shared/model.ts`: `actions`, and `Fields` with what it carries (compiler). The server accepts whatever is in `actions`.
2. `src/sim/game.ts::Game.command`: check range, ownership, cost and cooldown there. The network can send any field with any value, whatever the type says.
3. If it works on several units at once: `groupActions` in `src/server/rooms.ts`.
4. The client sends it with `src/client/connection.ts::send` or `src/client/actions.ts::sendGroup`.
5. Tests: the rule in its area's file, and the order filter in `test/rooms.test.ts`.

### A snapshot field

1. `src/shared/model.ts`: `Snapshot` or `Entity`.
2. `src/sim/view.ts::snapshot`: the compiler catches a missing required `Snapshot` field. For an optional death location such as `fiendBody`, check the original unit with `visible` even after removal. A new `Entity` field is sent as it is for every visible unit, enemies too, and the compiler says nothing. Filter it there if an enemy may not know it.
3. A test in `test/vision.test.ts` that the wrong viewer does not get it.
4. The client reads it. It never works a result out itself.

## Key files

| Path / symbol | Role |
|---|---|
| `src/shared/model.ts` | Actions, their fields, entities and the snapshot |
| `src/shared/balance.ts` | Every kind, key and number |
| `src/sim/view.ts::snapshot` | The filter between the simulation and a player |

## Decisions

- 2026-12-28: The recipes are one doc, because an agent that adds a feature needs all domains at once. The reasons behind each step stay in the doc that owns the domain.

## Related

- [Simulation](simulation.md), [Rendering](rendering.md), [Client UI](client-ui.md), [Art](art.md): how each place works
- [Testing](testing.md): where a new test goes
