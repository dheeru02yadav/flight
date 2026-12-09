// THE JOURNEY: one scroll progress (0..1) drives everything.
// Every range in the film is defined here, nowhere else.
import * as THREE from 'three'

export const state = {
  progress: 0, // scrubbed scroll progress (GSAP smoothed)
  p: 0, // render-loop progress (extra smoothing)
  pointer: new THREE.Vector2(),
  pointerSm: new THREE.Vector2(),
  pointerDown: false,
  dragVX: 0, // drag velocity (screen widths / s)
  clickAt: -10, // time of the last click / tap
  time: 0,
  mobile: false,
  touch: false,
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
  hero: [0.0, 0.04],
  unfold: [0.04, 0.075],
  fold: [0.09, 0.27],
  turn: [0.27, 0.31],
  takeoff: [0.31, 0.43],
  glide: [0.43, 0.56],
  sunset: [0.56, 0.68],
  night: [0.68, 0.8],
  landing: [0.8, 0.94],
  end: [0.94, 1],
}

// fold amount: 1 = finished plane, 0 = flat sheet
export function foldAt(p) {
  if (p < CH.unfold[0]) return 1
  if (p < CH.unfold[1]) return 1 - sstep(CH.unfold[0], CH.unfold[1], p)
  if (p < CH.fold[0]) return 0
  return lin(CH.fold[0], CH.fold[1], p)
}

// distance flown at each chapter boundary: environments are places
const S_KEYS = [
  [CH.takeoff[0], 0],
  [CH.glide[0], 120],
  [CH.sunset[0], 300],
  [CH.night[0], 440],
  [CH.landing[0], 590],
  [CH.landing[1] - 0.012, -1], // -1 = end of the slide
]
export function distanceAt(p, total) {
  if (p <= S_KEYS[0][0]) return 0
  for (let i = 1; i < S_KEYS.length; i++) {
    const [p1, s1r] = S_KEYS[i]
    const [p0, s0r] = S_KEYS[i - 1]
    const s1 = s1r < 0 ? total : s1r, s0 = s0r < 0 ? total : s0r
    if (p <= p1) {
      const t = (p - p0) / (p1 - p0)
      // the first metres are eased: the push builds
      const e = i === 1 ? t * t * (1.7 - 0.7 * t) : i === S_KEYS.length - 1 ? 1 - (1 - t) * (1 - t) : t
      return s0 + (s1 - s0) * e
    }
  }
  return total
}

// ENVIRONMENTS ----------------------------------------------------------
const C = (h) => new THREE.Color(h)
const studio = { top: C('#ebeae7'), hor: C('#dfddd9'), bot: C('#d9d7d2'), fog: C('#dfddd9'), fogD: 0.018,
  sun: C('#ffffff'), sunI: 3.1, amb: 0.55, sunEl: 52, sunAz: 30, sunVis: 0, cloud: 0, floor: 1, text: 0, night: 0 }
export const ENVS = [
  { at: 0.0, ...studio },
  { at: CH.turn[1], ...studio },
  { at: 0.37, top: C('#5f86bd'), hor: C('#c4d6e8'), bot: C('#dfe8f1'), fog: C('#cddcec'), fogD: 0.0035,
    sun: C('#fff6e8'), sunI: 3.0, amb: 0.6, sunEl: 40, sunAz: 40, sunVis: 0.5, cloud: 1, floor: 0, text: 1, night: 0 },
  { at: 0.48, top: C('#7b95bf'), hor: C('#e9dcd6'), bot: C('#d9d6dc'), fog: C('#e2d8d6'), fogD: 0.0028,
    sun: C('#ffe9d2'), sunI: 2.5, amb: 0.7, sunEl: 22, sunAz: 15, sunVis: 0.7, cloud: 1, floor: 0, text: 1, night: 0 },
  { at: 0.6, top: C('#4c5b88'), hor: C('#f2a873'), bot: C('#6f5c70'), fog: C('#d99a7c'), fogD: 0.0042,
    sun: C('#ffb06a'), sunI: 2.9, amb: 0.5, sunEl: 5, sunAz: 0, sunVis: 1, cloud: 0.7, floor: 0, text: 1, night: 0 },
  { at: 0.66, top: C('#3f4673'), hor: C('#e98a6a'), bot: C('#5e4a62'), fog: C('#b9786c'), fogD: 0.0045,
    sun: C('#ff9a60'), sunI: 2.3, amb: 0.45, sunEl: 1.5, sunAz: 0, sunVis: 1, cloud: 0.6, floor: 0, text: 1, night: 0.1 },
  { at: 0.72, top: C('#070d24'), hor: C('#22305a'), bot: C('#0c1430'), fog: C('#1a2547'), fogD: 0.0042,
    sun: C('#9fb6ff'), sunI: 1.6, amb: 0.42, sunEl: 32, sunAz: -30, sunVis: 0, cloud: 0.85, floor: 0, text: 1, night: 1 },
  { at: 0.78, top: C('#091030'), hor: C('#2a3766'), bot: C('#0e1736'), fog: C('#1e2a50'), fogD: 0.0042,
    sun: C('#a8bcff'), sunI: 1.6, amb: 0.42, sunEl: 30, sunAz: -30, sunVis: 0, cloud: 0.8, floor: 0, text: 1, night: 1 },
  { at: 0.84, top: C('#7d86ad'), hor: C('#f0c2a8'), bot: C('#c9b2ad'), fog: C('#e6c3b2'), fogD: 0.012,
    sun: C('#ffd9c0'), sunI: 2.4, amb: 0.55, sunEl: 8, sunAz: -40, sunVis: 0.6, cloud: 0, floor: 1, text: 0, night: 0.15 },
  { at: 0.9, top: C('#d9d5d2'), hor: C('#ebe6e0'), bot: C('#e2ddd7'), fog: C('#e9e4de'), fogD: 0.03,
    sun: C('#ffeede'), sunI: 2.8, amb: 0.6, sunEl: 18, sunAz: -30, sunVis: 0, cloud: 0, floor: 1, text: 0, night: 0 },
  { at: 1.0, top: C('#dcd8d5'), hor: C('#ece7e1'), bot: C('#e3ded8'), fog: C('#eae5df'), fogD: 0.03,
    sun: C('#ffefe0'), sunI: 2.8, amb: 0.6, sunEl: 18, sunAz: -30, sunVis: 0, cloud: 0, floor: 1, text: 0, night: 0 },
]
const KEYS = ['sunI', 'amb', 'sunEl', 'sunAz', 'sunVis', 'cloud', 'floor', 'text', 'night']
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
  env.mountains = sstep(0.41, 0.47, p) * (1 - sstep(0.54, 0.59, p))
  env.ridges = sstep(0.53, 0.59, p) * (1 - sstep(0.66, 0.7, p))
  env.air = sstep(CH.takeoff[0] + 0.01, 0.37, p) * (1 - sstep(0.86, 0.92, p)) // open-air effects
  return env
}
