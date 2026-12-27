# Thornhold: Technical Plan

Implements [game-design.md](game-design.md) with numbers from [balance.md](balance.md).

## 1. Stack

| Layer | Choice | Why |
|---|---|---|
| Language | **TypeScript** on both sides | Client and server share the rules, message types and map code. |
| Server | **Node 22.18+** (22.24 is installed) | Runs `.ts` directly, so no server build step. One process can hold many rooms at this scale. |
| Transport | **WebSocket** via `ws` | Built into browsers, reliable and ordered, which suits an RTS-style game. |
| Rendering | **Three.js** (WebGL) | 3D models seen from above, with model loading, animation and instancing. TypeScript like the rest, so no second codebase. |
| Models | **glTF** (`.glb`) | The standard format for the web. Plain boxes and capsules until the game is fun, then free CC0 packs (such as Kenney or Quaternius) or our own. |
| HUD and menus | **HTML and CSS** | Buttons, shop, chat and accessibility come free from the browser. |
| Client build | **Vite** | Dev server with reload, TypeScript out of the box. |
| Tests | **`node:test`** and `tsc --noEmit` | Built in. |
| Storage | **None** | No accounts or rankings in version 1. Rooms live in memory. |

Runtime dependencies: `ws`, `three`. Development: `vite`, `typescript`, type packages.

### Considered and not chosen

- **Babylon.js**: as capable as Three.js, but a larger library with more than we need.
- **Colyseus**: gives rooms and state sync, but we need per-player fog filtering and only simple rooms. A small snapshot protocol is easier to control.
- **Godot or Unity web export**: their editors help with 3D scenes, but the download is larger and we would give up one TypeScript codebase that runs headless in tests.
- **WebRTC or peer-to-peer**: a player-hosted game could see the whole map, and NAT setup adds work.

## 2. Architecture

```
Browser                              Node server
  input  ── command ───────────────▶  validate ─▶ queue
  render ◀── snapshot (fog-filtered)  tick 20/s: simulate ─▶ build each player's view
```

- **The server is authoritative.** Clients send intentions ("move here", "build wall at 10,12"), never results. Every command is checked for type, range, ownership, cost and cooldown.
- **The simulation is pure**: `step(state, commands)` with no sockets, DOM or clocks, and a seeded random generator. It can be tested headless and fast-forwarded with bots.
- **Fog is applied on the server.** A player never receives what they cannot see.
- **The client only draws.** It interpolates between snapshots (about 100 ms behind). No client-side prediction in version 1; add it if movement feels sluggish at real-world latency.
- Snapshots start as full JSON of what is visible. Measure size; move to changes-only if a player needs more than about 50 KB/s.

### Layout

```
src/
  shared/   types, messages, balance.ts, map
  sim/      step, movement, pathfinding, build, combat, economy, spells, vision, win, bots
  server/   http + websocket, rooms, lobby, snapshots
  client/   connection, render, input, hud
test/
```

One `package.json`. In production the Node server also serves the built client.

## 3. Key implementation notes

| Feature | Approach |
|---|---|
| 3D view | Tilted perspective camera that pans and zooms over a flat grid. The simulation stays 2D. Instancing for walls, towers, crystals and Motes. Clicks are raycast to the ground and models. Fog is a darkness texture over the ground. Health bars and floating damage and income numbers are drawn above units. |
| Screen | HTML over the canvas: minimap bottom-left, selection bottom-centre, command buttons bottom-right, resources and clock top-right, market prices top-left. |
| Tier looks | A few models per building, varied by colour and size between tiers. |
| Grid and map | Rectangular, up to 176x128 tiles. `tools/make_maps.py` writes each map as text rows (`.` ground, `#` rock, `~` water, `*` blue crystal, `$` gold crystal, `D` Den, `S` Warden start) plus a JSON list of base sites, and checks them. See [maps.md](maps.md). |
| Movement | A* on the grid with **clearance**: each tile knows if a 2-wide unit fits, so the 1-tile gap rule falls out of pathfinding. Repath only when buildings change on the route. |
| Path blocked | If there is no route, the Ravager walks to the nearest reachable tile and attacks what blocks it on right-click. |
| Building | Footprint check against terrain, buildings, units, units in the way, per-player limits. |
| Combat | Each unit has an order and an attack cooldown. Towers pick the focus target, else the nearest visible enemy. Gold is credited from damage actually dealt. |
| Vision | Per side, a grid recomputed a few times per second from vision circles. No line-of-sight blocking at first. Remember last-seen buildings for the Ravager. |
| Balance | All numbers in `shared/balance.ts`: tiers, units and items are data rows with stat bonuses, so adding one needs code only for a new special effect. Numbers reach millions, which plain JavaScript numbers hold exactly. `tools/balance_sim.py` models the previous design and needs rewriting or removing. |
| Bots | Simple state machines that emit the same commands as humans, so they cannot cheat: Warden (pick site, build order, upgrade, repair), Ravager (scout sites, attack weakest, retreat below 35% health, buy from a list). |
| Reconnect | A random token in `localStorage` maps a browser to its seat. |
| Room safety | Random room codes, message size and rate limits, names escaped, chat rendered as text only. |

## 4. Build order

Each milestone ends with something playable or checkable. Networking comes first, because adding it to a single-player game later means rewriting it.

| # | Milestone | Contents | Done when |
|---|---|---|---|
| 0 | Skeleton | Project, server, client, one shared message type, tick loop, `Dockerfile` and `compose.yaml` | Two browser tabs see the same ticking state, also when run with Compose |
| 1 | Walk | Load the three maps in 3D with placeholder shapes, camera, right-click movement, pathfinding, both unit sizes | A Warden passes a 1-tile gap, the Ravager cannot (tested) |
| 2 | Core loop | Hearth, wall and tower placement, attacking, damage, death, gold for damage | One player walls in, the other breaks through or dies to the tower |
| 3 | Economy | All tiers, markets, Library, Depot, Motes, Deep Shafts, crystal, repair, sell and gold cache, item shop, marrow | Both sides can progress from start to the top tiers |
| 4 | A real match | Lobby and room codes, head start, win conditions, end screen, **basic bots** | A full match against bots ends correctly |
| 5 | Fog | Server-filtered vision, last-seen buildings, invisibility and Lantern, minimap, pings | A hidden base never appears in the Ravager's messages (tested) |
| 6 | Spells and builds | Warden abilities, Ravager abilities, Sellswords, carts, crowding, Shades and Thralls | Each ability and Sellsword has a test showing its effect |
| 7 | Ship | Reconnect, sounds, warnings, hints, team chat, balance passes, deploy | Friends play a match over the internet |

Milestones 2 and 4 are the points to playtest and change the design if it is not fun.

## 5. Testing

- **Unit tests** on the simulation: gap rule, placement rules, damage and gold, repair cap, refunds and gold cache, spell immunity, crowding, win conditions including the same-tick case.
- **Headless bot matches**: run many at full speed to catch crashes and stalls and to get first win-rate and match-length numbers. Bot results do not replace human playtests.
- **Fog test**: inspect the messages sent to each side.
- **Browser check** per milestone: two tabs, play it.

## 6. Deployment

First home: **self-hosted in WSL2 on a Windows home lab machine**. One Node process serves the built client and the WebSocket.

| Need | Choice |
|---|---|
| Running it | **Docker**: a multi-stage `Dockerfile` (build the client, then run the server) and a `compose.yaml` with `restart: unless-stopped`. |
| Deploying | Copy the project folder to the home lab and run `docker compose up -d --build`. Nothing but Docker is needed there. |
| Keeping WSL up | WSL stops when idle, even with containers running. A Windows Task Scheduler task at startup runs `wsl.exe --exec sleep infinity`. Turn off Windows sleep. |
| Friends over the internet | **Cloudflare Tunnel**, as an optional second Compose service with its token in an uncommitted `.env`: gives HTTPS and `wss://` with no open router ports and no exposed home IP. A lasting address needs a domain on Cloudflare; a temporary "quick tunnel" works for testing without one. |
| Play on the home network | Optional: WSL mirrored networking, so other devices can reach the server. |
| Updating | Copy the new files and run the same command. |
| Instances | Exactly one: rooms live in memory. |
| Seeing problems | `docker compose logs` and a health check URL. |

A restart drops running matches, which is acceptable for version 1. The same files work on a rented VPS later. Daily development runs on Node directly, without Docker.

**No database in version 1**: nothing has to outlive a match, and reconnecting uses a token in the browser. If ranks or stats are added later, start with SQLite.

## 7. Risks

| Risk | Mitigation |
|---|---|
| Balance is wrong at first | Numbers in one file; playtest at milestones 2 and 4; log match results |
| One side's role is boring (early Warden waiting, Ravager searching) | Upgrades, markets and Motes give constant decisions; adjust after playtests |
| Need several humans to test | Bots from milestone 4 |
| Pathfinding cost with many units | Few units by design; cache paths |
| Too many 3D models to make | Placeholders first, asset packs, a few looks per building |
| Slow on weak laptops | Instancing, simple models, measure frame rate at milestone 2 with a full base |
| Latency feels bad | Regional host first, prediction only if needed |

## 8. Decisions for you

These are defaults chosen in the design. Changing them now is cheap.

1. **Art**: low-poly 3D, placeholders until the game is fun.
2. **Players**: 2 to 8 with one Ravager.
3. **Match length**: no time limit, as in the source.
4. **Name**: "Thornhold" and its character names are placeholders.
