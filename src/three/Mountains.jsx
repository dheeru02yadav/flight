import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { env, state } from '../lib/journey'
import { sunDir } from './Sky'

// value noise 2D
const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy)
  const a = h2(ix, iy), b = h2(ix + 1, iy), c = h2(ix, iy + 1), d = h2(ix + 1, iy + 1)
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}
function ridged(x, y, oct = 6) {
  let s = 0, a = 0.5, f = 1, w = 1
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(vnoise(x * f, y * f) * 2 - 1)
    n *= n * w
    w = Math.min(1, n * 2)
    s += n * a
    f *= 2.03
    a *= 0.5
  }
  return s
}

// a massif: peaks shaped by an envelope, ridged detail on top
function massif({ w, d, seg, peaks, base, seed, ridge = 1 }) {
  const g = new THREE.PlaneGeometry(w, d, seg, Math.round(seg * (d / w)))
  g.rotateX(-Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i)
    let env = 0
    peaks.forEach(([px, pz, ph, pr]) => {
      const r = Math.hypot(x - px, (z - pz) * 1.3) / pr
      env = Math.max(env, ph * Math.exp(-r * r * 1.6))
    })
    const det = ridged(x * 0.012 + seed, z * 0.012 - seed)
    const y = base + env * (0.55 + 0.75 * det * ridge) + det * 6
    p.setY(i, y)
  }
  g.computeVertexNormals()
  return g
}

function makeMat({ snow }) {
  return new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      uSunDir: { value: sunDir },
      uSun: { value: new THREE.Color() },
      uSky: { value: new THREE.Color() },
      uFog: { value: new THREE.Color() },
      uRock: { value: new THREE.Color(snow ? '#58606f' : '#5d5466') },
      uSnowLine: { value: snow ? 26 : 999 },
      uHaze: { value: 0.0025 },
      uVis: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vW;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir, uSun, uSky, uFog, uRock; uniform float uSnowLine, uHaze, uVis;
      varying vec3 vN; varying vec3 vW;
      void main(){
        vec3 n = normalize(vN);
        float diff = max(dot(n, normalize(uSunDir)), 0.0);
        float snow = smoothstep(uSnowLine - 6.0, uSnowLine + 4.0, vW.y + n.y * 10.0) * smoothstep(0.45, 0.75, n.y);
        vec3 alb = mix(uRock, vec3(0.93, 0.94, 0.97), snow);
        vec3 col = alb * (uSun * diff * 1.15 + uSky * 0.55);
        float d = length(vW - cameraPosition);
        // atmospheric perspective, thicker low down
        float haze = 1.0 - exp(-d * uHaze * (1.0 + smoothstep(30.0, -30.0, vW.y)));
        haze = mix(1.0, haze, uVis);
        col = mix(col, uFog, clamp(haze, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
                #include <colorspace_fragment>
      }`,
  })
}

export default function Mountains() {
  const peaksRef = useRef()
  const ridgesRef = useRef()
  const { peaks, ridges, pm, rm } = useMemo(() => {
    const seg = state.mobile ? 90 : 170
    // snowy peaks piercing the cloud sea, ahead and to the sides of the glide
    const peaks = [
      { g: massif({ w: 700, d: 260, seg, base: -30, seed: 3.1, peaks: [[-120, 0, 78, 70], [40, 30, 60, 60], [180, -20, 70, 80], [-260, 40, 45, 70]] }), pos: [-30, 0, -560] },
      { g: massif({ w: 420, d: 220, seg: Math.round(seg * 0.7), base: -45, seed: 8.4, peaks: [[0, 0, 66, 60], [-130, 20, 48, 55], [120, -10, 40, 60]] }), pos: [-260, 0, -300] },
      { g: massif({ w: 420, d: 220, seg: Math.round(seg * 0.7), base: -45, seed: 1.7, peaks: [[0, 0, 58, 65], [140, 20, 50, 55]] }), pos: [250, 0, -250] },
    ]
    // sunset ridges: layers falling away into the warm haze
    const ridges = []
    for (let i = 0; i < 5; i++) {
      ridges.push({
        g: massif({ w: 1300, d: 150, seg: Math.round(seg * 0.9), base: -46 + i * 2, seed: 11 + i * 4.3, ridge: 0.6,
          peaks: Array.from({ length: 7 }, (_, k) => [-600 + k * 200 + ((i * 53) % 90), 0, 22 + ((i * 37 + k * 19) % 18), 80]) }),
        pos: [0, 0, -600 - i * 140],
      })
    }
    return { peaks, ridges, pm: makeMat({ snow: true }), rm: makeMat({ snow: false }) }
  }, [])

  useFrame(() => {
    ;[pm, rm].forEach((m, i) => {
      const u = m.uniforms
      u.uSun.value.copy(env.sun).multiplyScalar(env.sunI * 0.45)
      u.uSky.value.copy(env.top).lerp(env.hor, 0.5)
      u.uFog.value.copy(env.fog)
      u.uVis.value = i === 0 ? env.mountains : env.ridges
      u.uHaze.value = i === 0 ? 0.0021 : 0.0026
    })
    peaksRef.current.visible = env.mountains > 0.002
    ridgesRef.current.visible = env.ridges > 0.002
  })

  return (
    <>
      <group ref={peaksRef}>
        {peaks.map((m, i) => <mesh key={i} geometry={m.g} material={pm} position={m.pos} />)}
      </group>
      <group ref={ridgesRef}>
        {ridges.map((m, i) => <mesh key={i} geometry={m.g} material={rm} position={m.pos} />)}
      </group>
    </>
  )
}
