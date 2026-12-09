import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { env, state, CH } from '../lib/journey'
import { ui } from '../lib/ui'
import { pose } from './director'
import { GROUND_Y } from './flightSim'

const CHAPTERS = [
  ['hero', 'Prologue'], ['unfold', 'The sheet'], ['fold', 'Fold'], ['turn', 'Fold'], ['takeoff', 'Takeoff'],
  ['glide', 'Glide'], ['sunset', 'Above'], ['night', 'Night'], ['landing', 'Home'], ['end', 'Home'],
]
const NUM = { Prologue: 1, 'The sheet': 2, Fold: 2, Takeoff: 3, Glide: 4, Above: 5, Night: 6, Home: 7 }

// writes the editorial HUD straight to the DOM from the render loop
export default function Hud() {
  const last = useRef({ ink: -1, ch: '', stats: 0, step: -1, end: -1 })
  useFrame(() => {
    const L = last.current
    const p = state.p
    if (ui.root && Math.abs(env.text - L.ink) > 0.004) {
      L.ink = env.text
      const v = Math.round(17 + (255 - 17) * env.text)
      ui.root.style.setProperty('--ink', `rgb(${v},${v},${Math.round(v * 0.99)})`)
      ui.root.style.setProperty('--ink-soft', `rgba(${v},${v},${v},0.55)`)
    }
    let name = 'Prologue'
    for (const [k, n] of CHAPTERS) if (p >= CH[k][0]) name = n
    if (name !== L.ch && ui.chapter) {
      L.ch = name
      ui.chapter.textContent = name
      ui.count.textContent = `0${NUM[name]} / 07`
      if (ui.cursorLabel) ui.cursorLabel.textContent = name === 'Prologue' ? 'DRAG · CLICK' : ['Takeoff', 'Glide', 'Above', 'Night'].includes(name) ? 'CLICK · GUST' : ''
    }
    if (ui.stats && L.stats++ % 6 === 0) {
      const flying = p > CH.takeoff[0] + 0.01 && p < CH.landing[1]
      ui.stats.style.opacity = flying ? 1 : 0
      if (flying) {
        const alt = ((pose.pos.y - GROUND_Y) * 1.0).toFixed(1)
        const spd = pose.speed.toFixed(1)
        const w = pose.wind
        const zone = pose.boost > 0.3 ? 'gust' : w.y > 1.4 ? 'rising air' : Math.abs(w.x) > 0.8 ? 'side wind' : pose.gust > 0.5 ? 'thermals' : 'calm'
        ui.stats.textContent = `ALT ${alt}  ·  SPEED ${spd}  ·  WIND ${zone.toUpperCase()}`
      }
    }
    if (ui.steps) {
      const fp = (p - CH.fold[0]) / (CH.fold[1] - CH.fold[0])
      const step = p < CH.unfold[1] ? -1 : p > CH.turn[1] ? 9 : Math.max(0, Math.min(4, Math.floor(fp * 4 + 0.999)))
      if (step !== L.step) {
        L.step = step
        ;[...ui.steps.children].forEach((el, i) => el.classList.toggle('on', i <= step && step < 9))
        ui.steps.style.opacity = step >= 0 && step < 9 ? 1 : 0
      }
    }
    if (ui.bar) ui.bar.style.transform = `scaleX(${p.toFixed(4)})`
    const end = p > CH.end[0] + 0.015 ? 1 : 0
    if (end !== L.end && ui.cue) {
      L.end = end
      ui.cue.style.opacity = end ? 0 : 1
      ui.replay.style.opacity = end ? 1 : 0
      ui.replay.style.pointerEvents = end ? 'auto' : 'none'
    }
  })
  return null
}
