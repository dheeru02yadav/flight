import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { state } from '../lib/journey'
import { pose, STAGE_YAW } from './director'
import { fbm1 } from './flightSim'

// SHOTS. Studio shots live in the stage frame (around the paper at the origin);
// flight shots live in the paper's heading frame (f forward, r right, u up).
// Each returns camera position + look target.
const V = () => new THREE.Vector3()
const shots = {
  hero: (o, t) => {
    const a = Math.sin(t * 0.12) * 0.16 + state.pointerSm.x * 0.22
    o.pos.set(Math.sin(a) * 2.75, 0.62 + state.pointerSm.y * 0.15, Math.cos(a) * 2.75)
    o.look.set(0, 0.1, 0)
    o.stage = true
  },
  fold: (o, t) => {
    const a = Math.sin(t * 0.1) * 0.06 + state.pointerSm.x * 0.12
    o.pos.set(Math.sin(a) * 3.7, 0.55, Math.cos(a) * 3.7)
    o.look.set(0, 0.3, 0)
    o.stage = true
  },
  display: (o, t) => {
    o.pos.set(0.55 + state.pointerSm.x * 0.2, 0.32, 2.25)
    o.look.set(0.0, 0.14, 0)
    o.stage = true
  },
  takeoff: (o) => { o.f = -1.4; o.r = 4.4; o.u = 0.45; o.lf = -0.7; o.lu = 0.12; o.pan = 0.12; o.stage = false },
  glide: (o) => { o.f = -4.6; o.r = 3.5; o.u = 1.1; o.lf = 1.2; o.lu = 0.6; o.pan = 0.16; o.stage = false },
  sunset: (o) => { o.f = -4.2; o.r = 3.0; o.u = 0.7; o.lf = 3; o.lu = 0.9; o.pan = 0.17; o.stage = false },
  landing: (o) => { o.f = 3.4; o.r = -2.4; o.u = 0.4; o.lf = 0; o.lu = 0.12; o.pan = 0; o.stage = false },
  final: (o) => { o.f = 3.9; o.r = -1.4; o.u = 1.3; o.lf = 0; o.lu = 0.62; o.pan = 0; o.stage = false },
}
// [progress, shot]
const KEYS = [
  [0.0, 'hero'], [0.055, 'hero'], [0.13, 'fold'], [0.34, 'fold'], [0.41, 'display'], [0.435, 'display'],
  [0.5, 'takeoff'], [0.545, 'takeoff'], [0.6, 'glide'], [0.675, 'glide'], [0.725, 'sunset'], [0.8, 'sunset'],
  [0.865, 'landing'], [0.925, 'landing'], [0.985, 'final'],
]

const tmp = { pos: V(), look: V() }
const anchor = V()
const qStage = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), STAGE_YAW)
let portrait = false
function resolve(name, t, out) {
  const o = { pos: out.pos, look: out.look, pan: 0 }
  shots[name](o, t)
  out.pan = o.pan
  if (o.stage) {
    out.pos.applyQuaternion(qStage)
    out.look.applyQuaternion(qStage)
    // once the paper leaves, the studio shots travel with it
    out.pos.addScaledVector(pose.pos, pose.flying)
    out.look.addScaledVector(pose.pos, pose.flying)
  } else {
    const y = pose.yaw
    const f = new THREE.Vector3(-Math.sin(y), 0, -Math.cos(y))
    const r = new THREE.Vector3(Math.cos(y), 0, -Math.sin(y))
    out.pos.copy(pose.pos).addScaledVector(f, o.f).addScaledVector(r, o.r)
    out.pos.y += o.u
    out.look.copy(pose.pos).addScaledVector(f, o.lf * (portrait ? 0.25 : 1))
    out.look.y += o.lu
  }
  return out
}

export default function CameraRig() {
  const { camera, size } = useThree()
  const a = useRef({ pos: V(), look: V() })
  const b = useRef({ pos: V(), look: V() })
  const cur = useRef({ pos: V(), look: V(), init: false })
  useFrame(({ clock }, dt) => {
    dt = Math.min(dt, 0.05)
    const t = clock.elapsedTime
    const p = state.p
    let i = 1
    while (i < KEYS.length - 1 && p > KEYS[i][0]) i++
    const [p0, n0] = KEYS[i - 1], [p1, n1] = KEYS[i]
    let k = THREE.MathUtils.clamp((p - p0) / (p1 - p0), 0, 1)
    k = k * k * k * (k * (k * 6 - 15) + 10)
    portrait = size.width < size.height
    resolve(n0, t, a.current)
    resolve(n1, t, b.current)
    tmp.pos.lerpVectors(a.current.pos, b.current.pos, k)
    tmp.look.lerpVectors(a.current.look, b.current.look, k)

    // portrait screens: step back so the paper still fits
    const aspect = size.width / size.height
    const back = aspect < 1 ? THREE.MathUtils.lerp(1.0, 1.55, THREE.MathUtils.clamp((1 - aspect) / 0.5, 0, 1)) : 1
    if (back !== 1) tmp.pos.sub(tmp.look).multiplyScalar(back).add(tmp.look)

    // a breathing, hand-held drift
    tmp.pos.x += fbm1(t * 0.13 + 4) * 0.04
    tmp.pos.y += fbm1(t * 0.11 + 8) * 0.03

    // smooth the OFFSET from the paper, so a fast scroll never loses it
    anchor.copy(pose.pos).multiplyScalar(pose.flying)
    tmp.pos.sub(anchor)
    tmp.look.sub(anchor)
    const c = cur.current
    if (!c.init) { c.pos.copy(tmp.pos); c.look.copy(tmp.look); c.init = true }
    c.pos.lerp(tmp.pos, 1 - Math.exp(-dt * 6))
    c.look.lerp(tmp.look, 1 - Math.exp(-dt * 9))
    window.__cam = camera
    camera.position.copy(c.pos).add(anchor)
    camera.lookAt(tmp.look.copy(c.look).add(anchor))
    // compose: pan so the paper sits opposite the type
    const pan = THREE.MathUtils.lerp(a.current.pan, b.current.pan, k)
    c.pan = c.pan === undefined ? pan : c.pan + (pan - c.pan) * (1 - Math.exp(-dt * 6))
    camera.rotateY(c.pan * (aspect < 1 ? 0 : 1))
    // lens: a touch wider in flight
    const fov = (aspect < 1 ? 46 : 32) + THREE.MathUtils.smoothstep(p, 0.45, 0.6) * 6 * (1 - THREE.MathUtils.smoothstep(p, 0.84, 0.95))
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix() }
  })
  return null
}
