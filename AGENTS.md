# Fiends vs Gnomes project rules

Fiends vs Gnomes is a browser RTS for 2 to 8 friends or solo play with bots: one Fiend hunts Gnomes, who build walls, towers and an economy. A Node server (`src/server/`) runs the authoritative simulation (`src/sim/`) at 20 ticks per second and sends each player a fog-filtered snapshot over WebSocket. The Three.js client (`src/client/`) only draws snapshots and sends commands. Rules and types both sides need live in `src/shared/`. There is no database: rooms live in memory.

When trading off: correct and fair simulation first (no fog or stealth leaks), then readable, polished in-world feedback, then speed and code size.

## Docs (the project's knowledge base)

- **Read `INDEX.md` first** when you need to know how something works. Then open the one doc in `docs/` that owns it, before searching the code. If you use a scout, give it that doc's path too, so it can start there.
- Each doc's `covers:` frontmatter lists the code it describes. **When you change covered code, update that doc in the same task, before committing.** Follow `.claude/skills/update-docs/SKILL.md`, which holds the template and the writing rules. Codex: read that file directly.
- The design files at the root are the source of truth for what the game should be: `game-design.md` (rules), `balance.md` (numbers), `maps.md` (map rules), `art/BLENDER.md` (asset workflow). When you change a rule or a number, update them in the same task, because `docs/` links to them and doesn't repeat them.
- Never build anything from `suggestions.md` unless the user first moves it into `game-design.md` or `balance.md`. Those ideas are not adopted.
- This file holds rules and commands. The docs hold knowledge: how things work, why, and the traps. Each fact lives in one place.
- Whenever you change a doc, end your final message with one line per doc, each summary at most 10 words:
  `Docs updated: docs/<file>.md - <summary>` (or `Docs checked: docs/<file>.md - no change needed`).

## Agent workflow

**On an OpenAI model (Codex, any GPT), never spawn subagents.** Do all the work in the main session, on the session's model: search, plan, build, write tests, run checks and review. The rest of this section is for Claude models, except these rules, which you follow yourself:

- Plan big work in slices, and finish each one before the next: build it, write its tests, run the checks, review it with the `ponytail-review` skill (or by hand if it isn't installed), then fix what you find. Skip the review in the same cases as below.
- For a 3D asset, follow `art/BLENDER.md`. If the user gave no image, ask for one first, and never pick or draw one yourself.
- Talk and think tersely, as below.

### Subagents (Claude models only)

The main session is the orchestrator. It runs on the model the user chose, and it plans, makes design decisions, writes the test case lists and reviews results. Work that needs no heavy reasoning goes to the subagents in `.claude/agents/`. Do small work inline (a few lines in one known file, or git status, add, commit and push), because delegating it costs more than it saves.

- **scout**: find files, functions and call sites before planning. Use it instead of reading many files yourself.
- **implementer**: carry out one planned slice. Give it the target files, the exact change, the new names and text, and the check to run.
- **test-writer**: implement test cases you have already planned. You decide which files need tests and list the happy path, the important failures and the branch values for each. Give test-writer the source files and that case list.
- **test-runner**: run tests, builds and type checks. It returns only `passed/total` and minimal details for each failure. Don't run test suites yourself.
- **asset-maker**: make one 3D asset in Blender from an image draft, still or with a skeleton and clips. Give it a slug, the image's path (and which picture, on a sheet of several) and the size in tiles. When they apply, add a triangle limit, the clips with their lengths, the named nodes and material slots the game needs, and the place or reference model for a part that is worn or attached. If the user gave no image, ask them for one first. It returns `NEEDS IMAGE` when the image is missing: pass that question on, and never pick or draw an image yourself. Skip the implementer, tests and ponytail review for its builders; the user judges the result in the asset world.
- **ponytail-reviewer**: review one finished slice with the `/ponytail:ponytail-review` skill. Give it the slice's files and what the slice was meant to do.

**Never run a subagent on the main session's model**, except asset-maker. Subagents run on Haiku 5.5 at high effort (asset-maker: Opus at medium effort, because shaping a model needs a better eye). Use the specific agent above whenever one fits: implementation always goes to **implementer**. Only when none fits, spawn a general-purpose agent on the same small model (`model: "haiku"`, `effort: "high"`).

### Planning in slices (Claude models only)

Subagents work best, and cost least, under about 100k tokens of context. Above that, usage costs about 5x. So the plan is a list of slices, and each slice is sized to fit one subagent run in about 100k tokens.

- **Estimate each slice.** Count roughly 15 to 20 files read in part, the edits, and one check run. A slice that needs more is too big: split it. Split by layer or by the part a reviewer can judge on its own (for example shared types and balance, then simulation, then server, then client, then tests), never by line count.
- **Write each slice for the agent, not for yourself.** Give the goal in one sentence, the exact files and symbols to change, the new names and text, what to leave alone, the check to run, and how the slice is known to be done. The subagent must not need to rediscover what you already know.
- **Order the slices** so each one builds on finished, reviewed work. A small feature is one slice.

Run each slice in this order, and finish it before starting the next:

1. **implementer** builds it.
2. **test-writer** writes the cases you listed for it, if it adds logic that needs tests.
3. **test-runner** runs the tests that reach the slice.
4. **ponytail-reviewer** runs `/ponytail:ponytail-review` on the slice, applies the trivial fixes and reports the rest.
5. Send the findings you accept to a **fresh** implementer, then rerun the test-runner. Then move to the next slice, or report done.

After each slice, and after every code change, even one built in one pass, have **ponytail-reviewer** review it, and fix what it finds before starting the next slice or reporting done.

Skip the ponytail review when the request is only a git action ("commit and push", "ship it"), a summary, or a change that touches no code (docs, AGENTS.md, agent rules, memory). Do not ask first, just skip it.

If a subagent returns a report that starts with `PARTIAL`, start a **fresh** agent for the remaining work. Pass it only what it needs (the files, line numbers and what is left). Don't resume the old agent with SendMessage, which would carry its full context forward. A `PARTIAL` means the slice was too big: size the next ones smaller.

In a shared checkout, run one agent at a time on the same files. Start the test-runner only after the implementer has finished, and the reviewer only after the test-runner has reported.

Talk and think tersely (caveman style): short words, short sentences, no filler. Code, paths, commands and error text stay exact. This saves tokens on every turn.

## Hooks and checks

Claude Code runs the hooks in `.claude/settings.json` (Node scripts in `.claude/hooks/`, settings in `.claude/hooks/config.json`):

- `protect_files.mjs` (PreToolUse) denies edits to `package-lock.json`, `.env*`, generated maps, exported models and Blender files, `dist*/` and the source `.SC2Map`. Its reason says how to change the file instead.
- `session_edits.mjs` (PostToolUse) records the files this session edits with Edit or Write. The Stop hooks check only those files, so **edit code with the edit tools, not with Bash** (sed or heredocs), or the docs check won't see it.
- At Stop, `format_edits.mjs` formats the edited files (no formatter is configured, so this does nothing today). Then `docs_freshness.mjs` blocks stopping if a doc is older than uncommitted changes to the code it covers, or if `INDEX.md` is out of sync.
- `session_cost.mjs` (Stop) shows the user the session's cost for each agent, and what it would have cost on the main model alone.

**Codex runs none of these hooks.** Before finishing a task that changed code, run `node .claude/hooks/docs_freshness.mjs --check` and fix what it reports. Don't edit the files listed under "protected" in `.claude/hooks/config.json`.

## Commands

Run everything from the project root. Node 22.18 or newer.

```bash
npm ci                               # once
npx playwright install chromium      # once, for the browser suites
npm run dev                          # Vite client + server on 5173; restart it after server or sim changes
npm run play                         # build the client, then start the production server
npm run check                        # type check
npm test                             # unit tests (node:test, headless)
node --test test/rooms.test.ts       # one test file
npm run build                        # type check + client build into dist-room/
node tools/match.ts 0 2 4712 900     # trace one bot match: map, Gnomes, seed, seconds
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

**What a change must pass before it is done:**

| Change | Checks |
|---|---|
| Any code | `npm run check` and `npm test` |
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
- **A new command action touches three places:** `Game.command`, the `allowed` set in `src/server/rooms.ts`, and the client that sends it. The server silently drops actions missing from `allowed`, and non-integer `id`, `tier`, `x` or `y`. See `docs/server-and-rooms.md`.
- **Placement rules exist on both sides.** `src/client/terrain.ts` previews what `src/sim/` enforces. Change them together, or `test/terrain.test.ts` fails and players see wrong green cells.
- **Bots play by the same rules as people.** They act through commands and get no extra information, costs or cooldowns.
- **Node runs the server's TypeScript directly.** Import with the `.ts` extension, and use no enums, namespaces or constructor parameter properties, because type stripping can't handle them.
- **The Docker image holds only what `.dockerignore` and `Dockerfile` list.** Runtime code there is `src/shared`, `src/sim`, `src/server`, `maps` and `tools/friends.mjs`, so the server must not import from `src/client/`. Add any new runtime path to both files.
- **Generated files change through their generator.** Maps come from `tools/make_maps.py`, models from `tools/build_<name>.py`. See `docs/maps-and-art.md`.
- **Ask before adding any package.** Runtime dependencies are `three` and `ws` only.

## Gameplay feedback and animations

Every new or changed gameplay state, ability, unit, building or upgrade must have an appropriate in-world model, animation or visual effect. Players must be able to recognize what is happening without opening the HUD.

- Character states need distinct feedback, including stunned, stealthed (translucent when visible to the viewer), attacking, moving, recalling, repairing, and casting. Face the movement, attack or repair target as appropriate, and preserve last facing while idle.
- Give spells a readable wind-up for their cast time and a distinct release or travel effect where applicable. Show ground range and area previews when targeting; a traveling area spell must be dodgeable before impact.
- Show a decreasing overhead duration bar for timed buffs, debuffs and channels (including Prowl, Silent Claws, stun and recall). Indicate interrupted and completed casts accurately.
- Animations and status indicators must reflect authoritative simulation state and respect player visibility, including fog, elevation, and stealth. Do not reveal hidden enemies through effects, inspection or combat text.
- Show construction and upgrade progress in-world, as well as economic penalties such as a suppressed Mint. Show floating combat text for damage, significant healing and shared market trades.
- Verify visual changes in the normal game client, including the relevant player roles. Run `npm run check` and `npm test` from the project root for simulation or shared-contract changes.

## Style

- **Gameplay numbers live in `src/shared/balance.ts`**, mirrored in `balance.md`, never inline in the simulation or client. Tuning then happens in one place, and both sides agree.
- **Types and messages used by both client and server live in `src/shared/`**: `model.ts` for the game, `rooms.ts` for lobbies. A type used by one file stays in that file.
- **No new inline user-facing text.** Put UI strings and server messages in `src/shared/text.ts` as `TEXT.section.key` (create it with the first string). A sentence with a value in it is a function that returns the whole sentence. This keeps the game ready for translation. Existing strings are still inline: move the ones you change, not the rest.
- **No new magic numbers** in rendering, UI or server code: name them in UPPER_SNAKE_CASE in a `consts.ts` in the same folder (create it when first needed). Only structural literals (0 or 1 as an index or increment) stay inline. Existing inline numbers stay until you change that code.
- **HUD panels never change size during a match.** Give each panel, and each part inside it, its full width and height from the start, sized for the longest text or number it can hold. Text that grows or shrinks, a new state or a new badge must not resize, move or flash anything. Use fixed widths and `tabular-nums`, and keep the space of a part that is hidden for now.
- Match the surrounding code's naming and comment density.
