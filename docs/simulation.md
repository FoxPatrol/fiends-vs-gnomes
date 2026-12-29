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

`game.ts` holds the match state, routes each command and runs the tick. The rules sit in one file per domain, as functions that take the `Game`:

| File | Holds |
|---|---|
| `player.ts` | `Player` (a seat), `entity` |
| `movement.ts` | orders, patrols, `walk` |
| `spells.ts` | `startCast`, `finishCast` |
| `economy.ts` | gifts, Pit shop, building, upgrades, market, training, drops |
| `combat.ts` | damage, shots, healing, tower fire |
| `units.ts` | one tick of buildings, Moles, Sellswords and Carts |
| `afterlife.ts` | `defeat`, `revive` |
| `transport.ts` | Carts |
| `view.ts` | sight, visibility and the snapshot |
| `rules.ts` | formulas that both the tick and the snapshot use |
| `map.ts`, `bots.ts` | grid and pathing, bot decisions |

## Invariants and contracts

- Nothing in `src/sim/` may call `Math.random`, `Date` or timers. Use `Game.random()` and `Game.t`.
- The server decides and the client draws. Every check that matters belongs in `Game.command`.
- `Game.view` is the only way data reaches a player. A new snapshot field needs a filter there.
- Gameplay numbers live in `balance.ts` and are mirrored in `balance.md`.
- `tick` is an integer, and `t` is derived from it. Gold credit uses `tick % hz`, so it lands on whole seconds.
- Types used by both client and server live in `src/shared/`. The entity and snapshot types are in `model.ts`.

## Gotchas

**Most bot tuning is inline.** Retreat health, shopping budgets and target scores stand as literals in `src/sim/bots.ts`, because only that file uses them. Numbers of the game's rules belong in `balance.ts`, and timings that are not rules in `src/sim/consts.ts`.

**Shared maths.** `src/sim/rules.ts` holds the attack delay, Claw damage, aura, regen and crowding that `Game.step` and `Game.view` both use. Put any new copy there, or the snapshot will report a value the game does not use.

**Map-width switch.** Fiend vision depends on `sightRange.wideMap` (160 tiles). In practice this selects Drowned Reach. A future map wider than 160 tiles would silently get those values. Blackbriar Basin is exactly 160 tiles wide and is not affected. This is a limitation, not a planned feature.

**Relative map paths.** `loadMap` reads `maps/<name>` relative to the working directory. The server works because the Dockerfile sets `WORKDIR /app` and `npm start` runs from the project root. Starting from another folder fails. This is a limitation.

**Ambiguous wording in balance.md** (the code is consistent; checked against `balance.ts`):

- Market lots: "sell for `20 * price - 950`" means the sell price, which is `Game.price - 10`. In terms of `Game.price` the code pays `20 × price − 1150`.
- Market floor: the 20 g floor is the sell price. `Game.price`, the buy price, stops at 30.
- Surge: `balance.md` says "+50% speed of one building". The spell text and the code boost income or fire rate.

Everything else I checked matches, including the Mint, Wall, Tower, Mole, Shaft, Sellsword, item, boots, cart, Spirit and Hound rows.

**Sell before the construction check.** A building can be sold while it is being built or upgraded. The refund is still correct, because it covers what was paid, but a reader may not expect it.

**Barrier is untouchable.** `hurt` ignores a unit while `ward` is in the future, and a Barrier's `ward` lasts for its whole life.

## How it works

Time is counted in ticks. `hz` is 20 ticks per second, `Game.t` is `tick / hz`, and `dt` is `1 / hz`. The match starts at `start` (40 seconds). The Fiend joins `Game.units` at tick `start * hz`, so before that it does not exist in the world.

Each server tick calls `Game.step`. It runs these phases in order:

1. Expire old hits (0.8 s) and shots. Resolve Snare impacts that have reached their point.
2. Respawn dead Spirits and Hounds. Let bots revive dead Gnomes.
3. For each player: resolve finished casts, regenerate, let bots think (every 0.5 s), let an idle Fiend attack a Gnome within 12 tiles, let an attack-move pick a target, and move (`followOrder`). Then pick up drops.
4. Work out whether the Fiend is detected (not hidden, or a ready Lantern within 10 tiles). Then process each unit in `Game.units` order: demolition, construction, cart driving, Barrier expiry, upgrades, patrols, Mole mining, income, and tower or Sellsword fire.
5. For each player: call `defeat` if HP is 0, and credit income once per second (when `tick % hz === 0`). Remove dead units.
6. Set the winner.

Order matters in three places:

- Damage lands when a shot fires, inside `hurt`, which runs in phase 4. The shot object only draws the projectile. Fiend hits and tower hits are instant. Snare is the exception: it hits at impact time.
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
- A Spirit can move, target and cast spells, but it cannot build, train, trade or buy items. A Fiend or Hound uses the hunter branch, where `atShop` checks the Imp Bazaar counter for purchases, sales and crystal.

Adding a command action touches three places. [AGENTS.md](../AGENTS.md) lists them, and [server-and-rooms.md](server-and-rooms.md) covers the server side.

## Player and Entity

An `Entity` (in `src/shared/model.ts`) is anything in the world: a unit, a building, a Cart, a Barrier or a Mole. It has a top-left tile `x` and `y`, a `size`, an `owner` seat, and `hp` and `max`. Timers are timestamps in seconds: `ready` (under construction until then), `finish` (upgrading until then), `hidden`, `stun`, `ward`, `surge`, `hex` and `haste`.

A `Player` is a seat. It holds resources (`gold`, `crystal`, `items`), cooldowns, `order`, bot state, and `unit`, which points at the current character entity. When a Gnome dies and revives as a Spirit or Hound, `Player.unit` is replaced. Code should therefore check `p.unit.kind`, not a stored entity. Seat 0 is the Fiend and seats 1 to n are Gnomes. Character entities use their seat as their id. Buildings and other entities get ids from `Game.nextId`, which starts at 10.

Sides are decided by unit kind, not by seat. `hunter(a)` is true for a Fiend or a Hound, and `Player.hunter` reads it from the unit. A Spirit counts as a Gnome for sight and visibility.

## Grid, clearance, pathing and elevation

`src/sim/map.ts` builds the `Grid` from the map rows. In `Grid.terrain`, only `.`, `D` and `S` are passable. Crystals (`*`, `$`), rock and water block movement. The shared `walkable` check also removes the Pit prop footprints from the grid at creation. They remain solid when hunters ignore destructible walls, and `Grid.fits` rejects landings there.

- **Clearance.** `Grid.fits(x, y, size)` checks every tile of a square, so a 2-wide Fiend needs a 2x2 open area. `Grid.mark` records a building or unit in `Grid.occupancy` and increments `Grid.version`, which invalidates cached paths.
- **Diagonal rule.** A diagonal step needs both orthogonal corners to fit at the unit's size. `Grid.blockedStep` checks both swept edges, and `Grid.path` applies the same rule while searching. A unit therefore cannot cut a corner between two blocked tiles.
- **Straight lines.** `Grid.clearLine` tells whether a body can slide from any point, also between tiles, to a tile at any angle. It checks every tile the body covers on the way, so it follows the diagonal rule too.
- **Pathing.** `Grid.path` is A* over eight directions, and `walk` straightens the result (see Movement). Diagonals cost 14 and straight steps cost 10. When no route exists, the path ends at the closest reachable tile, and `score` is the distance left over. A Fiend with a non-zero `score` searches again with `ignore = true`, which lets the path pass through buildings. `followOrder` then finds the structure in the way and attacks it once the Fiend is adjacent.
- **Placement.** `legalGround` allows only plain `.` tiles and needs a gap of at least 2 tiles from the Pit. `Game.free` adds a check for overlapping units and `Game.rubble`: the footprints of destroyed buildings, which `hurt` adds and `Game.step` drops after `rebuildDelay`. Sold buildings and expired Barriers leave none. `view` sends `rubble` to Gnomes only.
- **Elevation.** `heightAt` returns 1 for `H` tiles and `R` tiles (ramps), and 0 for everything else. `loadMap` marks mines and plot rooms as `H`. A viewer sees every tile up to its own height, so a unit on a ramp sees the whole plot within its radius. A viewer also sees a higher tile that touches (sides or corners) open ground at or below its height. So low ground sees the first ramp row. Walls do not count as open ground, because they have height 0 and would reveal the plot edge behind them. The rule is `seesTile` in `src/shared/model.ts`, and the client fog uses the same function. Line of sight is never blocked.

## Vision and fog

- `sightOf` returns circles. A hunter gets a circle around each active Fiend or Hound. Its radius is 16 on maps wider than 160 tiles and 9 otherwise, plus the Ring bonus and the boots bonus. A hunter also gets a circle of radius 7 around the Pit before `start`, and a circle for each active scan. A Gnome gets a circle around each non-hunter unit. The default radius is 8, a Lantern gets 20, and a Tower gets the larger of 8 and its range.
- `visible(g, p, u)` is true for units on the viewer's side. For other units it requires `sees`: a circle that covers the target's center, and at least one tile under the target that passes `seesTile`. A hidden unit (`hidden > t`) cannot be targeted by hunters. An uphill Tower that fires at the Fiend is revealed to hunters for 2 seconds (`revealedUntil`), so they can see what is hitting them. A ready Lantern within 10 tiles reveals a hidden hunter to Gnomes.
- For Veil, Prowl and Silent Claws, an undetected enemy passing the usual sight and height checks appears in `silhouettes` only. This exposes id, kind, footprint and cast time to opposing clients. It leaves targeting, inspection and bot vision unchanged. Spirit spawn protection stays hidden.
- Blink accepts only ground that `sees` passes for one of the caster's sight circles, checked when the cast starts. Low ground therefore cannot Blink up onto a plot its side does not see. The fog refusal comes before the open-ground check, so it does not reveal hidden buildings. Long Blink and Rally ignore fog.
- `Game.view(seat)` is the only filter for what a player receives. It keeps the visible units, drops, shots and events. Hits are sent to Gnomes always, and to hunters only when seen. Text over a standing building shows whenever the building is seen. An event with `to` skips the sight check: `to: 'gnomes'` (market trades, refunds) reaches the Gnomes' side, and a seat number reaches that player only. The kill bounty, picked up gold, gold gifts and sold items use the seat of whoever gets the gold, so nobody else learns of it.
- **Enemy casts.** `view` sends an enemy's `cast` without its `target`, and without its spot and radius unless the viewer can see that spot. Otherwise Rally, Long Blink and Scan would tell the enemy where someone is or what they look at. An enemy never gets the spot or radius of an area spell (Snare, Scan), only a `facing` toward it as a unit vector, so the client can turn the caster. The flying shot still carries its end point, because the client needs it to draw the flight.
- **Hunter memory.** A hunter's `view` remembers the Gnome structures it has seen (`Player.memory`). It sends them back as `ghost: true` entries until that location is seen again. Memory changes only inside `view`. Bots and tests that never call `view` build no memory.

`view` also fills in derived fields for each visible unit: `attackDamage`, `attackRate`, `armor`, `moveSpeed`, `regenRate`, `incomeRate` and `incomePenalty`, plus `immuneUntil` for a hunter who is immune to spells and `fleet` for a Gnome with Fleet. A visible Hound also carries `items`, his equipment, so every player who sees him can draw and read it. These exist only in snapshots and are never stored on entities. The Fiend's equipment travels apart, in `fiendItems`: every other player gets it, but only while they can see him. Hounds always can, he is their ally.

`view` sends `stats` to every seat with each Player's `role` (unit kind), Hound `look`, `waiting` (dead Gnome, or Hound or Spirit on a respawn timer) and `left`. Every player sees every role on purpose: the top bar shows it. `left` is set by the server, see [server-and-rooms.md](server-and-rooms.md).

`Player.tell(msg, t)` sets the seat's `message` for 3 seconds and also stamps `refused` with `t`, unless the message is news (`news = true`, such as "destroyed!" or a bounty). `Game.view` sends `refused` on the seat's own snapshot, so the client plays the error cue once per refusal.

## Movement

`followOrder` follows `Player.order`. An order has a goal, an action label (`Moving`, `Attacking`, `Repairing` or `Boarding`), an optional target id and a cached path. The path is recalculated when `Grid.version` changes or when the goal moves more than one tile.

A `move` with `queue: true` adds its goal to `Order.queue` (at most `MAX_QUEUE`, then the player gets a notice) while the current order is `Moving`. After any other order, or none, it starts a normal move, because a repair never ends. `followOrder` starts the next stop when a move ends, also when the goal could not be reached. The queue lives on the order, so everything that clears or replaces the order (stop, attack, teleport, death) drops it too. `view` sends it as `Snapshot.queue`, only to its own player.

A hunter's `move` with `attack: true` sets `Order.sweep` to its goal. While it is set, `acquire` looks each tick for the nearest visible enemy within `attackReach` of his center, measured to its nearest edge, Gnomes first, and skips warded things. During a fight with something else, only a Gnome can take over. The attack order keeps `sweep` and the queue, so `followOrder` walks on when the target dies or goes out of sight. A target he cannot reach ends the attack-move, or he would pick it again forever.

Every unit walks through `walk`, in straight lines at any angle. Each tick it drops the next path tile while `Grid.clearLine` can reach the one after it, so only the corners around obstacles remain. Players' units reach it from `followOrder`. Moles, Sellswords and Carts reach it from `followPatrol`: `sendTo` stores their goal in `Game.patrol`, and they also find a new path when `Grid.version` changes. The entry goes away when the walk ends. A Mole that ended away from its crystal tries again every 3 seconds (`resumeMining`). The `mine` command goes through `sendMole`: on a crystal or a tile touching one, the Mole gets that crystal in `Game.workers`. On other ground its entry in `Game.workers` is removed, so it walks there, waits and earns nothing.

**Units are solid.** `Grid` holds only terrain and structures. `walk` checks the exact boxes of other units itself, through `obstacles` and `bumps`, at most `AVOID.look` tiles ahead. When one is in the way, `detour` replaces the path with `Grid.pathAround`, which treats units within `AVOID.near` tiles as rock. If the goal is taken, the new path ends near it, so a group settles around one tile. With no way around, the unit walks up to the other and waits, and `walk` ends after `AVOID.patience` seconds. Without that limit, hunters that meet head-on in a dead end block each other forever. Each search costs 3 to 4 ms, so `detourAt` spaces them out.

Stealthed units are never obstacles and have none, or a bump would reveal them. So units can overlap when stealth ends or a stop snaps one to its tile. `bumps` then allows only moves apart, and `aside` sends a standing unit to a free tile. Code that places a unit must take the tile from `landing`, which finds the nearest free one on the same side of walls. `resumeMining` gives a Mole another crystal when others fill the tiles around its own.

`Entity.motion` is the exact centre of a unit between tiles, and `x` and `y` are the nearest tile. Combat, sight, placement and `Grid.path` use the tile. A new order or a recalculated path keeps `motion`, or repeated right clicks would pull the unit back to its tile. If a new wall leaves no clear line, the unit first lines up with its own tile, which is always safe. Stun and casts also keep `motion`. Code that teleports or stops a unit must clear it, or the unit walks on from the old place.

`moveSpeed` sets the speed in tiles per second. A Gnome or Spirit moves at 3 (plus 2 before `start`). A Hound moves at 3.5. A Fiend moves at `fiendSpeed.base` on every map, plus his boots. A hunter within 6 tiles of another hunter gets 10% more. Prowl multiplies the whole speed by `fiendSpeed.prowl / fiendSpeed.base`. Fleet, Veil, Haste and Silent Claws give a single multiplier (1.5 for Gnomes, 1.2 for hunters), so they do not stack. A Spirit's spawn stealth gives no speed. Stun and an active cast stop movement. The speeds of Moles, Sellswords and Carts are in `ownedSpeed`.

## Combat

- **Hunters** attack a target in reach. Damage is `5 + Claw`. The delay between attacks is `1.5 / (1 + Bracers / 100)`, and Hex makes it longer while it lasts. An attack reveals a hidden unit unless Silent Claws is active.
- **Gnomes** repair a structure. The first repairer heals 2.5% of max HP per second and the second heals 1.25%. A third repairer adds nothing.
- **Towers and Sellswords** fire at the nearest valid hunter in range. A hidden Fiend that is not detected cannot be targeted. Towers fire once per second, or every 0.2 seconds at tier 13. Sellswords use the same timing at level 10. A building that is being upgraded does not fire.
- **Damage** goes through `hurt`. A hunter's Armour item reduces damage, and walls have their own armour value. A unit with `ward` active takes no damage. The damage dealt is capped at the target's remaining HP.
- **Spells** put a `cast` object on the unit, which `finishCast` resolves when it ends. Its length is `spells[key].cast`: 3 s for Rally, 1 s for the others. Veil, Prowl and Silent Claws have 0 and act at once in `startCast`. A stun or boarding a cart cancels the cast. The cooldown starts when the cast ends. A teleport that worked also leaves `arrival` (spell and time) on the unit, so the client can draw it. The target or ground is checked again then, and a cast that fails tells the player and leaves the cooldown free. A Snare always launches. Rally lands beside the ally, where they stand at that moment. Snare creates a shot that impacts after distance divided by speed. Hunters within 2 tiles of the impact point are stunned for 4 seconds. Hex is applied when its cast ends, if the target is still visible.
- **Stealth.** Prowl and Veil set `hidden`. Silent Claws also sets `Player.silent`, so attacking does not break stealth. A new Spirit spawns hidden for 10 seconds.

## Economy

- A complete building with `rate` adds to `Player.income` every tick. Income is credited to gold once per second. A Mint loses 5% of its output for each other Gnome's Mint within 12 tiles. `view` sends `incomePenalty` so the client can show it. Buildings under construction or being sold produce nothing.
- A Mole adds to `Player.mining` while it stands next to its crystal tile. Gold crystal (`$`) tiles double the income. Crystal is credited once per second. Moles are capped at 15, plus 5 per Granary. A Mole is trained at a Burrow and walks to the closest mine within 26 tiles.
- `waypoint` sets `Entity.waypoint` on a Burrow or Hall (`model.ts::trainer`). `train` and `makeCart` send the new unit there with the same functions as a player's order, so a Mole mines a crystal set as waypoint. A Burrow still needs a mine within 26 tiles to train Moles. A point inside the building removes the waypoint. `view` sends it only to the owner.
- A Shaft needs an Armadillo (`Builder`), a unit trained at a Burrow that walks like a Sellsword (`send`) and has no attack or income. `build` takes the Builder's `id`, checks its owner, `ready` and its own distance to the site instead of the Gnome's, and removes it when the Shaft is placed. Only a successful placement records a dig. `Game.view` sends the Armadillo ID and start time in `Snapshot.digs` only to players who could see the unit at placement and can still see its location. The cue contains no Shaft coordinates and expires with the other short events.
- **Damage to gold.** `hurt` credits the attacker with the HP actually removed. This happens only when the target is a structure. The Fiend also gets 1 gold per second from `Player.income`.
- **Build.** `Game.command` checks the footprint, the limit and the tiers. It pays the whole cost up front with `Player.pay`, then sets `ready` to now plus the build time.
- **Upgrade.** The next tier's cost is paid up front and `finish` is set. When `finish` passes, `step` raises `level`, and raises `max` and `hp` by the difference.
- **Sell.** `manage` sets `demolishAt` to now plus 2 seconds. `demolish` then refunds every tier that was paid, including an upgrade in progress, sends the refund to the Gnomes as a `sell` event with the building ID in `entityId`, and drops a gold cache for each Mint above level 1. A building destroyed before then gets no refund.
- **Market.** `Game.price` starts at 155. Buying 10 crystal raises the price by 5, and selling lowers it. A command with `tier: 2` is a bulk order: `bulk` (10) times as much, at the sum of the ten single prices. Gifts and the Pit's crystal use the same factor. Each trade sends a `buy` or `sell` event to the Gnomes.
- **Pit services.** `Game.pit()` returns the arrival tile, while `mid(w.pit)` locates the Heartwell. The shared `atWell` and `atShop` checks use the moving center when available. Shop range starts at the middle of the stall’s front edge. `regenRate` checks the well independently of trading. Hunter bots finish retreating only in the overlap, so they can both recover and resupply.
- **Fiend items.** Items are bought at the Imp Bazaar, and crystal is bought there with gold at `crystalPrice` (64,000 gold). Claw, Pauldron and Helmet stack by sum. Every other item uses its highest value, so a lower tier alongside a higher one adds nothing. Items sell back at full price. Ring, Cloak and Boots cannot be bought twice. Each owned item holds its `slot`, and `sellItem` names that slot (from 1, in `tier`), not a place in `Player.items`.

## Carts

`src/sim/transport.ts` handles carts. A Gnome boards from within reach. The rider's unit is removed from `Game.units` and listed in `cart.passengers`, so riders cannot be targeted. `drive` moves the cart with `followPatrol` and carries the riders with it. `disembark` puts riders on free tiles around the cart. `Game.remove` disembarks the riders when a cart dies. `cartOrder` handles boarding, loading, unloading, driving, stopping and jumping (10 tiles, 15 seconds).

## Death, Spirits and Hounds

- `defeat` clears the order and removes every unit the player owns. That includes the Gnome's buildings, and nothing is refunded ([game-design.md](../game-design.md) section 4.1). A Gnome is then marked with `death`. A Spirit or Hound instead gets `respawn` set to 60 seconds ahead.
- The Fiend never revives. After death, `snapshot` checks the final unit with `visible` and sends only its center in `Snapshot.fiendBody`. This gives the client a fall location without a targetable unit or a new view of its gear.
- `defeat` keeps the dead Gnome in `Game.bodies` outside the unit list, so it grants no sight and blocks no tiles. Revival replaces the seat's unit without moving the body. Each view checks the original Gnome with `visible` and sends only the center, seat and death time. Hunters need sight of the site and any remaining stealth must have expired.
- A Gnome killed after `start` pays the Fiend a bounty (`eliminationGold`) if another Gnome is still alive, and sends him a `bounty` event at the body. A practice shortcut pays nothing. Killing a Spirit or Hound pays nothing either.
- `revive` creates the new entity. A waiting Gnome chooses a side from 300 seconds on. A Hound starts with 40 gold and the Recall spell. A Spirit starts with Hex, Veil, Surge and Haste. A dead Spirit or Hound comes back as the same kind, if a living Gnome is still on the team. `spirits.maxHounds` caps the Hounds. A new Hound gets a random `look` (0 to 2) that no other Hound has, drawn with `Game.random()`. He keeps it when he respawns, so no two Hounds look the same.
- `Player.death` stays set after the Gnome becomes a Spirit or Hound. Both win checks and the "remaining" count read it, so Spirits and Hounds never count as living Gnomes.

## Bots

`think` in `src/sim/bots.ts` runs from `step` every 0.5 seconds for each bot. It calls only `Game.command` with actions a human can send (move, target, spell, build, buy, sellItem, upgrade and trade). Before it acts on an enemy, it checks `visible` or `sightOf`. A hunter bot ranks walls last as targets, because its path already breaks the walls in its way. If it sees only walls, or nothing, it goes home to shop once it has 500 gold and has earned 300 since the last visit. Without these two rules it hits a gate from outside tower range for the whole match. Difficulty sets the retreat HP: 32% on Standard, 18% on Relaxed and 44% on Veteran. In a solo match, a bot on the human's side plays at Standard. Other bots use the room's difficulty.

## Seeded random

`Game.random()` is a linear congruential generator started from the constructor's `seed`. Every random choice in `src/sim/` must go through it. The constructor uses it to shuffle plots, place the starting drops and pick each player's tactic, and bots use it for their decisions. Adding, removing or reordering calls changes every seeded match, so run the bot tests after any such change ([testing.md](testing.md)).

## Balance data

`src/shared/balance.ts` holds the data rows: `buildings`, `spells`, `moles`, `swords`, `gear`, `gnomeHP` (Gnomes and Spirits), `spirits`, `carts`, `ownedSpeed`, `jump`, `start`, `hz` and `eliminationGold`. The timed effects are in `durations`, and the Spirit's Veil cooldown is in `cooldownOf(role, key)`. The simulation reads the rows through `stat(u)` (the current tier of an entity), `cooldownOf(roleOf(u), key)` (a cooldown) and `gear[name][n]` (a purchase).

Names are union types: `SpellKey`, `BuildingKind`, `ItemName` in `balance.ts`, and `Kind`, `Role`, `Action` in `model.ts`. Each action has its own data in `Fields` (`model.ts`), and `Command` is built from it, so the compiler checks bots, tests and the client. The network can still send anything, so `Game.command` reads the order as a `RawCommand`, where every field may be missing and `key` is a plain string. Narrow `key` with `isSpell`, `isBuilding` or `isItem` before a lookup. `tiersOf(kind)` returns the tiers of a building, and nothing for any other kind.

`src/sim/rules.ts` holds the maths that both `step` and `view` need (`stat`, `crowd`, `auraOf`, `attackDelay`, `attackDamage`, `regenRate`, `immuneUntil`, `seamRate`, `freeTilesAround`), so the snapshot cannot drift from the rules. `src/sim/consts.ts` holds values that are not gameplay balance: how long effects stay in the snapshots, how often bots think and Moles retry, how a waiting bot picks its side, heal text and hit marker display, and the practice tool amounts.

## Decisions

- 2026-12-27: Correct and fair simulation comes before polish, and polish comes before speed and code size. Chosen by the user. Rejected: polish first.
- 2026-12-27: Gameplay numbers live only in `src/shared/balance.ts`, mirrored in `balance.md`, so tuning happens in one place. Rejected: numbers inline in the simulation or the client.
- 2026-12-27: Types used by both client and server live in `src/shared/`. Rejected: duplicate types on each side.
- Date unknown: nothing blocks line of sight. Vision uses only radius and elevation.
- Date unknown: a match has no time limit.
- Date unknown: pathing uses A* with clearance, so the one-tile gap rule follows from the path search.

## Related

- [Game design](../game-design.md): the rules the simulation enforces.
- [Balance numbers](../balance.md): every gameplay number, mirrored in `balance.ts`.
- [Rendering](rendering.md): how snapshots become the 3D board.
- [Server and rooms](server-and-rooms.md): how commands arrive and which actions are allowed.
- [Maps](maps.md): how the map files are generated.
- [Testing](testing.md): unit tests, seeded bot matches and browser suites.
