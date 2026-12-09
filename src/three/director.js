// THE DIRECTOR: one pure function of scroll progress (+ a live time layer)
// gives the paper its pose and the camera its shot. Plane and camera both read it.
import * as THREE from 'three'
import { simulate, sampleFlight, PLANE_SCALE, noise1, fbm1 } from './flightSim'
import { state, CH, sstep, foldAt, flightAt } from '../lib/journey'

export const flight = simulate()

export const pose = {
  pos: new THREE.Vector3(),
  quat: new THREE.Quaternion(),
  fold: 1,
  flying: 0, // 0 presentation .. 1 in flight
  speed: 0,
  load: 1,
  gust: 0,
  yaw: 0,
  grounded: false,
  wind: new THREE.Vector3(),
  s: 0,
  T: 0,
}

const smp = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), wind: new THREE.Vector3() }
const start = sampleFlight(flight, 0, { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), wind: new THREE.Vector3() })

const E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'))
// hero: nose pointing up-right, seen from the side, a little banked
const Q_HERO = E(0.3, -1.05, -0.2)
// sheet facing the camera, nose up
const Q_SHEET = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.18, 0.0, 0.08, 'XYZ'))
// mid-fold: tilted three-quarter so the creases read
const Q_MID = E(0.62, -0.5, -0.06)
// finished plane: three-quarter display
const Q_DISPLAY = E(0.18, -0.75, -0.1)
const Q_START = start.quat.clone()
// the studio "stage" is turned so the camera sits at the plane's front right
export const STAGE_YAW = (150 * Math.PI) / 180
const Q_STAGE = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), STAGE_YAW)
;[Q_HERO, Q_SHEET, Q_MID, Q_DISPLAY].forEach((q) => q.premultiply(Q_STAGE))

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qWobble = new THREE.Quaternion()
const eul = new THREE.Euler()

export function updatePose(p, time) {
  const fold = foldAt(p)
  pose.fold = fold
  const fly = p >= CH.takeoff[0] ? 1 : 0
  pose.flying = sstep(CH.takeoff[0], CH.takeoff[0] + 0.03, p)

  if (!fly) {
    // ---- presentation: hero, unfold, fold, turn ----
    const u = sstep(CH.hero[1], CH.unfold[1] - 0.01, p) // hero -> sheet
    qa.copy(Q_HERO).slerp(Q_SHEET, u)
    // while folding, the paper turns so each fold reads, then shows itself
    const fMid = sstep(CH.fold[0] + 0.07, CH.fold[0] + 0.12, p) * (1 - sstep(CH.fold[0] + 0.16, CH.fold[1], p))
    const fEnd = sstep(CH.fold[0] + 0.16, CH.fold[1], p)
    if (fMid > 0) qa.slerp(Q_MID, fMid)
    if (fEnd > 0) { qb.copy(Q_MID).slerp(Q_DISPLAY, fEnd); qa.slerp(qb, fEnd) }
    // turn towards the camera and the open air
    const turn = sstep(CH.turn[0], CH.turn[1], p)
    if (turn > 0) qa.slerp(Q_START, turn)
    pose.quat.copy(qa)

    // floating in still studio air
    const still = 1 - sstep(CH.turn[0] + 0.01, CH.turn[1], p)
    pose.pos.set(
      Math.sin(time * 0.31) * 0.05 * still,
      Math.sin(time * 0.62) * 0.07 * still + 0.02 * Math.sin(time * 1.3) * still,
      0,
    )
    eul.set(
      (Math.sin(time * 0.53) * 0.04 + state.pointerSm.y * 0.16) * still,
      (Math.sin(time * 0.37) * 0.06 + state.pointerSm.x * 0.32) * still,
      (Math.sin(time * 0.71) * 0.04 - state.pointerSm.x * 0.1) * still,
      'YXZ',
    )
    qWobble.setFromEuler(eul)
    pose.quat.multiply(qWobble)
    pose.speed = 0
    pose.load = 1
    pose.gust = 0.04
    pose.yaw = 0
    pose.wind.set(0, 0, 0)
    pose.grounded = false
    pose.T = 0
    pose.s = 0
    return pose
  }

  // ---- flight: the recorded physics, scrubbed by scroll ----
  const T = flightAt(p) * flight.duration
  pose.T = T
  sampleFlight(flight, T, smp)
  pose.pos.copy(smp.pos)
  pose.quat.copy(smp.quat)
  pose.speed = smp.speed
  pose.load = smp.load
  pose.gust = smp.gust
  pose.yaw = smp.yaw
  pose.s = smp.s
  pose.wind.copy(smp.wind)
  pose.grounded = smp.grounded

  // live air: turbulence keeps living while the reader pauses
  const air = pose.grounded ? 0 : sstep(0.3, 2.5, T) * Math.min(1, 0.25 + pose.gust)
  const k = air * (state.mobile ? 0.9 : 1)
  pose.pos.x += fbm1(time * 0.45 + 3) * 0.06 * k
  pose.pos.y += fbm1(time * 0.55 + 9) * 0.09 * k
  eul.set(fbm1(time * 0.8 + 1) * 0.05 * k, fbm1(time * 0.6 + 5) * 0.04 * k, fbm1(time * 0.9 + 2) * 0.1 * k, 'YXZ')
  qWobble.setFromEuler(eul)
  pose.quat.multiply(qWobble)
  // settled on the ground: a last tiny rock
  if (pose.grounded) {
    const settle = Math.exp(-Math.max(0, T - (flight.duration - 2.2)) * 1.5)
    eul.set(0, 0, Math.sin(T * 9) * 0.03 * settle, 'YXZ')
    qWobble.setFromEuler(eul)
    pose.quat.multiply(qWobble)
  }
  return pose
}

// ---------------- paper deformation (model space) ----------------
// X = span, Y = up, Z = towards the tail; geometry is in fold units (len ~2.86)
export function makeDeformer() {
  let time = 0
  const fn = (P, n) => {
    const f = pose.fold
    const flat = 1 - sstep(0, 0.3, f)
    const done = sstep(0.95, 1, f)
    const v = pose.speed
    const air = done * (pose.grounded ? 0.05 : 1)
    const load = THREE.MathUtils.clamp(pose.load - 1, -0.6, 0.8)
    const gustN = fbm1(time * 2.1) * pose.gust
    const flutA = 0.005 + 0.0016 * v * (pose.grounded ? 0 : 1)
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
      if (flat > 0.001) {
        // a floating sheet breathes in slow waves
        P[i * 3 + 1] += flat * (0.035 * Math.sin(1.6 * x + time * 1.1) * Math.cos(0.9 * z + time * 0.7) + 0.02 * Math.sin(z * 1.3 - time * 0.9))
      }
      if (air > 0.001) {
        const ax = Math.abs(x) / 0.73
        if (ax > 0.06) {
          const tail = THREE.MathUtils.clamp((z + 1.43) / 2.86, 0, 1)
          // wings flex up under load and gusts, the trailing edge flutters
          const bend = ax * ax * (0.05 * load + 0.04 * gustN)
          const flut = flutA * Math.sin(time * 26 + z * 7 + x * 3) * ax * tail * tail
          P[i * 3 + 1] = y + air * (bend + flut + 0.012 * ax * Math.sin(time * 1.7 + 1.3))
        }
        // nose breathes a hair
        if (z < -1.0) P[i * 3 + 1] += air * 0.004 * Math.sin(time * 5.3) * (-z - 1.0)
      }
    }
  }
  fn.setTime = (t) => (time = t)
  return fn
}

export { PLANE_SCALE, noise1 }
