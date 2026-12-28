import type { Object3D } from 'three'
import type { Point } from '../shared/model.ts'
import { TURN_RATE } from './consts.ts'

// The share of a turn made in this many game seconds.
export const turnEase = (seconds: number) => 1 - Math.exp(-seconds * TURN_RATE)

// Turns a body toward a direction, the short way round. Without one it finishes its last turn. An ease of 1 snaps.
export function turn(body: Object3D, to: Point | undefined, ease: number) {
  if (to) body.userData.yaw = Math.atan2(to.x, to.y)
  const left = (body.userData.yaw ?? body.rotation.y) - body.rotation.y
  body.rotation.y += Math.atan2(Math.sin(left), Math.cos(left)) * ease
}
