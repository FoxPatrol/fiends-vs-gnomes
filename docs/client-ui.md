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
  - src/client/pick.ts
  - src/client/idle.ts
  - src/client/finale.ts
  - src/client/connection.ts
  - src/client/dialogs.ts
  - src/client/topbar.ts
  - src/client/deck.ts
  - src/client/views.ts
  - src/client/glyphs.ts
  - src/client/figures.ts
  - src/client/tray.ts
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
- `play` in `main.ts` is the only place that stores a new snapshot in `board.state`. Compare old and new snapshots before that swap, as `listen` and the role-change check do.
- Local UI state (`panel`, `selling`, `confirmSell`, `levels`, `board.build`, `board.skill`, `inspectionOpen`, `inspectedTile`) is reset in several places: `cancel()` (which keeps the shop open unless called with `true`), the world branch of `play`, and the panel buttons. Check all of them when you add state, or stale controls survive a role change or a new match.
- The UI draws only what the snapshot contains. Inspection, minimap and sound all read the same snapshot, so hidden enemies stay hidden as long as the server filters the snapshot.

## Gotchas

- **Hard-coded game numbers in the UI.** `AGENTS.md` says gameplay numbers belong in `src/shared/balance.ts`. The "60 seconds" offline text in `text.ts` still mirrors `grace` in `src/shared/rooms.ts`, and some texts in `text.ts` repeat ranges and times. Change one and the other can drift.
- **Limitation:** `update()` parses HTML for every HUD region. This is safe only while server messages avoid player text (see [lobby.md](lobby.md#escaping-and-innerhtml)).
- **`views.ts` must load in node.** Its tests run without a browser, so it must not import `format.ts` or `icons.ts`, which need Vite. That is why the number texts live in `src/client/figures.ts`.
- **A pending sell swallows the next act.** While `confirmSell` is set, `act()` runs nothing but a second `sell`. Any other button or key only takes the question back.

## How it works

### From page load to match

1. `index.html` loads `src/client/main.ts` as a module. That module imports `style.css` and the other client modules.
2. At module start, `state.ts` restores the last solo setup from `sessionStorage` key `setup` into `config`. `main.ts` then calls `listenInput()`, creates the `Multiplayer` instance `ui.multi`, and calls `menu()`.
3. The `Multiplayer` constructor reads `?room=` from the URL and the guest flag. It opens the home page, or Friends for a guest or a link with a code, or the open rooms for `?multiplayer`. It also resumes an active room from the `thornhold-active` session entry, or offers a "Back to CODE" button from `localStorage`.
4. Solo: "Play" calls `connect()`, which opens a WebSocket to `/play` and sends `start` with `config`. The first message with `world` closes the curtain (see step 6). Behind it, `play` hides `#menu`, shows `#game` and creates the `Board`.
5. Room: Host, "New room", a full code or "Join" calls `Multiplayer.enter()`, which opens `/room` and sends `create` or `join`. `resume()` sends `resume`. The server answers with a `ticket`, then `room` messages that drive the lobby. When the match starts, game messages arrive through `Multiplayer.receive` and go to the same `receiveGame` as solo.
6. The curtain (`#curtain`) hides the loading. When a `world` message comes while the menu shows, `receiveGame` keeps messages back for `CURTAIN_MS` while it closes. After the first snapshot, `load` waits for `board.pending`, the HUD's pictures and the ground's light, at most `LOAD_MS`, and sends `loaded`. The curtain opens on the next snapshot, which the server sends once every player is ready. A reconnect during a match and a solo rematch don't close it, because the board is already on screen.
6. After the last fall, `result()` fades in the results dialog. Room updates wait for that first reveal. Solo offers Again. A room offers Lobby to the host, or Leave.

### Menu controls

The menu has four screens, and `setup.ts::show` switches them: home, Friends, Solo and the open rooms.

- **Home** (`#home`) holds the title, the picture and three buttons. **Friends** (`#friends`) replaces only the buttons, so nothing else moves. Its sizes follow `--u`, one hundredth of a 16:9 page that fits the window.
- **Solo** (`#solo`) has a card per role with its spells, and the map, the number of Gnomes, the bot difficulty and Play between them. `setup.ts::menu` fills it and writes every choice to `config`.
- **Open rooms** (`#rooms`) and what Friends does with a code are in [lobby.md](lobby.md#ways-into-a-room).
- There is one name field, `#name-row`. `show` moves it to the screen that needs it.

- `pick.ts::pick` makes every "one of these" control in the menu and the lobby: a row of `data-value` buttons and a marker that slides to the pressed one. A click only calls back. The caller marks the choice with the function `pick` returned.
- **Trap:** a hidden group measures 0, so the marker is placed by a `ResizeObserver` when its screen appears, without the slide.
- `pick.ts::spellOption` holds a spell's tip. It is placed over the whole row, not over its button, so it never leaves the card. **Trap:** a `filter` or `position` on such a button makes it the tip's container and squeezes the tip to its width.
- `finale.ts` borrows the menu canvas and stages fresh skeletons from the original seats in `Snapshot.stats`. Counting live units would omit defeated Gnomes and players who changed roles. The winners flex above the fallen side. Four or more winning Gnomes form a pyramid. Reduced motion keeps a single pose. Without WebGL the dialog uses still pictures.
- `pick.ts::fiendAbilities` makes the Fiend's four fixed spells for the solo menu and the lobby. They show tips but choose nothing.
- The number of Gnomes is a row of hats: a click on hat N sets N. Choosing a map also sets the number that suits it.
- The players each map suits (`mapPlayers` in `balance.ts`) show under its picture, in the menu and the lobby. They are a hint, not a limit.
- `idle.ts::idle` plays the Idle clip over one still picture: the chosen role in the menu, or your own seat in the lobby. It has one canvas and moves it, so only one character ever moves. The still picture stays while the model loads, without WebGL (or once its context is lost, until a reload) and when the player asked for less motion. The loop ends when the canvas is out of sight, as in a match, and the next `idle()` call starts it again.
- The Gnome's and Fiend's pictures each fill their own frame, so on their own they look equally big. `--gnome-size` in `style.css` draws the Gnome as small next to the Fiend as in a match, on the home page and the solo cards. It is the largest side of the Gnome's idle model over the Fiend's, with `FIEND_SCALE`: measure it again after changing either model, `FIEND_SCALE` or `POSES`. In the lobby the Fiend's seat has a larger face instead, because a Gnome's head at true size would be unreadable.
- The two solo cards share the rows of `#solo` through `subgrid`, so figures, names and spells line up although the Gnome has more spells.
- **Trap:** `lobby()` replaces every seat on each `room` message, so it must call `idle` again after that.
- The pictures of maps and characters are generated, see [art.md](art.md) and [maps.md](maps.md).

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

1. `receiveGame(msg)` receives every game message and hands it to `play`. A message with `world` starts a new board. It resets selection to `msg.seat`, or to seat 0 for a Fiend and seat 1 for a Gnome in solo. Seat 0 is always the Fiend, in rooms too. It also clears the open panel.
2. For a snapshot, the handler keeps the previous one as `board.state`. It calls `listen` first, which plays sounds from the difference between the two snapshots. [Sound](sound.md) explains its gaps and ranges in `consts.ts`.
3. If the role, riding state, respawn or own death changed, the handler calls `cancel()` and refocuses the hero. A newly spawned cart is selected and opened in the tray.
4. `board.impacts(s)` runs, then `board.state = s`. Unless `holding` is set, `hud()` runs.
5. `hud()` builds the HTML for each region: `top` (from `topBar()`, see [Top bar](#top-bar)), `objective`, `notice` and `deck` (from `tray()` and `dock()`, see [Dock and tray](#dock-and-tray)). Each region goes through `update(id, html)`. That function skips the region when its HTML is unchanged since the last render. Otherwise `patch()` diffs the old DOM against the new one, so buttons, tooltips and focus survive each tick.
6. The HTML comes from the snapshot plus local UI state (`panel`, `levels`, `selling`, `inspectionOpen`, `inspectedTile`, `board.build`, `board.skill`, `board.selected`). The server validates every command, so local state only shapes what the player sees.

`holding` is set while a pointer is down on a button, and it stops step 4 from rebuilding the HUD under the cursor. `act()` calls `hud()` at its end. `hud()` also notes in `ui.trayOpen` whether the tray is open, and plays the tray's cue when it opens. Aiming a spell or a building only hides the tray, so its return is silent.

### Clicks, hotkeys and commands

- One document-level click listener finds the nearest `button` and reads its `data-act`. The value has the form `action` or `action:key`. It goes to `act()`, which splits it with `split(':')`.
- Every key and button press goes through `actions.ts::select`, which plays the shared selection cue. Send a new key through it too.
- `act()` is the only dispatcher for buttons. It handles the room-only and solo-only early returns, then runs one branch per action, then calls `hud()`. Buttons built with `onclick` instead (for example `#play`, `#host`, `#new-room`) bypass it.
- `btn(id, label, hint, key, cls)` builds the markup of a top bar or dialog button. The tray and dock build their own in `tray.ts`.
- Keys are handled in `window.onkeydown`. The keys are listed under [Controls](../README.md#controls). It ignores all keys before the first snapshot, while the menu or a dialog is open, and with Alt, Ctrl or Meta. Held arrow keys live in `board.keys`. Every letter and digit goes through `views.ts::keyAct`, which returns the act of the button drawn on that key, so a key and a click cannot disagree. It reads `event.code`, so the keys keep their place on any keyboard layout. Only Space, Escape, P, Enter S (stop, while the tray is closed) and A (attack-move, for a hunter with the shop closed and no button on A) are fixed. Right-clicks are blocked globally.

Commands sent by the UI, grouped by purpose. The server accepts game actions only from the `actions` list in `src/shared/model.ts`. Session actions such as `start`, `loaded`, `speed`, `skip` and `practice` are handled in `src/server/main.ts`.

| Group | Actions |
|---|---|
| Orders | `move`, `stop`, `target` (attack or repair), `mine`, `send` (Sellsword, Armadillo), `waypoint` (Burrow and Hall) |
| Building | `build`, `upgrade`, `sell` |
| Economy | `train`, `trade`, `buy`, `sellItem`, `crystal`, `give` |
| Spells and carts | `spell`, `revive`, `cart` (keys for board, exit, load, unload, drive, jump, stop) |
| Session | `start`, `speed`, `skip`, `practice` (solo only) |
| Room | `settings`, `profile`, `ready`, `launch`, `chat`, `leave`, `heartbeat`, `lobby` |

### Dock and tray

The bottom bar is one centred column with a fixed width. The **dock** is always there: health, `B` (Build or Shop) and the spells on `Z X C V`. The B button uses the spell frame with `spell:Build` for Gnomes and `spell:Buy` for hunters. The **tray** opens above it with whatever is open: the build menu, the shop, the thing you selected, a crystal seam, or the choice of a side after death.

- `views.ts::view` picks what the tray shows and returns it as plain data: a title, a cell per key, and the left part (portrait, bag or group). `undefined` means closed. `tray.ts::tray` only draws that data. A key always sits in the same place, and an unused key leaves an empty slot.
- Names, costs in words and requirements show only on hover, in `.tip`. Each button also has an `aria-label` with its name and key.
- The tray never opens while you place a building or aim a spell, so it does not cover the ground.
- `ui.shift` follows the Shift key and turns the market, the gifts and the crystal purchase into bulk orders (`bulk` in `src/shared/balance.ts`). The tier `BULK_TIER` tells the server.
- `ui.levels` remembers the page of the shop and the Recruiter. `1` and `2` turn it through `level:-1` and `level:1`, and `maxLevel` takes the last page from the balance arrays.
- **Digsite grids.** `D` and `F` on a Digsite open the grid of the Mole or the Cart (`ui.grid`). There `Q W E R A S D F` buy tiers 1 to 8 (`views.ts::gridCells`), through `train:<kind>:<tier>`. Escape or the arrow goes back to the Digsite (`View.back`), and selecting anything closes the grid. A unit with more than 8 tiers would need pages. `A` trains an Armadillo (`Builder` in the code) at once, because it has one tier.
- **Armadillo grid.** Selecting your own trained Armadillo shows the 8 Shaft levels on the same keys, through `place:Shaft:<level>`. The Shaft is not in the Build panel. The grid is empty while the Armadillo trains. The A button, portrait and group all use `unit-armadillo.png`.
- **Selling items.** A click on an item in your own bag sells it at once, in the shop or with your hunter selected. An allied Hound's bag only shows. The bag stays available everywhere. The shop uses the same `atShop` check as the server, which refuses trades beyond the Imp Bazaar counter range. Draw a bag by each item's `slot`, not by its place in the array, because a sold item leaves a gap.
- **Sell mode.** `3` in the shop lends the keys `Q W E` and `A S D` to the bag. The shop stays in sight without keys, and a click there still buys. Escape or `3` ends it.
- `glyphs.ts` holds the drawn signs of the actions and stats. Its `line(name)` draws the menu's line icons in the CSS text colour. Spells, buildings, units and items use the pictures of `icons.ts`. A spell's picture is `icons/spell-<key>.png`, in lower case with `-` for spaces.
- `#deck` shrinks with `zoom` on narrow screens.

### Follow, shop and names


- `board.follow` is the id of the player the camera follows, or `undefined`. Your own logo and the others in the top bar show it through `aria-pressed`. Panning, dragging or a minimap click turns follow off. Space turns it off while it follows your hero, and otherwise reselects the hero and follows.
- `cancel()` keeps the shop open, so moving and casting do not close it. Escape, the arrow in the tray, B, selecting something and a role change close it, through `cancel(true)` or the panel toggle.
- The Fiend and the Hounds see the same item names. `nameOf` translates the gear keys for players. Claw displays as Quills and Cloak as Effigy. The tray lists the Fiend's and a Hound's equipment for every viewer who can see him.
- When you can't pay for a cell, only the coin you lack turns red. `tray.ts::price` marks it.
- The tray keeps one size in every state. A gear line with no item at a level leaves an empty slot, and the bag and the gear row always show `itemSlots` places.
- `icons.ts` holds the pictures: `goldIcon` and `crystalIcon` stand in for the currency in the top bar and in every `price()`, and `itemIcon(item)` picks the picture of the item's form. Cloak uses `effigy-1.png` and Quills retain the `claw-` file prefix. `moleIcon` marks the Moles, and `logo(role, seat, look)` picks a player's logo. `logoImages` preloads every logo, so a new role never flashes blank. How they are drawn is in [art.md](art.md).
- `GNOME_COLORS` in `consts.ts` gives each Gnome seat its own color. `tools/player-logos.ts` draws the player logos with it: `icons/logo-gnome-<seat>.png`, `logo-spirit-<seat>.png` and one `logo-<hound>.png` for each entry of `HOUND_MODELS`. Run it again after changing a color or one of those models. The Gnome logo comes from `art/gnome/model.glb`, not from the client's copy.
- Gnomes and hunters share one second currency, crystal (`Snapshot.crystal`). Gnomes mine and trade it, hunters buy it at the Pit.
- Players read other names than the code uses: `src/shared/text.ts::nameOf` turns a kind or item into its display name, such as Mint into Foundry. `NAMES` in that file is the only place a renamed kind or item is spelled out. Labels on the board, hints and help sentences call `nameOf` too, so never print a raw `kind` or type the display name again. Ids, file names and tests keep the old ones.
- There is no "Go to plot" button. The minimap marks your suggested plot in white, and a right-click there walks to it.

### Selection, targeting and placement

The `#overlay` canvas receives the pointer events. `overlay.onpointerdown` checks these cases in order:

1. A middle-button press is ignored. Middle-drag pans, in `overlay.onpointermove`.
2. A right-click cancels a building you are placing or a spell you are aiming. The open Build or Shop tray stays open. A hunter's right-click on the Imp Bazaar opens the shop and walks him to its counter (`Board.overShop`). Without any of these, it becomes a command for the selected unit. The order is cart drive, Mole mine (or walk, on plain ground), Sellsword or Armadillo send, attack or repair on an enemy or own building, then move. With Shift, the hero skips attack and repair and always sends `move` with `queue: true`, here and on the minimap. Carts, Moles, Sellswords and Armadillos don't queue.
3. With `board.build` set, a left-click sends `build` at the ghost position from `board.ghost()`. Shift keeps the mode open, and otherwise the mode is cancelled. A Shaft also sends the `id` of the selected Armadillo, shows the reach around the Armadillo instead of the hero, and always ends the mode, because the Armadillo is used up. Losing the Armadillo ends it too (`actions.ts::hud`).
4. With `board.skill` set, a left-click sends `spell` (or `cart` jump). `selection.ts::spellTarget` picks the first thing under the cursor that the spell can target, so a building in front never covers a Gnome. With nothing right under it, `Board.aimed` also looks `AIM_SLACK` pixels around, because units are tiny when zoomed out. A click with no valid target sends nothing and keeps the spell aimed. Barrier uses the ghost position. The skill `Attack` sends `move` with `attack: true`, or `target` when the click is on an enemy.
5. Otherwise the left press sets `board.drag`, and `overlay.onpointerup` selects on release. A press that moved more than `DRAG_PIXELS` is a box, which selects your own units and buildings in it, and keeps the old selection when it holds none. Anything shorter is a click. It selects a unit or building under the cursor, or the crystal seam on the tile, and opens the tray. A hunter's click on the Imp Bazaar, with nothing but himself under the cursor, opens the shop. When several overlap, `selection.ts::nextSelection` takes Gnomes, the Fiend and Hounds first, then other units such as Spirits, then buildings, and the nearest to the camera within each group. If the inspected one is under the cursor, the click takes the next one and wraps around. Right-clicks ignore this order and use the nearest to the camera, except that a hunter's right-click takes a Gnome first, so he can always attack one he sees behind a building.

- `board.group` holds the ids of everything selected, the lead first. `board.selected` reads the lead, and setting it disbands the group. `receiveGame` drops ids that leave the snapshot.
- A second click within `DOUBLE_CLICK_MS` in the same spot selects all your things of that kind on the whole map (`selection.ts::sameType`), Moles only of the same level. Because the first click may already have cycled past the thing the player means, `lastClick` remembers the one that was selected before it.
- With more than one thing selected, `groupView` replaces the inspection: a picture for each, left-click selects only that one (`pick:id`), right-click removes it (`drop:id`). Its size is fixed and its list scrolls.
- Orders go to the whole group in one message with `ids`: a right-click drives Carts, sends Moles to a crystal or plain ground and sends Sellswords and Armadillos, all through `input.ts::sendUnits`, on the board and the minimap; `upgrade` and `sell` reach every own building in it. The hero moves too only when selected in the group. With a Burrow or Hall selected and no hero or unit beside it in the group, `sendUnits` sets their waypoint instead. A right-click on the selected building itself removes its waypoint, or repairs it when it has none.

Spell buttons in `act()` decide whether the spell needs a preview. One with a `target` in `spells` (`src/shared/balance.ts`) goes to `board.skill` and sets `board.preview` from the same entry; Scan takes its radius from `scans`. Long Blink and Scan are also sent from the minimap. Blink is not, because it needs ground in vision; the server refuses fogged ground with `TEXT.game.blinkFog`. Other spells are sent at once.

### Art (`art.ts`)

- `landscape(canvas)` paints the menu backdrop with Canvas 2D, from a fixed seed. It downloads nothing. `window.onresize` calls it only while the menu is visible. In game it calls `board.resize()` instead.
- `portrait()` returns the Fiend's inline SVG string, for his role button, his medal and his portrait in the tray. Gnomes and Spirits use `logo()` from `icons.ts` instead.

### Minimap

The minimap canvas `#mini` sits in `#mapbox`, bottom-left. `drawMinimap` in `minimap.ts` redraws it every frame. It shows plots, units as coloured squares, and the camera rectangle. Ghosts are grey. Own units are green, allies blue and enemies red. A unit that was just hit flashes white. The minimap draws only what the snapshot contains. Clicking it is handled by `mapClick` in `input.ts`. A left-click or drag focuses the camera, a right-click moves the hero or drives a cart, and Long Blink, Scan or an attack-move goes to the clicked point when selected.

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

- `style.css` is imported by `main.ts`. It covers the menu, HUD, dialogs, chat and shared components. `rooms.css` is imported by `rooms.ts`. It covers the lobby. Both are global, because Vite bundles them into one page. So a class name must not mean two things: the lobby's `.seat` is absolutely positioned, and the top bar's faces use `.top-seat` to stay clear of it.
- Colours and sizes are CSS custom properties on `:root` in `style.css`. Some colours are literal values, including the inline `style` attribute in the objective text.
- `#hud` covers the screen with `pointer-events: none`. Each HUD region opts back in with `pointer-events: auto`, so clicks reach the canvas through the empty space.
- The `hidden` attribute is the way screens and panels show or hide. A global `[hidden] { display: none !important }` rule makes that work. Do not set `style.display` on these elements.
- Layout: the top bar is three boards at the top (see [Top bar](#top-bar)), the minimap sits bottom-left and the dock stands bottom middle. The HUD is dark blue glass with a thin brass edge. Its colors and fonts are the custom properties in `:root` of `style.css`. Breakpoints are in the `@media` rules of both files.
- Fonts: `--title` is Marcellus (weight 400 only) for titles and `--text` is Alegreya Sans for the rest. The `.woff2` files are in `src/client/fonts/` with their Open Font License texts. Load no font from another site.
- The results sheet and its backdrop animate in CSS unless the player requests reduced motion. Animation for gameplay is in the 3D board, not in the CSS.

### Where to touch things

| To add | Touch |
|---|---|
| Command button | A cell on a key in `views.ts` (with a `GLYPHS` entry if it needs a new sign), its name in `TEXT.tray`, a branch in `act()`, and a `send` if it is a command. The key works at once through `keyAct`. For a command, also add the action to the `actions` list and its data to `Fields` in `src/shared/model.ts` (`send` checks its data against `Fields`), and handle it in `Game.command` (see [simulation.md](simulation.md)). |
| Key outside the tray and dock | A check in `window.onkeydown`. Every tray and dock letter is taken in some state, so pick another key. |
| Solo menu setting | A field in `config` and a control in `menu()` plus `index.html` `#setup`. `refresh()` saves it to `sessionStorage` `setup`. Read it on the server in the `start` handler (`src/server/main.ts`). |
| HUD region | An element in `index.html`, a call to `update(id, html)` in `hud()`, and a builder function for its HTML. |

## Key files

| Path / symbol | Role |
|---|---|
| `index.html` | Every static screen, the `#dialog` element and the chat form |
| `src/client/main.ts::receiveGame` | Single entry for game messages: closes the curtain, then `play` does world setup, listen and HUD refresh |
| `src/client/state.ts::ui` | The one shared screen state. Read it as `ui.x`, or destructure it inside a function, never at module level, because `main.ts` replaces `board` and `s` |
| `src/client/connection.ts::send`, `connect` | The solo socket and every outgoing command |
| `src/client/setup.ts::menu` | The solo menu, and the words and icons of the friends screen |
| `src/client/pick.ts::pick` | The control with the sliding marker, in the menu and the lobby |
| `src/client/topbar.ts`, `deck.ts` | The top bar and the objective line |
| `src/client/views.ts::view`, `dockCells`, `keyAct` | What the tray and dock show, and what each key does, as data |
| `src/client/tray.ts::tray`, `dock` | The HTML of that data |
| `src/client/dialogs.ts` | Help, results, solo menu and room menu |
| `src/client/actions.ts::act` | The one dispatcher for `data-act` buttons |
| `src/client/actions.ts::hud`, `src/client/dom.ts::update`, `patch` | Region rendering and DOM diffing |
| `src/client/input.ts::listenInput`, `overlay.onpointerdown` | Selection, targeting and placement input |
| `src/client/selection.ts::nextSelection` | Which of several overlapping units and buildings a click selects |
| `src/client/selection.ts::spellTarget` | Which thing under the cursor an aimed spell takes |
| `src/client/selection.ts::reachOf` | Radius of the reach circle a clicked Tower, Fiend or Hound shows |
| `src/client/input.ts::listenInput`, `window.onkeydown` | Hotkeys |
| `src/client/art.ts::landscape`, `portrait` | Menu painting and the Fiend's portrait |
| `src/client/icons.ts` | Currency and item icons as `<img>` strings |
| `src/client/minimap.ts::drawMinimap` | Draws the minimap every frame (rendering details in [rendering.md](rendering.md)) |

## Decisions

- 2026-12-27: New user-facing text goes in `src/shared/text.ts` as `TEXT.section.key`, not inline, to keep the game ready for translation. Existing inline strings move only when their text changes. The file is created with its first string. Chosen by the user. Rejected: inline strings everywhere, which is the current state.
- 2026-12-27: New non-gameplay constants go in `src/client/consts.ts`, created when the first one is needed. Chosen by the user. Rejected: inline numbers in client files. `consts.ts` exists since the sound pack.
- 2026-12-28: One dock with a tray above it replaced the command bar, the left inspection panel and the shop popup. The mouse hand and the WASD hand then each keep their place, and every role has the same keys. Chosen by the user from drafts. Rejected: separate panels per job, and a portrait button in the dock, because Space and the logo already do its job.
- Date unknown: HUD and menus are HTML and CSS over the canvas, so buttons, the shop, chat and browser accessibility come for free.

## Related

- [Lobby](lobby.md): the room connection, lobby, chat and name escaping
- [Sound](sound.md): cues, music and volume
- [Rendering](rendering.md): how the board, models, fog and effects are drawn
- [Server and rooms](server-and-rooms.md): the `/play` and `/room` sockets, seats, tickets and the guest port
- [Simulation](simulation.md): the `Game.command` actions and the snapshot the UI reads
- [Testing](testing.md): how the UI and the room flows are tested
