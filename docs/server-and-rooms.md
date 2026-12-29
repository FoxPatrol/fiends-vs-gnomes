---
title: Server and rooms
summary: "How the server hosts games: HTTP, WebSocket, rooms, seats, reconnects, public invites and Docker"
covers:
  - src/server/*
  - src/shared/rooms.ts
  - tools/friends.ts
  - tools/private.ts
  - Dockerfile
  - compose.yaml
  - Makefile
  - .dockerignore
---

# Server and rooms

> How the server hosts games: HTTP, WebSocket, rooms, seats, reconnects, public invites and Docker

## Purpose

One Node process, `src/server/main.ts`, serves the built browser client over HTTP, accepts WebSocket connections and drives every match at 20 ticks per second. A solo socket on `/play` owns one match, which ends when the socket closes. A room socket on `/room` joins a shared lobby and match that outlive disconnects, because each player holds a seat token.

## Invariants and contracts

- **The server decides.** Commands pass `order()` and then `Game.command`. Each client receives only `Game.view` output for its seat ([simulation.md](simulation.md)).
- **Privileges come from the accepting socket.** Headers are never trusted, because the tunnel sets them.
- **A new match waits for its players.** The clock stands still until every seat has sent `loaded`, or for `LOAD_MS` (`src/shared/rooms.ts`) at most. Until then the server sends only the world and the first view, so the client reads the second view as the start.
- **Settings are fixed at launch.** A `settings` message during a match is ignored, and the game keeps the settings it started with.

## Gotchas

- **Risk (not reproduced): no error boundary in the pulse.** `pulse()` has no try/catch and the process has no `uncaughtException` handler. An exception from `game.step()`, `rooms.tick()` or `stepSolo` ends the process and every running match. Docker does not restart it (`restart: "no"`).
- **The roster keeps the name on a timeout takeover.** After 60 s offline a bot plays the seat, but `room.roster` still shows the player, who can reclaim the seat. Only an explicit `leave` renames it to `Bot …`.
- **Loadouts are for Gnomes.** `Rooms.launch` applies `support` and `mobility` to human Gnomes only, because the Fiend has its own abilities. Bot Gnomes always get `Snare` and `Fleet`.
- **Limitation: drops are silent.** Over budget, over the command cap or queue cap, the server sends no error. Snapshots dropped for backpressure are not re-sent. The next snapshot fixes the view.
- **Limitation: `practice` is unchecked.** `practiceTool` accepts any key on solo sockets and can grant resources or change unit state. Solo sockets are not reachable through the tunnel, and rooms ignore `practice`.
- **Limitation: `skip` blocks the event loop.** It runs the whole pre-start simulation in one call, so other sockets wait.
- **Trap: with nobody connected, `Rooms.migrate` picks an offline host.** It falls back to `room.seats[0]`.
- **Trap: Docker health depends on mode.** In `friends` mode the check fails until the tunnel registers. `local` has no tunnel, so its check only shows that the server listens.

## How it works

`main.ts` loads the maps, creates one `Rooms` instance, starts the pulse loop and listens on each address in `HOST` at `PORT`. HTTP requests go to the health routes, then Vite (dev mode) or the static file rules. Only `/room` and `/play` upgrade to WebSocket. A `/room` socket must first `create`, `join` or `resume` a seat before `Rooms.receive` handles its messages.

### HTTP routes

| Path | Behavior |
|---|---|
| `/health` | Always `ok`. Shows only that the process answers. |
| `/ready` | `503 Waiting for public invites` while `rooms.invite` is exactly `''`, which is the state while the friends tunnel is down. Otherwise `ok`. |
| `/`, `/index.html`, `/assets/<name>` | Read from `CLIENT_DIST` (default `dist-room`) on every request. Anything else is `404`. |

- Dev mode (`--dev`) sends every other path to Vite middleware, so `dist-room` is not used. `openGuestPort` throws in dev mode.
- HTML responses get `no-store`, `Referrer-Policy: no-referrer` and `X-Frame-Options: DENY`.
- Content types cover html, css, glb, mp3, wav, png and svg. Any other file under `/assets` is sent as `text/javascript`, so add a new asset type in `src/server/main.ts`. An svg sent with the wrong type does not show, and the dev server hides the mistake because Vite sends its own types.
- On the guest listener only, `<html lang="en">` is replaced with `data-guest`. The client reads that attribute (`guestOnly` in `src/client/rooms.ts`) to hide host controls. The replace depends on that exact string. A changed tag in `index.html` shows host UI to guests with no error.

### Pulse loop

`pulse()` in `main.ts` runs `rooms.tick()` and then every solo `stepSolo`, each time a monotonic deadline passes. The deadline advances one 50 ms frame from its previous value, so jitter does not add up. After a stall, it moves to about one frame behind now, so only a few catch-up ticks follow (traced by hand, not run). Room and seat expiry use `Date.now()`, so a clock change can shift them.

### Socket limits and backpressure

- `maxPayload` is 2048 bytes. A larger frame closes the socket. Each socket has a budget of 60 messages, refilled at 30 per second. A group order (`ids`, for sell, upgrade, mine, waypoint, send and cart, up to `MAX_GROUP` ids) is one message, because the 24-command queue would drop the rest of a big group; it costs extra budget by size (`GROUP_COST` in `consts.ts`). Messages over budget, invalid JSON and messages without a string `action` are dropped without a reply.
- Backpressure: above 100 KB buffered, snapshots (messages with `units`) are skipped unless the game has a winner. Solo sockets do the same. Room chat and room info are kept until 1 MB, where the socket is closed.
- Liveness: the server pings every 10 s and drops a socket that missed a pong (10 to 20 s). Room sockets also answer the app-level `heartbeat`, which the client sends every 5 s.

### Solo sockets (`/play`)

| Action | What the server does |
|---|---|
| `start` | Validates the map index, gnomes (1 to 7), `hunt`, `support`, `mobility` and an optional `difficulty`. Creates a `Game` seeded from `Math.random`, replacing any earlier game on the socket. |
| `practice` | Calls `game.practiceTool(key)`. Not checked by `order()`, and not in `allowed`. |
| `speed` | Accepts 0, 1, 2, 4 or 8. Zero pauses. |
| `loaded` | Ends the wait for the player's assets, so the clock starts. |
| `skip` | Only when the human is the Fiend (`game.me` is 0) and before `start`. Runs the simulation to `start` in one synchronous loop. |
| Any `allowed` action | Passes `order()`, then queues on the socket (at most 24) for the next pulse. Ignored while paused. |

Other actions are ignored. Closing the socket removes the game from `solos`, so a page refresh ends a solo match.

### Room sockets (`/room`)

Before a seat is attached, only `list`, `create`, `join` and `resume` work. `list` answers with `Rooms.list`: the newest open lobbies, at most `MAX_LISTED`, with code, host name, map, seats and role choices. A room is open only if `create` carried `open: true`, and it leaves the list while it plays or while nobody is connected. A private room must never be in it, and guests always get an empty list.

| Phase | Accepted actions |
|---|---|
| Any | `leave`, `chat`, `heartbeat` (answered) |
| Lobby | `profile`, `ready` (non-host), `settings` (host), `launch` (host) |
| Playing | `loaded`, and allowed commands, at most 8 queued per seat per tick. Host `lobby` is refused until there is a winner. |
| Finished | Host `lobby` only. Game commands are ignored. |

Other actions are ignored silently.

### Room life cycle

`Rooms.info` reports `lobby` (no game), `playing`, or `finished` (`game.winner` set).

1. **Create.** The creator gets seat 1 and host status. The code has six characters from a 32-character set with no `I`, `O`, `0` or `1`. At most 128 rooms exist. Guests cannot create rooms.
2. **Join.** Allowed in the lobby while a seat is free. Names are unique without regard to case. After launch, only `resume` works.
3. **Profile and ready.** A profile change clears that seat's ready flag. The host has no ready flag.
4. **Settings (host).** Validated: seats 2 to 8, a real map, a real difficulty. Seats cannot drop below the number already in the room. Any change clears all ready flags.
5. **Launch (host).** Every seat must be connected and every non-host seat ready. The count is the seat total if `fill` is set, else the number of people. Launch needs at least two. It creates the `Game`, sets `hunt` from the Fiend choice, and sends each seat its world and first view. `Rooms.tick` then holds the match until every seat is `loaded`, or until `holdUntil`. A seat that is offline holds it too, up to that limit.
6. **Playing and finished.** `Rooms.tick` applies queued commands, calls `game.step()` and sends each seat its view. After a winner, commands stop and seats get `phase: 'finished'`.
7. **Back to lobby (host, finished only).** Offline seats are dropped. Slots, ready flags, `game`, `roster` and lobby chat are reset.

### Fiend selection

`Rooms.launch` picks the Fiend in this order: a random seat that prefers Fiend, then a random seat that chose Either. If neither exists and bots fill the room, there is no human Fiend. `hunt` is false and the Fiend slot is a bot. If neither exists and no bots fill the room, launch fails.

The Fiend takes slot 0 and gnomes take slots 1 and up. Gnomes get the spells they chose. The Fiend's choices are never applied (see Gotchas).

### Seats, tokens and reconnects

- Each seat gets a 32-byte random token (base64url). The server sends it in a `ticket` event. The browser keeps it in localStorage (`seat-<code>`) and sessionStorage (`src/client/rooms.ts`).
- `resume` takes a room code and a token and searches only that room's seats. `attach()` binds the new socket. An older socket on that seat gets a `left` event and is closed. The seat then receives its history and the current view.
- A bot that holds a seat gives it back on `attach()`. Its bot flag clears and its orders reset.

| Situation | Time | Result |
|---|---|---|
| Lobby seat offline | 60 s (`grace`, `src/shared/rooms.ts`) | Seat removed. |
| Match seat offline | 60 s | `bot()` takes the seat and sets `player.left`, shown in `stats`. The token still works. Resume clears `left`. The Fiend's seat ends the match instead. |
| Lobby room with no connected seat | 60 s | Room deleted. |
| Match room with no connected seat | 15 min (900000 ms) | Room deleted. |
| Explicit `leave` | Immediate | Match: slot becomes a bot with `left` set, so the top bar crosses it out. Seat removed. The Fiend's seat also ends the match. |

- **Host migration.** `Rooms.migrate` makes the first connected seat host. It runs at once when the host leaves, and after the grace time when the host is offline. With nobody connected, the host falls back to the first seat.
- **No bot replaces a human Fiend.** `bot()` calls `defeat` on that player, and the next `game.step()` makes the Gnomes win. A match that already has a winner keeps it.
- `bot()` clears the seat's order and resets its `nextThink`. It exits a cart. If the player owns a Mint, its plot moves to the one nearest that Mint.

### Chat

- Channels are `Lobby`, `Gnomes` and `Hunters` (`Channel` in `src/shared/rooms.ts`). `side()` picks a seat's channel. In a match, a Fiend or Hound unit means `Hunters` and anything else means `Gnomes`. The unit kind comes from `hunter()` in `src/shared/model.ts`.
- A line reaches only seats on the same channel. Lobby lines go to `room.lobby`, match lines to each seat's history, each capped at 50.
- Each seat may send 6 messages per 5 s. Text is cleaned and cut to 240 characters. Names are cut to 20.
- **Hound change.** A Gnome that becomes a Hound moves to `Hunters`. The next `Rooms.tick` clears its old-channel history.

### Command validation

`order(msg)` lets a message through only when `action` is in `allowed`, `key` (if present) is a string of at most 32 characters, and `id`, `tier`, `x` and `y` (if present) are safe integers. It returns the same object, so other fields pass through unchanged. `Game.command` must check range, ownership, cost and cooldown, and must validate any field `order()` does not check. `Command.action` is typed as `Action`, built from the same `actions` list as `allowed`, so the two cannot drift apart.

[AGENTS.md](../AGENTS.md#rules-that-cut-across-domains) lists the three places a new command action touches. Handle any new field in `Game.command`, because `order()` does not check it.

`practice`, `speed` and `skip` are not commands. `main.ts` handles them. `loaded` is not one either: `main.ts` handles it for solo and `Rooms.receive` for rooms.

### Guest listener and public invites

`tools/friends.ts` imports `main.ts`, which starts the host listeners, then calls `openGuestPort()`. That opens a second HTTP and WebSocket server on `127.0.0.1` at a random port, with at most 96 connections. Until the tunnel is up, `setInvite('')` keeps `/ready` at 503.

1. `friends.ts` starts `cloudflared tunnel` over HTTP/2, pointed at the guest port.
2. When stderr shows a `trycloudflare.com` URL and then `Registered tunnel connection`, it calls `setInvite(origin)`, which sends the origin to every room.
3. When the tunnel closes, `setInvite('')` runs and the connector restarts after 10 s.

Privileges come from the accepting socket. `guest(req)` compares `req.socket.localPort` with the guest port. Forwarded headers are never read. Only the guest listener is behind the tunnel, so every tunnel visitor is a guest. A guest socket must send the exact invite origin. Guests can join and resume but cannot create rooms or open `/play`.

The client builds the invite link from the room's `invite` origin (`url` in `src/client/rooms.ts`), or from the page origin when there is none (the plain `npm start` case).

`friends.ts` pins one cloudflared version with a SHA-256 digest for `linux-x64` and `win32-x64`, and caches it in `~/.cache/thornhold` unless `CLOUDFLARED` is set. `tools/private.ts` takes the tailnet IPv4 address from `tailscale ip -4`, sets `HOST`, `PORT` and `INVITE_ORIGIN` to that address, and imports `main.ts`. It starts no guest listener and no tunnel.

## Docker

| Stage | Contents |
|---|---|
| `build` | `npm ci`, `npm run build` (which runs `npm run check` and `vite build --outDir dist-room`), then `npm prune --omit=dev`. |
| `local` | Runtime: `package.json`, `node_modules`, `dist-room`, `maps`, `src/shared`, `src/sim`, `src/server`. `HOST=0.0.0.0`, `PORT=5173`. Runs `src/server/main.ts`. No tunnel. |
| `friends` | `local`, plus the pinned cloudflared binary from the `connector` image and `tools/friends.ts`. Runs `tools/friends.ts --container`. |

- `compose.yaml` builds `${FVG_MODE:-friends}`, publishes `127.0.0.1:${FVG_PORT:-5181}` to 5173, and sets `init: true` and `restart: "no"`, so neither a crash nor opening Docker Desktop starts it again. Its health check fetches `/ready` with a 60 s start period.
- `Makefile`: `make` runs `friends`. `make local` sets `FVG_MODE=local`. Both run `docker compose up --build` in the foreground: logs show in the terminal and Ctrl+C stops the container. `compose.yaml` sets `PLAY_URL` so the server logs the host's link, not its address inside the container (`0.0.0.0:5173`).
- `.dockerignore` keeps only `src`, `maps`, `index.html`, `package*.json`, `tsconfig.json` and `tools/friends.ts`. So `test/` is absent during the build's `npm run check`. I did not run a Docker build to confirm it passes.
- The server never imports `src/client/` (checked by grep), which is why `local` copies only server runtime folders.
- `src/sim/map.ts` reads maps relative to the working directory. Every entry point therefore starts in the app root.
- `node:22-slim` is a floating tag, and `package.json` requires Node `>=22.18`. I did not check which version the image gets.

## Environment variables

| Variable | Read in | Default | Purpose |
|---|---|---|---|
| `PORT` | `main.ts` (`port`), `friends.ts`, `private.ts` | `5173` (`5180` in the tools) | Port for each host listener |
| `HOST` | `main.ts` (listen loop), `friends.ts`, `private.ts` | `127.0.0.1` | Comma-separated bind addresses. `friends.ts` uses `0.0.0.0` with `--container`. |
| `INVITE_ORIGIN` | `main.ts` (`Rooms` constructor), `private.ts` | unset | Origin used for invites and `/ready`. Unset means no invite service. `friends.ts` deletes it, and the tunnel sets the invite at runtime. |
| `PLAY_URL` | `main.ts` (listen loop) | `http://<host>:<port>` | Play link to log. `compose.yaml` sets it to the published port. |
| `CLIENT_DIST` | `main.ts` (`handle`), `friends.ts` | `dist-room` | Folder with the built client |
| `CLOUDFLARED` | `friends.ts` (`connector`) | downloaded binary | Path to a cloudflared executable |

Compose and Make read `FVG_MODE` and `FVG_PORT`, not the server. Flags: `--dev` (`main.ts`) and `--container` (`friends.ts`).

## Decisions

- 2026-12-29: The match ends with a Gnome win when the Fiend's player leaves, or after the usual 60 s offline. The user asked for it. The wait stays, so a reload or a short network drop does not lose the match. Rejected: a bot Fiend that plays on, which was the rule before.
- 2026-12-27: Runtime dependencies stay `three` and `ws`. The agent asks the user before adding any package, because the user chose this rule. Rejected: adding packages on the agent's own judgment.
- 2026-12-27: Work is committed straight to `main` and pushed to a public GitHub repository, both only when the user asks. The reference `.SC2Map` stays local and out of git. Rejected: automatic commits and feature branches.
- Date unknown: Rooms live in memory, with exactly one server instance and no database, because nothing has to outlive a match. A restart drops running matches. Rejected: a database. If ranks come later, start with SQLite.
- Date unknown: A small snapshot protocol over `ws` sends full JSON of what a player may see. Rejected: Colyseus, because fog needs a view per player and rooms are simple. Rejected: WebRTC or a player-hosted game, because the host could see the whole map.

## Related

- [Simulation](simulation.md): `Game.command`, `Game.step`, `Game.view`.
- [Client UI](client-ui.md): the lobby, reconnect and chat screens.
- [Testing](testing.md): the multiplayer and duel checks, which need a running server.
- [README.md](../README.md): the user-facing hosting steps.
