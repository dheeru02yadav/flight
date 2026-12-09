import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { env } from '../lib/journey'
import { pose } from './director'
import { GROUND_Y, PLANE_SCALE } from './flightSim'

// soft round shadow texture
function blobTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  gr.addColorStop(0, 'rgba(60,55,50,1)')
  gr.addColorStop(0.35, 'rgba(60,55,50,0.55)')
  gr.addColorStop(1, 'rgba(60,55,50,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

// The studio floor, which comes back as the landing ground at the end.
export default function Ground() {
  const floor = useRef()
  const blob = useRef()
  const shadow = useRef()
  const { floorMat, blobMat, catcher } = useMemo(() => {
    const floorMat = new THREE.MeshStandardMaterial({ color: '#ebe7e1', roughness: 0.95, transparent: true })
    const catcher = new THREE.ShadowMaterial({ color: '#4a4640', opacity: 0.16, transparent: true, depthWrite: false })
    const blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.3 })
    return { floorMat, blobMat, catcher }
  }, [])
  const yaw = new THREE.Euler()
  useFrame(({ camera }) => {
    const vis = env.floor
    floor.current.visible = vis > 0.003
    floorMat.opacity = vis
    floorMat.color.copy(env.hor).lerp(new THREE.Color('#ffffff'), 0.1)
    floor.current.position.set(camera.position.x, GROUND_Y, camera.position.z)
    shadow.current.position.set(pose.pos.x, GROUND_Y + 0.002, pose.pos.z)
    shadow.current.visible = vis > 0.003
    catcher.opacity = 0.15 * vis
    // contact shadow: tighter and darker as the paper comes down
    const h = Math.max(0, pose.pos.y - GROUND_Y)
    const near = Math.exp(-h * 0.9)
    blob.current.visible = vis > 0.003
    blob.current.position.set(pose.pos.x, GROUND_Y + 0.003, pose.pos.z)
    yaw.setFromQuaternion(pose.quat, 'YXZ')
    blob.current.rotation.set(-Math.PI / 2, 0, yaw.y)
    const sc = PLANE_SCALE * (1.2 + h * 0.45)
    blob.current.scale.set(sc * 1.2 * (pose.fold > 0.7 ? 1 : 1.5), sc * 2.6, 1)
    blobMat.opacity = vis * (0.1 + 0.32 * near)
  })
  return (
    <>
      <mesh ref={floor} rotation-x={-Math.PI / 2} material={floorMat} renderOrder={-5}>
        <planeGeometry args={[1400, 1400]} />
      </mesh>
      <mesh ref={shadow} rotation-x={-Math.PI / 2} material={catcher} receiveShadow renderOrder={-3}>
        <planeGeometry args={[12, 12]} />
      </mesh>
      <mesh ref={blob} material={blobMat} renderOrder={-4}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </>
  )
}
