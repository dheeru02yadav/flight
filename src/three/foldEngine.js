// FOLD ENGINE
// A sheet of paper is cut into convex panels along every crease of a classic
// dart airplane. Each fold rotates a set of panels about its own hinge line.
// Hinges ride on the panels that hold them, so folds compose physically:
// a later crease runs through layers that earlier folds stacked up.
//
// Fold frame: sheet in z=0, x in [-W, W] (span), y in [-H, H] (nose at +y).
import * as THREE from 'three'

export const W = 1
export const H = 1.4
const TAN225 = Math.tan(Math.PI / 8)
const LAYER = 0.0048 // spacing between stacked layers
const THICK = 0.0036 // paper thickness

// fold list, written in the flat-folded world of all earlier folds at 180 deg
// stage: which animation stage it belongs to; angle: final angle (deg)
export const FOLDS = [
  { stage: 0, a: [0, H], b: [-W, H - W], side: [-0.9, H - 0.05], dir: 1, angle: 179.2 },
  { stage: 0, a: [0, H], b: [W, H - W], side: [0.9, H - 0.05], dir: 1, angle: 179.2 },
  { stage: 1, a: [0, H], b: [-W, H - W / TAN225], side: [-0.8, 0], dir: 1, angle: 179.0 },
  { stage: 1, a: [0, H], b: [W, H - W / TAN225], side: [0.8, 0], dir: 1, angle: 179.0 },
  { stage: 2, a: [0, H + 1], b: [0, -H - 1], side: [0.5, 0], dir: -1, symmetric: true, angle: 166 },
  { stage: 3, a: [-0.055, 1.3], b: [-0.34, -H], side: [-0.9, -1.2], dir: 1, filter: (c) => c.x < 0, angle: 84 },
  { stage: 3, a: [-0.055, 1.3], b: [-0.34, -H], side: [-0.9, -1.2], dir: -1, filter: (c) => c.x > 0, angle: 84 },
]
export const STAGES = 4

// ---------- small geometry helpers ----------
const area2 = (poly) => {
  let s = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length]
    s += p.x * q.y - q.x * p.y
  }
  return s * 0.5
}
const centroid = (poly) => {
  const c = new THREE.Vector2()
  poly.forEach((p) => c.add(p))
  return c.multiplyScalar(1 / poly.length)
}
// keep the part of a convex polygon where side(p) >= 0
function clip(poly, a, b, keepSign) {
  const s = (p) => keepSign * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x))
  const out = []
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length]
    const sp = s(p), sq = s(q)
    if (sp >= -1e-9) out.push(p.clone())
    if ((sp > 1e-9 && sq < -1e-9) || (sp < -1e-9 && sq > 1e-9)) {
      const t = sp / (sp - sq)
      out.push(new THREE.Vector2().lerpVectors(p, q, t))
    }
  }
  // drop near duplicate points
  const clean = []
  out.forEach((p) => {
    if (!clean.length || clean[clean.length - 1].distanceTo(p) > 1e-7) clean.push(p)
  })
  if (clean.length > 2 && clean[0].distanceTo(clean[clean.length - 1]) < 1e-7) clean.pop()
  return clean
}

const _m = new THREE.Matrix4()
const _t = new THREE.Matrix4()
const _ax = new THREE.Vector3()
export function hingeMatrix(out, p, d, angle) {
  out.makeTranslation(p.x, p.y, p.z)
  _m.makeRotationAxis(_ax.copy(d), angle)
  out.multiply(_m)
  _t.makeTranslation(-p.x, -p.y, -p.z)
  return out.multiply(_t)
}

// ---------- build the crease pattern ----------
export function buildPattern() {
  let regions = [
    {
      poly: [new THREE.Vector2(-W, -H), new THREE.Vector2(W, -H), new THREE.Vector2(W, H), new THREE.Vector2(-W, H)],
      coef: [], // per fold rotation coefficient
      moved: 0,
      layer: 0,
      C: new THREE.Matrix4(), // uv -> world in the all-180 definition state
    },
  ]
  const hinges = []
  FOLDS.forEach((f, k) => {
    const a = new THREE.Vector3(f.a[0], f.a[1], 0)
    const b = new THREE.Vector3(f.b[0], f.b[1], 0)
    const side = new THREE.Vector3(f.side[0], f.side[1], 0)
    // orient hinge so that +angle moves the moving side towards dir*z
    const d = b.clone().sub(a).normalize()
    const rel = side.clone().sub(a)
    const n = rel.sub(d.clone().multiplyScalar(rel.dot(d))).normalize()
    if (Math.sign(d.clone().cross(n).z) !== f.dir) { const t = a.clone(); a.copy(b); b.copy(t) }
    const dd = b.clone().sub(a).normalize()
    const R = hingeMatrix(new THREE.Matrix4(), a, dd, Math.PI)

    const next = []
    const fixedTouching = []
    const movingPieces = []
    regions.forEach((r) => {
      const inC = new THREE.Matrix4().copy(r.C).invert()
      const c = centroid(r.poly)
      const eligible = !f.filter || f.filter(c)
      const ua = a.clone().applyMatrix4(inC), ub = b.clone().applyMatrix4(inC), us = side.clone().applyMatrix4(inC)
      const A2 = new THREE.Vector2(ua.x, ua.y), B2 = new THREE.Vector2(ub.x, ub.y)
      const sSign = Math.sign((B2.x - A2.x) * (us.y - A2.y) - (B2.y - A2.y) * (us.x - A2.x))
      const pieces = eligible
        ? [
            { poly: clip(r.poly, A2, B2, sSign), moving: true },
            { poly: clip(r.poly, A2, B2, -sSign), moving: false },
          ]
        : [{ poly: r.poly, moving: false }]
      pieces.forEach((pc) => {
        if (pc.poly.length < 3 || Math.abs(area2(pc.poly)) < 1e-6) return
        if (area2(pc.poly) < 0) pc.poly.reverse()
        const nr = { poly: pc.poly, coef: r.coef.slice(), moved: r.moved, layer: r.layer, C: r.C.clone() }
        if (pc.moving) {
          nr.coef[k] = f.symmetric ? 0.5 : 1
          nr.moved++
          nr.C.premultiply(R)
          movingPieces.push(nr)
        } else {
          nr.coef[k] = f.symmetric && eligible ? -0.5 : 0
          if (eligible) {
            // does it touch the hinge line?
            const dmin = Math.min(...pc.poly.map((p) => {
              const s = (B2.x - A2.x) * (p.y - A2.y) - (B2.y - A2.y) * (p.x - A2.x)
              return Math.abs(s) / A2.distanceTo(B2)
            }))
            if (dmin < 1e-5) fixedTouching.push({ r: nr, area: Math.abs(area2(pc.poly)) })
          }
        }
        next.push(nr)
      })
    })
    // restack layers of the flipped pieces (a flip reverses stacking order)
    const layers = next.filter((r) => !movingPieces.includes(r)).map((r) => r.layer)
    const top = Math.max(...layers), bot = Math.min(...layers)
    const mTop = Math.max(...movingPieces.map((r) => r.layer))
    const mBot = Math.min(...movingPieces.map((r) => r.layer))
    movingPieces.forEach((r) => {
      r.layer = f.dir > 0 ? top + 1 + (mTop - r.layer) : bot - 1 - (r.layer - mBot)
    })
    fixedTouching.sort((x, y) => y.area - x.area)
    const ref = fixedTouching[0].r
    const inRef = ref.C.clone().invert()
    hinges.push({
      p: a.clone().applyMatrix4(inRef),
      q: b.clone().applyMatrix4(inRef),
      refCoef: ref.coef.slice(0, k),
      stage: f.stage,
      angle: (f.angle * Math.PI) / 180,
    })
    regions = next
  })
  regions.forEach((r) => {
    while (r.coef.length < FOLDS.length) r.coef.push(0)
    r.offset = r.layer * LAYER * (r.moved % 2 ? -1 : 1)
  })
  return { regions, hinges }
}

// ---------- the live folding paper ----------
const tmpP = new THREE.Vector3(), tmpQ = new THREE.Vector3(), tmpD = new THREE.Vector3()

export class FoldingPaper {
  constructor({ subdiv = 2 } = {}) {
    const { regions, hinges } = buildPattern()
    this.regions = regions
    this.hinges = hinges
    this.mats = regions.map(() => new THREE.Matrix4())
    this.hingeWorld = hinges.map(() => ({ p: new THREE.Vector3(), d: new THREE.Vector3() }))
    this.angles = new Float32Array(FOLDS.length)

    // local vertices (uv + z offset), one flat list of triangles
    const loc = [], uvs = [], owner = []
    const pushTri = (ri, a, b, c, z) => {
      ;[a, b, c].forEach((p) => {
        loc.push(p.x, p.y, z)
        uvs.push((p.x + W) / (2 * W), (p.y + H) / (2 * H))
        owner.push(ri)
      })
    }
    const subdivide = (tri, lv, out) => {
      if (lv === 0) return out.push(tri)
      const [a, b, c] = tri
      const ab = a.clone().lerp(b, 0.5), bc = b.clone().lerp(c, 0.5), ca = c.clone().lerp(a, 0.5)
      subdivide([a, ab, ca], lv - 1, out)
      subdivide([ab, b, bc], lv - 1, out)
      subdivide([ca, bc, c], lv - 1, out)
      subdivide([ab, bc, ca], lv - 1, out)
    }
    regions.forEach((r, ri) => {
      const zt = r.offset + THICK / 2, zb = r.offset - THICK / 2
      const tris = []
      for (let i = 1; i < r.poly.length - 1; i++) subdivide([r.poly[0], r.poly[i], r.poly[i + 1]], subdiv, tris)
      tris.forEach(([a, b, c]) => { pushTri(ri, a, b, c, zt); pushTri(ri, a, c, b, zb) })
      for (let i = 0; i < r.poly.length; i++) {
        const p = r.poly[i], q = r.poly[(i + 1) % r.poly.length]
        loc.push(p.x, p.y, zt, p.x, p.y, zb, q.x, q.y, zb, p.x, p.y, zt, q.x, q.y, zb, q.x, q.y, zt)
        const u = (v) => [(v.x + W) / (2 * W), (v.y + H) / (2 * H)]
        uvs.push(...u(p), ...u(p), ...u(q), ...u(p), ...u(q), ...u(q))
        for (let j = 0; j < 6; j++) owner.push(ri)
      }
    })
    this.local = new Float32Array(loc)
    this.owner = new Uint16Array(owner)
    this.count = owner.length
    const g = new THREE.BufferGeometry()
    this.pos = new Float32Array(loc.length)
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(loc.length), 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2))
    this.geometry = g
    // model frame: fold -x -> X (span), fold -z -> Y (up), fold -y -> Z (tail)
    this.basis = new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, -1, 0, 0, -1, 0, 0, 0, 0, 0, 1)
    // centre on the finished plane
    this.update(1)
    g.computeBoundingBox()
    this.center = new THREE.Vector3()
    g.boundingBox.getCenter(this.center)
    this.size = new THREE.Vector3()
    g.boundingBox.getSize(this.size)
    this.basis.premultiply(new THREE.Matrix4().makeTranslation(-this.center.x, -this.center.y, -this.center.z))
    this.update(1)
    g.computeBoundingBox()
    g.computeBoundingSphere()
    g.boundingSphere.radius *= 2.5
    this.box = g.boundingBox.clone()
  }

  // progress 0..1 over the folding stages, eased per stage
  stageAngles(progress) {
    const s = THREE.MathUtils.clamp(progress, 0, 1) * STAGES
    FOLDS.forEach((f, k) => {
      let t = THREE.MathUtils.clamp(s - f.stage, 0, 1)
      // physical ease: lifts slowly, swings, settles with a tiny overshoot
      t = t < 1 ? 1 - Math.pow(1 - t, 3) * (1 + 2.2 * t) * 1.0 : 1
      t = THREE.MathUtils.clamp(t, 0, 1.04)
      this.angles[k] = f.angle * (Math.PI / 180) * t
    })
    return this.angles
  }

  update(progress, deform) {
    const angles = this.stageAngles(progress)
    const hw = this.hingeWorld
    const M = new THREE.Matrix4(), R = new THREE.Matrix4()
    // world hinges, each carried by its reference panel
    this.hinges.forEach((h, k) => {
      M.identity()
      for (let j = 0; j < k; j++) {
        const c = h.refCoef[j]
        if (c) M.premultiply(hingeMatrix(R, hw[j].p, hw[j].d, c * angles[j]))
      }
      tmpP.copy(h.p).applyMatrix4(M)
      tmpQ.copy(h.q).applyMatrix4(M)
      hw[k].p.copy(tmpP)
      hw[k].d.copy(tmpD.subVectors(tmpQ, tmpP).normalize())
    })
    this.regions.forEach((r, ri) => {
      const m = this.mats[ri].identity()
      for (let j = 0; j < this.hinges.length; j++) {
        const c = r.coef[j]
        if (c) m.premultiply(hingeMatrix(R, hw[j].p, hw[j].d, c * angles[j]))
      }
      m.premultiply(this.basis)
    })
    const L = this.local, P = this.pos, O = this.owner
    for (let i = 0; i < this.count; i++) {
      const e = this.mats[O[i]].elements
      const x = L[i * 3], y = L[i * 3 + 1], z = L[i * 3 + 2]
      P[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]
      P[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
      P[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
    }
    if (deform) deform(P, this.count)
    this.geometry.attributes.position.needsUpdate = true
    this.geometry.computeVertexNormals()
    this.geometry.attributes.normal.needsUpdate = true
  }
}
