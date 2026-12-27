# Thornhold: Game Design Document

*Thornhold* is a working title. It is an original browser game whose **mechanics follow the StarCraft II map Probes vs Zealot**, with our own names, art, maps and text. The source for the mechanics is an old version of that map (see [research.md](research.md)).

| Source term | In Thornhold |
|---|---|
| Zealot (the hunter) | **The Ravager** |
| Probes (the builders) | **Wardens** |
| Probe Spirit / Hunter (dead players) | **Shade** / **Thrall** |
| Miners / mercenaries | **Motes** / **Sellswords** |
| Generator | **Hearth** |
| Vespene / minerals (builders) | **Gold** / **Crystal** |
| Minerals / vespene (hunter) | **Gold** / **Marrow** |

All numbers live in [balance.md](balance.md). This document describes rules.

## 1. Pitch

One Ravager hunts a handful of fragile Wardens. Wardens build walls, towers and an economy. The Ravager grows too, because **every point of damage it does to a building pays it 1 gold**. Each match is a race between the two economies, up ladders that double at every step.

## 2. Match basics

| Rule | Value |
|---|---|
| Players | 2 to 8: exactly 1 Ravager, 1 to 7 Wardens |
| Perspective | 3D models on a flat grid, seen from a tilted overhead camera, RTS-style mouse control |
| Platform | Desktop browser, mouse and keyboard |
| Bots | Can fill any empty slot, either role |

### 2.1 Phases

1. **Lobby.** A player creates a room and shares its code or link. Players state a role preference. If several want the Ravager, one is picked at random.
2. **Head start (40 s).** Wardens move faster, spread out and build. The Ravager has not appeared yet.
3. **Hunt.** The Ravager appears at the Den. There is no time limit.
4. **End screen.** Winner, survival time per Warden, damage, gold earned, "rematch" and "leave".

### 2.2 Win conditions

- **Ravager wins** when no living Warden remains.
- **Wardens win** when the Ravager dies. It has one life.
- Shades and Thralls never count for either condition.
- If the Ravager and the last Warden die on the same tick, the Wardens win.

## 3. The world

### 3.1 Grid

The map is a square grid of tiles. Buildings snap to it.

- A **Warden** is 1 tile wide. The **Ravager** and **Thralls** are 2 tiles wide.
- So a 1-tile gap lets Wardens through and stops the Ravager. This is the single most important rule in the game: good players leave themselves a back door.

### 3.2 Maps

Three maps at launch, chosen by the lobby host. Details and pictures are in [maps.md](maps.md). Each is a lopsided grid of walled **plots** separated by open lanes.

| Map | Plots | Players |
|---|---|---|
| Cinder Hollow | 10 | 2 to 4 |
| Blackbriar Basin | 16 | 5 to 8 |
| Drowned Reach | 21 | 6 to 8 |

- **The Den** near the middle: the Ravager's spawn, healing spot, shop and teleport target. Wardens cannot build near it.
- **Plots** come in many shapes, each with exactly one entrance, 4 tiles wide.
- **Crystals** line a wall inside each plot. **Gold crystals**, in the plots near the Den, give twice as much.
- **Gold pickups** lie around the map for Wardens, more when there are more Wardens.
- On the largest map the Ravager moves faster and sees further.
- **Rock and water** block movement and building and cannot be destroyed.
- There are more plots than Wardens, so moving house is possible.

### 3.3 Vision

- Everyone has fog of war. You see only what your side's units and buildings can see.
- Wardens share vision with each other. Sight from lower ground cannot reveal higher terrain; a turret firing on a unit below is revealed to it.
- The Ravager starts knowing the terrain but nothing about where anyone went.
- Buildings the Ravager has seen stay on its map as greyed "last seen" images.
- **Everything that exists can be seen and clicked** once in vision. There are no hidden or untargetable buildings.

## 4. Wardens

### 4.1 The character

- Fragile (2 hits from a fresh Ravager), no attack, a little slower than the Ravager. Regenerates slowly.
- Builds, upgrades, repairs, sells, and uses two abilities.
- When a Warden dies, all their buildings and workers vanish.

### 4.2 Resources

| Resource | Sources | Used for |
|---|---|---|
| **Gold** | Hearth and Deep Shafts every second, map pickups, market | Walls, towers, Hearth, Motes, Sellswords |
| **Crystal** | Motes, market | Top tiers, Deep Shafts, the Library |

Wardens may give each other gold or crystal from 10 seconds into the match.

### 4.3 Buildings

| Building | Size | Limit | Role |
|---|---|---|---|
| **Hearth** | 4x4 | 1 | Gold income, 10 levels. |
| **Wall** | 2x2 | none | 18 tiers. From tier 6 it also reduces damage taken. |
| **Tower** | 2x2 | none | Shoots the Ravager and Thralls. 13 tiers. Very low health at every tier. |
| **Market** | 4x4 | | 3 tiers. Unlocks towers and Hearth levels, trades gold and crystal. |
| **Library** | 4x4 | | Unlocks the last towers and the Watch Lantern. |
| **Mote Depot** | 4x4 | 1 | Trains Motes, automated shaft builders and carts. |
| **Deep Shaft** | 1x1 to 4x4 | by space | Automated gold income, 8 levels, bought with crystal. |
| **Granary** | 2x2 | 3 | Raises the Mote limit. |
| **Sellsword Hall** | 2x2 | | Hires Sellswords. |
| **Watch Lantern** | 2x2 | | Reveals an invisible Ravager. Sees far. |

- **Defence gates income:** higher Hearth levels need a wall of a certain tier or a certain market.
- **Markets gate firepower:** tower tiers 3+ need a Market, 5+ the second tier, 7+ the third, 10+ the Library.
- Upgrades happen in place and take a few seconds.
- **Selling** refunds everything spent. Selling a Hearth leaves a **gold cache** on the ground, larger for higher levels, that the Ravager or a Thrall can walk over to collect.

### 4.4 Crowding

There is no limit on Wardens per base, but crowding costs you:

- Each nearby allied Hearth slows yours by 5%.
- Each nearby ally lowers your towers' damage by 5%.

### 4.5 Motes, Sellswords and carts

- **Motes** are workers that mine crystal. 8 kinds, each a separate purchase. Limited by the Mote limit.
- **Sellswords** are fighting units, 11 kinds, up to 10 per Warden. They are a second way to kill the Ravager, and the last one is the endgame weapon.
- **Carts** carry 5, 10 or 15 Wardens and can jump. One of each size.
- The **market** sells crystal for gold and back. Each purchase raises the price, each sale lowers it.

### 4.6 Repair

Stand next to a damaged building to repair it. The source file does not show its repair rates, so the rule is ours: free, a share of maximum health per second, two repairers at most.

### 4.7 Abilities

At the start each Warden picks **one support and one movement ability**, once per match.

| Support | Effect |
|---|---|
| Snare | After a one-second cast, send a dodgeable projectile to a targeted area and stun the Ravager if hit |
| Surge | After a one-second cast, one building works 50% faster for a few seconds |
| Barrier | A temporary obstacle that blocks ground units |
| Ward | One building becomes invulnerable for a few seconds |

| Movement | Effect |
|---|---|
| Blink | Short teleport after a one-second cast, short cooldown |
| Long Blink | Long teleport that ignores fog |
| Fleet (passive) | Always 50% faster |
| Veil | Invisible, faster and able to pass through units |
| Rally | Teleport to an ally |

## 5. The Ravager

### 5.1 The character

- Big, faster than a Warden, melee, one life. While idle, automatically pursues and attacks visible Wardens within 12 tiles.
- Heals in the Den and with salves. No regeneration otherwise.

### 5.2 Gold and marrow

- **1 gold per point of damage** dealt to a building. Overkill pays nothing.
- A passive 1 gold per second.
- Gold caches from sold Hearths.
- **Marrow** is bought with a very large pile of gold and pays for the top items.

A wall that barely holds is a gold mine for the Ravager.

### 5.3 Items

Bought at the Den shop. **6 inventory slots.** Anything sells back for its **full price**, so a build can be swapped at any visit.

| Line | Gives | Rule |
|---|---|---|
| Blade | damage | stacks |
| Gloves | attack speed | only the best counts |
| Armour | percentage damage reduction | only the best counts |
| Heart | maximum health | stacks, except the last two |
| Salve | health regeneration | stacks |
| Boots | speed, longer spell immunity, then sight and area scans | only one pair |
| Trinkets | a ring for sight, a cloak for longer spell immunity | do not stack |

### 5.4 Abilities

| Ability | Effect |
|---|---|
| **Recall** | Channel a teleport to the Den for one second. Long cooldown. |
| **Prowl** | Invisible and a little faster, passes through units. Attacking ends it. |
| **Silent Claws** | Attack while invisible. 3 uses per match. |
| **Scan** | Reveal an area. Comes with the better boots. |
| **Spell immunity** (passive) | After an enemy spell hits, immune to further spells for a while. |
| **Pack speed** (passive) | Allied hunters nearby move faster. |

## 6. After death: Shades and Thralls

Dead Wardens can come back **from 5:00 on** (those who die earlier wait until then). The choice is permanent. Both kinds respawn 60 seconds after dying. Shades spawn near the Den with ten seconds of stealth.

| | **Shade** (helps Wardens) | **Thrall** (helps Ravager) |
|---|---|---|
| How many | Any | At most **2** |
| Health | Very low | Less than the Ravager |
| Economy | None | Earns and buys like the Ravager, can be sent gold and marrow, has Recall |

| Shade ability | Effect |
|---|---|
| Hex | After a one-second targeted cast, the enemy attacks 50% slower for 6 s |
| Veil | Invisible, faster, passes through units |
| Surge | After a one-second targeted cast, one building works 50% faster |
| Haste | The Shade moves faster |
| Auras (passive) | Nearby towers hit 10% harder, nearby Motes mine 10% faster |

## 7. Controls and screen

| Input | Action |
|---|---|
| Right click | Move, attack, repair, mine (depends on what is clicked) |
| Left click | Select |
| B, then a key | Build menu (Warden) |
| U / X | Upgrade / sell selected building |
| Q W E R | Abilities |
| F | Open shop (Ravager) |
| Space | Centre camera on your character |
| Edge of screen, arrows | Pan camera |
| Alt + click | Ping for allies |
| Enter | Team chat |

Screen layout: resources and match clock on top, minimap bottom-left, selection and actions bottom-centre, teammates on the right. Clear warnings (sound and minimap flash) when your building is attacked.

Accessibility: all sides and states are told apart by shape and icon, not colour alone; volume slider; key hints on every button.

## 8. Fair play and edge cases

| Case | Rule |
|---|---|
| Player disconnects | Character stays in the world. 60 seconds to reconnect with the same link, then a bot takes over. They can reclaim it later. |
| Player leaves on purpose | A bot takes over, whatever the role. |
| Seeing hidden things by hacking the client | The server only sends what you can see. |

## 9. Not in version 1

Accounts, ranks, achievements and skins, vote-kick, matchmaking, mobile and touch, more than three maps, a map editor, voice chat, replays.

## 10. How we know it works

- A new player can build a Hearth, wall and tower within the head start using on-screen hints only.
- Across playtests, each side wins between 40% and 60% of matches.
- Winning players do not all buy the same things.
- Dead players stay until the end instead of leaving.

## 11. Not known from the source

The map was read, not played. These are our own values: repair, the Den's healing, Warden and Ravager sight, the Watch Lantern's price, and building placement near units.
