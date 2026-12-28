---
title: Client UI
summary: "How the solo menu, HUD, input and styling work in the browser"
covers:
  - index.html
  - src/client/main.ts
  - src/client/state.ts
  - src/client/dom.ts
  - src/client/format.ts
  - src/client/setup.ts
  - src/client/connection.ts
  - src/client/dialogs.ts
  - src/client/topbar.ts
  - src/client/deck.ts
  - src/client/inspect.ts
  - src/client/shop.ts
  - src/client/actions.ts
  - src/client/input.ts
  - src/client/art.ts
  - src/client/icons.ts
  - src/client/selection.ts
  - src/client/consts.ts
  - src/shared/text.ts
  - src/client/style.css
---

# Client UI

> How the solo menu, HUD, input and styling work in the browser

## Purpose

The client UI is plain HTML and CSS laid over the 3D board. `index.html` holds the static screens: the setup menu, the lobby, the HUD, the chat form and one `<dialog>` that every popup reuses. `src/client/main.ts` handles each snapshot and wires the rest together; every screen region and job has its own file (see [Key files](#key-files)). `src/client/rooms.ts` owns the room connection, the lobby and the chat. The board is drawn by `src/client/board.ts` ([rendering.md](rendering.md)). The UI reads snapshots and sends commands. It never changes game state.

## Invariants and contracts

- The UI never decides results. It reads `Snapshot` (`src/shared/model.ts`) and sends commands. Client-side checks such as range, cost or cooldown only shape the display. The server checks everything again.
- `receiveGame` is the only place that stores a new snapshot in `board.state`. Compare old and new snapshots before that swap, as `listen` and the role-change check do.
- Local UI state (`panel`, `board.build`, `board.skill`, `inspectionOpen`, `inspectedTile`, `shopTier`) is reset in several places: `cancel()` (which keeps the shop open unless called with `true`), the world branch of `receiveGame`, and the panel buttons. Check all of them when you add state, or stale controls survive a role change or a new match.
- The UI draws only what the snapshot contains. Inspection, minimap and sound all read the same snapshot, so hidden enemies stay hidden as long as the server filters the snapshot.

## Gotchas

- **Hard-coded game numbers in the UI.** `AGENTS.md` says gameplay numbers belong in `src/shared/balance.ts`. The UI repeats several: spell ranges and the Scan radius table in `act()`, the tier caps 14, 8 and 11 in `act()` (14 matches the Claw and Armour lines of `gear`, 8 matches `moles` and 11 matches `swords`, but none is derived from the arrays), and the "60 seconds" offline text in `rooms.ts`, which mirrors `grace` in `src/shared/rooms.ts`. None of these copies was checked against every simulation path. Change one and the other can drift.
- **Limitation:** `update()` parses HTML for every HUD region. This is safe only while server messages avoid player text (see [lobby.md](lobby.md#escaping-and-innerhtml)).
- **Limitation:** `w` is both the Wall hotkey and the second spell slot. The build panel is checked first, so `w` means Wall while the panel is open.

## How it works

### From page load to match

1. `index.html` loads `src/client/main.ts` as a module. That module imports `style.css` and the other client modules.
2. At module start, `state.ts` restores the last solo setup from `sessionStorage` key `setup` into `config`. `main.ts` then calls `listenInput()`, creates the `Multiplayer` instance `ui.multi`, and calls `menu()`.
3. The `Multiplayer` constructor reads `?room=` from the URL and the guest flag. It decides whether the setup screen opens in solo or network mode. It also resumes an active room from the `thornhold-active` session entry, or offers a "Reconnect" button from `localStorage`.
4. Solo: "Start match" calls `connect()`, which opens a WebSocket to `/play` and sends `start` with `config`. The first message with `world` makes `receiveGame` hide `#menu`, show `#game` and create the `Board`.
5. Room: "Create room" or "Join room" calls `Multiplayer.start()`, which opens `/room` and sends `create`, `join` or `resume`. The server answers with a `ticket`, then `room` messages that drive the lobby. When the match starts, game messages arrive through `Multiplayer.receive` and go to the same `receiveGame` as solo.
6. When a winner exists, `result()` opens the results dialog. Solo offers Rematch. A room offers Return to lobby to the host, or Leave room.

### Solo and room connections

| Concern | Solo (`/play`) | Room (`/room`) |
|---|---|---|
| Socket owner | `connect()` in `connection.ts`, held in `socket` | `Multiplayer.open()` in `rooms.ts`, held in `Multiplayer.socket` |
| First message | `start` with `config` | `create`, `join` or `resume` with a profile |
| Outgoing commands | `send()` in `connection.ts` writes to `socket` | `send()` in `connection.ts` forwards to `multi.send` when `multi.playing` is true |
| Pause, speed, skip, practice, Restart | Available | `act()` returns early for these, so the room cannot use them |
| Connection loss | A "Disconnected" dialog. No retry | A ticket and automatic reconnect with backoff |
| Snapshot path | `receiveGame` | `Multiplayer.receive`, then `receiveGame` |

### Snapshots become HUD updates

1. `receiveGame(msg)` receives every game message. A message with `world` starts a new board. It resets selection to `msg.seat`, or to seat 0 for a Fiend and seat 1 for a Gnome in solo. Seat 0 is always the Fiend, in rooms too. It also clears the open panel.
2. For a snapshot, the handler keeps the previous one as `board.state`. It calls `listen` first, which plays sounds from the difference between the two snapshots.
3. If the role, riding state, respawn or own death changed, the handler calls `cancel()` and refocuses the hero. A newly spawned cart is selected and opened in the inspection panel.
4. `board.impacts(s)` runs, then `board.state = s`. Unless `holding` is set, `hud()` runs.
5. `hud()` builds the HTML for each region: `top` (from `topBar()`, see [Top bar](#top-bar)), `objective`, `notice`, `deck`, `inspect` and `popup`. Each region goes through `update(id, html)`. That function skips the region when its HTML is unchanged since the last render. Otherwise `patch()` diffs the old DOM against the new one, so buttons, tooltips and focus survive each tick.
6. The HTML comes from the snapshot plus local UI state (`panel`, `shopTier`, `inspectionOpen`, `inspectedTile`, `board.build`, `board.skill`, `board.selected`). The server validates every command, so local state only shapes what the player sees.

`holding` is set while a pointer is down on a button, and it stops step 4 from rebuilding the HUD under the cursor. `act()` calls `hud()` at its end.

### Clicks, hotkeys and commands

- One document-level click listener finds the nearest `button` and reads its `data-act`. The value has the form `action` or `action:key`. It goes to `act()`, which splits it with `split(':')`.
- `act()` is the only dispatcher for buttons. It handles the room-only and solo-only early returns, then runs one branch per action, then calls `hud()`. Buttons built with `onclick` instead (for example `#play`, `#create`, `#join`) bypass it.
- `btn(id, label, hint, key, cls)` builds the markup. Its fourth argument is shown as a `<kbd>` hint.
- Keys are handled in `window.onkeydown`. The keys are listed under [Controls](../README.md#controls). It ignores all keys before the first snapshot, while the menu or a dialog is open, and with Alt, Ctrl or Meta. Held arrow keys live in `board.keys`. In the build panel, the `hotkeys` string picks a building, before any other key is checked. Right-clicks are blocked globally.

Commands sent by the UI, grouped by purpose. The server accepts game actions only from the `actions` list in `src/shared/model.ts`. Session actions such as `start`, `speed`, `skip` and `practice` are handled in `src/server/main.ts`.

| Group | Actions |
|---|---|
| Orders | `move`, `stop`, `target` (attack or repair), `mine`, `send` (Sellsword) |
| Building | `build`, `upgrade`, `sell` |
| Economy | `train`, `trade`, `buy`, `sellItem`, `crystal`, `give` |
| Spells and carts | `spell`, `revive`, `cart` (keys for board, exit, load, unload, drive, jump, stop) |
| Session | `start`, `speed`, `skip`, `practice` (solo only) |
| Room | `settings`, `profile`, `ready`, `launch`, `chat`, `leave`, `heartbeat`, `lobby` |

### Follow button and shop panel

- The avatar button shows through `aria-pressed` whether `board.follow` is your own seat. `board.follow` is the id of the player the camera follows, or `undefined`. Panning, dragging or a minimap click turns follow off, and the next snapshot redraws the button. Pressing it while following your own hero only turns follow off. Pressing it otherwise reselects the hero and follows.
- `cancel()` keeps the shop open, so moving, selecting and casting do not close it. Escape, the × button, B and a role change close it, through `cancel(true)` or the panel toggle.
- The Fiend and the Hounds see the same item names, taken from `gear` in `balance.ts`. The inspection panel lists the Fiend's and a Hound's equipment for every viewer who can see him.
- The shop keeps one size on every tier and with any inventory. A gear line with no item at a tier leaves an empty cell, the inventory always shows `itemSlots` cells, and `.shop-grid` has fixed column widths and cell heights (`.owned` is the shorter inventory grid). The equipment list in the inspection panel is padded the same way.
- `icons.ts` holds the pictures: `goldIcon` and `crystalIcon` stand in for the currency in the top bar and in every `price()`, and `itemIcon(item)` picks the picture of the item's form. `moleIcon` marks the Moles, and `logo(role, seat, look)` picks a player's logo. `logoImages` preloads every logo, so a new role never flashes blank. How they are drawn is in [art.md](art.md).
- `GNOME_COLORS` in `consts.ts` gives each Gnome seat its own color. `tools/player-logos.ts` draws the player logos with it: `icons/logo-gnome-<seat>.png`, `logo-spirit-<seat>.png` and one `logo-<hound>.png` for each entry of `HOUND_MODELS`. Run it again after changing a color or one of those models. The Gnome logo comes from `art/gnome/model.glb`, not from the client's copy.
- Gnomes and hunters share one second currency, crystal (`Snapshot.crystal`). Gnomes mine and trade it, hunters buy it at the Pit.
- There is no "Go to plot" button. The minimap marks your suggested plot in white, and a right-click there walks to it.

### Selection, targeting and placement

The `#overlay` canvas receives the pointer events. `overlay.onpointerdown` checks these cases in order:

1. A middle-button press is ignored. Middle-drag pans, in `overlay.onpointermove`.
2. A right-click cancels any active build, skill or panel first, except the shop, which stays open. Without one, it becomes a command for the selected unit. The order is cart drive, Mole mine, Sellsword send, attack or repair on an enemy or own building, then move.
3. With `board.build` set, a left-click sends `build` at the ghost position from `board.ghost()`. Shift keeps the mode open, and otherwise the mode is cancelled.
4. With `board.skill` set, a left-click sends `spell` (or `cart` jump). `selection.ts::spellTarget` picks the first thing under the cursor that the spell can target, so a building in front never covers a Gnome. With nothing right under it, `Board.aimed` also looks `AIM_SLACK` pixels around, because units are tiny when zoomed out. A click with no valid target sends nothing and keeps the spell aimed. Barrier uses the ghost position.
5. Otherwise the left press sets `board.drag`, and `overlay.onpointerup` selects on release. A press that moved more than `DRAG_PIXELS` is a box, which selects your own units and buildings in it, and keeps the old selection when it holds none. Anything shorter is a click. It selects a unit or building under the cursor, or the crystal seam on the tile, and opens the inspection panel. When several overlap, `selection.ts::nextSelection` takes Gnomes, the Fiend and Hounds first, then other units such as Spirits, then buildings, and the nearest to the camera within each group. If the inspected one is under the cursor, the click takes the next one and wraps around. Right-clicks ignore this order and use the nearest to the camera, except that a hunter's right-click takes a Gnome first, so he can always attack one he sees behind a building.

- `board.group` holds the ids of everything selected, the lead first. `board.selected` reads the lead, and setting it disbands the group. `receiveGame` drops ids that leave the snapshot.
- A second click within `DOUBLE_CLICK_MS` in the same spot selects all your things of that kind on the whole map (`selection.ts::sameType`), Moles only of the same level. Because the first click may already have cycled past the thing the player means, `lastClick` remembers the one that was selected before it.
- With more than one thing selected, `groupPanel` replaces the inspection: a logo for each (`icons.ts::unitIcon`), left-click selects only that one (`pick:id`), right-click removes it (`drop:id`). Its size is fixed and its list scrolls.
- Orders go to the whole group in one message with `ids`: a right-click drives Carts, sends Moles to mine and sends Sellswords; `upgrade` and `sell` (also U and X) reach every own building in it. The hero moves too only when selected in the group.

Spell buttons in `act()` decide whether the spell needs a preview. One with a `target` in `spells` (`src/shared/balance.ts`) goes to `board.skill` and sets `board.preview` from the same entry; Scan takes its radius from `scans`. Long Blink and Scan are also sent from the minimap. Blink is not, because it needs ground in vision; the server refuses fogged ground with `TEXT.game.blinkFog`. Other spells are sent at once.

### Art (`art.ts`)

- `landscape(canvas)` paints the menu backdrop with Canvas 2D, from a fixed seed. It downloads nothing. `window.onresize` calls it only while the menu is visible. In game it calls `board.resize()` instead.
- `portrait()` returns the Fiend's inline SVG string, for his role button, his medal and the hunters' center button in `deck()`. Gnomes and Spirits use `logo()` from `icons.ts` instead: the Gnome role button shows seat 1's logo, and the center button shows the same seat-colored logo as the top bar.

### Minimap

The minimap canvas `#mini` sits in `#mapbox`, bottom-left. `drawMinimap` in `minimap.ts` redraws it every frame. It shows plots, units as coloured squares, and the camera rectangle. Ghosts are grey. Own units are green, allies blue and enemies red. A unit that was just hit flashes white. The minimap draws only what the snapshot contains. Clicking it is handled by `mapClick` in `input.ts`. A left-click or drag focuses the camera, a right-click moves the hero or drives a cart, and Long Blink or Scan cast at the clicked point when selected.

### Top bar

`topBar()` in `topbar.ts` builds `#top` as three boards, all `.board` in `style.css`:

| Board | Place | Shows |
|---|---|---|
| `.resources` | left | Gold and crystal, each with its per-second rate. A Gnome also sees its Moles and their cap. A Spirit sees only its role tag. |
| `.players` | middle | The Fiend's medal, then the Gnome faces on each side of the clock, then the clock. |
| `.options` | right | Team chat (rooms only), How to play and the menu. |

- **Gnome faces.** Each seat has its own color from `GNOME_COLORS`, and its logo is drawn in that color. A living Gnome shows its logo. A Gnome waiting to choose (`stat.waiting`) goes grey. Only a Gnome that left the game gets the red cross, because death does not cross it out. A Spirit or a Hound gets its own logo, and a Hound's logo is its model from `HOUND_MODELS`.
- **Click to follow.** The medal and faces are buttons (`follow:<seat>`). A click makes the camera follow that player, and keeps your selection. It does nothing when the snapshot does not hold that player's unit: out of sight, dead, or riding a cart. `Board.draw` drops a followed player who leaves the snapshot, and the camera stays where it is. Your own logo also works while you ride.
- **Seat order.** The Fiend's medal is always at the far left of the board. Odd seats sit right of the clock and even seats left, so each side grows outward from the clock. An odd number of Gnomes leaves one more seat on the right.
- **Fixed sizes.** Boards, cells, faces and the clock have set widths and heights, so a change of text or state never resizes the bar. Numbers from `SHORT_FROM` up are compact (`12.3K`), and the tooltip has the full number. Rates keep `SHORT_DIGITS` digits and are compact from `SHORT_RATE_FROM`.
- **Clock.** Before the Fiend wakes, the clock shows the head start countdown and a bar that drains under it, which turns orange in the last `URGENT_SECONDS`. After that it shows the match time. Only in solo do the pause and speed buttons sit inside the clock.
- **Narrow screens.** `#top .board` shrinks with `zoom` at three widths, and at 1140px the per-second rates hide. The browser suite checks that the boxes stay still across the states it covers.

### Styling

- `style.css` is imported by `main.ts`. It covers the menu, HUD, dialogs, chat and shared components. `rooms.css` is imported by `rooms.ts`. It covers the network form and the lobby. Both are global, because Vite bundles them into one page.
- Colours and sizes are CSS custom properties on `:root` in `style.css`. Some colours are literal values, including the inline `style` attribute in the objective text.
- `#hud` covers the screen with `pointer-events: none`. Each HUD region opts back in with `pointer-events: auto`, so clicks reach the canvas through the empty space.
- The `hidden` attribute is the way screens and panels show or hide. A global `[hidden] { display: none !important }` rule makes that work. Do not set `style.display` on these elements.
- Layout: the top bar is three boards at the top (see [Top bar](#top-bar)), the minimap sits bottom-left and the command deck fills the bottom row to its right. Breakpoints are in the `@media` rules of both files.
- `style.css` has no comments and no `@keyframes`. Animation for gameplay is in the 3D board, not in the CSS.

### Where to touch things

| To add | Touch |
|---|---|
| Command button | `deck()` (`deck.ts`) or `popup()` (`shop.ts`) to render it, a branch in `act()`, and a `send` if it is a command. For a command, also add the action to the `actions` list and its data to `Fields` in `src/shared/model.ts` (`send` checks its data against `Fields`), and handle it in `Game.command` (see [simulation.md](simulation.md)). |
| Hotkey | A key check in `window.onkeydown`, and the key hint as the fourth argument of `btn()`. Check the `hotkeys` string and the `qwer` spell slots for clashes. |
| Solo menu setting | A field in `config` and a control in `menu()` plus `index.html` `#setup`. `refresh()` saves it to `sessionStorage` `setup`. Read it on the server in the `start` handler (`src/server/main.ts`). |
| HUD region | An element in `index.html`, a call to `update(id, html)` in `hud()`, and a builder function for its HTML. |

## Key files

| Path / symbol | Role |
|---|---|
| `index.html` | Every static screen, the `#dialog` element and the chat form |
| `src/client/main.ts::receiveGame` | Single entry for game messages: world setup, listen, HUD refresh |
| `src/client/state.ts::ui` | The one shared screen state. Read it as `ui.x`, or destructure it inside a function, never at module level, because `main.ts` replaces `board` and `s` |
| `src/client/connection.ts::send`, `connect` | The solo socket and every outgoing command |
| `src/client/setup.ts::menu` | The solo setup screen |
| `src/client/topbar.ts`, `deck.ts`, `inspect.ts`, `shop.ts` | The HTML of each HUD region. `shop.ts::popup` also holds the build, manage and training panels |
| `src/client/dialogs.ts` | Help, results, solo menu and room menu |
| `src/client/actions.ts::act` | The one dispatcher for `data-act` buttons |
| `src/client/actions.ts::hud`, `src/client/dom.ts::update`, `patch` | Region rendering and DOM diffing |
| `src/client/input.ts::listenInput`, `overlay.onpointerdown` | Selection, targeting and placement input |
| `src/client/selection.ts::nextSelection` | Which of several overlapping units and buildings a click selects |
| `src/client/selection.ts::spellTarget` | Which thing under the cursor an aimed spell takes |
| `src/client/input.ts::listenInput`, `window.onkeydown` | Hotkeys |
| `src/client/art.ts::landscape`, `portrait` | Menu painting and the Fiend's portrait |
| `src/client/icons.ts` | Currency and item icons as `<img>` strings |
| `src/client/minimap.ts::drawMinimap` | Draws the minimap every frame (rendering details in [rendering.md](rendering.md)) |

## Decisions

- 2026-12-27: New user-facing text goes in `src/shared/text.ts` as `TEXT.section.key`, not inline, to keep the game ready for translation. Existing inline strings move only when their text changes. The file is created with its first string. Chosen by the user. Rejected: inline strings everywhere, which is the current state.
- 2026-12-27: New non-gameplay constants go in `src/client/consts.ts`, created when the first one is needed. Chosen by the user. Rejected: inline numbers in client files. `consts.ts` exists since the sound pack.
- Date unknown: HUD and menus are HTML and CSS over the canvas, so buttons, the shop, chat and browser accessibility come for free.

## Related

- [Lobby](lobby.md): the room connection, lobby, chat and name escaping
- [Sound](sound.md): cues, music and volume
- [Rendering](rendering.md): how the board, models, fog and effects are drawn
- [Server and rooms](server-and-rooms.md): the `/play` and `/room` sockets, seats, tickets and the guest port
- [Simulation](simulation.md): the `Game.command` actions and the snapshot the UI reads
- [Testing](testing.md): how the UI and the room flows are tested
