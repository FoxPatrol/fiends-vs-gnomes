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
  - tools/stage.ts
  - tools/scene.ts
  - tools/spells.ts
  - tools/verify.ts
  - package.json
  - tsconfig.json
  - biome.json
---

# Testing

> How the game is tested: unit tests, seeded bot matches, browser suites and their traps

## Purpose

Fiends vs Gnomes has four kinds of check. Unit tests in `test/` run the simulation and the client helpers without a browser, in a few seconds. `test/docs.test.ts` fails when a doc names a path or symbol that is gone (`docs_freshness.mjs --names`). `tools/match.ts` plays and traces one seeded bot match. Four browser scripts in `tools/` drive Chromium against a server that is already running. The exact commands and the rule for which check a change needs are in [AGENTS.md](../AGENTS.md#commands). This doc explains how the checks work and where they mislead.

## Invariants and contracts

- Tests and bot matches are deterministic. The simulation takes its randomness only from `Game.random()` and its clock only from `Game.t`. Fixed seeds therefore give the same results every run. Changing the number or order of `random()` calls changes expected numbers in the tests. So does a movement or balance change: `Seeded headless matches reach both outcomes` needs one seed that Gnomes win, which is about 1 in 250 on map 0 with two to four Gnomes (6 of 1518, 2026-12-28).
- Prefer a constant from `src/shared/balance.ts` to a literal number. Many older assertions still hold literal costs, income and damage, so a tuning change can break a test that is logically right: update the expected number, not the rule.
- The rooms tests use explicit millisecond clocks. Within one test, keep every `receive`, `disconnect` and `tick` on one clock. A call without `now` uses the real wall clock, and that makes every timer in the test look expired.
- The model test and the Fiend test depend on names in the GLB files: the clips, the bones, and the `Rank`, `Helmet` and gear nodes listed in [art.md](art.md). Renaming them in Blender breaks the tests on purpose.
- The browser suites check the text the client shows (`#objective`, `#deck`, `#top`) and collect every `pageerror`. Each suite ends by asserting that the error list is empty.

## Gotchas

- **Trap: the default port is the dev port.** All four browser scripts default to `http://127.0.0.1:5173/` (`tools/browser.ts`, `tools/roles.ts`, `tools/multi.ts`, `tools/duel.ts`). That is the port of the user's own game. Always set `URL` to your own server on a spare port, as AGENTS.md shows.
- **Trap: an idle Fiend attacks.** He attacks any Gnome he can see within 12 tiles, and kills a new one in about two seconds. His base sight on Cinder Hollow is 9 tiles, so that is the real limit there. A browser flow that needs a living Gnome near him must hide the Gnome, as `tools/duel.ts` does with Veil, or keep him out of sight.
- **Trap: the curtain at the start.** The HUD is there before the match is. Call `opened(page)` (`tools/suite.ts`) after a match starts and before a screenshot or a click at a fixed spot. In unit tests, send `loaded` for every player, or `Rooms.tick` holds the clock.
- **Trap: fixed screen positions.** `tools/roles.ts` clicks fixed pixels, `tools/duel.ts` builds its clicks from a camera `zoom` and `tilt`, and `tools/stage.ts` holds copies of the client's camera numbers. These assume a 1366 by 768 viewport, the Cinder Hollow layout and the current camera. A change to any of these moves the clicks.
- **Trap: the sound count.** `tools/roles.ts` asserts exactly 48 distinct mp3 or wav responses: 7 mp3 (build, bolt, spirit, magic, gold, cart, glade) and 41 wav (the pack, the four flesh hits, the fourteen tower shots, the two Recall cues and the ten interface files). The `import.meta.glob` in `src/client/sound.ts` loads every file in `src/client/sounds/`. Adding or removing a sound breaks this assertion. It counts files only: which cue a shot plays is checked in `test/shot-cue.test.ts` and `test/struck.test.ts`.
- **Trap: model list is hand-kept.** The draw test in `test/models.test.ts` lists its kinds by hand, at level 1. Map pieces and loot (including the four Pit props, `boulder`, `crystal-seam`, `den-pillar`, `gold-pickup`, `gold-seam`, `hunter-cache`, `pine`, `ramp-beacon`) are not in it. A new building must be added to the list by hand, or it is not drawn in a test. This is a limitation.
- **Trap: `npm run check` only checks the types of the browser scripts.** A wrong selector or flow shows up only when the script runs against a server.
- The menu and lobby controls are button rows, not selects. Click `#<control> [data-value=<choice>]` and wait for its `aria-pressed=true`, which in the lobby comes with the server's answer. The first screen has no role field: choose with `#choices` after joining.
- **Trap: screenshots.** `SHOTS` writes to fixed paths under `/tmp` (`tools/browser.ts`, `tools/roles.ts`, `tools/multi.ts`, `tools/duel.ts`). Nothing is written to the project.
- **Limitation: no WebGL in two suites.** `multi.ts` and `duel.ts` run with WebGL disabled, so a broken 3D board does not fail them.
- **Limitation: the invite path needs a reachable link.** See "Invites in the multiplayer suite" below. The suite does not check that the link works from another network.
- **Not covered: the server entry point.** No test imports `src/server/main.ts`. HTTP, the WebSocket origin check, `openGuestPort` and `guest` run only through `tools/friends.ts`, and no suite opens the guest port.
- **Not covered: visual quality.** The model tests check that models draw and animate. They do not check how they look. The browser suites take screenshots only when `SHOTS` is set, and they compare no images.
- **Not covered: balance.** Tests pin individual costs and effects, not whether the sides are even. The bot sweep that counted wins was removed on 2026-12-28 (chosen by the user).
- **Not covered: maps and tooling.** `tools/make_maps.py` checks the maps itself. No npm script runs it. The Python art scripts and the `preview-*.mjs` tools are not run by any test.
- **Not covered: Docker and tunnels.** `Dockerfile`, `compose.yaml` and the Cloudflare setup have no tests.
- **Partly covered: snapshot filtering.** `vision` compares whole snapshots: they must not change with the spot or cast of an unseen enemy, or with another player's gold, orders or items. It also covers shots, hits, damage text, trades and drops. A new `Snapshot` field gets no test by itself, so add a case there.

## How it works

### One command for a change

`npm run verify` (`tools/verify.ts`) looks at the uncommitted and unpushed files and runs the checks that the table in [AGENTS.md](../AGENTS.md#commands) asks for. `RULES` in that file holds the table, so change both together. `check`, `test` and `test:bots` run side by side. Only if they pass, it builds the client into a temp folder, starts its own server on a free port, runs the browser suites and stops the server. It prints one line per check, and the end of the log of a check that failed. `--list` shows what would run and why, `--all` runs everything, and file names as arguments replace the git list.

### Unit tests

`npm test` runs every `test/*.test.ts` with the `dot` reporter: one dot for each test that passes, then each failure in full. It prints no count, so read the exit code. For names and times, run `node --test test/<file>.test.ts`. Node 22 runs the TypeScript directly, so there is no build step. `npm run check` type-checks `src`, `test` and `tools/*.ts` (see `tsconfig.json`), and so the browser scripts too. It then runs Biome, which fails on lint warnings and on unformatted files.

`npm run test:bots` runs `test/long/`: whole seeded bot matches, which take longer than all other unit tests together. Keep slow tests there, so `npm test` stays at about two seconds.

Simulation tests start from `test/setup.ts`:

- `match(gnomes, hunt)` is a match on Cinder Hollow from its first second, with the first Gnome on his plot. `enter(role)` kills him and brings him back as a Spirit or Hound.
- `arena(gnomes)` is open flat ground at the moment the Fiend is released. A test can change its rows and heights.
- Both return `r` (the Fiend), `p` and `q` (the first two Gnomes), `build`, `run(seconds)` and `skipTo(seconds)`. `run` plays every tick. `skipTo` moves the clock without income or healing, so use it to reach 5:00. No seat is a bot.

Send orders with `g.command(player, { action, ... })`, the entry point the server uses. The compiler checks that each action carries its fields, so a test that sends a wrong order on purpose casts it with `as Command`. Read results with `g.own(p, kind)`, `g.byId(id)` and `g.view(id)`. Positions are whole tiles.

The rooms tests use a fake client instead of sockets. `Client` in `test/rooms.test.ts` implements the `Peer` interface and stores what the server sends it. A `setup()` helper creates a room with three clients. Time is passed in milliseconds as an argument: `Rooms.receive`, `Rooms.disconnect` and `Rooms.tick` each take a `now` value that defaults to `Date.now()`. The tests pass explicit values to check the grace period boundary (`server.tick(60999)` and `server.tick(61000)`).

`test/tower-spells.test.ts` loads the spell GLB and checks cast, flight, pause, impact, visibility and fallback. It also checks that the lightning trail advances, freezes on pause and changes between shots. The model and Fiend tests do not need a browser. They load the `.glb` file with `loadModel` (`test/glb.ts`) and check the scene graph that `Models` or `Fiend` builds. Nothing is rendered. `test/pose.test.ts` checks in the same way that Snare and Recall leave the body upright. It puts a fake `document` in place before it imports `recall.ts`, because `paint.ts` reads the canvas as soon as it loads.

### Test files

One file per game area. Put a new test in the file of its area.

| File | What it owns |
|---|---|
| `movement` | Paths from the hunter spawn, plot gates, Pit collisions, the shop aisle, straight lines, queued moves, attack-moves, speed, stuns and teleports between tiles, for players, carts and workers |
| `collision` | Units that block, pass, plug a corridor, crowd one tile, share a seam, land beside each other or overlap after stealth |
| `spells` | Casts, travel, refusals, failed casts, cooldowns, orders with odd keys |
| `economy` | Build, upgrade, sell, trade, gifts, bulk orders, train, Armadillos and their Shafts, waypoints, income, gold text and who sees it, limits, the Imp Bazaar and Heartwell at spawn, on the move and after Recall for hunters, display names |
| `combat` | Fiend attacks, towers, armour, repairs, damage and bounty numbers |
| `vision` | Fog, height, stealth, inspection, dig witnesses and what a snapshot must not reveal |
| `roles` | Fiend death visibility, Gnome bodies through revival as Spirit or Hound, top bar, carts with passengers, practice tools |
| `rooms` | The order filter, lobby, chat, reconnect, host migration, the Fiend leaving, rematch |
| `rocks` | Where the client puts wall rocks and ground plants: each wall tile covered once, no rock on open ground, no big rock beside a ramp, plants off the ramps and the Pit |
| `terrain` | Client ramps, and the placement preview agreeing with the server |
| `models`, `fiend` | GLB models, levels, gear, poses, Fiend fall and replay reset, Gnome fall and ground contact, casts, Armadillo saddle color, walk and dig, and Quills that never dip under the ground in any clip |
| `pose` | A caster of Snare or Recall who faces up the screen stands upright again after the spell's pose |
| `income` | Floating income text: who shows it, how much, and to which side |
| `struck` | What a claw blow hits, and its sound and effects waiting until the claws land in each hunter's strike clip |
| `selection`, `turn` | Click and box selection, the reach a clicked thing shows, body turns |
| `views` | What each key and button of the bottom bar does, per role and selection |
| `balance` | The tables in `balance.md`, and the player counts in `maps.md`, agreeing with `src/shared/balance.ts` |
| `boundaries` | What each folder in `src/` may import, no clock or random source in `src/sim/`, and Docker paths |
| `docs` | Paths and symbols that the docs name |
| `long/bots` | Both match outcomes, and a bot economy on every plot |

### Bot matches

`tools/match.ts` plays one match with the Fiend as a bot. Its arguments are `map`, `gnomes`, `seed` and `seconds`, in that order, with defaults `0 3 10 900`. Every 20 game seconds it prints one labeled line: the Fiend's position, health, gold, order and items, then each Gnome's role, units, gold and income. A unit is the first letter of its kind and its level. The last line is the winner (`none` if nobody won) and the final time.

| Flag | Adds |
|---|---|
| `--events` | A line for each death, revival, lost building (sold ones too) and Fiend visit to the Pit |
| `--refused` | A line for each refused order, with repeats folded (`x29`). It shows a bot that keeps asking for something it can't have |
| `--json` | The same data as one JSON object per line |

The flags only compare state between ticks, so the match plays the same with or without them.

Seeds are fixed, so the same code gives the same output. Changing the order or number of `Game.random()` calls changes the results.

### Browser suites

All four scripts use Playwright's Chromium and need a running server. `npm run test:browser` runs `browser.ts`, then `roles.ts`. The server must be built first, because `npm start` serves the client from `dist-room` (`src/server/main.ts`).

`browser.ts` holds the match itself. `tools/stage.ts::stage` routes the page's `/play` socket to a `Game` in the test process, so the match moves only when a flow calls `run(seconds)` or `until(test, seconds)`. So slow drawing can't lose the match. Time runs at one speed there, so these flows don't check what the speed button does to the clock. The page still loads from the server at `URL`. The other three suites play against the real server in real time, so its solo socket is covered by `roles.ts`. The script is a list of flows, each on a fresh page: `node tools/browser.ts shop` runs only the flows with `shop` in their name.

| Script | npm script | What it covers |
|---|---|---|
| `tools/browser.ts` | `test:browser` | Solo play: the top bar keeping its size and its clock centred, minimap seams, the follow toggle, a click on the hidden Fiend's logo and on your own, a right-click that keeps the build tray open, a Shift+right-click that queues a stop, building a Mint, Wall and Tower, a click on the ground behind a building, repair, pause, speed, upgrade, the end dialog, and the practice modes (bots idle, funds, shop opened by a left and a right click on its stall, its constant size, Quills purchase and sale by click and by key, Recall) |
| `tools/roles.ts` | `test:browser` | The top bar keeping its size when a Gnome becomes a Spirit, Veteran difficulty, Gnome and Fiend decks, cart seats and jump, Spirit with Hex, Hound health and shop, volume and music saved in `localStorage`, audio starts and loaded sound files |
| `tools/multi.ts` | `test:multiplayer` | Private lobby: wrong code, taken name, room code, open rooms list, copied invite, loadouts, the Fiend's own spells, bots, launch, team chat routing, reconnect from a new browser context, leaving |
| `tools/duel.ts` | `test:duel` | Two human seats on Cinder Hollow, a real-time Gnome against a Fiend: head start, inventory and a live Quills purchase seen by the Gnome under Veil, the Fiend's own attack when Veil ends, victory and defeat dialogs, and a rematch on Drowned Reach |

Environment variables read by these scripts. Grep `process.env` in `tools/` to confirm the list:

- `URL` (all four): the origin to open. Default `http://127.0.0.1:5173/`.
- `SHOTS` (all four): when set, saves screenshots to a fixed `/tmp` path.
- `CHROMIUM` (all four, and the art tools): path of a browser build to use instead of Playwright's own.
- `PORT` is not read by the suites. It is read by the server (`src/server/main.ts`), and AGENTS.md uses it to start a spare server.
- `INVITE_ORIGIN` is not read by the suites. The server reads it (`src/server/main.ts`), and it decides the invite the multiplayer suite copies.

Chromium flags. `browser.ts` and `roles.ts` start the browser through `tools/chromium.ts::launch`: always headless and muted. In WSL it draws on the Windows graphics card, through Mesa's `d3d12` driver. It has to drop Playwright's default `--enable-unsafe-swiftshader`, or Chromium silently picks SwiftShader, a software renderer. Elsewhere it falls back to SwiftShader. `multi.ts` and `duel.ts` pass `--disable-webgl`, so they check the DOM and game state, not the 3D picture. `roles.ts` also adds an init script that counts `AudioBufferSourceNode.start` calls.

Timeouts are 7.5 seconds in `browser.ts` and `roles.ts`, and 15 seconds in `multi.ts` and `duel.ts` (`suite.ts::player`). Some waits are longer, such as up to 55 seconds for the head start in `duel.ts`.

### One picture of a match state

`node tools/scene.ts out.png` saves a screenshot of the real client in a state you choose, in about 5 seconds. It serves the current source with Vite, so it needs no build and no server. `--do` runs JavaScript on the live `Game` first, with the helpers its usage text lists (run it with no arguments to see them). Use it for the visual check that [AGENTS.md](../AGENTS.md#gameplay-feedback-and-animations) asks for, once for each role that can see the change (`--role`). It shows one still moment, so watch a moving effect in the game or in several pictures.

### Every spell in one test world

`node tools/spells.ts` serves the real client on port 5323 (`PORT` changes it) in the flat world of `test/setup.ts::arena`. A panel has one button for each active spell. A click starts a fresh match, places the caster and what the spell needs, and casts it. The match then keeps running without cooldowns, so the spells in the dock can be cast by hand. When you play a Gnome or a Spirit, the Fiend is held in place. It is for people to judge by eye and ear, and it checks nothing.

### Invites in the multiplayer suite

The suite copies the host's invite and opens it in other browsers. The invite is built by `url()` in `src/client/rooms.ts` from `Rooms.invite`:

1. If `INVITE_ORIGIN` is set, the server uses it as `Rooms.invite`. `tools/private.ts` sets it to the host's Tailscale address.
2. If `setInvite` (in `src/server/main.ts`) has been called, as `tools/friends.ts` does for its tunnel, that origin is used.
3. If neither is set, the invite is the origin of the host's own page.

So the copied link must be reachable from the Chromium that the suite runs. The guest opens the invite (or `URL`) and the hunter joins through the copied link. If the link is unreachable, the join steps fail at their timeouts. When the host name ends in `.trycloudflare.com`, the suite treats the link as a public one and checks for `https:` (`tools/multi.ts`).

## Key files

| Path / symbol | Role |
|---|---|
| `test/*.test.ts` | The unit test files above |
| `tools/verify.ts` | Picks and runs the checks a change needs |
| `tools/stage.ts` | The solo match held by a browser test |
| `tools/scene.ts` | A screenshot of the client in a chosen match state |
| `tools/spells.ts` | A test world with a button for each spell |
| `tools/match.ts` | One traced bot match, printed every 20 game seconds |
| `tools/browser.ts`, `tools/roles.ts` | Solo and role browser flows |
| `tools/multi.ts`, `tools/duel.ts` | Multiplayer lobby and two-human duel |
| `package.json` | The `test*` scripts and their order |
| `tsconfig.json` | Which files `npm run check` reads |

## Decisions

- 2026-12-27: Checks are scaled to the change. Every change runs `npm run check` and `npm test`. Visible changes add the browser suite. Rooms and server changes add the multiplayer and duel suites. Because running everything every time is slow. Rejected: running all suites on every change (chosen by the user).
- 2026-12-27: Browser suites run headless, muted and on the graphics card. Chosen by the user, because windows and sound interrupt their work. Rejected: a visible window, which was the first way found to reach the card.
- 2026-12-28: Biome formats and lints the TypeScript, because one package does both. `.claude/hooks/format_edits.mjs` runs its formatter on edited files. Rules that fight the code's style are off in `biome.json`: non-null assertions, string joins with `+`, and assignments in expressions. Rejected: ESLint with Prettier (many packages).
- Date unknown: Unit tests use `node:test`, which is built into Node. Playwright drives the browser suites.
- Date unknown: Bots stand in for people, because several players are hard to gather. Bot matches find crashes and stalls. They do not replace playtests.

## Related

- [Simulation](simulation.md): the rules the unit tests check, and the determinism they depend on
- [Server and rooms](server-and-rooms.md): the `Rooms` API, grace periods and invites that the rooms tests and multiplayer suite use
- [Rendering](rendering.md): the models and Fiend rig that the model tests load
- [Client UI](client-ui.md): the screens and text that the browser suites read
- [AGENTS.md](../AGENTS.md#commands): the exact commands and the rule for which checks a change needs
