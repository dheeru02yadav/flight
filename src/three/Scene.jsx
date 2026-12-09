import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { state } from '../lib/journey'
import Lighting from './Lighting'
import Plane from './Plane'
import CameraRig from './CameraRig'
import Sky from './Sky'
import Ground from './Ground'
import Mountains from './Mountains'
import Clouds from './Clouds'
import Wind from './Wind'
import Hud from './Hud'
import Trails from './Trails'
import AirCurrents from './AirCurrents'
import Birds from './Birds'

// runs first every frame: smooth scroll + pointer
function Driver() {
  useFrame((_, dt) => {
    dt = Math.min(dt, 0.05)
    const prev = state.p
    state.p += (state.progress - state.p) * (1 - Math.exp(-dt * 9))
    if (Math.abs(state.progress - state.p) < 1e-6) state.p = state.progress
    state.scrollVel = (state.p - prev) / Math.max(dt, 1e-3)
    state.pointerSm.lerp(state.pointer, 1 - Math.exp(-dt * 3))
  })
  return null
}

export default function Scene() {
  return (
    <Canvas
      className="stage"
      dpr={[1, state.mobile ? 1.5 : 2]}
      shadows={{ type: THREE.VSMShadowMap }}
      gl={{ antialias: !state.mobile, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }}
      camera={{ fov: 32, near: 0.05, far: 2000, position: [0, 0.3, 3.5] }}
    >
      <Driver />
      <Lighting />
      <Plane />
      <CameraRig />
      <Sky />
      <Ground />
      <Mountains />
      <Clouds />
      <Wind />
      <AirCurrents />
      <Trails />
      <Birds />
      <Hud />
    </Canvas>
  )
}
