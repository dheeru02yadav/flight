import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { env, state, CH, sstep } from '../lib/journey'
import { pose, STAGE_YAW } from './director'

// AIR CURRENTS: long silk lines of moving air around the paper.
// In the studio they sweep across the screen; in flight they stream past.
// They part around the cursor.
const PTS = 140
const L = 30

export default function AirCurrents() {
  const group = useRef()
  const { geo, mat } = useMemo(() => {
    const n = state.mobile ? 16 : 26
    const pos = [], along = [], seed = []
    const rnd = (a, b) => a + Math.random() * (b - a)
    for (let l = 0; l < n; l++) {
      let y0 = rnd(-4.5, 6.5)
      const z0 = rnd(-16, 2.0)
      if (z0 > -2 && Math.abs(y0) < 1.2) y0 += Math.sign(y0 || 1) * 1.4 // pass around the paper
      const A = rnd(0.4, 1.6), k1 = rnd(0.08, 0.2), ph = rnd(0, 6.28)
      const B = rnd(0.05, 0.2), k2 = rnd(0.15, 0.3)
      const C = rnd(0.5, 2.0), k3 = rnd(0.05, 0.15)
      const sd = Math.random()
      const pts = []
      for (let i = 0; i < PTS; i++) {
        const x = -L + (2 * L * i) / (PTS - 1)
        pts.push(x, y0 + A * Math.sin(x * k1 + ph) + B * Math.sin(x * k2 + ph * 2), z0 + C * Math.sin(x * k3 + ph * 0.7))
      }
      for (let i = 0; i < PTS - 1; i++) {
        pos.push(...pts.slice(i * 3, i * 3 + 6))
        along.push(i / (PTS - 1), (i + 1) / (PTS - 1))
        seed.push(sd, sd)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1))
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1))
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uFlow: { value: 0 }, uAlpha: { value: 0 }, uColor: { value: new THREE.Color() },
        uPointer: { value: new THREE.Vector3(999, 999, 0) }, uPush: { value: 1 }, uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute float aAlong; attribute float aSeed;
        uniform vec3 uPointer; uniform float uPush, uTime;
        varying float vAlong; varying float vSeed; varying float vFade;
        void main(){
          vec3 p = position;
          // breathing
          p.y += sin(uTime * 0.35 + aSeed * 12.0 + p.x * 0.12) * 0.25;
          // part around the cursor
          vec2 d = p.xy - uPointer.xy;
          float w = exp(-dot(d, d) / (2.6 * 2.6)) * uPush;
          p.y += sign(d.y) * w * 1.1;
          p.z += w * 0.6;
          vAlong = aAlong; vSeed = aSeed;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vFade = smoothstep(0.6, 3.0, -mv.z) * (1.0 - smoothstep(30.0, 60.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uFlow, uAlpha; uniform vec3 uColor;
        varying float vAlong; varying float vSeed; varying float vFade;
        void main(){
          float ph = fract(vAlong * 1.3 - uFlow * (0.6 + vSeed * 0.8) + vSeed * 3.0);
          // one long comet of air per line: bright head, long soft tail
          float streak = pow(smoothstep(0.0, 0.42, ph), 2.2) * (1.0 - smoothstep(0.42, 0.47, ph));
          float ends = smoothstep(0.0, 0.2, vAlong) * (1.0 - smoothstep(0.8, 1.0, vAlong));
          float a = (0.04 + streak * 0.96) * ends * vFade * uAlpha * (0.55 + vSeed * 0.45);
          gl_FragColor = vec4(uColor, a);
          #include <colorspace_fragment>
        }`,
    })
    return { geo, mat }
  }, [])

  const ray = useMemo(() => new THREE.Raycaster(), [])
  const plane = useMemo(() => new THREE.Plane(), [])
  const hit = useMemo(() => new THREE.Vector3(), [])
  const inv = useMemo(() => new THREE.Matrix4(), [])
  const flow = useRef(0)
  const yawSm = useRef(STAGE_YAW)

  useFrame(({ camera, clock }, dt) => {
    const g = group.current
    const f = pose.flying
    g.position.copy(pose.base).multiplyScalar(f)
    // studio: across the screen; flight: along the course
    let target = THREE.MathUtils.lerp(STAGE_YAW, pose.yaw + Math.PI / 2, f)
    yawSm.current += (target - yawSm.current) * (1 - Math.exp(-dt * 4))
    g.rotation.y = yawSm.current
    g.scale.setScalar(THREE.MathUtils.lerp(0.32, 1, f))
    g.updateMatrixWorld()

    // cursor in the lines' own frame
    const u = mat.uniforms
    if (!state.touch) {
      ray.setFromCamera(state.pointerSm, camera)
      const n = new THREE.Vector3(0, 0, 1).transformDirection(g.matrixWorld)
      plane.setFromNormalAndCoplanarPoint(n, g.position)
      if (ray.ray.intersectPlane(plane, hit)) {
        inv.copy(g.matrixWorld).invert()
        u.uPointer.value.copy(hit).applyMatrix4(inv)
      }
    }
    const p = state.p
    // direction: drifting right in the studio, streaming back in flight
    const dir = THREE.MathUtils.lerp(-1, 1, f)
    const speed = f > 0.5 ? 0.12 + pose.speed * 0.02 : 0.06 + Math.abs(state.dragVX) * 0.05
    flow.current += dt * speed * dir * (1 + pose.boost * 3)
    u.uFlow.value = flow.current
    u.uTime.value = clock.elapsedTime
    const studio = (1 - sstep(CH.unfold[0], CH.unfold[1], p)) * 0.9 + sstep(CH.unfold[1], CH.fold[0], p) * (1 - f) * 0.35
    const finale = sstep(CH.end[0], 1, p) * 0.55
    u.uAlpha.value = Math.min(1, studio + env.air * 0.45 * (1 - env.night * 0.4) + finale) * (state.mobile ? 0.8 : 1)
    u.uPush.value = pose.grounded ? 0.6 : 1
    u.uColor.value.set(env.text > 0.5 ? (env.night > 0.5 ? '#a9c4ff' : '#ffffff') : '#3a3834')
    g.visible = u.uAlpha.value > 0.005
  })
  return (
    <group ref={group}>
      <lineSegments geometry={geo} material={mat} frustumCulled={false} renderOrder={1} />
    </group>
  )
}
