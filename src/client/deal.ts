import { market } from '../shared/balance.ts'
import type { Entity, Snapshot } from '../shared/model.ts'

// Bought at a building, so they sound like buying, not building
export const trained = (a: Entity) => a.kind === 'Mole' || a.kind === 'Sellsword'
// Whether the player bought or sold something between two snapshots. Only what the server accepted shows here.
// Training a Builder or a cart is not told apart: the snapshot shows the Builder only once trained, and a cart has its own cue.
export function deal(s: Snapshot, last: Snapshot): 'buy' | 'sell' | undefined {
  const bag = s.role === last.role ? s.items.length - last.items.length : 0
  const gold = s.gold - last.gold,
    crystal = s.crystal - last.crystal
  // A demolished building pays when it goes. One that fell to a hit, or with its dead owner, pays nothing.
  const demolished =
    gold > 0 &&
    last.units.some(
      (a) =>
        a.owner === s.me &&
        a.demolishAt &&
        !s.units.some((b) => b.id === a.id) &&
        !s.hits.some((hit) => hit.id === a.id && hit.t > last.t),
    )
  // The market price moves for every Gnome, so a trade is the player's own only if gold and crystal moved too.
  // shortcut: mining that pays more than the lot on the same tick hides a trade, send trades by owner if players notice.
  const cheaper = s.price < last.price || (s.price === market.floor && last.price === market.floor)
  if (bag < 0 || demolished || (cheaper && gold > 0 && crystal < 0)) return 'sell'
  if (
    bag > 0 ||
    ((s.hunter || s.price > last.price) && gold < 0 && crystal > 0) ||
    s.units.some((a) => a.owner === s.me && trained(a) && !last.units.some((b) => b.id === a.id))
  )
    return 'buy'
}
