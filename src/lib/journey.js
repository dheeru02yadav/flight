// THE JOURNEY: one scroll progress (0..1) drives everything.
// Holds (flat parts of the maps) are the cinematic pauses.
import * as THREE from 'three'

export const state = {
  progress: 0, // scrubbed scroll progress (GSAP smoothed)
  p: 0, // render-loop progress (extra smoothing)
  pointer: new THREE.Vector2(),
  pointerSm: new THREE.Vector2(),
  mobile: false,
  scrollVel: 0,
  replaying: false,
}

export const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const lin = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)))

// chapters (progress ranges)
export const CH = {
  hero: [0.0, 0.07],
  unfold: [0.07, 0.125],
  fold: [0.15, 0.37],
  turn: [0.37, 0.42],
  takeoff: [0.42, 0.55],
  glide: [0.55, 0.69],
  sunset: [0.69, 0.82],
  landing: [0.82, 0.95],
  end: [0.95, 1],
}

// fold amount: 1 = finished plane, 0 = flat sheet
export function foldAt(p) {
  if (p < CH.unfold[0]) return 1
  if (p < CH.unfold[1]) return 1 - sstep(CH.unfold[0], CH.unfold[1], p)
  if (p < CH.fold[0]) return 0
  return lin(CH.fold[0], CH.fold[1], p)
}

// flight time fraction. Piecewise with soft holds at chapter titles.
const FLIGHT_KEYS = [
  [0.42, 0.0],
  [0.55, 0.2],
  [0.69, 0.44],
  [0.82, 0.7],
  [0.93, 0.985],
  [0.95, 1.0],
]
export function flightAt(p) {
  if (p <= FLIGHT_KEYS[0][0]) return 0
  for (let i = 1; i < FLIGHT_KEYS.length; i++) {
    const [p1, f1] = FLIGHT_KEYS[i]
    const [p0, f0] = FLIGHT_KEYS[i - 1]
    if (p <= p1) {
      const t = (p - p0) / (p1 - p0)
      // linear inside, gently eased at the very ends of the flight
      const e = i === 1 ? t * t * (1.6 - 0.6 * t) : i === FLIGHT_KEYS.length - 1 ? 1 - (1 - t) * (1 - t) : t
      return f0 + (f1 - f0) * e
    }
  }
  return 1
}

// ENVIRONMENTS ----------------------------------------------------------
// each palette: sky top / horizon / ground haze, sun dir + colour, light levels
const C = (h) => new THREE.Color(h)
export const ENVS = [
  { at: 0.0, top: C('#ebeae7'), hor: C('#dfddd9'), bot: C('#d9d7d2'), fog: C('#dfddd9'), fogD: 0.018,
    sun: C('#ffffff'), sunI: 3.1, amb: 0.55, sunEl: 52, sunAz: 30, sunVis: 0, cloud: 0, floor: 1, text: 0 },
  { at: 0.42, top: C('#ebeae7'), hor: C('#dfddd9'), bot: C('#d9d7d2'), fog: C('#dfddd9'), fogD: 0.018,
    sun: C('#ffffff'), sunI: 3.1, amb: 0.55, sunEl: 52, sunAz: 30, sunVis: 0, cloud: 0, floor: 1, text: 0 },
  { at: 0.5, top: C('#5f86bd'), hor: C('#c4d6e8'), bot: C('#dfe8f1'), fog: C('#cddcec'), fogD: 0.0035,
    sun: C('#fff6e8'), sunI: 3.0, amb: 0.6, sunEl: 40, sunAz: 40, sunVis: 0.5, cloud: 1, floor: 0, text: 1 },
  { at: 0.6, top: C('#7b95bf'), hor: C('#e9dcd6'), bot: C('#d9d6dc'), fog: C('#e2d8d6'), fogD: 0.0028,
    sun: C('#ffe9d2'), sunI: 2.5, amb: 0.7, sunEl: 22, sunAz: 15, sunVis: 0.7, cloud: 1, floor: 0, text: 1 },
  { at: 0.73, top: C('#4c5b88'), hor: C('#f2a873'), bot: C('#6f5c70'), fog: C('#d99a7c'), fogD: 0.0042,
    sun: C('#ffb06a'), sunI: 2.9, amb: 0.5, sunEl: 5, sunAz: 0, sunVis: 1, cloud: 0.7, floor: 0, text: 1 },
  { at: 0.8, top: C('#5a5f86'), hor: C('#efa780'), bot: C('#7d6670'), fog: C('#d8a088'), fogD: 0.0045,
    sun: C('#ffad70'), sunI: 2.6, amb: 0.5, sunEl: 3.5, sunAz: 0, sunVis: 1, cloud: 0.5, floor: 0, text: 1 },
  { at: 0.9, top: C('#d9d5d2'), hor: C('#ebe6e0'), bot: C('#e2ddd7'), fog: C('#e9e4de'), fogD: 0.03,
    sun: C('#ffeede'), sunI: 2.8, amb: 0.6, sunEl: 18, sunAz: -30, sunVis: 0, cloud: 0, floor: 1, text: 0 },
  { at: 1.0, top: C('#dcd8d5'), hor: C('#ece7e1'), bot: C('#e3ded8'), fog: C('#eae5df'), fogD: 0.03,
    sun: C('#ffefe0'), sunI: 2.8, amb: 0.6, sunEl: 18, sunAz: -30, sunVis: 0, cloud: 0, floor: 1, text: 0 },
]
const KEYS = ['fogD', 'sunI', 'amb', 'sunEl', 'sunAz', 'sunVis', 'cloud', 'floor', 'text']
const COLS = ['top', 'hor', 'bot', 'fog', 'sun']
export const env = {}
COLS.forEach((k) => (env[k] = new THREE.Color()))
export function envAt(p) {
  let i = 1
  while (i < ENVS.length - 1 && p > ENVS[i].at) i++
  const a = ENVS[i - 1], b = ENVS[i]
  const t = sstep(a.at, b.at, p)
  COLS.forEach((k) => env[k].copy(a[k]).lerp(b[k], t))
  KEYS.forEach((k) => (env[k] = a[k] + (b[k] - a[k]) * t))
  // fog is exponential: blend in log space so it never pops
  env.fogD = Math.exp(Math.log(a.fogD) + (Math.log(b.fogD) - Math.log(a.fogD)) * t)
  env.mountains = sstep(0.52, 0.6, p) * (1 - sstep(0.68, 0.735, p))
  env.ridges = sstep(0.64, 0.71, p) * (1 - sstep(0.85, 0.91, p))
  return env
}
