// THE DIRECTOR: one pure function of scroll progress (+ a live time layer)
// gives the paper its pose and the camera its shot. Plane and camera both read it.
// The live layer is where the reader plays: drag, click, steer.
import * as THREE from 'three'
import { simulate, sampleFlight, PLANE_SCALE, noise1, fbm1 } from './flightSim'
import { state, CH, sstep, foldAt, distanceAt, lin } from '../lib/journey'

export const flight = simulate()

// distance -> flight time (s is monotonic in the recording)
export function timeAtDistance(s) {
  const S = flight.samples
  if (s >= flight.length) {
    // after the slide stops, time keeps going to the end of the recording
    return flight.duration
  }
  let lo = 0, hi = S.length - 1
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (S[m].s < s) lo = m
    else hi = m
  }
  const a = S[lo], b = S[hi]
  const k = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0
  return a.t + (b.t - a.t) * k
}

export const pose = {
  pos: new THREE.Vector3(), // what you see
  base: new THREE.Vector3(), // what the camera follows (no steering, half the stunts)
  quat: new THREE.Quaternion(),
  fold: 1,
  flying: 0, // 0 presentation .. 1 in flight
  speed: 0,
  load: 1,
  gust: 0,
  yaw: 0,
  grounded: false,
  wind: new THREE.Vector3(),
  stunt: new THREE.Vector3(),
  s: 0,
  T: 0,
  boost: 0, // 0..1 after a click in flight
  flip: 0, // 0..1 progress of a playful flip in the studio
  steer: new THREE.Vector2(),
}

const smp = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), wind: new THREE.Vector3(), stunt: new THREE.Vector3() }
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
const UP = new THREE.Vector3(0, 1, 0)

// live interaction state
const live = { spin: 0, spinV: 0, lastClick: -10, flipStart: -10, sx: 0, sy: 0, svx: 0, svy: 0 }
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export function updatePose(p, time, dt) {
  dt = Math.min(dt || 0.016, 0.05)
  const fold = foldAt(p)
  pose.fold = fold
  const fly = p >= CH.takeoff[0] ? 1 : 0
  pose.flying = sstep(CH.takeoff[0], CH.takeoff[0] + 0.025, p)

  // ---- reader input ----
  const clicked = state.clickAt !== live.lastClick
  live.lastClick = state.clickAt
  const inHero = p < CH.unfold[0] + 0.01
  if (clicked && !fly && fold > 0.98 && time - live.flipStart > 1.2) live.flipStart = time
  // drag spins the paper in the studio, with inertia
  if (inHero && state.pointerDown) live.spinV += state.dragVX * 9 * dt
  live.spinV *= Math.exp(-dt * 2.2)
  live.spin += live.spinV * dt
  if (!inHero || !state.pointerDown) {
    // drift home to the nearest whole turn
    const home = Math.round(live.spin / (2 * Math.PI)) * 2 * Math.PI
    live.spin += (home - live.spin) * (1 - Math.exp(-dt * (inHero ? 0.6 : 3)))
  }
  const flipT = THREE.MathUtils.clamp((time - live.flipStart) / 1.15, 0, 1)
  pose.flip = flipT < 1 ? flipT : 0

  if (!fly) {
    // ---- presentation: hero, unfold, fold, turn ----
    const u = sstep(CH.hero[1], CH.unfold[1] - 0.01, p) // hero -> sheet
    qa.copy(Q_HERO).slerp(Q_SHEET, u)
    // while folding, the paper turns so each fold reads, then shows itself
    const f = lin(CH.fold[0], CH.fold[1], p)
    const fMid = sstep(0.32, 0.52, f) * (1 - sstep(0.72, 1, f))
    const fEnd = sstep(0.72, 1, f)
    if (fMid > 0) qa.slerp(Q_MID, fMid)
    if (fEnd > 0) { qb.copy(Q_MID).slerp(Q_DISPLAY, fEnd); qa.slerp(qb, fEnd) }
    // turn towards the camera and the open air
    const turn = sstep(CH.turn[0], CH.turn[1], p)
    if (turn > 0) qa.slerp(Q_START, turn)
    // the reader's spin, around the vertical
    qb.setFromAxisAngle(UP, live.spin)
    pose.quat.copy(qb).multiply(qa)

    // floating in still studio air
    const still = 1 - sstep(CH.turn[0] + 0.01, CH.turn[1], p)
    const fl = pose.flip ? easeIO(pose.flip) : 0
    const hop = pose.flip ? Math.sin(pose.flip * Math.PI) * 0.22 : 0
    pose.pos.set(
      Math.sin(time * 0.31) * 0.05 * still,
      Math.sin(time * 0.62) * 0.07 * still + 0.02 * Math.sin(time * 1.3) * still + hop,
      0,
    )
    pose.base.set(0, 0, 0)
    eul.set(
      (Math.sin(time * 0.53) * 0.04 + state.pointerSm.y * 0.22) * still,
      (Math.sin(time * 0.37) * 0.06 + state.pointerSm.x * 0.4) * still,
      (Math.sin(time * 0.71) * 0.04 - state.pointerSm.x * 0.16) * still - fl * Math.PI * 2,
      'YXZ',
    )
    qWobble.setFromEuler(eul)
    pose.quat.multiply(qWobble)
    pose.speed = 0
    pose.load = 1 + hop * 2
    pose.gust = 0.04 + Math.abs(live.spinV) * 0.05 + hop
    pose.yaw = 0
    pose.wind.set(0, 0, 0)
    pose.stunt.set(0, 0, 0)
    pose.grounded = false
    pose.T = 0
    pose.s = 0
    pose.boost *= Math.exp(-dt * 2)
    return pose
  }

  // ---- flight: the recorded physics, scrubbed by scroll ----
  const s = distanceAt(p, flight.length)
  const slideEnd = CH.landing[1] - 0.012
  pose.T = p >= slideEnd
    ? THREE.MathUtils.lerp(timeAtDistance(flight.length - 0.01), flight.duration, lin(slideEnd, CH.end[0] + 0.02, p))
    : timeAtDistance(s)
  sampleFlight(flight, pose.T, smp)
  pose.pos.copy(smp.pos)
  pose.quat.copy(smp.quat)
  pose.speed = smp.speed
  pose.load = smp.load
  pose.gust = smp.gust
  pose.yaw = smp.yaw
  pose.s = smp.s
  pose.wind.copy(smp.wind)
  pose.grounded = smp.grounded
  pose.stunt.copy(smp.stunt)
  // the camera rides the course; it follows only half of a stunt
  pose.base.copy(smp.pos).addScaledVector(smp.stunt, state.portrait ? -0.2 : -0.4)

  const airborne = pose.grounded ? 0 : sstep(0.3, 2.5, pose.T)
  const yaw = pose.yaw
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw)

  // the reader steers: the paper leans after the cursor (springy, banked)
  const steerOn = airborne * (state.touch ? 0 : 1) * (1 - sstep(0.86, 0.9, p))
  const tx = state.pointerSm.x * 1.1 * steerOn, ty = state.pointerSm.y * 0.55 * steerOn
  const k = 9, c = 5.2
  live.svx += ((tx - live.sx) * k - live.svx * c) * dt
  live.svy += ((ty - live.sy) * k - live.svy * c) * dt
  live.sx += live.svx * dt
  live.sy += live.svy * dt
  pose.steer.set(live.sx, live.sy)
  pose.pos.x += rx * live.sx
  pose.pos.z += rz * live.sx
  pose.pos.y += live.sy

  // a click is a gust from behind: surge, nose up, wings load
  if (clicked && airborne > 0.5) pose.boost = 1
  pose.boost *= Math.exp(-dt * 1.4)
  const b = pose.boost
  const surge = Math.sin(Math.min(1, (1 - b) * 1.3) * Math.PI) * b
  pose.pos.x += fx * surge * 1.2
  pose.pos.z += fz * surge * 1.2
  pose.pos.y += surge * 0.35

  // live air: turbulence keeps living while the reader pauses
  const kk = airborne * Math.min(1, 0.25 + pose.gust) * (state.mobile ? 0.9 : 1)
  pose.pos.x += fbm1(time * 0.45 + 3) * 0.08 * kk
  pose.pos.y += fbm1(time * 0.55 + 9) * 0.12 * kk
  eul.set(
    fbm1(time * 0.8 + 1) * 0.05 * kk + live.svy * -0.25 + b * 0.25,
    fbm1(time * 0.6 + 5) * 0.04 * kk - live.svx * 0.18,
    fbm1(time * 0.9 + 2) * 0.1 * kk - live.svx * 0.55 - live.sx * 0.12,
    'YXZ',
  )
  qWobble.setFromEuler(eul)
  pose.quat.multiply(qWobble)
  pose.load += b * 0.8 + Math.abs(live.svx) * 0.3
  pose.gust += b * 0.6
  // settled on the ground: a last tiny rock
  if (pose.grounded) {
    const settle = Math.exp(-Math.max(0, pose.T - (flight.duration - 2.2)) * 1.5)
    eul.set(0, 0, Math.sin(pose.T * 9) * 0.03 * settle, 'YXZ')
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
    const load = THREE.MathUtils.clamp(pose.load - 1, -0.6, 1.2)
    const gustN = fbm1(time * 2.1) * pose.gust
    const flutA = 0.005 + 0.0016 * v * (pose.grounded ? 0 : 1) + pose.boost * 0.012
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
