import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { env, state, CH, sstep } from '../lib/journey'
import { pose } from './director'

// WIND-TUNNEL LINES: streamlines that bend over the wings, dip behind them
// (downwash) and wind into vortices off the tips. Lives in the paper's frame.
// Units: model space (span +-0.73, nose z=-1.43, tail z=+1.43).
const PTS = 96

function streamline(x0, y0, seed) {
  const out = []
  for (let i = 0; i < PTS; i++) {
    const t = i / (PTS - 1)
    const z = -4.2 + t * 10.5
    let x = x0, y = y0
    const near = Math.exp(-Math.pow((z - 0.1) / 1.5, 2))
    const over = Math.abs(x0) < 0.85 ? 1 : Math.exp(-(Math.abs(x0) - 0.85) * 3)
    // flow speeds up and lifts over the top surface, parts around the keel
    if (y0 > 0.12) y += 0.2 * near * over * Math.exp(-(y0 - 0.12) * 1.4)
    else y -= 0.12 * near * over * Math.exp(-(0.12 - y0) * 2)
    x += Math.sign(x0) * 0.12 * near * Math.exp(-Math.abs(x0) * 1.6)
    // downwash behind the wing
    const behind = THREE.MathUtils.smoothstep(z, 0.6, 3.5)
    y -= 0.32 * behind * over * Math.exp(-Math.abs(y0 - 0.15) * 1.2)
    // tip vortices
    const tipX = Math.sign(x0) * 0.74
    const dTip = Math.hypot(x0 - tipX, y0 - 0.2)
    if (dTip < 0.75 && z > 0.9) {
      const k = Math.exp(-dTip * 2.4) * THREE.MathUtils.smoothstep(z, 0.9, 2.2)
      const ang = (z - 0.9) * 2.6 * Math.sign(x0) * k
      const dx = x - tipX, dy = y - 0.2
      const r = Math.hypot(dx, dy) * (1 - 0.35 * k)
      const a0 = Math.atan2(dy, dx)
      x = tipX + Math.cos(a0 + ang) * r
      y = 0.2 + Math.sin(a0 + ang) * r
    }
    y += Math.sin(z * 0.9 + seed * 6) * 0.015
    out.push(x, y, z)
  }
  return out
}

export default function FlowLines() {
  const { geo, mat } = useMemo(() => {
    const lines = []
    const nx = state.mobile ? 7 : 9, ny = state.mobile ? 3 : 4
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) {
        const x0 = -1.45 + (2.9 * i) / (nx - 1) + (Math.random() - 0.5) * 0.08
        const y0 = -0.6 + (1.5 * j) / (ny - 1) + (Math.random() - 0.5) * 0.06
        if (Math.abs(x0) < 0.12 && y0 < 0.25 && y0 > -0.3) continue // inside the keel
        lines.push({ pts: streamline(x0, y0, Math.random()), seed: Math.random() })
      }
    }
    const pos = [], along = [], seed = []
    lines.forEach((l) => {
      for (let i = 0; i < PTS - 1; i++) {
        pos.push(...l.pts.slice(i * 3, i * 3 + 3), ...l.pts.slice(i * 3 + 3, i * 3 + 6))
        along.push(i / (PTS - 1), (i + 1) / (PTS - 1))
        seed.push(l.seed, l.seed)
      }
    })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1))
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1))
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uFlow: { value: 0 }, uAlpha: { value: 0 }, uColor: { value: new THREE.Color() } },
      vertexShader: /* glsl */ `
        attribute float aAlong; attribute float aSeed;
        varying float vAlong; varying float vSeed;
        void main(){ vAlong = aAlong; vSeed = aSeed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uFlow, uAlpha; uniform vec3 uColor;
        varying float vAlong; varying float vSeed;
        void main(){
          // pulses of air travelling nose -> tail
          float ph = fract(vAlong * 3.0 - uFlow + vSeed);
          float pulse = smoothstep(0.0, 0.08, ph) * (1.0 - smoothstep(0.08, 0.55, ph));
          float ends = smoothstep(0.0, 0.18, vAlong) * (1.0 - smoothstep(0.7, 1.0, vAlong));
          float a = (0.05 + pulse * 0.95) * ends * uAlpha;
          gl_FragColor = vec4(uColor, a);
          #include <colorspace_fragment>
        }`,
    })
    return { geo, mat }
  }, [])

  const flow = { v: 0 }
  useFrame((_, dt) => {
    const p = state.p
    // in the studio the paper sits in a wind tunnel; folding hides the air
    const studio = (1 - sstep(CH.hero[1] - 0.01, CH.unfold[0] + 0.015, p)) + sstep(CH.turn[0], CH.turn[1], p) * (1 - pose.flying)
    const vis = Math.min(1, studio * 0.6 + env.air * 0.7) * (pose.grounded ? 0 : 1)
    const speed = pose.flying > 0.5 ? 0.35 + pose.speed * 0.06 : 0.28
    flow.v = (mat.userData.f || 0) + dt * speed * (1 + pose.boost * 2.5)
    mat.userData.f = flow.v
    const u = mat.uniforms
    u.uFlow.value = flow.v
    u.uAlpha.value = vis * (0.5 + pose.boost * 0.5 + Math.abs(pose.steer.x) * 0.2) * (state.pointerDown ? 1.25 : 1)
    u.uColor.value.set(env.text > 0.5 ? (env.night > 0.5 ? '#bcd3ff' : '#ffffff') : '#2b2a28')
  })
  return <lineSegments geometry={geo} material={mat} frustumCulled={false} renderOrder={5} />
}
