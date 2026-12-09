import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { env } from '../lib/journey'

export const sunDir = new THREE.Vector3(0, 0.6, -0.8)

export default function Sky() {
  const mesh = useRef()
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTop: { value: new THREE.Color() },
          uHor: { value: new THREE.Color() },
          uBot: { value: new THREE.Color() },
          uSun: { value: new THREE.Color() },
          uSunDir: { value: sunDir },
          uSunVis: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main(){
            vec4 w = modelMatrix * vec4(position,1.0);
            vDir = w.xyz - cameraPosition;
            gl_Position = projectionMatrix * viewMatrix * w;
            gl_Position.z = gl_Position.w; // at infinity
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uTop, uHor, uBot, uSun, uSunDir;
          uniform float uSunVis;
          varying vec3 vDir;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
          void main(){
            vec3 d = normalize(vDir);
            float h = d.y;
            vec3 col = mix(uHor, uTop, smoothstep(-0.02, 0.7, h));
            col = mix(col, uBot, smoothstep(0.0, -0.35, h));
            float s = max(dot(d, normalize(uSunDir)), 0.0);
            // wide warm glow, then the disc
            col += uSun * uSunVis * (pow(s, 4.0) * 0.2 + pow(s, 40.0) * 0.3 + pow(s, 400.0) * 0.5);
            col = mix(col, vec3(1.0, 0.96, 0.86), uSunVis * smoothstep(0.99975, 0.9999, s));
            // dither to kill banding in soft gradients
            col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
            gl_FragColor = vec4(col, 1.0);
                        #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  useFrame(({ camera }) => {
    const u = mat.uniforms
    u.uTop.value.copy(env.top)
    u.uHor.value.copy(env.hor)
    u.uBot.value.copy(env.bot)
    u.uSun.value.copy(env.sun)
    u.uSunVis.value = env.sunVis
    mesh.current.position.copy(camera.position)
  })
  return (
    <mesh ref={mesh} material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[800, 32, 16]} />
    </mesh>
  )
}
