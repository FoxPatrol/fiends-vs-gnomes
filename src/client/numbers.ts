import { distance, hunter, mid, type BuildingHit, type Snapshot } from '../shared/model.ts'
import { TEXT } from '../shared/text.ts'
import { incomeTexts } from './income.ts'
import { ctx } from './paint.ts'
import { EVENT_COLOR, EVENT_COLORS, HIT_FLASH_COLOR, WORK } from './consts.ts'
import { contactDelay } from './struck.ts'
import type { Board } from './board.ts'

// Floating damage and event numbers. They live on one Board, so a new map starts empty.
export class Numbers {
  numbers: (BuildingHit & { born: number })[] = []
  eventNumbers: {
    id: number
    x: number
    y: number
    label: string
    kind: string
    entityId?: number
    born: number
    payer?: number
  }[] = []
  private seenEvents = new Set<number>()
  // Queues the hits and events that are new since the previous snapshot.
  impacts(previous: Snapshot | undefined, s: Snapshot) {
    if (!previous || s.t < previous.t) {
      this.numbers = []
      this.eventNumbers = []
      this.seenEvents.clear()
      return
    }
    const born = performance.now(),
      contact = born + contactDelay(s) * 1000
    for (const hit of s.hits)
      if (
        hit.t > previous.t &&
        !s.events.some(
          (event) =>
            event.kind === 'damage' && event.t === hit.t && Math.hypot(event.x - hit.x, event.y - hit.y) < 0.05,
        )
      )
        this.numbers.push({ ...hit, born: contact })
    for (const event of s.events) {
      if (!this.seenEvents.has(event.id) && event.t >= previous.t - 0.1) {
        // Only hunters hurt what is not a hunter, so that number waits for the claws. A killed hunter is only in `previous`.
        const units = [...previous.units, ...s.units]
        const clawed = event.kind === 'damage' && !units.some((a) => a.id === event.entityId && hunter(a))
        this.eventNumbers.push({ ...event, label: event.text, born: clawed ? contact : born })
      }
      this.seenEvents.add(event.id)
    }
    for (const n of incomeTexts(previous, s)) this.eventNumbers.push({ ...n, payer: n.id, born })
    if (this.seenEvents.size > 2000) this.seenEvents = new Set(s.events.map((event) => event.id))
  }
  // Floats each number up and fades it out, stacking the ones that land on the same spot.
  draw(board: Board, now: number) {
    if (!this.numbers.length && !this.eventNumbers.length) return
    this.numbers = this.numbers.filter((n) => now - n.born < 1800)
    this.eventNumbers = this.eventNumbers.filter((n) => now - n.born < 1800)
    const heights = new Map<number, number>()
    ctx.save()
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 4
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i],
        age = (now - n.born) / 1800
      if (age < 0) continue
      const pt = board.screen(n)
      const y = Math.min(pt.y - n.lift * board.zoom - 23 - age * 72, (heights.get(n.id) ?? Infinity) - 23)
      heights.set(n.id, y)
      const value = n.amount >= 10 ? Math.round(n.amount) : Number(n.amount.toFixed(1)) || '<0.1'
      const label = '−' + value
      const stackHeight = pt.y - n.lift * board.zoom - y
      if (stackHeight > 130) continue
      ctx.globalAlpha = Math.min(1, (1 - age) * 3.25, (130 - stackHeight) / 40)
      ctx.font = 'bold ' + Math.round(18 + 5 * Math.max(0, 1 - age * 7)) + 'px system-ui'
      ctx.strokeStyle = '#2d100e'
      ctx.fillStyle = age < 0.13 ? HIT_FLASH_COLOR : EVENT_COLOR
      ctx.strokeText(label, pt.x, y)
      ctx.fillText(label, pt.x, y)
    }
    const eventStacks = new Map<string, number>()
    for (let i = this.eventNumbers.length - 1; i >= 0; i--) {
      const n = this.eventNumbers[i],
        age = (now - n.born) / 1800,
        pt = board.screen(n)
      if (age < 0) continue
      const cell = Math.round(n.x * 2) + ':' + Math.round(n.y * 2)
      const stack = eventStacks.get(cell) ?? 0
      // Income comes every second: stacking it would make the older number jump.
      if (n.payer === undefined) eventStacks.set(cell, stack + 1)
      const units = board.state?.units
      const unit = units?.find((a) => a.id === n.payer) ?? units?.find((a) => distance(mid(a), n) < 1.5)
      const top = unit ? Math.max(unit.size * 0.65, board.models.top(unit.id) * 0.8) * board.zoom : 24
      const y = pt.y - top - 22 - age * 58 - stack * 19
      ctx.globalAlpha = Math.min(1, (1 - age) * 2.8)
      ctx.font = 'bold 15px system-ui'
      ctx.strokeStyle = '#172027'
      ctx.fillStyle = EVENT_COLORS[n.kind] ?? EVENT_COLOR
      ctx.strokeText(n.label, pt.x, y)
      ctx.fillText(n.label, pt.x, y)
      // Only a completed demolition has a building ID on its refund.
      if (n.kind === 'sell' && n.entityId !== undefined) {
        const size = WORK.signSize + WORK.signPop * Math.max(0, 1 - age * WORK.popSpeed)
        const baseline = pt.y + WORK.signOffset - age * WORK.signRise
        ctx.save()
        ctx.font = '900 ' + Math.round(size) + 'px system-ui'
        ctx.lineWidth = WORK.outline
        ctx.strokeStyle = '#512d11'
        ctx.strokeText(TEXT.board.saleSymbol, pt.x, baseline)
        ctx.fillText(TEXT.board.saleSymbol, pt.x, baseline)
        ctx.restore()
      }
    }
    ctx.restore()
  }
}
