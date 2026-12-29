import { type Entity, type Point, type Snapshot, mid } from '../shared/model.ts'
import { TEXT } from '../shared/text.ts'
import { rate } from './figures.ts'

// The text over each building and Mole that paid between two snapshots. The simulation pays on every full second.
// For the Gnomes' side only: a hunter also holds old rates of buildings out of sight.
export function incomeTexts(previous: Snapshot, s: Snapshot): (Point & { id: number; label: string; kind: string })[] {
  if (s.hunter || Math.floor(s.t) <= Math.floor(previous.t)) return []
  // Moles of one seam stand on the same tile, so their text shows the sum.
  const paid = new Map<string, { unit: Entity; amount: number }>()
  for (const unit of s.units) {
    if (!unit.incomeRate) continue
    const spot = unit.x + ':' + unit.y
    paid.set(spot, { unit, amount: (paid.get(spot)?.amount ?? 0) + unit.incomeRate })
  }
  return [...paid.values()].map(({ unit, amount }) => ({
    ...mid(unit),
    id: unit.id,
    ...(unit.kind === 'Mole'
      ? { kind: 'crystalIncome', label: TEXT.combat.crystalIncome(rate(amount)) }
      : { kind: 'goldIncome', label: TEXT.combat.goldIncome(rate(amount)) }),
  }))
}
