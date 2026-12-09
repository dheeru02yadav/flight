import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { env, state, sstep } from '../lib/journey'
import { pose } from './director'

// Air made visible: fine streaks carried by the wind. The paper flies
// through them, so their stretch is the true relative air speed.
export default function Wind() {
  const mesh = useRef()
  const N = state.mobile ? 260 : 620
  const BOX = new THREE.Vector3(26, 12, 34)
  const { geo, mat } = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1)
    const geo = new THREE.InstancedBufferGeometry()
    geo.index = base.index
    geo.setAttribute('position', base.attributes.position)
    geo.setAttribute('uv', base.attributes.uv)
    const seeds = new Float32Array(N * 4)
    for (let i = 0; i < N; i++) {
      seeds[i * 4] = Math.random()
      seeds[i * 4 + 1] = Math.random()
      seeds[i * 4 + 2] = Math.random()
      seeds[i * 4 + 3] = Math.random()
    }
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4))
    geo.instanceCount = N
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uCenter: { value: new THREE.Vector3() },
        uOffset: { value: new THREE.Vector3() },
        uBox: { value: BOX },
        uFlow: { value: new THREE.Vector3(0, 0, 1) },
        uLen: { value: 0.1 },
        uAlpha: { value: 0 },
        uColor: { value: new THREE.Color('#ffffff') },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform vec3 uCenter, uOffset, uBox, uFlow; uniform float uLen;
        varying float vA; varying vec2 vUv;
        void main(){
          vec3 p = aSeed.xyz * uBox + uOffset;
          p = mod(p - uCenter + uBox * 0.5, uBox) - uBox * 0.5; // wrap around the paper
          vec3 rel = p / (uBox * 0.5);
          vA = (1.0 - smoothstep(0.55, 1.0, length(rel))) * (0.45 + aSeed.w * 0.55);
          // never right in front of the lens
          vec3 w = uCenter + p;
          vec3 toCam = cameraPosition - w;
          vA *= smoothstep(1.2, 4.0, length(toCam));
          vec3 dir = normalize(uFlow + vec3(1e-4));
          vec3 side = normalize(cross(dir, toCam));
          float len = uLen * (0.5 + aSeed.w);
          float wid = 0.012 + 0.012 * aSeed.w;
          w += dir * position.y * len + side * position.x * wid;
          vUv = uv;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uAlpha; uniform vec3 uColor;
        varying float vA; varying vec2 vUv;
        void main(){
          float a = (1.0 - abs(vUv.x - 0.5) * 2.0) * smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.6, 1.0, vUv.y));
          gl_FragColor = vec4(uColor, a * vA * uAlpha);
          #include <colorspace_fragment>
        }`,
    })
    return { geo, mat }
  }, [N])

  const last = useRef(new THREE.Vector3())
  const vel = useRef(new THREE.Vector3())
  const off = useRef(new THREE.Vector3())
  useFrame(({ clock }, dt) => {
    dt = Math.min(dt, 0.05)
    const u = mat.uniforms
    // paper velocity as seen on screen (scroll-driven)
    const v = new THREE.Vector3().subVectors(pose.pos, last.current).divideScalar(Math.max(dt, 1e-3))
    if (v.length() > 60) v.set(0, 0, 0)
    last.current.copy(pose.pos)
    vel.current.lerp(v, 1 - Math.exp(-dt * 4))
    // the air itself moves with the wind (and drifts gently in the studio)
    const wind = new THREE.Vector3().copy(pose.wind).multiplyScalar(0.8)
    if (pose.flying < 0.5) wind.set(0.03, 0.05, 0.02)
    // the air streams past the paper at its flying speed, even while the reader pauses
    const airV = new THREE.Vector3(0, 0, -1).applyQuaternion(pose.quat).multiplyScalar(pose.grounded ? 0 : pose.speed * 0.55)
    const stream = new THREE.Vector3().subVectors(wind, airV)
    off.current.addScaledVector(stream, dt)
    u.uOffset.value.copy(off.current)
    u.uCenter.value.copy(pose.pos)
    const rel = new THREE.Vector3().subVectors(stream, vel.current)
    u.uFlow.value.copy(rel.lengthSq() > 1e-4 ? rel : new THREE.Vector3(0.2, 1, 0))
    u.uLen.value = THREE.MathUtils.clamp(rel.length() * 0.09 * (1 + pose.boost * 2), 0.05, 4)
    // visible in the open air; a whisper of dust in the studio
    const air = env.air
    u.uAlpha.value = 0.05 + air * 0.3 * (1 - env.night * 0.7) * Math.min(1, 0.3 + rel.length() * 0.15) * (1 + pose.boost * 1.5)
    u.uColor.value.copy(env.text > 0.5 ? new THREE.Color('#ffffff') : new THREE.Color('#9a948c'))
  })
  return <mesh ref={mesh} geometry={geo} material={mat} frustumCulled={false} renderOrder={3} />
}
