# Fiends vs Gnomes: Balance Numbers

Values are **taken from the source map** (an old Probes vs Zealot version, see [research.md](research.md)) as a starting point, not yet playtested. Values marked * are our own, because the file does not show them. In code they live in one data file.

Units: distance in tiles, time in seconds, g = gold, C = crystal, "M" after a number = million. The source runs on game time; we treat its seconds as real seconds, which playtests must check.

## General

| Item | Value |
|---|---|
| Head start | 40 s (Gnomes +2 speed) |
| Time limit | none |
| Spirits and Hounds open | 5:00 |
| Damage reduction | `damage * (1 - reduction)` |

## Gnomes

| Item | Value |
|---|---|
| Health | 10, regenerates 1/s after 5 s unhit |
| Move speed | 3 |
| Vision* | 8 |
| Start | 30 g, 0 C |

### Mint (1 per Gnome, build or upgrade 5 s)

| Level | Upgrade cost | Gold/s | Health | Needs |
|---|---|---|---|---|
| 1 | free | 1 | 10 |  |
| 2 | 50 g | 2 | 20 | Wall 1 |
| 3 | 100 g | 4 | 40 | Wall 4 |
| 4 | 200 g | 8 | 80 | Market |
| 5 | 400 g | 16 | 160 | Wall 6 |
| 6 | 800 g, 32 C | 32 | 320 | Market 2 |
| 7 | 1,600 g, 64 C | 64 | 640 | Wall 9 |
| 8 | 3,200 g, 128 C | 128 | 1,280 | Wall 11 |
| 9 | 6,400 g, 256 C | 256 | 2,560 | Wall 12 |
| 10 | 12,800 g, 512 C | 512 | 5,120 | Wall 13 |

Gold cache left by selling a Mint, levels 2 to 10: 25, 50, 100, 200, 400, 800, 1,600, 3,200, 6,400 Fiend gold.

Rebuild delay on the spot of a destroyed building: 1 s.

### Walls (build 5 s, upgrade 4 s)

| Tier | Upgrade cost | Health | Damage reduction |
|---|---|---|---|
| 1 | 4 g | 50 | 0% |
| 2 | 8 g | 70 | 0% |
| 3 | 16 g | 110 | 0% |
| 4 | 32 g | 170 | 0% |
| 5 | 64 g | 210 | 0% |
| 6 | 128 g | 320 | 2% |
| 7 | 256 g | 640 | 4% |
| 8 | 512 g | 1,280 | 6% |
| 9 | 1,024 g | 2,560 | 8% |
| 10 | 2,048 g | 5,120 | 10% |
| 11 | 4,096 g, 32 C | 10,240 | 12% |
| 12 | 8,192 g, 64 C | 20,480 | 14% |
| 13 | 16,384 g, 128 C | 40,960 | 16% |
| 14 | 32,768 g, 256 C | 81,920 | 18% |
| 15 | 65,536 g, 516 C | 163,840 | 20% |
| 16 | 131,072 g, 1,020 C | 327,680 | 22% |
| 17 | 262,144 g, 2,024 C | 655,360 | 44% |
| 18 | 1 M g, 1 M C | 1.31072 M | 70% |

### Towers (build and upgrade 4 s, 40 health at every tier)

| Tier | Upgrade cost | Damage | Range | Seconds per shot | Needs |
|---|---|---|---|---|---|
| 1 | 16 g | 1 | 6 | 1 |  |
| 2 | 16 g | 2 | 6 | 1 |  |
| 3 | 32 g | 4 | 6 | 1 | Market |
| 4 | 64 g | 8 | 6 | 1 | Market |
| 5 | 128 g | 16 | 6 | 1 | Market 2 |
| 6 | 256 g | 32 | 7 | 1 | Market 2 |
| 7 | 512 g, 16 C | 64 | 7 | 1 | Market 3 |
| 8 | 1,024 g, 32 C | 128 | 7 | 1 | Market 3 |
| 9 | 2,048 g, 64 C | 400 | 7 | 1 | Market 3 |
| 10 | 4,096 g, 128 C | 700 | 8 | 1 | Library |
| 11 | 10,240 C | 40,960 | 9 | 1 | Library |
| 12 | 20,480 C | 160,000 | 10 | 1 | Library |
| 13 | 1 M g, 750,000 C | 262,135 | 11 | 0.2 | Library |

Crowding: -5% Mint rate per nearby allied Mint, -5% tower damage per nearby ally.

### Other buildings

| Building | Cost | Health |
|---|---|---|
| Market | 64 g | 20 |
| Market 2 | +256 g | 50 |
| Market 3 | +1,024 g | 120 |
| Library | 512 C | 200 |
| Mole Burrow | 256 g | 50 |
| Granary (+5 Mole limit, max 3) | 5 M g | |
| Sellsword Hall | 64 g | 20 |
| Watch Lantern (reveals within 10, sees 20) | 512 g* | 10 |

### Moles (limit 15, +5 per Granary)

A Mole takes the closest crystal within 26 tiles of its Burrow.

| Kind | Cost | Crystal/s (blue) |
|---|---|---|
| 1 | 512 g | 1/8 |
| 2 | 1,024 g | 1/4 |
| 3 | 2,048 g | 1/2 |
| 4 | 4,096 g | 1 |
| 5 | 20,480 g | 6 |
| 6 | 81,920 g | 36 |
| 7 | 262,144 g | 216 |
| 8 | 1 M g | 1,296 |

A gold crystal gives twice as much*.

### Deep Shafts

Built by a shaft builder (1 C, 8 health, trained at the Burrow in 5 s, used up, at most 5 at once) within 8 tiles of it.

| Level | Cost | Gold/s | Size |
|---|---|---|---|
| 1 | 32 C | 1 | 1x1 |
| 2 | 256 C | 8 | 2x2 |
| 3 | 1,024 C | 32 | 2x2 |
| 4 | 4,096 C | 128 | 2x2 |
| 5 | 16,384 C | 512 | 2x2 |
| 6 | 65,536 C | 2,048 | 2x2 |
| 7 | 262,144 C | 8,192 | 4x4 |
| 8 | 1 M C | 32,768 | 4x4 |

### Market trade

10 C costs 155 g and sells for 145 g at the start. Each purchase raises both prices by 5 g and each sale lowers them by 5 g. The buy price stops at 30 g and the sell price at 20 g. Holding Shift trades a bulk of 10 lots (100 C) at once: buy for `10 * price + 225`, sell for `10 * price - 325`. Below a price of 75 g, a bulk sale brings more than that, because no lot sells for less than 20 g.

### Sellswords (at most 10, one shot per second unless noted)

| Level | Cost | Health | Damage | Range |
|---|---|---|---|---|
| 1* | 128 g | 40 | 8 | 6 |
| 2 | 256 g | 80 | 16 | 6 |
| 3 | 512 g | 160 | 32* | 6* |
| 4 | 1,024 g, 16 C | 320 | 64 | 7 |
| 5 | 2,048 g, 48 C | 640 | 128 | 7 |
| 6 | 4,096 g, 112 C | 1,280 | 400 | 7 |
| 7 | 8,192 g, 240 C | 2,560 | 800* | 8 |
| 8 | 8,192 g, 10,480 C | 5,120 | 40,296 | 9 |
| 9 | 22,000 g, 41,500 C | 10,240 | 160,000 | 10 |
| 10 | 5 M g, 2 M C | 20,480 | 524,270 per 0.2 s | 13 |
| 11 | 10 M g, 2.5 M C | 100,000 + 100,000 shield | 3 x 524,270 per 0.2 s | 6 |

Carts: 5 seats 1,024 g (100 health), 10 seats 4,096 g (1,000), 15 seats 20,480 g (10,000).

Moles, Sellswords and shaft builders move at 10/3 tiles per second, Carts at 5.

### Abilities

| Ability | Cooldown | Effect |
|---|---|---|
| Snare | 45 | 1 s cast, projectile speed 10 tiles/s, radius 2, 4 s stun, range 6* |
| Surge | 50 | 1 s cast, +50% speed of one building for 4 s, range 10 |
| Barrier | 50 | 1 s cast*, lasts 6 s, range 6 |
| Ward | 45 | 1 s cast*, 6 s invulnerable building, range 6 |
| Blink | 20 | 1 s cast, range 8*, only to ground in vision |
| Long Blink | 60 | 1 s cast, any distance |
| Fleet | passive | +50% speed |
| Veil | 35 | instant, 10 s invisible, +50% speed |
| Rally | 60 | 3 s cast*, to an ally within 40 |

### Repair*

2.5% of max health per second for the first repairer, +1.25% for the second.

## Fiend

| Item | Value |
|---|---|
| Health | 500 |
| Damage | 5 |
| Seconds per attack | 1.5 |
| Move speed | 5.25 |
| Attack-move reach | 1.42 from his center to the edge of the target (0.71 × his size), same for a Hound |
| Vision* | 9 (16 on Drowned Reach) |
| Regeneration | 10% of max/s within 4 tiles of the Heartwell at Pit center* |
| Start | 40 gold, 0 crystal |
| Income | 1 gold per damage to buildings, plus 1 gold/s |
| Crystal | 1 per 64,000 gold, one way; Shift buys 10 at once (640,000 g) |

For both hunters, measure from the unit center. The Imp Bazaar counter is 2.5 tiles west and 4 north of Pit center. Trading requires staying in the Pit within 6.25 tiles of the counter. Spawn and Recall put the hunter center 3 tiles west and 2 south of Pit center, in both ranges.

Pit footprints use tile offsets from the center. Positive x points east and positive y points south.

| Prop | Center (x, y) | Width × depth |
|---|---|---|
| Heartwell | 0, 0 | 2 × 2 |
| Imp Bazaar | −2.5, −5 | 3 × 2 |
| Claw Rack | 2.5, −5 | 3 × 2 |
| Fang Vault | 5, −2 | 2 × 2 |

### Items (6 slots, sell for full price)

Prices double per step: tiers 1 to 8 cost 100 g to 12,800 g. Higher tiers cost crystal.

| Price | Claw (damage) | Pauldron (health) | Armour (reduction) | Helmet (health/s) | Bracers (attack speed) |
|---|---|---|---|---|---|
| 100 g | +2 | +250 | 9% | +6 | +20% |
| 200 g | +4 | +500 | 18% | +12 | +40% |
| 400 g | +8 | +1,000 | 27% | +24 | +80% |
| 800 g | +16 | +2,000 | 36% | +48 | +100% |
| 1,600 g | +32 | +4,000 | 45% | +96 | +150% |
| 3,200 g | +64 | +8,000 | 54% | +192 | +200% |
| 6,400 g | +128 | +16,000 | 63% | +384 | +300% |
| 12,800 g | +256 | +32,000 | 72% | +768 | +400% |
| 1 crystal | +1,280 | +160,000 | 92% | +3,840 |  |
| 2 crystal | +2,560 | +320,000 | 96% | +7,680 |  |
| 8 crystal | +10,240 | +471,000 | 98% | +20,480 |  |
| 32 crystal | +40,960 |  | 99% |  |  |
| 160 crystal | +61,440 |  | 99.5% |  |  |
| 512 crystal | +81,920 |  | 99.75% |  |  |

The top Pauldron (32 crystal) instead gives +471,000 health and the same again as a shield.

| Boots | Price | Speed | Extra spell immunity | Sight | Scan (radius, cooldown) |
|---|---|---|---|---|---|
| 1 | 200 g | +1.4 | 0 s | | |
| 2 | 400 g | +1.5 | 0.5 s | | |
| 3 | 800 g | +1.7 | 1 s | | |
| 4 | 1,600 g | +1.8 | 1.5 s | | |
| 5 | 3,200 g | +2.0 | 2 s | | |
| 6 | 6,400 g | +2.1 | 2.5 s | | |
| 7 | 12,800 g | +2.2 | 3 s | | |
| 8 | 1 crystal | +2.4 | 3.5 s | +3.5 | 13, 30 |
| 9 | 2 crystal | +2.5 | 4 s | +7 | 14, 30 |
| 10 | 8 crystal | +2.7 | 4.5 s | +7 | 15, 30 |
| 11 | 32 crystal | +2.8 | 5 s | +7 | 16, 30 |
| 12 | 128 crystal | +2.9 | 5.5 s | +7 | 19, 25 |
| 13 | 256 crystal | +3.1 | 6 s | +7 | 22, 20 |
| 14 | 512 crystal | +3.2 | 6.5 s | +7 | 25, 15 |

Scans take a 1 s cast*, reach the whole map and last 12 s. Trinkets: Ring of Sight 200 g (+7 sight), Cloak of Immunity 200 g (+3 s spell immunity).

### Abilities

| Ability | Cooldown | Effect |
|---|---|---|
| Recall | 180 | 1 s channel to the Pit |
| Prowl | 60 | instant, 10 s invisible, speed 7 (x4/3, also applied to boots) |
| Silent Claws | 30, 3 uses | instant, 15 s attacking while invisible |
| Spell immunity | passive | 6 s plus boots and cloak |

## After death

| Item | Value |
|---|---|
| Respawn | 60 s |
| Spirit | Same health, regeneration, speed and vision as a Gnome; spawns near Pit with 10 s stealth (no speed bonus) |
| Hex | 1 s targeted cast, -50% attack speed 6 s, range 6, cooldown 60 |
| Spirit Veil | 10 s, cooldown 45 |
| Surge | 1 s cast, +50% for 4 s, range 10, cooldown 50 |
| Haste | 1 s cast*, +50% speed for 10 s, cooldown 45 |
| Auras | radius 3, +10% tower damage, +10% harvest |
| Hound | At most 3; 350 health, speed 3.5, damage 5, 1.5 s per attack; Fiend's items and income rules |

## Solo playtest adjustments

These values are specific to the playable prototype.

- **Extra Fiend gold** when a Gnome dies during the hunt and another survives. A match that started with two Gnomes pays 200 gold per elimination. Three or more starting Gnomes pay 700. No reward on the final death or for retiring a Gnome with a practice shortcut. Building damage still pays one gold per point actually dealt.
- **Pack speed** gives each hunter +10% movement speed within six tiles of another allied hunter.
- **Spirit auras** each apply once, even when several Spirits are close. Veil and Haste do not multiply each other.
- **Carts** use a one-tile footprint, move at five tiles per second and jump up to ten tiles with a 15-second cooldown. Riders are protected until they leave or the cart breaks. The 10- and 15-seat carts currently offer extra durability since matches allow at most seven Gnomes.
- **Transfers** move 100 gold, 10 crystal or one Fiend crystal per action. They open after 10 seconds.
