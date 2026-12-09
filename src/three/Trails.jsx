import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { env, state } from '../lib/journey'
import { pose, flight, PLANE_SCALE } from './director'

// Wingtip trails drawn from the recorded flight: they curl through the
// barrel roll and the loop, and rewind when you scroll back.
const N = 90 // points per trail
const STEP = 2 // recorded samples between points (60 Hz recording)
const TIPS = [new THREE.Vector3(0.72, 0.19, 1.36), new THREE.Vector3(-0.72, 0.19, 1.36)].map((v) => v.multiplyScalar(PLANE_SCALE))

export default function Trails() {
  const { geo, mat } = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(TIPS.length * N * 2 * 3)
    const age = new Float32Array(TIPS.length * N * 2)
    const side = new Float32Array(TIPS.length * N * 2)
    const idx = []
    for (let t = 0; t < TIPS.length; t++) {
      for (let i = 0; i < N; i++) {
        const v = (t * N + i) * 2
        age[v] = age[v + 1] = i / (N - 1)
        side[v] = -1
        side[v + 1] = 1
        if (i < N - 1) idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2)
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aAge', new THREE.BufferAttribute(age, 1))
    geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1))
    geo.setIndex(idx)
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color('#ffffff') }, uAlpha: { value: 0 }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float aAge; attribute float aSide;
        varying float vAge; varying float vSide;
        void main(){ vAge = aAge; vSide = aSide; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uAlpha; uniform float uTime;
        varying float vAge; varying float vSide;
        void main(){
          float edge = 1.0 - smoothstep(0.2, 1.0, abs(vSide));
          float head = smoothstep(0.0, 0.04, vAge);
          float tail = pow(1.0 - vAge, 1.6);
          // faint dashes travelling back along the trail
          float dash = 0.75 + 0.25 * sin(vAge * 90.0 + uTime * 8.0);
          gl_FragColor = vec4(uColor, edge * head * tail * dash * uAlpha);
          #include <colorspace_fragment>
        }`,
    })
    return { geo, mat }
  }, [])

  const mesh = useRef()
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), prev: new THREE.Vector3(), tan: new THREE.Vector3(), toCam: new THREE.Vector3(), side: new THREE.Vector3(), live: new THREE.Vector3(), delta: new THREE.Vector3() }), [])
  useFrame(({ camera, clock }) => {
    const vis = env.air * (pose.grounded ? 0 : 1)
    mesh.current.visible = vis > 0.01
    mat.uniforms.uAlpha.value = vis * (0.55 + pose.boost * 0.45) * (state.mobile ? 0.8 : 1)
    mat.uniforms.uTime.value = clock.elapsedTime
    mat.uniforms.uColor.value.set(env.night > 0.5 ? '#cfe0ff' : '#ffffff')
    if (!mesh.current.visible) return
    const S = flight.samples
    const fi = (pose.T / flight.duration) * (S.length - 1)
    const P = geo.attributes.position.array
    TIPS.forEach((tip, t) => {
      // live tip (with steering and turbulence), recorded tip at the same time
      tmp.live.copy(tip).applyQuaternion(pose.quat).add(pose.pos)
      const i0 = Math.min(S.length - 1, Math.max(0, Math.floor(fi)))
      tmp.delta.copy(tip).applyQuaternion(S[i0].quat).add(S[i0].pos)
      tmp.delta.subVectors(tmp.live, tmp.delta)
      const pts = []
      for (let i = 0; i < N; i++) {
        const j = Math.max(0, i0 - i * STEP)
        const sm = S[j]
        const w = new THREE.Vector3().copy(tip).applyQuaternion(sm.quat).add(sm.pos)
        // the newest part bends to meet the live paper
        w.addScaledVector(tmp.delta, Math.max(0, 1 - i / 25))
        // older air drifts with the wind and rises a little
        const ageS = (i * STEP) / 60
        w.addScaledVector(sm.wind, ageS * 0.25)
        pts.push(w)
      }
      pts[0].copy(tmp.live)
      for (let i = 0; i < N; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)]
        tmp.tan.subVectors(b, a)
        if (tmp.tan.lengthSq() < 1e-8) tmp.tan.set(0, 0, 1)
        tmp.toCam.subVectors(camera.position, pts[i])
        tmp.side.crossVectors(tmp.tan, tmp.toCam).normalize()
        const width = 0.006 + (i / N) * 0.05
        const v = ((t * N + i) * 2) * 3
        P[v] = pts[i].x - tmp.side.x * width; P[v + 1] = pts[i].y - tmp.side.y * width; P[v + 2] = pts[i].z - tmp.side.z * width
        P[v + 3] = pts[i].x + tmp.side.x * width; P[v + 4] = pts[i].y + tmp.side.y * width; P[v + 5] = pts[i].z + tmp.side.z * width
      }
    })
    geo.attributes.position.needsUpdate = true
  })
  return <mesh ref={mesh} geometry={geo} material={mat} frustumCulled={false} renderOrder={4} />
}
