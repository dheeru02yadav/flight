import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { env, sstep, state } from '../lib/journey'
import { flight } from './director'

// Small flocks in V formation over the glide and into the sunset.
// One instanced mesh; wings flap in the vertex shader.
const FLOCKS = [
  { s: 175, side: 9, up: 5, n: 9 },
  { s: 270, side: -14, up: 7, n: 11 },
  { s: 365, side: 11, up: 3, n: 13 },
  { s: 420, side: -8, up: 6, n: 7 },
]

export default function Birds() {
  const { mesh, flocks } = useMemo(() => {
    // body + two wings, wing tips tagged by |x|
    const v = [
      0, 0, -0.35, 0.06, 0, 0.1, -0.06, 0, 0.1, // body
      0.04, 0, -0.08, 0.75, 0.05, 0.12, 0.04, 0, 0.14, // right wing
      -0.04, 0, -0.08, -0.04, 0, 0.14, -0.75, 0.05, 0.12, // left wing
    ]
    const base = new THREE.BufferGeometry()
    base.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    const geo = new THREE.InstancedBufferGeometry()
    geo.setAttribute('position', base.attributes.position)
    const flocks = FLOCKS.map((f) => {
      const S = flight.samples
      let i = 0
      while (i < S.length - 1 && S[i].s < f.s) i++
      const sm = S[i]
      const fw = new THREE.Vector3(-Math.sin(sm.yaw), 0, -Math.cos(sm.yaw))
      const r = new THREE.Vector3(Math.cos(sm.yaw), 0, -Math.sin(sm.yaw))
      // they fly across the course, slowly
      const heading = fw.clone().multiplyScalar(-0.35).add(r.clone().multiplyScalar(-Math.sign(f.side))).normalize()
      const center = sm.pos.clone().addScaledVector(r, f.side).add(new THREE.Vector3(0, f.up, 0)).addScaledVector(fw, 12)
      return { ...f, center, heading }
    })
    const count = flocks.reduce((a, f) => a + f.n, 0)
    const off = new Float32Array(count * 4)
    const dir = new Float32Array(count * 3)
    let k = 0
    flocks.forEach((f) => {
      const side = new THREE.Vector3().crossVectors(f.heading, new THREE.Vector3(0, 1, 0)).normalize()
      for (let j = 0; j < f.n; j++) {
        const row = Math.ceil(j / 2), sgn = j % 2 ? 1 : -1
        const p = f.center.clone().addScaledVector(f.heading, -row * 1.1).addScaledVector(side, sgn * row * 1.0)
        p.y += (Math.random() - 0.5) * 0.5
        off[k * 4] = p.x; off[k * 4 + 1] = p.y; off[k * 4 + 2] = p.z; off[k * 4 + 3] = Math.random() * 6.28
        dir[k * 3] = f.heading.x; dir[k * 3 + 1] = f.heading.y; dir[k * 3 + 2] = f.heading.z
        k++
      }
    })
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4))
    geo.setAttribute('aDir', new THREE.InstancedBufferAttribute(dir, 3))
    geo.instanceCount = count
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color() }, uAlpha: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec4 aOff; attribute vec3 aDir;
        uniform float uTime;
        void main(){
          vec3 p = position * 0.55;
          float flap = sin(uTime * 7.0 + aOff.w * 3.0);
          p.y += flap * abs(p.x) * 0.9;
          // face along the heading
          vec3 f = normalize(aDir); vec3 r = normalize(cross(f, vec3(0.0, 1.0, 0.0))); vec3 u = cross(r, f);
          vec3 w = r * p.x + u * p.y - f * p.z;
          vec3 c = aOff.xyz + aDir * (mod(uTime * 2.2 + aOff.w, 60.0) - 30.0) + vec3(0.0, sin(uTime * 0.8 + aOff.w) * 0.3, 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(c + w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uAlpha;
        void main(){ gl_FragColor = vec4(uColor, uAlpha);
          #include <colorspace_fragment>
        }`,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    return { mesh, flocks }
  }, [])

  useFrame(({ clock }) => {
    const p = state.p
    const vis = sstep(0.44, 0.47, p) * (1 - sstep(0.64, 0.67, p))
    mesh.visible = vis > 0.01
    const u = mesh.material.uniforms
    u.uTime.value = clock.elapsedTime
    u.uAlpha.value = vis * 0.85
    u.uColor.value.copy(env.top).lerp(new THREE.Color('#2a2730'), 0.75)
  })
  return <primitive object={mesh} />
}
