// Procedural paper: warm white, faint fibres, soft cockling. Used for colour and bump.
import * as THREE from 'three'

export function makePaperTextures(size = 1024) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  g.fillStyle = '#f7f6f3'
  g.fillRect(0, 0, size, size)
  // soft cockles
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * size, y = Math.random() * size, r = size * (0.05 + Math.random() * 0.18)
    const gr = g.createRadialGradient(x, y, 0, x, y, r)
    const a = 0.012 + Math.random() * 0.016
    gr.addColorStop(0, Math.random() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(205,198,186,${a})`)
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // fibres
  for (let i = 0; i < size * 14; i++) {
    const x = Math.random() * size, y = Math.random() * size
    const ang = Math.random() * Math.PI, len = 2 + Math.random() * 9 * (size / 1024)
    g.strokeStyle = Math.random() < 0.55 ? `rgba(150,140,125,${0.05 + Math.random() * 0.07})` : `rgba(255,255,255,${0.12 + Math.random() * 0.15})`
    g.lineWidth = 0.6 + Math.random() * 0.6
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + Math.cos(ang + 0.6) * len * 0.5, y + Math.sin(ang + 0.6) * len * 0.5, x + Math.cos(ang) * len, y + Math.sin(ang) * len)
    g.stroke()
  }
  // grain
  const img = g.getImageData(0, 0, size, size)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 9
    d[i] += n; d[i + 1] += n; d[i + 2] += n
  }
  g.putImageData(img, 0, 0)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  map.wrapS = map.wrapT = THREE.RepeatWrapping

  // bump: fibres + cockles as height
  const b = document.createElement('canvas')
  b.width = b.height = size / 2
  const bg = b.getContext('2d')
  bg.drawImage(c, 0, 0, size / 2, size / 2)
  const bump = new THREE.CanvasTexture(b)
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping
  return { map, bump }
}
