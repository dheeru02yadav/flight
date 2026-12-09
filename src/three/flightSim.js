// LIGHTWEIGHT FLIGHT PHYSICS
// A paper glider as a point mass with lift, drag, gravity, wind and a gentle
// "pilot" (the hand that threw it): pitch keeps it near the intended height,
// bank steers it back towards the course when the wind pushes it away.
// The whole flight is simulated once at a fixed step, then the scroll scrubs
// through the recorded flight, so scrolling backwards replays it exactly.
import * as THREE from 'three'

export const GROUND_Y = -1.25
export const PLANE_SCALE = 0.42
export const REST_LIFT = 0.21 * PLANE_SCALE + 0.004 // keel height above ground at rest

// course in plan view (x, z): leaves the studio, sways, comes home
const COURSE = [
  [0, 0], [0.4, -14], [3, -40], [9, -80], [4, -125], [-8, -170], [-14, -215], [-6, -262],
  [8, -310], [12, -355], [4, -400], [-4, -440], [-14, -485], [-18, -530], [-8, -575], [6, -620],
  [10, -665], [6, -705], [4, -740], [3.5, -780], [3.4, -830],
]
// intended height against distance flown
const HEIGHT = [
  [0, 0], [10, 0.6], [30, 3.5], [70, 9], [120, 13], [190, 15.5], [260, 16], [320, 13],
  [380, 11.5], [440, 13], [520, 13.5], [600, 10], [650, 5], [685, 1.8], [712, 0.1], [728, GROUND_Y + REST_LIFT],
  [900, GROUND_Y + REST_LIFT],
]

const lerpTable = (tab, s) => {
  if (s <= tab[0][0]) return tab[0][1]
  for (let i = 1; i < tab.length; i++) {
    if (s <= tab[i][0]) {
      const t = (s - tab[i - 1][0]) / (tab[i][0] - tab[i - 1][0])
      const e = t * t * (3 - 2 * t)
      return tab[i - 1][1] + (tab[i][1] - tab[i - 1][1]) * e
    }
  }
  return tab[tab.length - 1][1]
}

// deterministic smooth noise
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
export const noise1 = (x) => {
  const i = Math.floor(x), f = x - i
  const u = f * f * (3 - 2 * f)
  return (hash(i) * (1 - u) + hash(i + 1) * u) * 2 - 1
}
export const fbm1 = (x) => noise1(x) * 0.6 + noise1(x * 2.13 + 7.1) * 0.28 + noise1(x * 4.7 + 3.3) * 0.12

// WIND ZONES along the course (distance flown)
// calm studio air -> gentle side wind -> strong rising air over the peaks
// -> warm sunset thermals -> dying evening breeze
export const WIND_ZONES = [
  { s: 0, side: 0, up: 0, gust: 0.05, name: 'calm' },
  { s: 40, side: 0.2, up: 0.6, gust: 0.25, name: 'calm' },
  { s: 110, side: 1.6, up: 0.5, gust: 0.6, name: 'side wind' },
  { s: 190, side: 0.7, up: 1.9, gust: 0.8, name: 'updraft' },
  { s: 290, side: -0.5, up: 1.0, gust: 0.7, name: 'thermals' },
  { s: 400, side: -0.3, up: 0.6, gust: 0.45, name: 'thermals' },
  { s: 470, side: 0.4, up: 0.5, gust: 0.3, name: 'night air' },
  { s: 600, side: 0.2, up: 0.3, gust: 0.25, name: 'night air' },
  { s: 680, side: 0, up: 0, gust: 0.06, name: 'morning calm' },
]
export function windAt(s, t, out = new THREE.Vector3()) {
  let a = WIND_ZONES[0], b = WIND_ZONES[WIND_ZONES.length - 1]
  for (let i = 1; i < WIND_ZONES.length; i++) {
    if (s < WIND_ZONES[i].s) { a = WIND_ZONES[i - 1]; b = WIND_ZONES[i]; break }
    a = b = WIND_ZONES[i]
  }
  const k = a === b ? 0 : THREE.MathUtils.smoothstep(s, a.s, b.s)
  const side = a.side + (b.side - a.side) * k
  const up = a.up + (b.up - a.up) * k
  const gust = a.gust + (b.gust - a.gust) * k
  // thermal bubbles: rising columns you fly through
  const thermal = Math.max(0, Math.sin(s * 0.045)) ** 3 * up * 0.9
  out.set(
    side + gust * fbm1(t * 0.7 + 11),
    up * 0.55 + thermal + gust * 0.8 * fbm1(t * 0.9 + 3),
    gust * 0.5 * fbm1(t * 0.5 + 27),
  )
  return { wind: out, strength: gust + Math.abs(side) * 0.3 + up * 0.25 }
}

// course helpers
const coursePts = COURSE.map(([x, z]) => new THREE.Vector3(x, 0, z))
const curve = new THREE.CatmullRomCurve3(coursePts, false, 'centripetal')
const curveLen = curve.getLength()

export function simulate() {
  const DT = 1 / 120, REC = 1 / 60
  const g = 3.4
  const kL = 0.16, kD = 0.16
  const pos = new THREE.Vector3(0, 0, 0)
  const vel = new THREE.Vector3(0, 0, -0.35)
  let s = 0, t = 0, bank = 0, aoa = 0.06, iErr = 0, grounded = false, restT = 0
  const samples = []
  const fwd = new THREE.Vector3(), up = new THREE.Vector3(), right = new THREE.Vector3()
  const air = new THREE.Vector3(), lift = new THREE.Vector3(), tmp = new THREE.Vector3()
  const m = new THREE.Matrix4(), q = new THREE.Quaternion()
  let recAcc = 0
  let pitchSm = 0
  while (t < 140) {
    const { wind, strength } = windAt(s, t)
    // the air mass that carries the paper: rising currents follow the course
    const hT0 = lerpTable(HEIGHT, s)
    const carry = THREE.MathUtils.smoothstep(s, 6, 30) * (1 - THREE.MathUtils.smoothstep(s, 640, 690))
    wind.y += carry * THREE.MathUtils.clamp(1.15 + (hT0 - pos.y) * 0.45 - (vel.y - wind.y) * 0.15, -1.2, 3.4)
    // wind fades in after the push, and dies when we are near the ground
    const nearGround = THREE.MathUtils.clamp((pos.y - GROUND_Y) / 4, 0, 1)
    wind.multiplyScalar(THREE.MathUtils.smoothstep(t, 1.0, 4.0) * (0.25 + 0.75 * nearGround))
    air.copy(vel).sub(wind)
    const v = Math.max(air.length(), 0.01)
    fwd.copy(air).divideScalar(v)

    // ---- the pilot ----
    // course tracking: aim at a point a little ahead on the course
    const u = THREE.MathUtils.clamp((s + 16) / curveLen, 0, 1)
    const aim = curve.getPointAt(u)
    const toAim = tmp.set(aim.x - pos.x, 0, aim.z - pos.z).normalize()
    const hdg = Math.atan2(-vel.x, -vel.z)
    const hdgAim = Math.atan2(-toAim.x, -toAim.z)
    let err = hdgAim - hdg
    err = Math.atan2(Math.sin(err), Math.cos(err))
    const bankCmd = THREE.MathUtils.clamp(err * 2.4, -0.55, 0.55) * (grounded ? 0 : 1)
    bank += (bankCmd - bank) * Math.min(1, DT * 1.6)
    // height keeping
    const hT = lerpTable(HEIGHT, s)
    const vzCmd = THREE.MathUtils.clamp((hT - pos.y) * 0.55, -2.6, 2.2)
    const e = vzCmd - vel.y
    iErr = THREE.MathUtils.clamp(iErr + e * DT, -1.5, 1.5)
    const minSpeed = 4.2
    let aoaCmd = 0.055 + e * 0.05 + iErr * 0.035
    if (v < minSpeed) aoaCmd = Math.min(aoaCmd, 0.04 - (minSpeed - v) * 0.05) // stall protection
    // landing: nose comes up, the paper bleeds its speed
    const flare = s > 610 ? THREE.MathUtils.clamp(1 - (pos.y - GROUND_Y) / 6, 0, 1) : 0
    aoaCmd += flare * 0.16
    aoaCmd = THREE.MathUtils.clamp(aoaCmd, -0.05, 0.2 + flare * 0.15)
    aoa += (aoaCmd - aoa) * Math.min(1, DT * 3)

    // ---- forces ----
    const F = new THREE.Vector3(0, -g, 0)
    // the push: a hand throw at the start
    const push = THREE.MathUtils.smoothstep(t, 0.15, 0.55) * (1 - THREE.MathUtils.smoothstep(t, 0.9, 1.6))
    const hd = new THREE.Vector3(-Math.sin(hdg), 0, -Math.cos(hdg))
    F.addScaledVector(hd, push * 16)
    F.y += push * 1.5
    // before the push the paper hangs in the studio air
    F.y += g * (1 - THREE.MathUtils.smoothstep(t, 0.4, 1.6))
    // lift: perpendicular to the air flow, tilted by bank
    right.crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize()
    up.crossVectors(right, fwd).normalize()
    lift.copy(up).applyAxisAngle(fwd, -bank)
    const CL = 0.12 + aoa * 5.2
    const liftMag = kL * v * v * CL * (grounded ? 0 : 1)
    F.addScaledVector(lift, liftMag)
    const CD = 0.03 + 0.22 * CL * CL + (s > 610 ? 0.12 * THREE.MathUtils.smoothstep(s, 610, 690) : 0)
    F.addScaledVector(fwd, -kD * v * v * CD)

    // ---- ground ----
    const floor = GROUND_Y + REST_LIFT
    if (pos.y <= floor && s > 560) {
      pos.y = floor
      if (vel.y < 0) vel.y *= -0.12
      grounded = true
      F.y = Math.max(F.y, 0)
      // paper skids on the keel
      const vh = Math.hypot(vel.x, vel.z)
      if (vh > 0.001) {
        const fr = Math.min(vh / DT, 4.5 + vh * 1.6)
        F.x -= (vel.x / vh) * fr
        F.z -= (vel.z / vh) * fr
      }
    }
    vel.addScaledVector(F, DT)
    pos.addScaledVector(vel, DT)
    if (grounded && pos.y < floor) pos.y = floor
    const step = Math.hypot(vel.x, vel.z) * DT
    s += step
    t += DT

    // ---- orientation ----
    const speedH = Math.hypot(vel.x, vel.z)
    const groundBlend = THREE.MathUtils.clamp(1 - (pos.y - floor) / 0.9, 0, 1)
    let pitch = Math.atan2(vel.y, Math.max(speedH, 0.3)) + aoa * 0.9
    // flare: nose comes up just before touchdown, then settles level
    if (s > 630) pitch = pitch * (1 - groundBlend) + (grounded ? 0.0 : 0.12) * groundBlend
    pitchSm += (pitch - pitchSm) * Math.min(1, DT * 5)

    recAcc += DT
    if (recAcc >= REC - 1e-9) {
      recAcc -= REC
      const yaw = Math.atan2(-vel.x, -vel.z)
      const e2 = new THREE.Euler(pitchSm, yaw, -bank * (1 - groundBlend * 0.9), 'YXZ')
      q.setFromEuler(e2)
      samples.push({
        t, s,
        pos: pos.clone(),
        quat: q.clone(),
        speed: vel.length(),
        yaw,
        load: liftMag / g,
        wind: wind.clone(),
        gust: strength,
        grounded,
      })
      if (grounded && Math.hypot(vel.x, vel.z) < 0.02) {
        restT += REC
        if (restT > 1.2) break
      }
    }
  }
  addStunts(samples)
  // smooth heading for the camera
  const n = samples.length
  for (let i = 0; i < n; i++) {
    let sx = 0, sz = 0
    for (let j = -45; j <= 45; j++) {
      const k = THREE.MathUtils.clamp(i + j, 0, n - 1)
      const w = 1 - Math.abs(j) / 46
      sx += Math.sin(samples[k].yaw) * w
      sz += Math.cos(samples[k].yaw) * w
    }
    samples[i].yawSm = Math.atan2(sx, sz)
  }
  return { samples, duration: samples[n - 1].t, length: samples[n - 1].s, curve }
}

// STUNTS: a barrel roll after the push, a full loop in the glide.
// Applied to the recorded flight so they scrub forwards and backwards.
export const STUNTS = [
  { type: 'roll', s0: 62, s1: 84, R: 0.75 },
  { type: 'loop', s0: 205, s1: 245, R: 5.5 },
]
function addStunts(samples) {
  const f = new THREE.Vector3(), r = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  samples.forEach((sm) => (sm.stunt = new THREE.Vector3()))
  STUNTS.forEach((st) => {
    const win = samples.filter((sm) => sm.s >= st.s0 && sm.s <= st.s1)
    const orig = win.map((sm) => sm.pos.clone())
    win.forEach((sm) => {
      const t = (sm.s - st.s0) / (st.s1 - st.s0)
      const e = t - Math.sin(2 * Math.PI * t) / (2 * Math.PI)
      const ph = 2 * Math.PI * e
      f.set(-Math.sin(sm.yaw), 0, -Math.cos(sm.yaw))
      r.set(Math.cos(sm.yaw), 0, -Math.sin(sm.yaw))
      if (st.type === 'loop') sm.stunt.copy(up).multiplyScalar(st.R * (1 - Math.cos(ph))).addScaledVector(f, st.R * Math.sin(ph))
      else sm.stunt.copy(r).multiplyScalar(st.R * Math.sin(ph)).addScaledVector(up, st.R * (1 - Math.cos(ph)) * 0.5)
      sm.pos.add(sm.stunt)
      sm.ph = ph
    })
    // orientation: the loop pitches all the way round, the roll rolls
    let prevNew = null, prevOrig = null, unwrap = 0, last = null
    win.forEach((sm, i) => {
      const j = Math.min(i + 1, win.length - 1), k = Math.max(i - 1, 0)
      const dn = win[j].pos.clone().sub(win[k].pos), dor = orig[j].clone().sub(orig[k])
      f.set(-Math.sin(sm.yaw), 0, -Math.cos(sm.yaw))
      let pNew = Math.atan2(dn.y, dn.dot(f)), pOrig = Math.atan2(dor.y, dor.dot(f))
      if (last !== null) { while (pNew - last > Math.PI) pNew -= 2 * Math.PI; while (pNew - last < -Math.PI) pNew += 2 * Math.PI }
      last = pNew
      const q = new THREE.Quaternion()
      if (st.type === 'loop') q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), pNew - pOrig)
      else q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -sm.ph)
      sm.quat.multiply(q)
    })
  })
}

// sample the recorded flight at time T (seconds of flight)
const qa = new THREE.Quaternion()
export function sampleFlight(flight, T, out) {
  const S = flight.samples
  const f = THREE.MathUtils.clamp((T / flight.duration) * (S.length - 1), 0, S.length - 1)
  const i = Math.min(Math.floor(f), S.length - 2), k = f - i
  const a = S[i], b = S[i + 1]
  out.pos.lerpVectors(a.pos, b.pos, k)
  out.quat.slerpQuaternions(a.quat, b.quat, k)
  qa.copy(out.quat)
  out.speed = a.speed + (b.speed - a.speed) * k
  out.load = a.load + (b.load - a.load) * k
  out.gust = a.gust + (b.gust - a.gust) * k
  out.s = a.s + (b.s - a.s) * k
  let dy = b.yawSm - a.yawSm
  dy = Math.atan2(Math.sin(dy), Math.cos(dy))
  out.yaw = a.yawSm + dy * k
  out.wind.lerpVectors(a.wind, b.wind, k)
  out.grounded = k < 0.5 ? a.grounded : b.grounded
  if (out.stunt) out.stunt.lerpVectors(a.stunt, b.stunt, k)
  return out
}
