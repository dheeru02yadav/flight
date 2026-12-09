import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { env, state } from '../lib/journey'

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
          uNight: { value: 0 },
          uMoonDir: { value: sunDir },
          uTime: { value: 0 },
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
          uniform float uSunVis, uNight, uTime; uniform vec3 uMoonDir;
          varying vec3 vDir;
          float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
          float stars(vec3 d, float scale, float thr){
            vec3 g = d * scale; vec3 id = floor(g); vec3 f = fract(g) - 0.5;
            float r = h3(id);
            if (r < thr) return 0.0;
            vec3 o = vec3(h3(id + 1.3), h3(id + 2.7), h3(id + 5.1)) - 0.5;
            float dd = length(f - o * 0.6);
            float tw = 0.65 + 0.35 * sin(uTime * (1.0 + r * 3.0) + r * 40.0);
            return smoothstep(0.16, 0.0, dd) * tw * (0.35 + 0.65 * (r - thr) / (1.0 - thr));
          }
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
            // night: stars, a band of faint milky light, the moon
            if (uNight > 0.01) {
              float up = smoothstep(-0.02, 0.25, h);
              float st = stars(d, 110.0, 0.93) * 1.8 + stars(d, 260.0, 0.95) * 1.1;
              float band = exp(-pow(dot(d, normalize(vec3(0.3, 0.55, 0.78))) * 3.2, 2.0)) * 0.08;
              col += (vec3(0.92, 0.95, 1.0) * st + vec3(0.6, 0.65, 0.9) * band) * up * uNight;
              float m = max(dot(d, normalize(uMoonDir)), 0.0);
              col += vec3(0.65, 0.72, 1.0) * uNight * (pow(m, 30.0) * 0.12 + pow(m, 600.0) * 0.4);
              col = mix(col, vec3(0.93, 0.95, 1.0), uNight * smoothstep(0.99955, 0.9997, m));
            }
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
    u.uNight.value = env.night
    u.uTime.value = state.time
    mesh.current.position.copy(camera.position)
  })
  return (
    <mesh ref={mesh} material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[800, 32, 16]} />
    </mesh>
  )
}
