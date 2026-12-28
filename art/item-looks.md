# How items and levels look

What every Fiend item and every upgrade looks like, so a player can read an enemy without opening the HUD. In the game since 2026-12-28, except the studs on the Fiend's items. How it was planned is in [refresh-plan.md](refresh-plan.md). Prices and stats live in [balance.md](../balance.md).

## The rule

**Every six levels a thing changes form. Inside a form, each level lights one more stud.**

| | Form 1 | Form 2 | Form 3 |
|---|---|---|---|
| Levels | 1–6 | 7–12 | 13–18 |
| Gnome buildings | Wood | Grey stone and brass | Dark iron, gold, ice crystal |
| Fiend items | Iron, leather, brass | Black steel, violet edges | Black steel, burning orange edges |

- **Form** is the big signal. It changes silhouette, material and colour, and must read at normal play zoom.
- **Studs** are the small signal: six sockets, one lit per level. They read when zoomed in. The exact level stays in the inspect panel.
- Walls and towers also gain a visible part at the third and fifth level of a form. So does the shoulder armour. Claws grow longer with every form.
- Things with only three levels (Market, Cart) change form at every level. So do Moles: each level has its own helmet.
- Violet and orange belong to the Fiend's gear, ice blue to Gnome crystal. Teal stays the owner colour on buildings.

## The Fiend

![The Fiend wearing each item](refresh/fiend-gear.png)

**With no items he is bare:** no hammer, no claw sheaths, no shoulder plates, no bracers, no boots. He keeps his horns, belt, loincloth, back spikes and tail. An armour or cloak covers the spikes, and a cloak covers the tail too. Since 2026-12-28 his body is Nightstalker (`art/nightstalker`). The picture above still shows an older one; [this sheet](fiend/gear.png) shows the items on him now.

| Item | What it gives | On the Fiend | How many show |
|---|---|---|---|
| Claw | Damage | War Claws: metal over his claws | 1: right hand. 2 or more: both |
| Bracers | Attack speed | Finned bracers on his forearms | The best pair |
| Armour | Damage reduction | Vest over chest, back and shoulders | The best one |
| Helmet | Regeneration | Helm with a green healing gem | The best one |
| Pauldron | Maximum health | Warrior's shoulder armour: a domed plate over smaller plates down the arm | 1 pauldron: one shoulder. 2 or more: both |
| Boots | Speed | Tall boots | The only pair |
| Cloak of Immunity | Longer spell immunity | Plum cape with gold clasps | The only one |
| Ring of Sight | Sight | Gold ring with an eye, on his left horn | The only one |

When he owns more claws or pauldrons than he can show, the highest levels show. Two different claws show as two different claws.

**Why a helm for regeneration:** your idea works best. The game camera looks down on his head, so the helm is the easiest item to see. The green gem says healing.

**Hardest to see:** the vest. From the front his head covers most of it, so it reaches over the shoulders and is pale tan in form 1. It reads best from behind.

![Full builds, today's animations and play size](refresh/fiend-forms.png)

## The Hound

![War Claws, first row](test-imp-4/items.png)

The Hound is one of three dogs who fight with their claws: [the models](hound-drafts/models.png). The first row, **War Claws**, is the chosen look. The sheet shows it on the old Demon, the game has it fitted to each dog. The Fiend gets the same look, fitted to his hands. The forms are in the table below. The sheet still says Blade and Gloves, the old names.

## Items form by form

![First and last level of each form](refresh/items.png)

| Item | Levels | Form 1 (1–6) | Form 2 (7–12) | Form 3 (13–14) |
|---|---|---|---|---|
| **Claw** | 14 | **Iron sheaths.** The orange claw tips stay visible | **Dark claws.** Longer, dark steel with violet edges | **Hellfire claws.** Long hooks, black with burning orange edges |
| **Armour** | 14 | **Leather vest.** Tan hide, dark straps, brass hem | **Dark plate.** Black breastplate, violet gem, back spikes | **Hellfire plate.** Same shape with orange trim and gem |
| **Boots** | 14 | **Leather boots.** Steel toe, brass cuff | **Dark boots.** Violet heel wings | **Hellfire boots.** Orange wings and glowing soles |
| **Pauldron** | 12 | **Steel shoulder armour.** Layered steel plates, brass ridge and rivets. Upright neck guard from 3, three spikes from 5 | **Dark shoulder armour.** Black plates, violet edges, one spike from the start. Neck guard from 9, three spikes from 11 | – |
| **Helmet** | 11 | **Healer's helm.** Iron cap, brass ridge, green gem | **Dark helm.** Cheek guards, large gem, row of green crystals | – |
| **Bracers** | 8 | **Iron bracers.** One small fin | **Dark bracers.** Violet rims, two long fins (levels 7–8) | – |
| **Ring of Sight** | 1 | Gold ring, one bone-white eye | – | – |
| **Cloak of Immunity** | 1 | Plum cape with a torn hem | – | – |

![Every shoulder armour level](refresh/shoulder-levels.png)

## Gnome buildings

![All forms at play size](refresh/in-play.png)

### Wall, 18 levels

| Levels | Name | Look |
|---|---|---|
| 1–6 | **Simple wall** | Sharpened logs around packed earth. Grows a little each level. Stone footing from 3, iron band from 5 |
| 7–12 | **Solid wall** | Grey stone blocks with four corner stones (today's model). Brass rim from 9, corner supports from 11 |
| 13–18 | **Great wall** | Tall dark iron fortress, gold rim, large banner. Ice crystals from 15, gold supports from 17, gold crown at 18 |

![Every wall level](refresh/wall-levels.png)

### Tower, 13 levels

| Levels | Name | Look |
|---|---|---|
| 1–6 | **Watch post** | Open timber frame with a small crystal. Grows a little each level. Stone base from 3, iron deck from 5 |
| 7–12 | **Crystal tower** | Round stone tower with a large crystal (today's model). Four small crystals from 9, gold ring from 11 |
| 13 | **Storm spire** | Slim black and gold spire with a huge crowned crystal. This level fires five times as fast, so it must stand out |

![Every tower level](refresh/tower-levels.png)

### Mint, 10 levels

| Levels | Name | Look |
|---|---|---|
| 1–6 | **Coin house** | Today's orange-roofed house with a big coin on top. One coin pile in front per level |
| 7–10 | **Grand mint** | Gold and red roof, two gold-capped pillars, a larger coin. One tall coin stack per level |

![Every mint level](refresh/mint-levels.png)

### Market, 3 levels

| Level | Name | Look |
|---|---|---|
| 1 | **Stall** | Open counter under a striped awning |
| 2 | **Market house** | Today's model |
| 3 | **Grand bazaar** | Market house with a gold dome and four corner towers |

![Every market level](refresh/market-levels.png)

### Deep Shaft, 8 levels

| Levels | Name | Look |
|---|---|---|
| 1 | **Test pit** | Today's hoist at one tile |
| 2–6 | **Shaft** | The same hoist at two tiles. One more gold nugget per level |
| 7–8 | **Deep mine** | Four tiles, iron frame, two buckets. More gold and a gold peak at 8 |

![Every shaft level](refresh/shaft-levels.png)

Burrow, Library, Lantern, Hall and Granary have one level, so they have one look.

## Units that come in levels

| Unit | Levels | Form 1 | Form 2 |
|---|---|---|---|
| **Sellsword** | 11 | Today's soldier, pale helmet (1–6) | **Champion:** gold helmet, tall red crest, dark shoulder plates, red cape (7–11) |

**Mole, 8 levels.** The body stays the same and the helmet tells the level. Each helmet has its own colour and outline from above, so no studs are needed.

| Level | Helmet | Seen from above |
|---|---|---|
| 1 | Knotted cloth | Pale, four small knots |
| 2 | Miner's helmet | Brass, lamp in front |
| 3 | Kettle hat | Wide grey disc |
| 4 | Horned helmet | Brown, two pale horns |
| 5 | Knight's helmet | Dark, red crest front to back |
| 6 | Drill helmet | Orange and steel rings, tall point |
| 7 | Emerald helmet | Black, ring of green crystals |
| 8 | Crown | Red cap in a gold crown |

The **Cart** has three sizes: plain wood (5 seats), iron side plates (10), gold hoops with a teal canopy (15).

![Sellsword](refresh/sellsword-levels.png)
![Mole](refresh/mole-levels.png)
![Cart](refresh/cart-levels.png)

## Rebrand models

The five models [rebrand.md](rebrand.md) asks for, next to today's.

![Old and new models](refresh/rebrand.png)
