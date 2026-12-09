import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { env, state } from '../lib/journey'
import { flight } from './director'
import { sunDir } from './Sky'

// soft puff with a cauliflower edge
function puffTexture() {
  const S = 128
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * S * 0.22
    const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r * 0.8
    const rad = S * (0.14 + Math.random() * 0.16)
    const gr = g.createRadialGradient(x, y, 0, x, y, rad)
    gr.addColorStop(0, 'rgba(255,255,255,0.55)')
    gr.addColorStop(0.6, 'rgba(255,255,255,0.25)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, S, S)
  }
  // keep it inside a soft circle
  g.globalCompositeOperation = 'destination-in'
  const m = g.createRadialGradient(S / 2, S / 2, S * 0.06, S / 2, S / 2, S / 2)
  m.addColorStop(0, 'rgba(0,0,0,1)')
  m.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = m
  g.fillRect(0, 0, S, S)
  const t = new THREE.CanvasTexture(c)
  return t
}

// seeded random
function rng(seed) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

function layout(mobile) {
  const R = rng(7)
  const puffs = [] // x y z size shade seed
  const S = flight.samples
  const at = (dist) => {
    let i = 0
    while (i < S.length - 1 && S[i].s < dist) i++
    return S[i]
  }
  const cluster = (cx, cy, cz, w, h, n, base = 1) => {
    for (let i = 0; i < n; i++) {
      const u = R(), v = R()
      const x = cx + (R() - 0.5) * w
      const z = cz + (R() - 0.5) * w * 0.7
      // domed: taller in the middle
      const d = Math.min(1, Math.hypot((x - cx) / (w * 0.5), (z - cz) / (w * 0.35)))
      const y = cy + Math.pow(R(), 1.5) * h * (1 - d * d)
      const size = mb * base * (w * 0.2 + R() * w * 0.22) * (1 - d * 0.35)
      // cloud-scale normal: from the cluster's core out through this puff
      let nx = (x - cx) / (w * 0.5), ny = (y - cy - h * 0.25) / Math.max(h, 1) * 1.6 + 0.15, nz = (z - cz) / (w * 0.35)
      const nl = Math.hypot(nx, ny, nz) || 1
      puffs.push(x, y, z, size, (y - cy) / Math.max(h, 0.001), u * 10 + v, nx / nl, ny / nl, nz / nl)
    }
  }
  const k = mobile ? 0.55 : 1
  const mb = mobile ? 1.35 : 1
  // takeoff: a few cumulus beside and below the climb
  for (let d = 30; d < 150; d += 14) {
    const sm = at(d)
    const side = R() < 0.5 ? -1 : 1
    const off = 14 + R() * 26
    const yaw = sm.yaw
    const rx = Math.cos(yaw), rz = -Math.sin(yaw)
    cluster(sm.pos.x + rx * off * side, sm.pos.y - 10 - R() * 8, sm.pos.z + rz * off * side, 14 + R() * 14, 7 + R() * 6, Math.round(22 * k))
  }
  // the sea of cloud under the glide and into the sunset
  for (let d = 110; d < 610; d += mobile ? 10 : 6.5) {
    const sm = at(d)
    const yaw = sm.yaw
    const rx = Math.cos(yaw), rz = -Math.sin(yaw)
    const seaY = 4.5 - Math.max(0, d - 330) * 0.035 - Math.max(0, d - 520) * 0.05
    for (let j = 0; j < (mobile ? 3 : 5); j++) {
      const lat = (R() - 0.5) * 260
      const fx = sm.pos.x + rx * lat + (R() - 0.5) * 8
      const fz = sm.pos.z + rz * lat + (R() - 0.5) * 8
      cluster(fx, seaY + (R() - 0.5) * 2, fz, 20 + R() * 26, 3 + R() * 6, Math.round(8 * k) + 2, 1.15)
    }
  }
  // a few towers near the course for parallax
  for (let d = 160; d < 560; d += 38) {
    const sm = at(d)
    const side = R() < 0.5 ? -1 : 1
    const off = 40 + R() * 40
    const rx = Math.cos(sm.yaw), rz = -Math.sin(sm.yaw)
    cluster(sm.pos.x + rx * off * side, 4, sm.pos.z + rz * off * side + (R() - 0.5) * 20, 18 + R() * 12, 6 + R() * 6, Math.round(26 * k))
  }
  return new Float32Array(puffs)
}

export default function Clouds() {
  const mesh = useRef()
  const { geo, mat, count, data } = useMemo(() => {
    const data = layout(state.mobile)
    const count = data.length / 9
    const base = new THREE.PlaneGeometry(1, 1)
    const geo = new THREE.InstancedBufferGeometry()
    geo.index = base.index
    geo.setAttribute('position', base.attributes.position)
    geo.setAttribute('uv', base.attributes.uv)
    const a = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage)
    const b = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage)
    const nrm = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('aNrm', nrm)
    geo.setAttribute('aPuff', a)
    geo.setAttribute('aInfo', b)
    geo.instanceCount = count
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTex: { value: puffTexture() },
        uSunDir: { value: sunDir },
        uLit: { value: new THREE.Color() },
        uShade: { value: new THREE.Color() },
        uFog: { value: new THREE.Color() },
        uFogD: { value: 0.003 },
        uVis: { value: 0 },
        uTime: { value: 0 },
        uDrift: { value: new THREE.Vector3() },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aPuff; attribute vec2 aInfo; attribute vec3 aNrm;
        varying vec3 vNrm;
        uniform float uTime; uniform vec3 uDrift;
        varying vec2 vUv; varying float vShade; varying float vDist; varying vec3 vView; varying float vNear; varying float vRot;
        void main(){
          vec3 c = aPuff.xyz + uDrift * (0.6 + fract(aInfo.y) * 0.8);
          c.y += sin(uTime * 0.07 + aInfo.y) * 0.4;
          vec4 mv = viewMatrix * vec4(c, 1.0);
          float rot = aInfo.y * 6.28 + uTime * 0.01 * (fract(aInfo.y * 3.1) - 0.5);
          vec2 p = position.xy;
          p = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * p;
          mv.xy += p * aPuff.w;
          vUv = uv; vRot = rot; vNrm = aNrm;
          vShade = aInfo.x;
          vDist = -mv.z;
          vNear = smoothstep(aPuff.w * 0.4, aPuff.w * 1.4, vDist);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform vec3 uSunDir, uLit, uShade, uFog; uniform float uFogD, uVis;
        varying vec2 vUv; varying float vShade; varying float vDist; varying float vNear; varying float vRot; varying vec3 vNrm;
        void main(){
          vec4 t = texture2D(uTex, vUv);
          if (t.a < 0.01) discard;
          // fake sphere normal in view space, rotated back with the sprite
          vec2 q = (vUv - 0.5) * 2.0;
          q = mat2(cos(vRot), sin(vRot), -sin(vRot), cos(vRot)) * q;
          vec3 n = normalize(vec3(q, max(0.0, 1.0 - dot(q, q)) + 0.25));
          vec3 sv = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
          vec3 cn = normalize((viewMatrix * vec4(vNrm, 0.0)).xyz);
          // cloud-scale light, with a little per-puff relief
          float big = dot(cn, sv) * 0.5 + 0.5;
          float small = dot(n, sv) * 0.5 + 0.5;
          float l = clamp(big * 0.88 + small * 0.12, 0.0, 1.0);
          l = mix(l, 1.0, 0.2) * mix(0.72, 1.0, clamp(vShade, 0.0, 1.0)); // bellies are darker
          vec3 col = mix(uShade, uLit, l);
          // silver lining towards the sun
          col += uLit * pow(1.0 - t.a, 3.0) * max(sv.z * -1.0, 0.0) * 0.0;
          float fog = 1.0 - exp(-pow(vDist * uFogD, 2.0));
          col = mix(col, uFog, fog * 0.92);
          float a = t.a * 0.85 * uVis * vNear;
          gl_FragColor = vec4(col, a);
                    #include <colorspace_fragment>
        }`,
    })
    return { geo, mat, count, data }
  }, [])

  const order = useMemo(() => new Uint32Array(count).map((_, i) => i), [count])
  const dist = useMemo(() => new Float32Array(count), [count])
  const frame = useRef(0)
  const drift = useRef(new THREE.Vector3())

  useFrame(({ camera, clock }, dt) => {
    const vis = env.cloud
    mesh.current.visible = vis > 0.003
    const u = mat.uniforms
    u.uVis.value = vis
    u.uTime.value = clock.elapsedTime
    // clouds drift with the side wind
    drift.current.x += dt * 0.35 * vis
    u.uDrift.value.copy(drift.current)
    u.uLit.value.copy(env.sun).lerp(new THREE.Color('#ffffff'), 0.45 - env.night * 0.25)
    u.uShade.value.copy(env.fog).lerp(env.top, 0.38).multiplyScalar(0.94)
    u.uFog.value.copy(env.fog)
    u.uFogD.value = env.fogD * 0.9
    if (!mesh.current.visible) return
    // back-to-front sort, a few times a second
    if (frame.current++ % 8 === 0) {
      const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z
      for (let i = 0; i < count; i++) {
        const dx = data[i * 9] - cx, dy = data[i * 9 + 1] - cy, dz = data[i * 9 + 2] - cz
        dist[i] = dx * dx + dy * dy + dz * dz
      }
      order.sort((a, b) => dist[b] - dist[a])
      const A = geo.attributes.aPuff.array, B = geo.attributes.aInfo.array, Nn = geo.attributes.aNrm.array
      for (let j = 0; j < count; j++) {
        const i = order[j] * 9
        A[j * 4] = data[i]; A[j * 4 + 1] = data[i + 1]; A[j * 4 + 2] = data[i + 2]; A[j * 4 + 3] = data[i + 3]
        B[j * 2] = data[i + 4]; B[j * 2 + 1] = data[i + 5]
        Nn[j * 3] = data[i + 6]; Nn[j * 3 + 1] = data[i + 7]; Nn[j * 3 + 2] = data[i + 8]
      }
      geo.attributes.aNrm.needsUpdate = true
      geo.attributes.aPuff.needsUpdate = true
      geo.attributes.aInfo.needsUpdate = true
    }
  })
  return <mesh ref={mesh} geometry={geo} material={mat} frustumCulled={false} renderOrder={2} />
}
