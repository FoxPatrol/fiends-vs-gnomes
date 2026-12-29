# Fiends vs Gnomes project rules

Fiends vs Gnomes is a browser RTS for 2 to 8 friends or solo play with bots: one Fiend hunts Gnomes, who build walls, towers and an economy. A Node server (`src/server/`) runs the authoritative simulation (`src/sim/`) at 20 ticks per second and sends each player a fog-filtered snapshot over WebSocket. The Three.js client (`src/client/`) only draws snapshots and sends commands. Rules and types both sides need live in `src/shared/`. There is no database: rooms live in memory.

When trading off: correct and fair simulation first (no fog or stealth leaks), then readable, polished in-world feedback, then speed and code size.

## Docs (the project's knowledge base)

- **Read `INDEX.md` first** when you need to know how something works. Then open the one doc in `docs/` that owns it, before searching the code.
- Each doc's `covers:` frontmatter lists the code it describes. **When you change covered code, update that doc in the same task, before committing.** Follow `.claude/skills/update-docs/SKILL.md`, which holds the template and the writing rules.
- The design files at the root are the source of truth for what the game should be: `game-design.md` (rules), `balance.md` (numbers), `maps.md` (map rules), `art/BLENDER.md` (asset workflow). When you change a rule or a number, update them in the same task, because `docs/` links to them and doesn't repeat them.
- Never build anything from `suggestions.md` unless the user first moves it into `game-design.md` or `balance.md`. Those ideas are not adopted.
- This file holds rules and commands. The docs hold knowledge: how things work, why, and the traps. Each fact lives in one place.
- Whenever you change a doc, end your final message with one line per doc, each summary at most 10 words:
  `Docs updated: docs/<file>.md - <summary>` (or `Docs checked: docs/<file>.md - no change needed`).

## Commands

Run everything from the project root. Node 22.18 or newer.

```bash
npm ci                               # once
npx playwright install chromium      # once, for the browser suites
npm run dev                          # Vite client + server on 5173; restart it after server or sim changes
npm run play                         # build the client, then start the production server
npm run verify                       # run every check your change needs (table below)
npm run check                        # type check, lint and format check
npm run format                       # format src, test and tools (*.ts)
npm test                             # unit tests (node:test, headless), about 2 seconds
npm run test:bots                    # whole bot matches, about 6 seconds
node --test test/rooms.test.ts       # one test file
npm run build                        # type check + client build into dist-room/
node tools/match.ts 0 2 4712 900     # trace one bot match: map, Gnomes, seed, seconds (--events, --refused, --json)
node tools/scene.ts out.png --at 65  # screenshot of the client in a match state you set up with --do "CODE"; no arguments: help
node tools/spells.ts                 # test world with a button for each spell: http://127.0.0.1:5323
npm run assets                       # asset viewer: http://localhost:5390/art/world.html
python3 tools/make_maps.py           # regenerate and check maps/
```

The browser suites need a running server. Build first, start your own on a spare port, and pass `URL`:

```bash
npm run build
PORT=5322 npm start                                       # in the background
URL=http://127.0.0.1:5322/ npm run test:browser           # solo play, both roles, carts, Spirits, Hounds
URL=http://127.0.0.1:5322/ npm run test:multiplayer       # lobby, chat, reconnect
URL=http://127.0.0.1:5322/ npm run test:duel              # real-time human-only round, about two minutes
```

Ports 5173, 5180 and 5181 may hold the user's own game, and restarting a server drops its rooms. Stop only the server you started.

**What a change must pass before it is done** (`npm run verify` picks these by the changed files and brings its own server):

| Change | Checks |
|---|---|
| Any code | `npm run check` and `npm test` |
| Simulation, bots, balance or maps | also `npm run test:bots` |
| Client or anything visible | also `npm run test:browser`, plus the visual check in "Gameplay feedback and animations" |
| Rooms, server or `src/shared/rooms.ts` | also `npm run test:multiplayer` and `npm run test:duel` |

New simulation logic needs a unit test in `test/`.

## Git

Commit only when the user asks. Commit straight to `main`; create a branch or PR only when asked. The remote `origin` is a public GitHub repository: push only when the user asks, and never commit private data or third-party files such as the `.SC2Map` (it is in `.gitignore`). Write a short imperative subject that says what changed for the player or the code.

Never force-push, `reset --hard`, rewrite published history or skip hooks (`--no-verify`) unless the user asks for that exact action. Never commit `.env` files or secrets.

## Rules that cut across domains

- **The server decides, the client draws.** Clients send intentions and never results. Check range, ownership, cost and cooldown in `Game.command` (`src/sim/game.ts`), because a modified client can send anything. See `docs/simulation.md`.
- **Everything a player receives goes through `Game.view`.** Filter each new `Snapshot` field there by sight, elevation, stealth and side. Anything sent unfiltered can be read in the browser, even if the client never draws it.
- **Keep `src/sim/` deterministic and headless.** Use `Game.random()` and `Game.t`, never `Math.random()`, `Date` or timers, and import no sockets or DOM. Seeded tests and bot matches depend on it. Adding or reordering `random()` calls changes seeded outcomes.
- **A new command action touches three places:** `Game.command`, the `actions` list in `src/shared/model.ts`, and the client that sends it. The server silently drops any other action, and non-integer `id`, `tier`, `x` or `y`. See `docs/server-and-rooms.md`.
- **Placement rules exist on both sides.** `src/client/terrain.ts` previews what `src/sim/` enforces. Change them together, or `test/terrain.test.ts` fails and players see wrong green cells.
- **Bots play by the same rules as people.** They act through commands and get no extra information, costs or cooldowns.
- **Node runs the server's TypeScript directly.** Import with the `.ts` extension, and use no enums, namespaces or constructor parameter properties, because type stripping can't handle them.
- **The Docker image holds only what `.dockerignore` and `Dockerfile` list.** Runtime code there is `src/shared`, `src/sim`, `src/server`, `maps` and `tools/friends.ts`, so the server must not import from `src/client/`. Add any new runtime path to both files.
- **Generated files change through their generator.** Maps come from `tools/make_maps.py`, models from `tools/build_<name>.py`. See `docs/maps.md` and `docs/art.md`. For a 3D asset, follow `art/BLENDER.md`, and ask the user for an image if they gave none.
- **Ask before adding any package.** Runtime dependencies are `three` and `ws` only.

## Gameplay feedback and animations

Every new or changed gameplay state, ability, unit, building or upgrade must have an appropriate in-world model, animation or visual effect. Players must be able to recognize what is happening without opening the HUD.

- Character states need distinct feedback, including stunned, stealthed (translucent when visible to the viewer), attacking, moving, recalling, repairing, and casting. Face the movement, attack or repair target as appropriate, and preserve last facing while idle.
- Give spells a readable wind-up for their cast time and a distinct release or travel effect where applicable. Show ground range and area previews when targeting; a traveling area spell must be dodgeable before impact.
- Show a decreasing overhead duration bar for timed buffs, debuffs and channels (including Prowl, Silent Claws, stun and recall). Indicate interrupted and completed casts accurately.
- Animations and status indicators must reflect authoritative simulation state and respect player visibility, including fog, elevation, and stealth. Do not reveal hidden enemies through effects, inspection or combat text.
- Show construction and upgrade progress in-world, as well as economic penalties such as a suppressed Mint.
- Show scrolling combat text over the thing it happens to:
  - **Damage is red**, over every unit or building that loses health.
  - **Gold gained is yellow**, over whatever gives it to the player: a building, gold on the ground, a sold item, a friend's gift, a kill. Exception: a hunter's hits on buildings show only the red damage number, not the gold they earn.
  - Significant healing and shared market trades also show it.
- Verify visual changes in the normal game client, including the relevant player roles. Run `npm run check` and `npm test` from the project root for simulation or shared-contract changes.

## Style

- **Gameplay numbers live in `src/shared/balance.ts`**, mirrored in `balance.md`, never inline in the simulation or client. Tuning then happens in one place, and both sides agree.
- **Types and messages used by both client and server live in `src/shared/`**: `model.ts` for the game, `rooms.ts` for lobbies. A type used by one file stays in that file.
- **No new inline user-facing text.** Put UI strings and server messages in `src/shared/text.ts` as `TEXT.section.key` (create it with the first string). A sentence with a value in it is a function that returns the whole sentence. This keeps the game ready for translation. Existing strings are still inline: move the ones you change, not the rest.
- **No new magic numbers** in rendering, UI or server code: name them in UPPER_SNAKE_CASE in a `consts.ts` in the same folder (create it when first needed). Only structural literals (0 or 1 as an index or increment) stay inline. Existing inline numbers stay until you change that code.
- **HUD panels never change size during a match.** Give each panel, and each part inside it, its full width and height from the start, sized for the longest text or number it can hold. Text that grows or shrinks, a new state or a new badge must not resize, move or flash anything. Use fixed widths and `tabular-nums`, and keep the space of a part that is hidden for now.
- **Biome formats and lints the TypeScript** (`biome.json`). A hook formats the files you edited when you stop. Before that, `npm run format` fixes a format error from `npm run check`.
- Match the surrounding code's naming and comment density.
