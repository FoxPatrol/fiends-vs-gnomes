---
title: Lobby
summary: "How the browser joins a room: lobby, chat, tickets, reconnect, guest page and name escaping"
covers:
  - src/client/rooms.ts
  - src/client/rooms.css
---

# Lobby

> How the browser joins a room: lobby, chat, tickets, reconnect, guest page and name escaping

## Purpose

`Multiplayer` in `src/client/rooms.ts` owns the room socket, the lobby screen, the chat and the seat ticket. It hands every game message to `receiveGame`, so a room match and a solo match share one HUD. The server side is in [server-and-rooms.md](server-and-rooms.md).

## Invariants and contracts

- These storage keys are a contract. Renaming one silently drops saved state: `thornhold-name`, `thornhold-active`, `thornhold-last`, `seat-<code>` and the session key `room-message`.
- Names and chat are text, never HTML. See [Escaping](#escaping-and-innerhtml).

## Gotchas

- **By design:** an `error` during a reconnect forgets the seat (`Multiplayer.receive`). The server answers a failed `resume` only when the room or seat no longer exists. A dropped socket sends no `error`, so it keeps retrying.
- **Trap:** the reconnect delay resets only on a `ticket` message, not on any successful message.
- **Trap:** `localStorage` tokens are shared by all tabs in one browser. When a second tab resumes the same seat, the server sends `left` to the first tab (`src/server/rooms.ts`, the `left` sends), and that tab goes back to `/`. The message text suggests this is intended, so two tabs cannot hold one seat.

## How it works

### Lobby, tickets and reconnect

- `Multiplayer.info` holds the last `RoomInfo`. `lobby(room)` renders it with `textContent` only. It seats everyone around the table (`Multiplayer.seat`) and marks the host settings and your own choices. It also decides the launch button text and the reason it is disabled.
- Only the host can change `#battlefield`, `#capacity` and `#skill`, where Off means no bots. `Multiplayer.set` sends all `settings` with one changed. `#choices`, `#assist` and `#dash` send `profile` the same way through `Multiplayer.choose`. Before a room exists, the profile comes from the solo menu's `config`, so you choose your role in the lobby.
- All these controls are made with `pick` ([client-ui.md](client-ui.md#menu-controls)). A click changes `Multiplayer.info` at once, so a second click before the server answers doesn't undo the first. The next `room` message then replaces it.
- Hat colours follow the order in which the server gives out Gnome seats, so they match the game unless an Either player is drawn as the Fiend.
- The table and its seats are sized in `vh`, so eight seats never reach the map at any window size. Seat counts run from 2 to `MAX_SEATS`.
- On a `ticket` message, the client stores `{code, token}` in `sessionStorage` key `thornhold-active` (per tab). It also stores `seat-<code>` = token in `localStorage` (shared by all tabs in the browser), and `thornhold-last` = the code. The URL is rewritten to `/?room=CODE`.
- If the socket closes while holding a ticket, `disconnected()` schedules `resume()`. The delay starts at 500 ms and doubles to a 5 s cap. A `ticket` message resets it. The `online` event resumes at once.
- Heartbeats go out every 5 s. If nothing arrives from the server for 15 s, the client closes the socket to start a reconnect.
- An `error` received during a reconnect calls `exit(true, message)`. That forgets the seat and returns to `/`. A `left` message means another tab took the seat, and it does the same without a message to the server.
- Leaving calls `leave()`, which sends `leave` and then `exit(true)`. That removes the stored token and reloads the page at `/`.
- Chat has one form, `#chat`. In the lobby it sits in `#lobby-chat`. During a match it moves to `#team-chat`. `line()` appends rows with `textContent` and keeps 50 lines.

### Guest page mode

The guest port serves the same `index.html` with `data-guest` added to `<html>` (`src/server/main.ts::guest`). `guestOnly` in `rooms.ts` reads that attribute. In guest mode the mode tabs are hidden, `#invited` is shown, and Create is hidden. Enter in the name field joins instead of creating. `rooms.css` has `[data-guest]` rules for the join button and the invite note. The server also refuses `create` from guest peers (`src/server/rooms.ts`, the `peer.guest` check), and it closes solo `/play` connections on the guest port. The CSS and the client check are presentation only. The server check is the real guard.

### Escaping and innerHTML

Names and chat are untrusted. The rules below keep them safe.

- Use `textContent` for names and chat. `line()`, `lobby()` and the `title` of a player row all do this.
- `escapeName(name)` in `rooms.ts` returns the HTML-escaped text of a string. Use it only in element text positions. It does not escape quotes, so it is wrong inside an attribute. The dialogs and the inspection panel use it in the results table, the room roster and the owner label of a unit.
- `innerHTML` is also used for static strings: the option lists, `help()`, the dialog bodies and the portraits. Names in the `btn()` labels and hints must stay static, because `btn()` does not escape them.
- The HUD regions go through `update()`, which parses HTML. `notice` shows `s.message`, which is a server string. The messages sent by `tell()` in the simulation contain only fixed text and numbers, and no player names, so this is safe now. If a player name is ever added to a message, escape it first.

### Where to touch things

| To add | Touch |
|---|---|
| Room setting | The `settings` object in the `Multiplayer` constructor, the element in `index.html` `#host-options`, its `pick` in the same constructor, a branch in `lobby()`, and the server `settings` parser in `src/server/rooms.ts`. |

## Key files

| Path / symbol | Role |
|---|---|
| `src/client/rooms.ts::Multiplayer` | Room socket, tickets, reconnect, lobby and chat |
| `src/client/rooms.ts::escapeName` | Text escaping for `innerHTML` text positions |

## Decisions

- Date unknown: a random token in `localStorage` keeps the seat, so there are no accounts and no database.

## Related

- [Server and rooms](server-and-rooms.md): seats, grace periods and the guest port
- [Client UI](client-ui.md): the HUD both kinds of match share
- [Testing](testing.md): the multiplayer and duel suites
