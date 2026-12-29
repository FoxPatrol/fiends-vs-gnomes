# Fiends vs Gnomes

Play solo with bots or invite friends to a private 2–8 seat room. The server simulates each game at 20 ticks per second and sends each player their own view. Refreshing ends a solo match. A room match continues when you disconnect.

[Asset gallery](art/index.html) · [Blender MCP production plan](art/README.md)

## Start with Docker

Start Docker Desktop with Linux containers and Ubuntu integration enabled, or use Docker Engine with a recent Docker Compose plugin. In the project directory (`~/fiends-vs-gnomes` in Ubuntu), run this one command.

```sh
make
```

Open **[Fiends vs Gnomes on port 5181](http://127.0.0.1:5181/)** once the logs print the play link. Logs stay in the terminal. Press Ctrl+C to stop the container; closing the terminal can stop it too. It never starts on its own when Docker Desktop opens. The first build needs internet access to download the images and dependencies. Docker builds the browser client, installs Node dependencies, and starts the game server and public invite connector in one container. There is no separate database, Node installation, Cloudflare account, or configuration file to set up.

**Public invites are enabled by default.** The host page is bound to this computer. The temporary HTTPS link exposes the guest page and multiplayer connection. To play without opening a tunnel, use `make local` instead.

If Make is unavailable, including in PowerShell, use the equivalent Compose command from the project directory.

```sh
docker compose up --build
```

| Task | Command in Ubuntu |
|---|---|
| Start or rebuild with public invites | `make` |
| Start or rebuild for local play only | `make local` |
| Check whether the container is healthy | `make status` |
| Follow the logs from a second terminal (Ctrl+C only exits the log view) | `make logs` |
| Stop and remove the container and its network | `make down` or `docker compose down` |
| Use a different local port if 5181 is busy | `make FVG_PORT=5190` |

Stopping, replacing or switching the container clears its in-memory rooms. Rebuild between matches and share a fresh invite after a restart. The Docker host on port 5181 and standalone Node servers use separate rooms.

If the page does not open, check the logs in the terminal. The [health check](http://127.0.0.1:5181/health) answers when the game server is running. The [readiness check](http://127.0.0.1:5181/ready) also waits for the public tunnel in friends mode. If the connector cannot reach Cloudflare, you can still start a local session with `make local`.

## Run without Docker

Use Node 22.18 or newer. From Ubuntu in WSL, run `npm run play` in this directory to rebuild the client and start Node. Use `npm start` to reuse an existing build in `dist-room`. Open [Fiends vs Gnomes](http://127.0.0.1:5173/). For a clean checkout use the following commands.

```sh
npm ci
npm run play
```

For development, `npm run dev` serves the TypeScript client through Vite. Refresh the browser after editing the client and restart Node after server changes. The port defaults to 5173. To use another port, run `PORT=5190 npm run dev`.

## Play with friends

1. On the host, open [the game in Docker](http://127.0.0.1:5181/) or [the game with standalone Node](http://127.0.0.1:5180/), choose **Friends**, enter a name and choose **Host**. The room is private: only people with its code or link can join. To let anyone on the server find it, choose **Multiplayer → New room** instead. Its open rooms list shows the host's name and who sits there.
2. Select **Invite** to copy the link, and send it to your friends. Their browser opens a public HTTPS page with the room code filled in. They enter a name, press **Enter** and choose a role in the lobby. A returning friend goes straight to the lobby. On the host's own server, typing the last letter of a code under **Friends** also joins. The open rooms list is not shown on the public page. No account, VPN or installation is required. Anyone with the link can join an open seat, so share it privately.
3. Choose a map and the total seat count including the Fiend. The row with the robot sets how strong the bots are that take every empty seat at launch. Choose **Off** for a human-only game with at least two people. A random Fiend volunteer gets the hunter seat. If nobody volunteers, the room draws from **Either**, then assigns a bot if a free bot seat exists. Everyone else starts as a Gnome.
4. Guests choose **Ready?**. Settings changes clear readiness. The host chooses **Play**. The first 40 seconds belong to the Gnomes. Shared games run in real time, including while a menu is open.
5. Lobby chat reaches everyone. **Enter** opens team chat during the match and sends a typed message. **Esc** dismisses chat. Spirits stay with the Gnomes. Hounds move to hunter chat and lose access to their old chat history. After victory the host can bring everyone back to the same lobby.

The client reconnects after an interruption or reload. If you closed the tab, open the same server address in the same browser profile and choose **Friends → Back to** your room code. Your private seat token stays in the browser. During a match the character remains vulnerable for 60 seconds before a bot takes control. You can reclaim it even after takeover. If the Fiend's player leaves or stays away for 60 seconds, the Gnomes win. Lobby reservations expire after 60 seconds. Hosting transfers to a connected player when the host leaves or the grace period expires. **Leave room** gives up your seat immediately. A match with nobody connected expires after 15 minutes.

### Public hosting without Docker

For a fresh checkout, run `npm ci` and `npm run build` in Ubuntu first. Run `npm run friends` from the project directory. Keep that terminal open and press Ctrl+C to stop. If starting from Windows PowerShell with a built client, use `node tools/friends.ts`. If the earlier Ubuntu playtest service is still running on port 5180, stop it between matches with `systemctl --user stop thornhold-friends`. Docker runs independently of that service.

The host launcher downloads and verifies a pinned Cloudflare connector on Linux or Windows x64, then caches it under the host's home directory. To use an existing connector, set `CLOUDFLARED` to its executable path. The launcher creates a [temporary Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) to a separate guest listener. Guests can join or resume a room. Only the local listener can create a room or start a solo game. The computer must stay awake and online. Stopping the server clears rooms. Copy a new link after restarting the host or replacing a lost tunnel.

For private Tailscale play instead, use `node tools/private.ts` on Windows with Tailscale connected. For custom hosting, `npm start` accepts `HOST`, `PORT` and `INVITE_ORIGIN`. The standard server defaults to loopback and generates links from the address in the browser.

## First match

- Pick **Gnome** on Cinder Hollow. The Gnome count includes you. Right-click the white square on the minimap and wait until you arrive. Press **B**, then pick a Foundry (**F**), Wall (**W**) or Tower (**T**), and click an open site. The same keys work anywhere, so you can try a different base. A central 2×2 wall closes the entrance to a Fiend and leaves space on each side for you.
- Select your Wall and press **Q** to reinforce it. Right-click it to keep repairing. Use **Z** to aim Snare at the ground near the Fiend and **X** to aim Blink if you took the default spells. Both spells take one second to cast. The Fiend can dodge the Snare projectile before it lands. Try reaching Wall 4 before the wall breaks. Then upgrade income and add more towers.
- Pick **Fiend** and start with one Gnome. **Start hunt** simulates the 40-second opening immediately. The minimap squares mark plot entrances. Start at the gold plots, right-click behind a wall to breach it, then target the Gnome or let an idle Fiend chase a nearby visible Gnome. Channel Recall for one second with **Z**, heal in the Pit, and press **B** to buy gear.
- The match ends when the Fiend or all Gnomes die. Spirits and Hounds never count toward victory.

## Controls

| Input | Effect |
|---|---|
| Left-click | Select, place, or target a spell |
| Right-click | Move, attack, repair, or cancel placement |
| Shift + right-click | Add a stop to your route, on the map or the minimap |
| Right-click with a Digsite or Recruiter selected | Set the waypoint its new units walk to, on the map or the minimap. New Moles mine a crystal set as waypoint. Right-click the building itself to remove the waypoint |
| A, then left-click (Fiend and Hound) | Attack-move: go there and attack everything in reach on the way. The red circle shows the reach. Also works on the minimap |
| Arrows, middle drag, wheel | Pan and zoom |
| Minimap | Click to look or right-click to travel |
| Space | Turn camera follow on or off. Turning it on reselects your character |
| B | Open or close Build, or the Pit shop on the Fiend side |
| Z X C V | Use abilities. Hover to read each effect |
| Q W E R T, A S D F G | Press the button with that key in the open tray |
| Q / W / R on your building | Upgrade / sell (press W again to confirm) / repair |
| A on your Digsite | Train an Apprentice |
| D / F on your Digsite | Open the Digger Mole or Cart grid. There Q W E R A S D F buy tier 1 to 8, and Esc goes back |
| Q W E R A S D F on your Apprentice | Pick a Shaft of level 1 to 8, then left-click a spot near the Apprentice. The Shaft uses the Apprentice up |
| 1 / 2 | Previous / next page of the shop or level to train |
| 3 in the shop | Sell mode: Q W E and A S D sell from your bag |
| Shift | Hold to trade, give or buy crystal ten at a time, or to place buildings repeatedly |
| S | Stop the current order while the tray is closed |
| P / Esc | Pause in solo / cancel or open menu |
| Enter | Open or send team chat in a room |

Raised green plots have four-tile ramps with arrows pointing uphill. Movement uses diagonals when both corners are clear. A blue placement cell belongs to at least one valid footprint in reach. Red cells are blocked. The outline at the pointer checks the complete footprint, while resources and prerequisites are checked separately.

Upgrading towers stop shooting until complete. Selling starts a two-second demolition. The building stays solid and can still be hit. You get a full refund if it survives until removal. Click a visible unit, building or crystal seam to inspect it in the tray at the bottom, including the Fiend’s equipment and relevant stats. Floating numbers show actual damage, Pit healing and market transactions. Overhead bars show timed states and spell channels. Buildings visibly indicate upgrades and reduced Foundry income. Use **Menu** to adjust the music and effects separately.

Select a completed Exchange, Digsite or Recruiter for trading and training. Digger Moles automatically walk to a nearby crystal seam. Select one and right-click ground to walk it there, or another seam to mine it. The minimap works too. Select a Sellsword and right-click to deploy it. It shoots automatically in range.

## Carts and second roles

To see everything quickly in solo, start as a Gnome with at least two Gnomes total. Open **Menu** and choose **Try cart**, **Try Spirit**, or **Try Hound**. Trying a spirit permanently retires your Gnome for that match. Restart to choose again. The browser remembers both audio sliders. Set both to zero to mute the game.

- **Carts** are trained at a Digsite. One cart of each size is allowed. Select one and press **E** to walk to it and get in or out. **A** takes adjacent Gnomes including bots. Right-click ground or the minimap to drive. **F** flies up to ten tiles over obstacles. **D** drops riders on nearby ground. Destruction also releases them. Only the owner can drive.
- **Afterlife** opens at 5:00 when another Gnome survives. Earlier deaths can spectate or try a role early in practice. The choice lasts the rest of the match. Both roles respawn after 60 seconds.
- **Spirit** returns near the Pit with ten seconds of stealth. Stay within three tiles of towers or Moles for a 10% boost. Use **Z** to Hex the visible Fiend within six tiles, **X** to hide, **C** to Surge a building and **V** for Haste.
- **Hound** joins the hunters at the Pit. Three slots are available, including respawning Hounds. You can attack, collect gold, use the shop and Recall. Travel within six tiles of the Fiend for faster movement. Towers and Sellswords can shoot you.
- Select an allied Gnome as a Gnome, or a Hound as the Fiend, to send resources after the first ten seconds.

## Solo testing

**Enemy bots** sets the opposing side's behavior. Relaxed hunters give you more time to build, and Relaxed builders delay some defenses. Veteran hunters make earlier use of stealth, and Veteran builders prioritize stronger walls and extra towers. Allies use Standard decisions. Bots obey the same costs, cooldowns and vision rules as players.


Cycle the **1×** button up to **8×**. In the match menu, **Idle bots** stops their orders while construction, income, and tower fire continue. Use **Activate bots** to resume their decisions. Resource grants let you test later tiers immediately. These tools mark the match as practice. A rematch resets everything.

- `node tools/match.ts 0 2 4712 900` traces one bot game. Arguments are map index, Gnome count, seed, and duration.
- The test commands are in [AGENTS.md](AGENTS.md#commands), and how the suites work is in [docs/testing.md](docs/testing.md).

The hunter earns a bounty when a Gnome dies and at least one more remains. This helps the hunter afford equipment before the next fortified base. See [balance.md](balance.md) for the amounts.

## Scope

All three generated maps are playable. A white square on the minimap marks the Gnome's recommended base. Construction uses an eight-tile reach, two tiles of Pit clearance and instant payment. Moving units can overlap. Buildings occupy their footprint during construction. The final Pauldron and Sellsword combine shields with health. Fog respects elevation. Units on lower ground cannot see higher terrain, and a turret attacking them is revealed.

Bots can ride in your carts and choose post-death roles. They do not operate their own transport fleets. Numbers and tier requirements live in [balance.ts](src/shared/balance.ts). See [game-design.md](game-design.md) for the full design.
