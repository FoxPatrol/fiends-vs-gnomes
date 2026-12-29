# Fiends vs Gnomes: Game Design Document

*Fiends vs Gnomes* is an original browser game whose **mechanics follow the StarCraft II map Probes vs Zealot**, with our own names, art, maps and text. The source for the mechanics is an old version of that map (see [research.md](research.md)).

| Source term | In Fiends vs Gnomes |
|---|---|
| Zealot (the hunter) | **The Fiend** |
| Probes (the builders) | **Gnomes** |
| Probe Spirit / Hunter (dead players) | **Spirit** / **Hound** |
| Miners / mercenaries | **Moles** / **Sellswords** |
| Generator | **Mint** |
| Vespene / minerals (builders) | **Gold** / **Crystal** |
| Minerals / vespene (hunter) | **Gold** / **Crystal** |

All numbers live in [balance.md](balance.md). This document describes rules.

## 1. Pitch

One Fiend hunts a handful of fragile Gnomes. Gnomes build walls, towers and an economy. The Fiend grows too, because **every point of damage it does to a building pays it 1 gold**. Each match is a race between the two economies, up ladders that double at every step.

**Story.** The Fiend crawled out of the Pit to feed on Gnome souls. When a Gnome dies, the Pit pulls at the soul. Some hold on to the crystal and rise as **Spirits**, to guard their kin. Others give in, and the Pit turns them into **Hounds** that hunt for the Fiend.

## 2. Match basics

| Rule | Value |
|---|---|
| Players | 2 to 8: exactly 1 Fiend, 1 to 7 Gnomes |
| Perspective | 3D models on a flat grid, seen from a tilted overhead camera, RTS-style mouse control |
| Platform | Desktop browser, mouse and keyboard |
| Bots | Can fill any empty slot, either role |

### 2.1 Phases

1. **Lobby.** A player creates a private room and shares its code or link, or an open room that anyone on the server can find in the list. Players state a role preference. If several want the Fiend, one is picked at random.
2. **Head start (40 s).** Gnomes move faster, spread out and build. The Fiend has not appeared yet.
3. **Hunt.** The Fiend appears at the Pit. There is no time limit.
4. **End screen.** Winner, survival time per Gnome, damage, gold earned, "rematch" and "leave".

### 2.2 Win conditions

- **Fiend wins** when no living Gnome remains.
- **Gnomes win** when the Fiend dies. It has one life. They also win when the player who is the Fiend leaves, or stays disconnected for 60 seconds.
- Spirits and Hounds never count for either condition.
- If the Fiend and the last Gnome die on the same tick, the Gnomes win.

## 3. The world

### 3.1 Grid

The map is a square grid of tiles. Buildings snap to it.

- A **Gnome** is 1 tile wide. The **Fiend** and **Hounds** are 2 tiles wide.
- So a 1-tile gap lets Gnomes through and stops the Fiend. This is the single most important rule in the game: good players leave themselves a back door.
- **Units are solid.** No unit can walk through another, friend or enemy. They walk around each other. A unit that plugs a narrow passage stops the others, who wait 3 seconds and then give up.
- **Stealth is the exception.** A stealthed unit passes through others, and they through it, so a bump never gives it away. If stealth ends on top of someone, one of them steps aside.
- Whoever teleports, respawns or leaves a cart where someone stands arrives beside them. A Mole that finds no room at its crystal takes the next one.

### 3.2 Maps

Three maps at launch, chosen by the lobby host. Details and pictures are in [maps.md](maps.md). Each is a lopsided grid of walled **plots** separated by open lanes.

| Map | Plots | Players |
|---|---|---|
| Cinder Hollow | 10 | 2 to 4 |
| Blackbriar Basin | 16 | 5 to 8 |
| Drowned Reach | 21 | 6 to 8 |

- **The Pit** near the middle: the Fiend's spawn and Recall destination. The central Heartwell heals hunters. The Imp Bazaar to its northwest handles purchases, sales and crystal. Hunters arrive within reach of both and can trade while healing. The Claw Rack and Fang Vault are decorations. Inventory inspection works anywhere. All four props block movement and landings. The passage between the shop and well fits the Fiend. Gnomes cannot build near it.
- **Plots** come in many shapes, each with exactly one entrance, 4 tiles wide.
- **Crystals** line a wall inside each plot. **Gold crystals**, in the plots near the Pit, give twice as much.
- **Gold pickups** lie around the map for Gnomes, more when there are more Gnomes.
- On the largest map the Fiend sees further.
- **Rock and water** block movement and building and cannot be destroyed.
- There are more plots than Gnomes, so moving house is possible.

### 3.3 Vision

- Everyone has fog of war. You see only what your side's units and buildings can see.
- Gnomes share vision with each other. Upper ground sees lower ground. A ramp counts as upper ground, so a unit on it sees into the plot. Sight from lower ground reveals only the first higher tiles that touch it, such as the foot of a ramp; a turret firing on a unit below is revealed to it.
- The Fiend starts knowing the terrain but nothing about where anyone went.
- Buildings the Fiend has seen stay on its map as greyed "last seen" images.
- **Everything except undetected stealthed units can be seen and clicked** once in vision. There are no hidden or untargetable buildings.

## 4. Gnomes

### 4.1 The character

- Fragile (2 hits from a fresh Fiend), no attack, a little slower than the Fiend. Regenerates slowly.
- Builds, upgrades, repairs, sells, and uses two abilities.
- When a Gnome dies, all their buildings and workers vanish. The Gnome falls and the body stays on the ground for the rest of the match, even after revival. It cannot be targeted and leaves the tile free.

### 4.2 Resources

| Resource | Sources | Used for |
|---|---|---|
| **Gold** | Mint and Deep Shafts every second, map pickups, market | Walls, towers, Mint, Moles, Sellswords |
| **Crystal** | Moles, market | Top tiers, Deep Shafts, the Library |

Gnomes may give each other gold or crystal from 10 seconds into the match. Holding Shift gives ten times as much.

### 4.3 Buildings

| Building | Size | Limit | Role |
|---|---|---|---|
| **Mint** | 4x4 | 1 | Gold income, 10 levels. |
| **Wall** | 2x2 | none | 18 tiers. From tier 6 it also reduces damage taken. |
| **Tower** | 2x2 | none | Shoots the Fiend and Hounds. 13 tiers. Very low health at every tier. |
| **Market** | 4x4 | | 3 tiers. Unlocks towers and Mint levels, trades gold and crystal. |
| **Library** | 4x4 | | Unlocks the last towers and the Watch Lantern. |
| **Mole Burrow** | 4x4 | 1 | Trains Moles, shaft builders and carts. |
| **Deep Shaft** | 1x1 to 4x4 | by space | Automated gold income, 8 levels, bought with crystal. |
| **Granary** | 2x2 | 3 | Raises the Mole limit. |
| **Sellsword Hall** | 2x2 | | Hires Sellswords. |
| **Watch Lantern** | 2x2 | | Reveals a stealthed Fiend. Sees far. |

- **Defence gates income:** higher Mint levels need a wall of a certain tier or a certain market.
- **Markets gate firepower:** tower tiers 3+ need a Market, 5+ the second tier, 7+ the third, 10+ the Library.
- Upgrades happen in place and take a few seconds.
- **Income floats up** every second from each building that makes gold and each Mole that digs crystal. Only the Gnomes' side sees it.
- **Gold gained floats up in yellow** from whatever gave it: gold on the ground, a cache, a sold item or a friend's gift. Only the player who gets it sees it. Damage floats up in red. A hunter's hits on buildings show only the damage.
- **Destroyed buildings** block their spot for a moment: nothing can be built there for 1 second. Selling does not block the spot.
- **Selling** refunds everything spent, and the refund floats up from the building. Selling a Mint leaves a **gold cache** on the ground, larger for higher levels, that the Fiend or a Hound can walk over to collect.

### 4.4 Crowding

There is no limit on Gnomes per base, but crowding costs you:

- Each nearby allied Mint slows yours by 5%.
- Each nearby ally lowers your towers' damage by 5%.

### 4.5 Moles, Sellswords and carts

- **Moles** are workers that mine crystal. Their owner can select them and send them to any ground, or to a crystal to mine it. 8 kinds, each a separate purchase. Limited by the Mole limit.
- **Sellswords** are fighting units, 11 kinds, up to 10 per Gnome. They are a second way to kill the Fiend, and the last one is the endgame weapon.
- **Shaft builders** (shown as Armadillos) are units that walk where their owner sends them. Each one can dig one Deep Shaft near itself, which uses it up. The Fiend can see and kill them.
- **Carts** carry 5, 10 or 15 Gnomes and can jump. One of each size.
- A Burrow or Sellsword Hall can have a **waypoint**, which only its owner sets and sees. New units walk there. New Moles mine it if it is a crystal. Without one, Moles walk to the closest crystal and the others wait beside the building.
- The **market** sells crystal for gold and back. Each purchase raises the price, each sale lowers it.

### 4.6 Repair

Stand next to a damaged building to repair it. The source file does not show its repair rates, so the rule is ours: free, a share of maximum health per second, two repairers at most.

### 4.7 Abilities

At the start each Gnome picks **one support and one movement ability**, once per match.

Every active spell, on both sides, takes at least a one-second cast. Only stealth (Veil, Prowl, Silent Claws) is instant. Casting kicks up smoke that rises and disperses. In sight, enemies see a faint distortion in the shape of the caster. Until detected, the caster has no enemy label or minimap marker and cannot be targeted directly. While aiming, the player sees the range, the area it will hit and the targets in reach. Only the caster sees the area, never a friend or an enemy: they see the cast and the projectile. The board shows no other circles, except the reach of an attack-move, of a cart's jump, and of the Tower, Fiend or Hound the player clicked. A cast that ends without a valid target or free ground does not start its cooldown.

| Support | Effect |
|---|---|
| Snare | After a one-second cast, send a dodgeable projectile to a targeted area and stun the Fiend if hit |
| Surge | After a one-second cast, one building works 50% faster for a few seconds |
| Barrier | After a one-second cast, a temporary obstacle that blocks ground units |
| Ward | After a one-second cast, one building becomes invulnerable for a few seconds |

| Movement | Effect |
|---|---|
| Blink | Short teleport after a one-second cast, short cooldown. Only to ground your side can see when the cast starts |
| Long Blink | Long teleport that ignores fog |
| Fleet (passive) | Always 50% faster |
| Veil | Stealthed, faster and able to pass through units |
| Rally | After a three-second cast, teleport to where the ally stands |

## 5. The Fiend

### 5.1 The character

- Big, faster than a Gnome, melee, one life. While idle, automatically pursues and attacks visible Gnomes within 12 tiles.
- Attack-move (**A**, then left-click): the Fiend or a Hound walks to the spot and attacks every visible enemy in reach of the claws, Gnomes first, then walks on. A filled red circle shows this reach while aiming.
- Heals near the Heartwell and with helmets. No regeneration otherwise.

### 5.2 Gold and crystal

- **1 gold per point of damage** dealt to a building. Overkill pays nothing.
- A passive 1 gold per second.
- Gold caches from sold Mints.
- **Crystal** is bought at the Pit with a very large pile of gold and pays for the top items. Holding Shift buys ten at once. The Fiend does not mine it or trade at the market.

A wall that barely holds is a gold mine for the Fiend.

### 5.3 Items

Bought at the Imp Bazaar. Buying a Pauldron while in Heartwell range immediately fills the new health bar. Other purchases leave healing uninterrupted. **6 inventory slots.** Anything sells back for its **full price**, so a build can be swapped at any visit. A sold item leaves its slot empty, the others stay in place, and the next purchase takes the first empty slot.

| Line | Gives | Rule |
|---|---|---|
| Quills | damage | stacks |
| Wraps | attack speed | only the best counts |
| Armour | percentage damage reduction | only the best counts |
| Pauldron | maximum health | stacks, except the last two |
| Helmet | health regeneration | stacks |
| Boots | speed, longer spell immunity, then sight and area scans | only one pair |
| Trinkets | a ring for sight, an Effigy for longer spell immunity | do not stack |

The Fiend and the Hounds buy the same lines at the same prices. **Quills** point forward from the knuckles or front paws. **Wraps** sit on the forearms. The Fiend wears the **Effigy** on his right horn. Everyone who sees a Hound sees his Quills and Wraps, and can read his full equipment by inspecting him.

### 5.4 Abilities

| Ability | Effect |
|---|---|
| **Recall** | Channel a teleport to the Pit for one second. Long cooldown. |
| **Prowl** | Stealthed and a third faster, passes through units. Attacking ends it. |
| **Silent Claws** | Attack while stealthed. 3 uses per match. |
| **Scan** | After a one-second cast, reveal an area anywhere on the map. Comes with the better boots. |
| **Spell immunity** (passive) | After an enemy spell hits, immune to further spells for a while. |
| **Pack speed** (passive) | Allied hunters nearby move faster. |

## 6. After death: Spirits and Hounds

Dead Gnomes can come back **from 5:00 on** (those who die earlier wait until then). The choice is permanent. Both kinds respawn 60 seconds after dying. Spirits spawn near the Pit with ten seconds of stealth.

| | **Spirit** (helps Gnomes) | **Hound** (helps Fiend) |
|---|---|---|
| How many | Any | At most **3**, each with his own look |
| Health and speed | Same as a Gnome | Less than the Fiend |
| Economy | None | Earns and buys like the Fiend, can be sent gold and crystal, has Recall |

| Spirit ability | Effect |
|---|---|
| Hex | After a one-second targeted cast, the enemy attacks 50% slower for 6 s |
| Veil | Stealthed, faster, passes through units |
| Surge | After a one-second targeted cast, one building works 50% faster |
| Haste | After a one-second cast, the Spirit moves faster |
| Auras (passive) | Nearby towers hit 10% harder, nearby Moles mine 10% faster. No ring shows the reach; boosted ones carry a small gear |

## 7. Controls and screen

| Input | Action |
|---|---|
| Right click | Move, attack, repair, mine (depends on what is clicked) |
| Shift + right click | Walk there after the moves already ordered. Up to 16 stops wait behind the current one |
| Right click with a Burrow or Sellsword Hall selected | Set its waypoint. On the building itself: remove the waypoint, or repair if it has none |
| Left click | Select, units before buildings; click again for the next one in the same place |
| Double click | Select all your units or buildings of that type (Moles: of that level) |
| Hold left and drag | Select all your units and buildings in the box. In the panel, left click a logo to keep only that one, right click to remove it |
| B, then a key | Build menu (Gnome) |
| U / X | Upgrade / sell selected building |
| Q W E R | Abilities |
| B | Open or close the shop (Fiend) |
| Space | Turn camera follow on or off |
| Left click a player's logo in the top bar | Camera follows that player, only while you can see them |
| Edge of screen, arrows | Pan camera |
| Alt + click | Ping for allies |
| Enter | Team chat |

Screen layout: resources and match clock on top, minimap bottom-left, selection and actions bottom-centre, teammates on the right. No warning text or sound when you are attacked; the hit shows in the world and as a minimap flash.

Accessibility: all sides and states are told apart by shape and icon, not colour alone; volume slider; key hints on every button.

## 8. Fair play and edge cases

| Case | Rule |
|---|---|
| Player still loads at the start | The match clock waits until every player has loaded, for 5 seconds at most. A dark curtain hides the loading. |
| Player disconnects | Character stays in the world. 60 seconds to reconnect with the same link, then a bot takes over a Gnome, Spirit or Hound, who can be reclaimed later. If it was the Fiend, the Gnomes win. |
| Player leaves on purpose | A bot takes over a Gnome, Spirit or Hound. If it was the Fiend, the Gnomes win at once. |
| Seeing hidden things by hacking the client | The server only sends what you can see. |

## 9. Not in version 1

Accounts, ranks, achievements and skins, vote-kick, matchmaking, mobile and touch, more than three maps, a map editor, voice chat, replays.

## 10. How we know it works

- A new player can build a Mint, wall and tower within the head start using on-screen hints only.
- Across playtests, each side wins between 40% and 60% of matches.
- Winning players do not all buy the same things.
- Dead players stay until the end instead of leaving.

## 11. Not known from the source

The map was read, not played. These are our own values: repair, the Pit's healing, Gnome and Fiend sight, the Watch Lantern's price, and building placement near units.
