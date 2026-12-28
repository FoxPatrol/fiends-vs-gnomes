---
title: Simulation
summary: "How a match is simulated: ticks, commands, movement, combat, economy, vision, bots and shared balance data"
covers:
  - src/sim/*
  - src/shared/balance.ts
  - src/shared/model.ts
---

# Simulation

> How a match is simulated: ticks, commands, movement, combat, economy, vision, bots and shared balance data

## Purpose

The simulation is the authoritative state of one match. It lives in `src/sim/` and imports no sockets, DOM or timers, so the server runs it and the tests run it headless with a seed. Clients send commands and receive filtered snapshots from `Game.view`. They never compute results. The rules are in [game-design.md](../game-design.md) and the numbers are in [balance.md](../balance.md). This doc explains how the code enforces them.

## How it works

Time is counted in ticks. `hz` is 20 ticks per second, `Game.t` is `tick / hz`, and `dt` is `1 / hz`. The match starts at `start` (40 seconds). The Fiend joins `Game.units` at tick `start * hz`, so before that it does not exist in the world.

Each server tick calls `Game.step`. It runs these phases in order:

1. Expire old hits (0.8 s) and shots. Resolve Snare impacts that have reached their point.
2. Respawn dead Spirits and Hounds. Let bots revive dead Gnomes.
3. For each player: resolve finished casts, regenerate, let bots think (every 0.5 s), let an idle Fiend attack a Gnome within 12 tiles, and move (`Game.move`). Then pick up drops.
4. Work out whether the Fiend is detected (not hidden, or a ready Lantern within 10 tiles). Then process each unit in `Game.units` order: demolition, construction, cart driving, Barrier expiry, upgrades, patrols, Mole mining, income, and tower or Sellsword fire.
5. For each player: call `Game.defeat` if HP is 0, and credit income once per second (when `tick % hz === 0`). Remove dead units.
6. Set the winner.

Order matters in three places:

- Damage lands when a shot fires, inside `Game.hurt`, which runs in phase 4. The shot object only draws the projectile. Fiend hits and tower hits are instant. Snare is the exception: it hits at impact time.
- Death is resolved at the end of the tick (phase 5), not when HP reaches 0. `hurt` ignores any unit whose HP is already 0, so nothing lands twice.
- The win check runs last. If the Fiend and the last Gnome die on the same tick, the Fiend is checked first, so the Gnomes win. This matches [game-design.md](../game-design.md) section 2.2.

`Game.step` returns at once when `winner` is set, and `Game.command` does the same.

## Command validation

`Game.command` is the only place where a player's request changes state. A group order carries `ids`, and `command` runs once for each distinct id, so every check applies to each unit. It checks everything itself:

- A game that is over, or a player who is not active (dead, waiting, or the Fiend before `start`), gets nothing. A waiting Gnome can only send `revive`.
- Every command's `tier` must be an integer from 1 to 18 (it defaults to 1). Actions that take a position need integer `x` and `y` inside the map.
- A rider in a cart gets "Leave the cart first" for most actions.
- Spells are checked for cooldown, stun, an active cast, range and their own rules (Scan needs boots tier 8). Costs go through `Player.pay`, which changes nothing when it fails.
- A building needs a legal footprint (`Game.free`), a Gnome within 8 tiles, room under its per-player limit, and the tiers listed in `need`.
- Building actions need `obj.owner === p.id`. Sell is checked before the "Construction in progress" check, so a building can be sold while it is still being built or upgraded.
- A Spirit can move, target and cast spells, but it cannot build, train, trade or buy items. A Fiend or Hound uses the hunter branch, where buying and selling items works only at the Pit.

Adding a command action touches three places. [AGENTS.md](../AGENTS.md) lists them, and [server-and-rooms.md](server-and-rooms.md) covers the server side.

## Player and Entity

An `Entity` (in `src/shared/model.ts`) is anything in the world: a unit, a building, a Cart, a Barrier or a Mole. It has a top-left tile `x` and `y`, a `size`, an `owner` seat, and `hp` and `max`. Timers are timestamps in seconds: `ready` (under construction until then), `finish` (upgrading until then), `hidden`, `stun`, `ward`, `surge`, `hex` and `haste`.

A `Player` is a seat. It holds resources (`gold`, `crystal`, `items`), cooldowns, `order`, bot state, and `unit`, which points at the current character entity. When a Gnome dies and revives as a Spirit or Hound, `Player.unit` is replaced. Code should therefore check `p.unit.kind`, not a stored entity. Seat 0 is the Fiend and seats 1 to n are Gnomes. Character entities use their seat as their id. Buildings and other entities get ids from `Game.nextId`, which starts at 10.

Sides are decided by unit kind, not by seat. `hunter(a)` is true for a Fiend or a Hound, and `Player.hunter` reads it from the unit. A Spirit counts as a Gnome for sight and visibility.

## Grid, clearance, pathing and elevation

`src/sim/map.ts` builds the `Grid` from the map rows. In `Grid.terrain`, only `.`, `D` and `S` are passable. Crystals (`*`, `$`), rock and water block movement.

- **Clearance.** `Grid.fits(x, y, size)` checks every tile of a square, so a 2-wide Fiend needs a 2x2 open area. `Grid.mark` records a building or unit in `Grid.occupancy` and increments `Grid.version`, which invalidates cached paths.
- **Diagonal rule.** A diagonal step needs both orthogonal corners to fit at the unit's size. `Grid.blockedStep` checks both swept edges, and `Grid.path` applies the same rule while searching. A unit therefore cannot cut a corner between two blocked tiles.
- **Straight lines.** `Grid.clearLine` tells whether a body can slide from any point, also between tiles, to a tile at any angle. It checks every tile the body covers on the way, so it follows the diagonal rule too.
- **Pathing.** `Grid.path` is A* over eight directions, and `Game.walk` straightens the result (see Movement). Diagonals cost 14 and straight steps cost 10. When no route exists, the path ends at the closest reachable tile, and `score` is the distance left over. A Fiend with a non-zero `score` searches again with `ignore = true`, which lets the path pass through buildings. `Game.move` then finds the structure in the way and attacks it once the Fiend is adjacent.
- **Placement.** `legalGround` allows only plain `.` tiles and needs a gap of at least 2 tiles from the Pit. `Game.free` adds a check for overlapping units and `Game.rubble`: the footprints of destroyed buildings, which `Game.hurt` adds and `Game.step` drops after `rebuildDelay`. Sold buildings and expired Barriers leave none. `view` sends `rubble` to Gnomes only.
- **Elevation.** `heightAt` returns 1 for `H` tiles and `R` tiles (ramps), and 0 for everything else. `loadMap` marks mines and plot rooms as `H`. A viewer sees every tile up to its own height, so a unit on a ramp sees the whole plot within its radius. A viewer also sees a higher tile that touches (sides or corners) open ground at or below its height. So low ground sees the first ramp row. Walls do not count as open ground, because they have height 0 and would reveal the plot edge behind them. The rule is `seesTile` in `src/shared/model.ts`, and the client fog uses the same function. Line of sight is never blocked.

## Vision and fog

- `Game.sight(p)` returns circles. A hunter gets a circle around each active Fiend or Hound. Its radius is 16 on maps wider than 160 tiles and 9 otherwise, plus the Ring bonus and the boots bonus. A hunter also gets a circle of radius 7 around the Pit before `start`, and a circle for each active scan. A Gnome gets a circle around each non-hunter unit. The default radius is 8, a Lantern gets 20, and a Tower gets the larger of 8 and its range.
- `Game.visible(p, u)` is true for units on the viewer's side. For other units it requires `sees`: a circle that covers the target's center, and at least one tile under the target that passes `seesTile`. A hidden unit (`hidden > t`) is invisible to hunters. An uphill Tower that fires at the Fiend is revealed to hunters for 2 seconds (`revealedUntil`), so they can see what is hitting them. Gnomes can see a hidden hunter only while a ready Lantern is within 10 tiles.
- Blink accepts only ground that `sees` passes for one of the caster's sight circles, checked when the cast starts. Low ground therefore cannot Blink up onto a plot its side does not see. The fog refusal comes before the open-ground check, so it does not reveal hidden buildings. Long Blink and Rally ignore fog.
- `Game.view(seat)` is the only filter for what a player receives. It keeps the visible units, drops, shots and events. Hits are sent to Gnomes always, and to hunters only when seen. Text over a standing building shows whenever the building is seen. Team events go to their side. Market trades use `team: 'gnomes'`, and the kill bounty uses `team: 'fiend'`, which reaches the Fiend's seat only, not the Hounds.
- **Enemy casts.** `view` sends an enemy's `cast` without its `target`, and without its spot and radius unless the viewer can see that spot. Otherwise Rally, Long Blink and Scan would tell the enemy where someone is or what they look at.
- **Hunter memory.** A hunter's `view` remembers the Gnome structures it has seen (`Player.memory`). It sends them back as `ghost: true` entries until that location is seen again. Memory changes only inside `view`. Bots and tests that never call `view` build no memory.

`view` also fills in derived fields for each visible unit: `attackDamage`, `attackRate`, `armor`, `moveSpeed`, `regenRate`, `incomeRate` and `incomePenalty`. A visible Hound also carries `items`, his equipment, so every player who sees him can draw and read it. These exist only in snapshots and are never stored on entities. The Fiend's equipment travels apart, in `fiendItems`: every other player gets it, but only while they can see him. Hounds always can, he is their ally.

`view` sends `stats` to every seat with each Player's `role` (unit kind), Hound `look`, `waiting` (dead Gnome, or Hound or Spirit on a respawn timer) and `left`. Every player sees every role on purpose: the top bar shows it. `left` is set by the server, see [server-and-rooms.md](server-and-rooms.md).

`Player.tell(msg, t)` sets the seat's `message` for 3 seconds and also stamps `refused` with `t`, unless the message is news (`news = true`, such as "destroyed!" or a bounty). `Game.view` sends `refused` on the seat's own snapshot, so the client plays the error cue once per refusal.

## Movement

`Game.move` follows `Player.order`. An order has a goal, an action label (`Moving`, `Attacking`, `Repairing` or `Boarding`), an optional target id and a cached path. The path is recalculated when `Grid.version` changes or when the goal moves more than one tile.

Every unit walks through `Game.walk`, in straight lines at any angle. Each tick it drops the next path tile while `Grid.clearLine` can reach the one after it, so only the corners around obstacles remain. Players' units reach it from `Game.move`. Moles, Sellswords and Carts reach it from `Game.followPatrol`: `Game.sendTo` stores their goal in `Game.patrol`, and they also find a new path when `Grid.version` changes. The entry goes away when the walk ends. A Mole that ended away from its crystal tries again every 3 seconds.

`Entity.motion` is the exact centre of a unit between tiles, and `x` and `y` are the nearest tile. Combat, sight, placement and `Grid.path` use the tile. A new order or a recalculated path keeps `motion`, or repeated right clicks would pull the unit back to its tile. If a new wall leaves no clear line, the unit first lines up with its own tile, which is always safe. Stun and casts also keep `motion`. Code that teleports or stops a unit must clear it, or the unit walks on from the old place.

`Game.moveSpeed` sets the speed in tiles per second. A Gnome or Spirit moves at 3 (plus 2 before `start`). A Hound moves at 3.5. A Fiend moves at `fiendSpeed.base` on every map, plus his boots. A hunter within 6 tiles of another hunter gets 10% more. Prowl multiplies the whole speed by `fiendSpeed.prowl / fiendSpeed.base`. Fleet, Veil, Haste and Silent Claws give a single multiplier (1.5 for Gnomes, 1.2 for hunters), so they do not stack. A Spirit's spawn stealth gives no speed. Stun and an active cast stop movement. The speeds of Moles, Sellswords and Carts are in `ownedSpeed`.

## Combat

- **Hunters** attack a target in reach. Damage is `5 + Claw`. The delay between attacks is `1.5 / (1 + Bracers / 100)`, and Hex makes it longer while it lasts. An attack reveals a hidden unit unless Silent Claws is active.
- **Gnomes** repair a structure. The first repairer heals 2.5% of max HP per second and the second heals 1.25%. A third repairer adds nothing.
- **Towers and Sellswords** fire at the nearest valid hunter in range. A hidden Fiend that is not detected cannot be targeted. Towers fire once per second, or every 0.2 seconds at tier 13. Sellswords use the same timing at level 10. A building that is being upgraded does not fire.
- **Damage** goes through `Game.hurt`. A hunter's Armour item reduces damage, and walls have their own armour value. A unit with `ward` active takes no damage. The damage dealt is capped at the target's remaining HP.
- **Spells** put a `cast` object on the unit, which `step` resolves when it ends. Its length is `spells[key].cast`: 3 s for Rally, 1 s for the others. Veil, Prowl and Silent Claws have 0 and act at once in `Game.command`. A stun or boarding a cart cancels the cast. The cooldown starts when the cast ends. The target or ground is checked again then, and a cast that fails tells the player and leaves the cooldown free. A Snare always launches. Rally lands where the ally stands at that moment. Snare creates a shot that impacts after distance divided by speed. Hunters within 2 tiles of the impact point are stunned for 4 seconds. Hex is applied when its cast ends, if the target is still visible.
- **Stealth.** Prowl and Veil set `hidden`. Silent Claws also sets `Player.silent`, so attacking does not break stealth. A new Spirit spawns hidden for 10 seconds.

## Economy

- A complete building with `rate` adds to `Player.income` every tick. Income is credited to gold once per second. A Mint loses 5% of its output for each other Gnome's Mint within 12 tiles. `view` sends `incomePenalty` so the client can show it. Buildings under construction or being sold produce nothing.
- A Mole adds to `Player.mining` while it stands next to its crystal tile. Gold crystal (`$`) tiles double the income. Crystal is credited once per second. Moles are capped at 15, plus 5 per Granary. A Mole is trained at a Burrow and walks to the closest mine within 26 tiles.
- A Shaft needs a builder. `Player.builders` holds the time each builder is ready. The first builder in line must be ready before a Shaft can be built.
- **Damage to gold.** `hurt` credits the attacker with the HP actually removed. This happens only when the target is a structure. The Fiend also gets 1 gold per second from `Player.income`.
- **Build.** `Game.command` checks the footprint, the limit and the tiers. It pays the whole cost up front with `Player.pay`, then sets `ready` to now plus the build time.
- **Upgrade.** The next tier's cost is paid up front and `finish` is set. When `finish` passes, `step` raises `level`, and raises `max` and `hp` by the difference.
- **Sell.** `Game.command` sets `demolishAt` to now plus 2 seconds. `Game.demolish` then refunds every tier that was paid, including an upgrade in progress, sends the refund to the Gnomes as a `sell` event, and drops a gold cache for each Mint above level 1. A building destroyed before then gets no refund.
- **Market.** `Game.price` starts at 155. Buying 10 crystal raises the price by 5, and selling lowers it. A 200-crystal lot runs 20 steps. Each trade sends a `buy` or `sell` event to the Gnomes.
- **Fiend items.** Items are bought at the Pit, and crystal is bought there with gold at `crystalPrice` (64,000 gold). Claw, Pauldron and Helmet stack by sum. Every other item uses its highest value, so a lower tier alongside a higher one adds nothing. Items sell back at full price. Ring, Cloak and Boots cannot be bought twice.

## Carts

`src/sim/transport.ts` handles carts. A Gnome boards from within reach. The rider's unit is removed from `Game.units` and listed in `cart.passengers`, so riders cannot be targeted. `drive` moves the cart with `Game.followPatrol` and carries the riders with it. `disembark` puts riders on free tiles around the cart. `Game.remove` disembarks the riders when a cart dies. `cartOrder` handles boarding, loading, unloading, driving, stopping and jumping (10 tiles, 15 seconds).

## Death, Spirits and Hounds

- `Game.defeat` clears the order and removes every unit the player owns. That includes the Gnome's buildings, and nothing is refunded ([game-design.md](../game-design.md) section 4.1). A Gnome is then marked with `death`. A Spirit or Hound instead gets `respawn` set to 60 seconds ahead.
- A Gnome killed after `start` pays the Fiend a bounty (`eliminationGold`) if another Gnome is still alive, and sends him a `bounty` event at the body. A practice shortcut pays nothing. Killing a Spirit or Hound pays nothing either.
- `Game.revive` creates the new entity. A waiting Gnome chooses a side from 300 seconds on. A Hound starts with 40 gold and the Recall spell. A Spirit starts with Hex, Veil, Surge and Haste. A dead Spirit or Hound comes back as the same kind, if a living Gnome is still on the team. `spirits.maxHounds` caps the Hounds. A new Hound gets a random `look` (0 to 2) that no other Hound has, drawn with `Game.random()`. He keeps it when he respawns, so no two Hounds look the same.
- `Player.death` stays set after the Gnome becomes a Spirit or Hound. Both win checks and the "remaining" count read it, so Spirits and Hounds never count as living Gnomes.

## Bots

`think` in `src/sim/bots.ts` runs from `step` every 0.5 seconds for each bot. It calls only `Game.command` with actions a human can send (move, target, spell, build, buy, sellItem, upgrade and trade). Before it acts on an enemy, it checks `Game.visible` or `Game.sight`. A hunter bot ranks walls last as targets, because its path already breaks the walls in its way. If it sees only walls, or nothing, it goes home to shop once it has 500 gold and has earned 300 since the last visit. Without these two rules it hits a gate from outside tower range for the whole match. Difficulty sets the retreat HP: 32% on Standard, 18% on Relaxed and 44% on Veteran. In a solo match, a bot on the human's side plays at Standard. Other bots use the room's difficulty.

## Seeded random

`Game.random()` is a linear congruential generator started from the constructor's `seed`. Every random choice in `src/sim/` must go through it. The constructor uses it to shuffle plots, place the starting drops and pick each player's tactic, and bots use it for their decisions. Adding, removing or reordering calls changes every seeded match, so run the bot tests after any such change ([testing.md](testing.md)).

## Balance data

`src/shared/balance.ts` holds the data rows: `buildings`, `spells`, `moles`, `swords`, `gear`, `gnomeHP` (Gnomes and Spirits), `spirits`, `carts`, `ownedSpeed`, `jump`, `start`, `hz` and `eliminationGold`. The simulation reads them through `stat(u)` (the current tier of an entity), `spells[key][0]` (a cooldown) and `gear[name][n]` (a purchase). Numbers that are not in these rows are listed under Gotchas.

## Invariants and contracts

- Nothing in `src/sim/` may call `Math.random`, `Date` or timers. Use `Game.random()` and `Game.t`.
- The server decides and the client draws. Every check that matters belongs in `Game.command`.
- `Game.view` is the only way data reaches a player. A new snapshot field needs a filter there.
- Gameplay numbers live in `balance.ts` and are mirrored in `balance.md`.
- `tick` is an integer, and `t` is derived from it. Gold credit uses `tick % hz`, so it lands on whole seconds.
- Types used by both client and server live in `src/shared/`. The entity and snapshot types are in `model.ts`.

## Gotchas

**Hardcoded numbers in `src/sim/`** (not in `balance.ts`):

- `Game.fiendHP` is 500, and `balance.md` has the same value. It is not a balance row.
- Market start price 155, a price floor of 30, a per-sale floor of 20, the 20-lot size, and the 5-gold steps are all in `Game.command`.
- Starting gold is 40 for the Fiend and 30 for a Gnome (`Player` constructor).
- The transfer amounts (100 gold, 10 crystal, or 1 crystal between hunters) are in `Game.command`.
- Build reach is 8 tiles. The limits are Mint 1, Burrow 1, Granary 3, Moles 15 plus 5 per Granary, Sellswords 10, and builders 5 with 5-second training. The item cap is `itemSlots` in `src/shared/balance.ts`.
- Spell numbers: Snare stun 4 s, and projectile speed 10. Hex and Snare immunity 6 s. Ward and Barrier last 6 s. Surge lasts 4 s and boosts 1.5 times. Spirit Veil cooldown is 45. Haste lasts 10 s. Prowl and Veil last 10 s. A Scan lasts 12 s. Cooldowns, cast times, ranges and radii are in `spells` and `scans` in `src/shared/balance.ts`.
- Combat: Fiend base damage 5, base attack delay 1.5, repair 2.5% and 1.25%, and the level thresholds for fast fire (tier 13 for towers, level 10 for Sellswords).
- Movement: the Gnome and Hound base speeds (the Fiend's are in `fiendSpeed`), the 1.1 pack bonus within 6 tiles, the 1.5 and 1.2 sprint multipliers.
- Vision: the 9 and 16 radii, the Pit radius 7, the Lantern radii 20 and 10, and the default 8.
- Crowding uses 5% and 12 tiles. The Spirit aura is 1.1 and is written in both `step` and `view`. The Pit heals 10%. Drops are 12 per Gnome worth 10 each. A Mint cache is worth 25 times 2 to the power of (level minus 2).

**Duplicated formulas.** The attack delay, the Claw damage and the aura are written in both `Game.move` or `Game.step` and `Game.view`. Changing one copy without the other makes the snapshot report a value the game does not use.

**Map-width switch.** Fiend vision depends on `this.w.w > 160`. In practice this selects Drowned Reach. A future map wider than 160 tiles would silently get those values. Blackbriar Basin is exactly 160 tiles wide and is not affected. This is a limitation, not a planned feature.

**Relative map paths.** `loadMap` reads `maps/<name>` relative to the working directory. The server works because the Dockerfile sets `WORKDIR /app` and `npm start` runs from the project root. Starting from another folder fails. This is a limitation.

**Ambiguous wording in balance.md** (the code is consistent; checked against `balance.ts`):

- Market lots: "sell for `20 * price - 950`" means the sell price, which is `Game.price - 10`. In terms of `Game.price` the code pays `20 × price − 1150`.
- Market floor: the 20 g floor is the sell price. `Game.price`, the buy price, stops at 30.
- Wall upgrades: `balance.md` says "upgrade 4 to 5 s". The code gives every upgrade 4 s and the first build 5 s.
- Surge: `balance.md` says "+50% speed of one building". The spell text and the code boost income or fire rate.

Everything else I checked matches, including the Mint, Wall, Tower, Mole, Shaft, Sellsword, item, boots, cart, Spirit and Hound rows.

**Stale plan claims** in [plan.md](../plan.md): towers "pick the focus target" (the code picks the nearest hunter), the Fiend "retreats below 35% health" (the code uses 32% on Standard), the grid is "up to 176x128" (Drowned Reach is 192x160), and pathing "repaths only when buildings change on the route" (the code uses a global version counter).

**`tools/balance_sim.py` is stale.** Its header describes a rough model for `balance.md`, and `plan.md` says it models the previous design. Its constants disagree with `balance.ts`. For example, its tower damage row starts at 9, 18, 32, while `balance.ts` starts at 1, 2, 4. The npm scripts `dev`, `start`, `check` and `test` do not run it. The script writes no files. It should be rewritten or removed.

**Sell before the construction check.** A building can be sold while it is being built or upgraded. The refund is still correct, because it covers what was paid, but a reader may not expect it.

**Barrier is untouchable.** `hurt` ignores a unit while `ward` is in the future, and a Barrier's `ward` lasts for its whole life.

## Decisions

- 2026-12-27: Correct and fair simulation comes before polish, and polish comes before speed and code size. Chosen by the user. Rejected: polish first.
- 2026-12-27: Gameplay numbers live only in `src/shared/balance.ts`, mirrored in `balance.md`, so tuning happens in one place. Rejected: numbers inline in the simulation or the client.
- 2026-12-27: Types used by both client and server live in `src/shared/`. Rejected: duplicate types on each side.
- From plan.md, date unknown: no line-of-sight blocking. Vision uses only radius and elevation. Still true.
- From plan.md, date unknown: no time limit. Still true, since no timer ends a match.
- From plan.md, date unknown: bots emit the same commands as players. Still true.
- From plan.md, date unknown: pathing uses A* with clearance, so the one-tile gap rule follows from the path search. Still true.
- From plan.md, date unknown: gold comes only from damage actually dealt. Still true.
- From plan.md, date unknown: the Fiend remembers last-seen buildings. Still true (hunter memory).
- From plan.md, date unknown: 2 to 8 players, with one Fiend. Not checked in this doc. `balance.md` says at most seven Gnomes.

## Related

- [Game design](../game-design.md): the rules the simulation enforces.
- [Balance numbers](../balance.md): every gameplay number, mirrored in `balance.ts`.
- [Rendering](rendering.md): how snapshots become the 3D board.
- [Server and rooms](server-and-rooms.md): how commands arrive and which actions are allowed.
- [Maps and art](maps-and-art.md): how map rows and models are generated.
- [Testing](testing.md): unit tests, seeded bot matches and browser suites.
- [Plan](../plan.md): the original technical plan and its rejected options.
