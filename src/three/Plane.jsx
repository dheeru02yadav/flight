import { useMemo, useRef, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { FoldingPaper } from './foldEngine'
import { makePaperTextures } from './paperTexture'
import { updatePose, makeDeformer, pose, PLANE_SCALE } from './director'
import { state } from '../lib/journey'
import { flight } from './director'
import FlowLines from './FlowLines'

export default function Plane() {
  const group = useRef()
  const { paper, material, deform } = useMemo(() => {
    const paper = new FoldingPaper({ subdiv: state.mobile ? 1 : 2 })
    const { map, bump } = makePaperTextures(state.mobile ? 512 : 1024)
    const material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map,
      bumpMap: bump,
      bumpScale: 0.6,
      roughness: 0.82,
      metalness: 0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.4,
    })
    // a hint of light through paper: lift the shadowed side a touch
    material.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        `outgoingLight += diffuseColor.rgb * 0.1;
        #include <opaque_fragment>`,
      )
    }
    return { paper, material, deform: makeDeformer() }
  }, [])

  useEffect(() => { window.__pose = pose; window.__fl = flight }, [])
  useEffect(() => () => { paper.geometry.dispose(); material.dispose() }, [paper, material])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    state.time = t
    updatePose(state.p, t, dt)
    deform.setTime(t)
    paper.update(pose.fold, deform)
    const g = group.current
    g.position.copy(pose.pos)
    g.quaternion.copy(pose.quat)
  })

  return (
    <group ref={group} scale={PLANE_SCALE}>
      <mesh geometry={paper.geometry} material={material} castShadow frustumCulled={false} />
      <FlowLines />
    </group>
  )
}
