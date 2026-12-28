import type * as T from 'three'
import type { Item } from '../shared/balance.ts'
import { LEVELS_PER_FORM } from './consts.ts'

// The bone each gear part hangs on. The side letter is added to the bone name.
const BONES: Record<string, string> = {
  Claw: 'Grip',
  Bracer: 'Elbow',
  Boots: 'Boot',
  Heart: 'Shoulder',
  Armour: 'Spine',
  Cloak: 'Spine',
  Salve: 'Head',
  Ring: 'Head',
  Helmet: 'Head',
}
// A gear node: its part, its form number and an optional side, as in Claw1L.
const PART = /^([A-Z][a-z]+)(\d)([LR]?)$/

// Both models are in the rest pose here, and `attach` keeps each part's place although the bones are turned.
export function wear(body: T.Object3D, gear: T.Object3D) {
  body.updateWorldMatrix(true, true)
  gear.updateWorldMatrix(true, true)
  for (const part of [...gear.children]) {
    const [, name, , side] = PART.exec(part.name)!
    body.getObjectByName(BONES[name] + side)!.attach(part)
    part.visible = false
  }
}

// Shows the parts the items earn, the best first. Only the best Bracers and Boots count on both sides.
export function equip(root: T.Object3D, items: Item[]) {
  const form = (name: string, nth = 0) => {
    const levels = items
      .filter((i) => i.name === name)
      .map((i) => i.level)
      .sort((a, b) => b - a)
    return levels[nth] ? Math.ceil(levels[nth] / LEVELS_PER_FORM) : 0
  }
  const worn = new Set([
    'Claw' + form('Claw') + 'R',
    'Claw' + form('Claw', 1) + 'L',
    // The model files keep the old names of the Pauldron and the Helmet: Helmet nodes are the mole's.
    'Heart' + form('Pauldron') + 'L',
    'Heart' + form('Pauldron', 1) + 'R',
    'Bracer' + form('Bracers') + 'R',
    'Bracer' + form('Bracers') + 'L',
    'Boots' + form('Boots') + 'R',
    'Boots' + form('Boots') + 'L',
    'Armour' + form('Armour'),
    'Cloak' + form('Cloak'),
    'Salve' + form('Helmet'),
    'Ring' + form('Ring'),
  ])
  root.traverse((node) => {
    const part = PART.exec(node.name)
    // Helmets belong to the mole and show by level, see models.ts.
    if (part && part[1] in BONES && part[1] !== 'Helmet') node.visible = worn.has(node.name)
    // Without this, his back spikes and tail would stick out through what he wears.
    if (node.name === 'Spikes') node.visible = !form('Armour') && !form('Cloak')
    if (node.name === 'Tail') node.visible = !form('Cloak')
  })
}
