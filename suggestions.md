# Claude's suggestions (NOT part of the game)

**These are Claude's ideas for departing from Probes vs Zealot. None of them is adopted.** The rules of the game are in [game-design.md](game-design.md) and [balance.md](balance.md), which follow the original. Do not build anything from this file unless it is first moved into those documents.

| Suggestion | Why |
|---|---|
| A time limit, with Fiend damage rising near the end | The source has none, so a turtle match can go on forever |
| No building within 2 tiles of the Fiend | Stops it being trapped by buildings |
| 2 lives for the Fiend | One early mistake ends the match for everyone |

## Gameplay drafts: more choice, fewer ladders

All numbers below are first guesses, to be tuned with bot matches and playtests.

**The problem today**

- Five item lines rise together: each step costs twice as much and gives more of the same stat. The only question is which line to raise next.
- Everything sells for its full price, so no purchase is a commitment and no build has an identity.
- Every Fiend has the same abilities. Gnomes pick two at the start, then climb the wall and tower ladders like everyone else.
- game-design.md section 10 wants winners who "do not all buy the same things". The current shop gives them little reason to differ.

**What to keep:** the race between two doubling economies, gold for damage to buildings, 1-tile gaps, and stealth. These are what make the genre.

### Draft 1: Rank and Relics (shop rework)

Split raw power from play style.

- **Rank** replaces Quills, Wraps, Armour, Pauldrons and Helmets. It is one purchase that raises damage, health, armour and regeneration together, and its price doubles each time. It keeps the Fiend level with the walls and can't be sold.
- **Relics** change how the Fiend plays. There are 12, he carries 4, and they sell for 75%. Their effects are percentages or rules, so an early relic is still good late.
- Boots stay as a separate slot, cut from 14 to 3: speed, spell immunity or Scan.

| Breaker | Hunter | Survivor |
|---|---|---|
| **Ram Horn:** the first hit after 4 s without attacking deals 4x to a building | **Blood Scent:** a Gnome you hit stays visible to you for 6 s | **Carrion Heart:** survive one lethal hit at 20% health, then the relic is gone |
| **Splinter Claws:** hits splash 40% to touching buildings | **Night Cloak:** a kill resets Prowl | **Tower Eater:** destroying a tower heals 10% |
| **Greed Maw:** +30% gold from buildings, -20% damage | **Long Arms:** +1 reach, enough to hit a Gnome hiding behind a wall | **Thick Skull:** Snare slows you instead of stunning you |
| **Rust Breath:** walls you hit lose their damage reduction for 5 s | **Pit Door:** Recall can return you to where you left | **Stone Hide:** 40% less damage while you are not attacking |

- **Choices it creates:** Rank now or a relic now? Break the rich base, or hunt the weak player? What does this group of Gnomes force me to buy?
- **Gnome answer:** relics show on the Fiend's body, so Gnomes can scout the build and react.
- **Risk:** one relic set may beat all others. Rank and relics need separate tuning.
- **Size:** medium. Shop, balance data, bot buying, about 12 worn models.

### Draft 2: Evolutions (Fiend classes)

The Fiend starts plain and evolves twice during the match. Each evolution is permanent and changes his body, one ability and one weakness.

| First form | Gains | Weakness | Second form (pick one) |
|---|---|---|---|
| **Stalker** | Pounce: leap 5 tiles over a wall, with a visible wind-up | -25% health | **Phantom** (longer stealth) or **Ripper** (chain leaps on kills) |
| **Ravager** | Charge: run in a line and smash the first building hit | Slow to turn, no Prowl | **Siegebeast** (hits splash) or **Juggernaut** (can't be stunned while charging) |
| **Hexer** | Curse: switch off one tower for 5 s | -30% claw damage | **Plaguebringer** (curse spreads) or **Broodmother** (spawns small imps that scout) |

- **How he evolves:** by a Feed bar filled by damage and kills. Gnomes can see the bar, so they know when a power spike is coming.
- **Choices it creates:** match the form to the map and the enemy bases. Gnomes adapt: spread towers against Hexer, build double walls against Stalker.
- **Risk:** Pounce breaks the rule that walls stop the Fiend. It needs a long wind-up, a long cooldown and a minimum landing space.
- **Size:** large. Up to nine bodies with animations, new abilities, bots that use each form.

### Draft 3: Pacts (talents for everyone)

At 2:00, 5:00, 9:00 and 14:00 every player picks 1 of 3 talents. Picks are free and permanent, and the game doesn't pause.

| Time | Fiend examples | Gnome examples |
|---|---|---|
| 2:00 | Prowl lasts longer / Scan early / more gold from walls | Faster building / faster running / cheaper Moles |
| 5:00 | Attacks slow / heal on building kills / second Silent Claws set | Repair at range / walls hurt the attacker / towers see further |
| 9:00 | Recall in half the time / hits mark Gnomes / immunity lasts longer | Snare hits a larger area / move one building / share your Mint bonus |
| 14:00 | One large upgrade to an earlier pick | One large upgrade to an earlier pick |

- **Choices it creates:** a plan over the match, and roles inside the Gnome team (builder, medic, trapper, banker).
- **Helps the player who is behind:** talents come with time, not gold.
- **Risk:** the doubling ladders stay, so on its own this adds flavour without fixing the shop. Reading three options mid-chase is hard, so picks must wait until the player is ready.
- **Size:** medium. One talent system for both sides, many small effects, little new art.

### Draft 4: Branching towers and walls (Gnome depth)

Shorten the ladders and add a choice on the way. At tower tiers 3 and 7, and at wall tier 6, the owner picks a branch.

| Building | Branches |
|---|---|
| **Tower, tier 3** | **Frost:** half damage, slows. **Ballista:** +3 range, slow shots that can be dodged. **Ember:** short range, more damage the longer it fires at one target |
| **Tower, tier 7** | One upgrade of the chosen branch, such as Frost freezing after 5 hits |
| **Wall, tier 6** | **Thorn:** returns damage. **Mud:** cheaper and quicker to repair. **Hollow:** pays the Fiend only half gold |

- **Choices it creates:** base layout matters more than tier. Mixed towers beat ten of the same, and neighbours can specialise.
- **Fiend answer:** Ember loses its charge when he steps out, Ballista is weak up close, Frost barely hurts.
- **Risk:** only the Gnomes get deeper. Pair it with Draft 1 or 2.
- **Size:** medium. Tower logic, new projectiles and models, bot build choices.

### Draft 5: Moonrise (a reason to leave home)

Every 3 minutes something appears in the open lanes, announced 30 s ahead to both sides.

| Event | Gnomes get | Fiend gets |
|---|---|---|
| **Fallen Star:** channel 8 s to claim it | Crystal for the whole team | One free relic, or a large pile of gold |
| **Old Bell:** ring it | Shows the Fiend for 10 s | Shows every Gnome outside a plot for 10 s |
| **Wandering Trader:** walks a visible route | One-use tools: decoy Gnome, smoke bomb, spring trap | One-use tools: false footsteps, tower jammer |

- **Choices it creates:** go, or stay and build? Send one Gnome as bait? Does the Fiend contest it, or raid the empty base?
- **Skill it adds:** movement, timing, dodging and bluffing, instead of waiting behind a wall.
- **Risk:** Gnomes die in two hits, so the reward must be worth it, and turtling must stay possible but slower.
- **Size:** medium. Events on the map, bot decisions, a few models.

### Recommendation

1. **Draft 1 first.** It fixes the shop directly, and its split between power and style makes every later draft easier to balance.
2. **Then Draft 4,** so Gnomes get choices that answer the relics.
3. **Then Draft 5,** if matches still feel like waiting behind walls.

Draft 2 is the most exciting and the most expensive. A cheap test is to give each relic family in Draft 1 a bonus for wearing three, and turn those bonuses into forms if players like them. Draft 3 is the alternative to Draft 2: running both would give the Fiend too many systems.
