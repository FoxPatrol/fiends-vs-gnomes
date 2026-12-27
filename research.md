# Research Notes: the genre

What we learned about the reference games, and what Thornhold does with it. Gathered 2026-12-26. These games have many versions, so details differ between them.

## Sources

| Source | How it was used |
|---|---|
| [Baidu Baike: Troll and Elves](https://baike.baidu.com/en/item/Troll%20and%20Elves/3260907) | Read. Overview only, AI-translated. |
| [SigCrysis: how to play an elf](http://sigcrysis.blogspot.com/2010/12/warcraft-iii-troll-elves-how-to-play.html) | Read. Best single description of play. |
| [Dota 2 Troll & Elves paste](https://pastebin.com/1WYC9A7u) | Read. Dota 2 remake. |
| [ENT rules thread](https://entgaming.net/forum/viewtopic.php?t=131757), [ENT appeal thread](https://entgaming.net/forum/viewtopic.php?t=105793) | Read. Community rules, which show what gets abused. |
| [Probes vs Zealot 2 wiki](https://probes-vs-zealot-2.fandom.com/wiki/Probes_vs_Zealot_2_Wiki) | Main page pasted in by hand (the site refused automated access). Subpages and the linked values spreadsheet not seen; the page says it is out of date. |
| `Probes vs Zealot 1.174.SC2Map` (local file, an old Probes vs Zealot 2 version) | Unpacked and read: unit data, tooltips, parts of the trigger script. Not played, so behaviour is inferred from data. |
| [Hive Workshop v4.7 thread](https://www.hiveworkshop.com/threads/troll-vs-elves-v4-7-b5-5.207999/) | **Not read**: refused (HTTP 403). |

No web source gave a full table of costs or stats. The map file does, but [balance.md](balance.md) now takes its values from it.

## Troll vs Elves

- One troll against several fragile elves. Troll wins by killing all elves; elves win by killing the troll (some modes: by surviving 16 minutes).
- Elves get a short head start.
- Troll is 2 squares wide, elves fit through 1-square gaps.
- Troll earns gold by damaging buildings ("feeding") and spends it on damage and attack speed items.
- Elves have one main building that gives gold every second, workers/wisps for lumber and repair, walls, towers, and higher upgrades that need lumber.
- Elf spells include a root, a silence, a building shield and a blink.
- Dead elves can help the elves (stealing troll gold) or help the troll (attacking buildings).
- Versions add troll revives.

## Probes vs Zealot 2

- Zealot spawns 40 seconds after the probes, at a base in the map centre where it heals fast and buys items.
- Zealot gains resources equal to damage dealt to probe structures.
- Probes use generators for gas and build walls and turrets; ramps are the classic wall spot, with 1-tile gaps beside the wall.
- A dead probe becomes a hunter or a probe spirit.
  - **Spirit:** slows zealot attacks by 50% (Disorient), cloaks, boosts a building (Chronoboost), and has auras for +10% turret damage and +10% gathering.
  - **Hunter:** at most two; 350 health against the zealot's 500; earns and buys like the zealot; respawns; can be sent resources; can teleport to the zealot's base.
- Zealot shop: damage, attack speed, armour, health, regeneration, boots (speed, later spell immunity, vision and scan), spell-immunity cloak, sight ring. Prices and bonuses mostly double per tier.
- Zealot has a second currency: 64000 minerals sell for 1 gas, which buys top items.

**Taken into Thornhold:** spirit support abilities and auras, the two-hunter cap, hunters keeping their own earnings, regeneration items.
**Also taken:** long item ladders and a second currency (our marrow).
**Left out:** votekick and ranking.

## Probes vs Zealot 1.174: what the map file shows

### Economy
- Every ladder roughly doubles per tier. Walls: 18 tiers, total cost 4 to 1.5M gas, health 50 to 1.3M, damage reduction 0% up to 70%. Turrets: 13 tiers, damage 1 to 262k.
- Generator (income) upgrades are **gated by wall level or market tier**, so greed forces defence.
- Each nearby allied generator slows yours by 5%. Each nearby ally also cuts tower damage by 5%. Crowding is taxed, not forbidden.
- A market trades gas for minerals, and the price moves with each trade.
- Workers give the second currency; later, a one-use constructor builds "automated mines" that grow to 4x4.
- The map has gas pickups for probes, scaled to the number of probes.
- Salvaging refunds in full, but salvaging a generator leaves a **mineral pallet** (25 and up, by level) that the hunter side can walk over to collect.

### Probes
- Zealot arrives at 40 s; probes get +2 speed for those 40 s.
- Choose 2 abilities once, one from each row. Options include blink, long blink, cloak, building boost (+50% for 4 s), force field, building shield, teleport to ally, stun (4 s). Cooldowns 20 to 60 s.
- Late units: 11 tiers of mercenaries (an army that can hunt the Zealot), transports for up to 15 probes, and a detector building against the invisible Zealot.

### Zealot
- Earns minerals equal to damage dealt. Items sell back at **full price**.
- Weapon adds flat damage; gloves +20% to +400% attack speed; armour 9% to 99.75%; amulets add health; potions add regeneration.
- Boots are the utility line: speed, then spell immunity time, sight, and an area scan.
- Hit by a spell, it becomes **immune to further spells** for 6 s or more (boots and a cloak extend it).
- Teleport home (180 s cooldown). "Stealthy Strikes": 15 s of attacking while invisible, 3 charges.
- Gets faster, sees further and scans wider on big maps.

### Death and match
- A dead probe may join the hunters only after 5:00, at most two hunters. Spirits and hunters respawn after 60 s.
- Spirit kit: slow attacks 50% for 6 s, cloak, building boost, speed, auras (+10% tower damage, +10% harvest).
- Vote-kick (with a "turn into spirit" option for noobs), resource gifting, a scripted AI probe with a fixed build order, ranks, achievements and skins.

### Early ideas (superseded: the mechanics now follow this map, see [game-design.md](game-design.md))
| Idea | Why |
|---|---|
| Selling a Hearth drops loot for the Ravager | Discourages sell-to-deny without blocking the sale |
| Crowding tax instead of the 2-Warden hard limit | Softer rule, players choose |
| Choose 2 of 6 Warden spells | More variety than the fixed three |
| Spell immunity after being hit | Simpler to read than diminishing returns |
| Market between gold and crystal | Gives surplus a use |
| Map pickups for Wardens | Reason to leave the base |
| Ravager teleport home on a long cooldown | Less walking to heal |
| Scripted build order for Warden bots | Cheap, predictable bots |

## Map layout

A Probes vs Zealot screenshot (supplied by hand) shows walled plots in an uneven grid with open lanes between them, crystals along the inside walls, richer gold crystals near the centre, and workers arriving later in the game. Our maps follow that style. Other principles: the hunter starts at the centre, central bases are riskier, and a wall in the middle of an entrance should leave 1-tile gaps beside it. The maps in [maps.md](maps.md) are our own.

## Community rules, turned into game rules

Players of these mods police problems by hand. We enforce them in the game instead.

| Community problem | Thornhold rule |
|---|---|
| More than two builders in one base | Placement refused (design 4.7) |
| Trapping the troll with buildings | No building near the Ravager (design 6) |
| Unclickable or vision-blocking structures | Everything is visible and clickable (design 3.3) |
| Stalling in unreachable spots | Blink only to own buildings; Shades never count (design 10) |
| Chained root and shield stacking | Snare diminishing returns (design 4.6) |
