---
title: Testing
summary: "How the game is tested: unit tests, seeded bot matches, browser suites and their traps"
covers:
  - test/*
  - tools/match.ts
  - tools/chromium.ts
  - tools/browser.ts
  - tools/roles.ts
  - tools/multi.ts
  - tools/duel.ts
  - tools/suite.ts
  - package.json
  - tsconfig.json
---

# Testing

> How the game is tested: unit tests, seeded bot matches, browser suites and their traps

## Purpose

Fiends vs Gnomes has four kinds of check. Unit tests in `test/` run the simulation and the client helpers without a browser, in a few seconds. `tools/match.ts` plays and traces one seeded bot match. Four browser scripts in `tools/` drive Chromium against a server that is already running. The exact commands and the rule for which check a change needs are in [AGENTS.md](../AGENTS.md#commands). This doc explains how the checks work and where they mislead.

## How it works

### Unit tests

`npm test` runs `node --test test/*.test.ts`. Node 22 runs the TypeScript directly, so there is no build step. `npm run check` type-checks `src`, `test` and `tools/*.ts` (see `tsconfig.json`), and so the browser scripts too.

Each test file builds its own fixtures. There is no shared helper module, so the helpers are copied between files. The setup patterns are the same in every file:

1. **Build a game.** `new Game(loadMap(0), config, seed)`. `config` has the fields of `Config` in `src/shared/model.ts`: `map`, `gnomes`, `hunt`, `support` and `mobility`. The seed is the third argument.
2. **Choose the seat.** `players[0]` is the Fiend (`g.fiend`). `players[1]` and up are Gnomes. With `hunt: true`, the viewer is the Fiend. Players other than the viewer start as bots, so tests that send their own orders set `p.bot = false` first.
3. **Advance time.** Call `g.step()` once per tick, and `g.t` gives the time in seconds. The helpers loop `for (let i = 0; i < Math.round(s * hz); i++) g.step()`, where `hz` is 20 ticks per second in `src/shared/balance.ts`.
4. **Place a unit.** Move a Gnome with `Object.assign(p.unit, p.plot.stand)` and the Fiend with `Object.assign(r.unit, { x, y })`. Positions are whole tiles.
5. **Issue orders.** `g.command(player, { action, ... })`, the same entry point the server uses. Read results with `g.own(p, kind)`, `g.byId(id)` and `g.view()`.
6. **Skip the opening.** `improvements.test.ts` sets `g.tick = start * hz - 1` and steps once, which moves the match past its opening (`start` is in `balance.ts`).
7. **Hand-made maps.** `improvements.test.ts` builds a small 40 by 40 `World` literal in `arena()`, with one plot and optionally a second.

The rooms tests use a fake client instead of sockets. `Client` in `test/rooms.test.ts` implements the `Peer` interface and stores what the server sends it. A `setup()` helper creates a room with three clients. Time is passed in milliseconds as an argument: `Rooms.receive`, `Rooms.disconnect` and `Rooms.tick` each take a `now` value that defaults to `Date.now()`. The tests pass explicit values to check the grace period boundary (`server.tick(60999)` and `server.tick(61000)`).

The model and Fiend tests do not need a browser. They read the `.glb` file with `readFile`, parse it with `GLTFLoader.parseAsync`, and check the scene graph that `Models` or `Fiend` builds. Nothing is rendered.

### Test files

| File | Tests | What it owns |
|---|---|---|
| `test/game.test.ts` | 27 | Simulation rules: gates and paths, Fiend speed, costs and income, placement, damage, repairs, towers, fog, spells, market, Pit, demolition, bot match outcomes, orders with odd keys |
| `test/improvements.test.ts` | 31 | Abilities and purchases on the hand-made arena: Snare, Blink and its fog rule, Recall, cast times, Rally, Scan, failed casts of every kind, what an enemy sees of a cast, Spirit, Mint crowding, height and vision, damage and bounty events, straight-line motion of players, Moles, Sellswords and Carts |
| `test/roles.test.ts` | 12 | Pre-5:00 death and revival, Spirit, Hound slots and looks, top bar role stats, who sees his items, Burrow, carts, bot economy, mole cap |
| `test/rooms.test.ts` | 10 | Server rooms: lobby rules, bot fill, shared clock and per-player views, chat channels, reconnect grace, leave stats, host migration, expiry, rematch, public guests |
| `test/terrain.test.ts` | 3 | Client terrain: ramps, and the placement preview agreeing with the server, also right after a building is destroyed |
| `test/models.test.ts` | 15 | Unit and building GLBs, level marks and pulses, tower recoil, Shaft lift, Hound equipment, Lantern Keeper seat color and idle, glide and cast poses |
| `test/fiend.test.ts` | 8 | Fiend rig: walk, walk rate at his speed, swing at a gate, pause, return to idle. Worn items and the spikes and tail they cover, last seen items, stealth fade, which hand swings, cast length and restart |
| `test/selection.test.ts` | 6 | Selection: units before buildings, cycling through what overlaps, double-click by type, box contents and order, spell targets behind other things |
| `test/turn.test.ts` | 2 | Body turns: gradual, finished without a new direction, the short way round, still while paused |

### Example: a new simulation test

Put this in `test/<area>.test.ts`. `node --test test/<area>.test.ts` runs only that file. `npm test` picks up any file that matches `test/*.test.ts`.

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/sim/game.ts'
import { loadMap } from '../src/sim/map.ts'
import { hz } from '../src/shared/balance.ts'

test('A Gnome can raise a Wall at its gate', () => {
  const g = new Game(loadMap(0), { map: 0, gnomes: 1, hunt: false, support: 'Snare', mobility: 'Blink' }, 49)
  const p = g.players[1]
  p.bot = false
  Object.assign(p.unit, p.plot.stand)
  g.command(p, { action: 'build', key: 'Wall', ...p.plot.gate })
  for (let i = 0; i < 2 * hz; i++) g.step()
  assert.equal(g.own(p, 'Wall').length, 1)
})
```

### Bot matches

`tools/match.ts` plays one match with the Fiend as a bot. Its arguments are `map`, `gnomes`, `seed` and `seconds`, in that order, with defaults `0 3 10 900`. Example: `node tools/match.ts 0 2 4712 900`. Every 400 ticks (20 game seconds), it prints one line: the time, the Fiend's position, health, gold, scout state, target, path length and items, then each Gnome's buildings as the first letter of the kind and its level, separated by `/`. The last line is the winner (empty if nobody won) and the final time. The loop stops after `seconds * 20` ticks.

Seeds are fixed, so the same code gives the same output. Changing the order or number of `Game.random()` calls changes the results.

### Browser suites

All four scripts use Playwright's Chromium and need a running server. `npm run test:browser` runs `browser.ts`, then `roles.ts`. The server must be built first, because `npm start` serves the client from `dist-room` (`src/server/main.ts`).

| Script | npm script | What it covers |
|---|---|---|
| `tools/browser.ts` | `test:browser` | Solo play: the top bar keeping its size and its clock centred, minimap seams, the follow toggle, a click on the hidden Fiend's logo and on your own, building a Mint, Wall and Tower, repair, pause, speed, upgrade, the end dialog, and the practice modes (bots idle, funds, shop with its constant size, Claw purchase and sale, Recall) |
| `tools/roles.ts` | `test:browser` | The top bar keeping its size when a Gnome becomes a Spirit, Veteran difficulty, Gnome and Fiend decks, cart seats and jump, Spirit with Hex, Hound health and shop, volume and music saved in `localStorage`, audio starts and loaded sound files |
| `tools/multi.ts` | `test:multiplayer` | Private lobby: room code, copied invite, loadouts, bots, launch, team chat routing, reconnect from a new browser context, leaving |
| `tools/duel.ts` | `test:duel` | Two human seats on Cinder Hollow, a real-time Gnome against a Fiend: head start, inventory and a live Claw purchase seen by the Gnome under Veil, the Fiend's own attack when Veil ends, victory and defeat dialogs, and a rematch on Drowned Reach |

Environment variables read by these scripts. Grep `process.env` in `tools/` to confirm the list:

- `URL` (all four): the origin to open. Default `http://127.0.0.1:5173/`.
- `SHOTS` (all four): when set, saves screenshots to a fixed `/tmp` path.
- `CHROMIUM` (all four, and the art tools): path of a browser build to use instead of Playwright's own.
- `PORT` is not read by the suites. It is read by the server (`src/server/main.ts`), and AGENTS.md uses it to start a spare server.
- `INVITE_ORIGIN` is not read by the suites. The server reads it (`src/server/main.ts`), and it decides the invite the multiplayer suite copies.

Chromium flags. `browser.ts` and `roles.ts` start the browser through `tools/chromium.ts::launch`: always headless and muted. In WSL it draws on the Windows graphics card, through Mesa's `d3d12` driver. It has to drop Playwright's default `--enable-unsafe-swiftshader`, or Chromium silently picks SwiftShader, a software renderer. Elsewhere it falls back to SwiftShader. `multi.ts` and `duel.ts` pass `--disable-webgl`, so they check the DOM and game state, not the 3D picture. `roles.ts` also adds an init script that counts `AudioBufferSourceNode.start` calls.

Timeouts are 7.5 seconds in `browser.ts` and `roles.ts`, and 15 seconds in `multi.ts` and `duel.ts` (`suite.ts::player`). Some waits are longer, such as up to 55 seconds for the head start in `duel.ts`.

### Invites in the multiplayer suite

The suite copies the host's invite and opens it in other browsers. The invite is built by `url()` in `src/client/rooms.ts` from `Rooms.invite`:

1. If `INVITE_ORIGIN` is set, the server uses it as `Rooms.invite`. `tools/private.ts` sets it to the host's Tailscale address.
2. If `setInvite` (in `src/server/main.ts`) has been called, as `tools/friends.ts` does for its tunnel, that origin is used.
3. If neither is set, the invite is the origin of the host's own page.

So the copied link must be reachable from the Chromium that the suite runs. The guest opens the invite (or `URL`) and the hunter joins through the copied link. If the link is unreachable, the join steps fail at their timeouts. When the host name ends in `.trycloudflare.com`, the suite treats the link as a public one and checks for `https:` (`tools/multi.ts`).

## Key files

| Path / symbol | Role |
|---|---|
| `test/*.test.ts` | The nine unit test files above |
| `tools/match.ts` | One traced bot match, printed every 20 game seconds |
| `tools/browser.ts`, `tools/roles.ts` | Solo and role browser flows |
| `tools/multi.ts`, `tools/duel.ts` | Multiplayer lobby and two-human duel |
| `package.json` | The `test*` scripts and their order |
| `tsconfig.json` | Which files `npm run check` reads |

## Invariants and contracts

- Tests and bot matches are deterministic. The simulation takes its randomness only from `Game.random()` and its clock only from `Game.t`. Fixed seeds therefore give the same results every run. Changing the number or order of `random()` calls changes expected numbers in the tests. So does a movement or balance change: `Seeded headless matches reach both outcomes` needs one seed that Gnomes win, which is about 1 in 250 on map 0 with two to four Gnomes (6 of 1518, 2026-12-28).
- Tests import a few constants from `src/shared/balance.ts` (`hz`, `start`, `spirits`, `carts`, `jump`), but many assertions hold literal costs, income and damage. A tuning change can therefore break tests that are still logically right: update the expected number, not the rule.
- The rooms tests use explicit millisecond clocks. Within one test, keep every `receive`, `disconnect` and `tick` on one clock. A call without `now` uses the real wall clock, and that makes every timer in the test look expired.
- The model test and the Fiend test depend on names in the GLB files: the clips, the bones, and the `Rank`, `Helmet` and gear nodes listed in [maps-and-art.md](maps-and-art.md). Renaming them in Blender breaks the tests on purpose.
- The browser suites check the text the client shows (`#objective`, `#inspect`, `#deck`, `#top`, `#popup`) and collect every `pageerror`. Each suite ends by asserting that the error list is empty.

## Gotchas

- **Trap: the default port is the dev port.** All four browser scripts default to `http://127.0.0.1:5173/` (`tools/browser.ts`, `tools/roles.ts`, `tools/multi.ts`, `tools/duel.ts`). That is the port of the user's own game. Always set `URL` to your own server on a spare port, as AGENTS.md shows.
- **Trap: an idle Fiend attacks.** He attacks any Gnome he can see within 12 tiles, and kills a new one in about two seconds. His base sight on Cinder Hollow is 9 tiles, so that is the real limit there. A browser flow that needs a living Gnome near him must hide the Gnome, as `tools/duel.ts` does with Veil, or keep him out of sight.
- **Trap: fixed screen positions.** The suites click fixed pixel positions, such as `page.mouse.click(683, 321)` in `tools/browser.ts`. `tools/duel.ts` also builds its clicks from a camera `zoom` and `tilt`. These assume a 1366 by 768 viewport, the Cinder Hollow layout and the current camera. A change to any of these moves the clicks.
- **Trap: slow software WebGL.** On a machine without a GPU, `browser.ts` can take a minute to reach its first building steps, and the hunt then breaks the later ones. Run it alone, or run a copy with `--disable-webgl` to check the flows without the 3D board.
- **Trap: fixed sleeps.** `tools/browser.ts` waits 4650, 2800 and 8100 ms with `wait(...)`. A slow machine can miss the state a step expects. Waiting for a visible state is more reliable.
- **Trap: the sound count.** `tools/roles.ts` asserts exactly 22 distinct mp3 or wav responses: 7 mp3 (build, bolt, spirit, magic, gold, cart, glade) and 15 wav (the pack). The `import.meta.glob` in `src/client/sound.ts` loads every file in `src/client/sounds/`. Adding or removing a sound breaks this assertion.
- **Trap: model list is hand-kept.** The draw test in `test/models.test.ts` lists its kinds by hand, at level 1. Map pieces and loot (`boulder`, `crystal-seam`, `den-pillar`, `gold-pickup`, `gold-seam`, `hunter-cache`, `pine`, `ramp-beacon`) are not in it. A new building must be added to the list by hand, or it is not drawn in a test. This is a limitation.
- **Trap: a hard-coded tick rate.** `tools/match.ts` uses the literal `20` in its loop limit and its output interval, not `hz`. If the tick rate changes, the trace runs for the wrong length.
- **Trap: `npm run check` only checks the types of the browser scripts.** A wrong selector or flow shows up only when the script runs against a server.
- **Trap: screenshots.** `SHOTS` writes to fixed paths under `/tmp` (`tools/browser.ts`, `tools/roles.ts`, `tools/multi.ts`, `tools/duel.ts`). Nothing is written to the project.
- **Limitation: no WebGL in two suites.** `multi.ts` and `duel.ts` run with WebGL disabled, so a broken 3D board does not fail them.
- **Limitation: the invite path needs a reachable link.** See "Invites in the multiplayer suite" above. The suite does not check that the link works from another network.
- **Not covered: the server entry point.** No test imports `src/server/main.ts`. HTTP, the WebSocket origin check, `openGuestPort` and `guest` run only through `tools/friends.ts`, and no suite opens the guest port.
- **Not covered: visual quality.** The model tests check that models draw and animate. They do not check how they look. The browser suites take screenshots only when `SHOTS` is set, and they compare no images.
- **Not covered: balance.** Tests pin individual costs and effects, not whether the sides are even. The bot sweep that counted wins was removed on 2026-12-28 (chosen by the user).
- **Not covered: maps and tooling.** `tools/make_maps.py` checks the maps itself. No npm script runs it. The Python art scripts and the `preview-*.mjs` tools are not run by any test.
- **Not covered: Docker and tunnels.** `Dockerfile`, `compose.yaml` and the Cloudflare setup have no tests.
- **Not covered: snapshot filtering.** No test checks every `Snapshot` field against `Game.view`. Only tests that read a field exercise its filter. AGENTS.md's rule about `Game.view` relies on review.

- **Trap: the solo suite races the match clock.** `tools/browser.ts` plays in real time against a bot Fiend. If drawing is slow, the match ends first and the "Defeat" dialog blocks the next click, which shows up as a timeout. On software drawing this happened in most runs. On the graphics card it passes in about 45 seconds.

## Decisions

- 2026-12-27: Checks are scaled to the change. Every change runs `npm run check` and `npm test`. Visible changes add the browser suite. Rooms and server changes add the multiplayer and duel suites. Because running everything every time is slow. Rejected: running all suites on every change (chosen by the user).
- 2026-12-27: Browser suites run headless, muted and on the graphics card. Chosen by the user, because windows and sound interrupt their work. Rejected: a visible window, which was the first way found to reach the card.
- 2026-12-27: No formatter or linter is configured, so `.claude/hooks/format_edits.mjs` does nothing. The project had none when the hooks were set up.
- From plan.md, date unknown: Unit tests use `node:test` and `tsc --noEmit`, built into Node and TypeScript (plan.md, section 1 and section 5). Still true.
- From plan.md, date unknown: Headless bot matches run at full speed to find crashes and stalls and to get first win-rate numbers. They do not replace human playtests (plan.md, section 5). Still true.
- From plan.md, date unknown: Bots emit the same commands as people, and the simulation is pure with a seeded random generator, so it can be tested headless (plan.md, sections 2 and 3). Still true.
- From plan.md, date unknown: Several humans are hard to test, so bots are used for testing (plan.md, section 7). Still true.
- From plan.md, date unknown: A fog test inspects the messages each side receives (plan.md, section 5). Partly true: `test/game.test.ts` has a fog test, but no test checks every field.
- From plan.md, date unknown: A browser check was planned at each milestone, played by hand (plan.md, section 5). Partly true: the browser scripts automate some of this, and they are run by hand.
- Date unknown: Playwright drives the browser suites (`package.json` devDependency `playwright`). `plan.md` does not record this choice.

## Related

- [Simulation](simulation.md): the rules the unit tests check, and the determinism they depend on
- [Server and rooms](server-and-rooms.md): the `Rooms` API, grace periods and invites that the rooms tests and multiplayer suite use
- [Rendering](rendering.md): the models and Fiend rig that the model tests load
- [Client UI](client-ui.md): the screens and text that the browser suites read
- [AGENTS.md](../AGENTS.md#commands): the exact commands and the rule for which checks a change needs
