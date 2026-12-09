import { useRef, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { env, envAt, state } from '../lib/journey'
import { pose } from './director'
import { sunDir } from './Sky'

// Sun + sky light + fog. Everything reads the blended environment.
export default function Lighting() {
  const sun = useRef()
  const hemi = useRef()
  const fill = useRef()
  const { scene } = useThree()
  useEffect(() => {
    scene.fog = new THREE.FogExp2('#ebe8e2', 0.02)
  }, [scene])

  useFrame(({ camera }) => {
    envAt(state.p)
    // soft fill from the lens side, like a bounce card in a studio
    fill.current.position.copy(camera.position).add(new THREE.Vector3(0, 2, 0))
    fill.current.target.position.copy(pose.pos)
    fill.current.target.updateMatrixWorld()
    fill.current.intensity = 0.55 + env.floor * 0.5
    fill.current.color.copy(env.hor).lerp(new THREE.Color('#ffffff'), 0.6)
    const el = THREE.MathUtils.degToRad(env.sunEl), az = THREE.MathUtils.degToRad(env.sunAz)
    sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize()
    const s = sun.current
    // shadows come from a high key light, even when the sun is low
    const key = new THREE.Vector3(sunDir.x, Math.max(sunDir.y, 1.6), sunDir.z).normalize()
    s.position.copy(pose.pos).addScaledVector(key, 12)
    s.target.position.copy(pose.pos)
    s.target.updateMatrixWorld()
    s.color.copy(env.sun)
    s.intensity = env.sunI
    hemi.current.color.copy(env.top).lerp(new THREE.Color('#ffffff'), 0.55)
    hemi.current.groundColor.copy(env.bot).lerp(env.hor, 0.65)
    hemi.current.intensity = env.amb * 1.6
    if (scene.fog) {
      scene.fog.color.copy(env.fog)
      scene.fog.density = env.fogD
    }
  })
  const sm = state.mobile ? 1024 : 2048
  return (
    <>
      <hemisphereLight ref={hemi} />
      <directionalLight ref={fill} />
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={[sm, sm]}
        shadow-camera-left={-2.2}
        shadow-camera-right={2.2}
        shadow-camera-top={2.2}
        shadow-camera-bottom={-2.2}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0004}
        shadow-normalBias={0.01}
        shadow-radius={14}
        shadow-blurSamples={16}
      />
    </>
  )
}
