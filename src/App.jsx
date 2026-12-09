import { useEffect, useRef, Suspense } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Scene from './three/Scene'
import Overlay from './ui/Overlay'
import { useScrollJourney } from './scroll/useScrollJourney'
import { state } from './lib/journey'
import { ui } from './lib/ui'

// hero type: the title rises letter by letter, then the rest settles
function intro(delay = 0) {
  gsap.fromTo('.t-hero .display .c', { yPercent: 120, rotate: 8, opacity: 0 }, { yPercent: 0, rotate: 0, opacity: 1, duration: 1.3, delay: delay + 0.4, stagger: 0.07, ease: 'power4.out' })
  gsap.fromTo('.t-hero > :not(.display)', { y: 20, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1.2, delay: delay + 1.0, stagger: 0.12, ease: 'power3.out' })
}

export default function App() {
  const api = useScrollJourney()
  const veil = useRef()

  useEffect(() => {
    // pointer: steer, drag to spin, click for a flip or a gust
    const drag = { x: 0, y: 0, t: 0, moved: 0 }
    const move = (e) => {
      state.pointer.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1))
      if (ui.cursor) ui.cursor.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`
      if (state.pointerDown) {
        const now = performance.now() / 1000, dt = Math.max(now - drag.t, 0.008)
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y
        state.dragVX = state.dragVX * 0.6 + (dx / window.innerWidth / dt) * 0.4
        drag.moved += Math.abs(dx) + Math.abs(dy)
        drag.x = e.clientX; drag.y = e.clientY; drag.t = now
      }
    }
    const down = (e) => {
      if (e.target.closest && e.target.closest('button, a')) return
      state.pointerDown = true
      drag.x = e.clientX; drag.y = e.clientY; drag.t = performance.now() / 1000; drag.moved = 0
      document.body.classList.add('down')
    }
    const up = (e) => {
      if (!state.pointerDown) return
      state.pointerDown = false
      document.body.classList.remove('down')
      if (drag.moved < 8 && !(e.target.closest && e.target.closest('button, a'))) {
        state.clickAt = performance.now() / 1000
        if (ui.cursor) { ui.cursor.classList.remove('pop'); void ui.cursor.offsetWidth; ui.cursor.classList.add('pop') }
      }
    }
    const cancel = () => { state.pointerDown = false; document.body.classList.remove('down') }
    const decay = setInterval(() => { if (!state.pointerDown) state.dragVX *= 0.8 }, 50)
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', down, { passive: true })
    window.addEventListener('pointerup', up, { passive: true })
    window.addEventListener('pointercancel', cancel, { passive: true })
    // intro: the page breathes in from white
    gsap.fromTo(veil.current, { autoAlpha: 1 }, { autoAlpha: 0, duration: 1.6, delay: 0.25, ease: 'power2.inOut' })
    intro()
    return () => {
      clearInterval(decay)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
    }
  }, [])

  const replay = () => {
    if (state.replaying) return
    state.replaying = true
    gsap.to(veil.current, {
      autoAlpha: 1, duration: 0.9, ease: 'power2.inOut',
      onComplete: () => {
        window.scrollTo({ top: 0, behavior: 'instant' })
        ScrollTrigger.update()
        const { drive, proxy } = api.current
        if (drive) { drive.scrollTrigger?.update?.(); proxy.v = 0; drive.progress(0) }
        state.progress = 0
        state.p = 0
        gsap.to(veil.current, { autoAlpha: 0, duration: 1.4, delay: 0.3, ease: 'power2.inOut', onComplete: () => (state.replaying = false) })
        intro(0.4)
      },
    })
  }

  return (
    <>
      <Suspense fallback={null}>
        <Scene />
      </Suspense>
      <div className="vignette" />
      <Overlay onReplay={replay} />
      <div className="grain" />
      <div className="veil" ref={veil} />
      <div id="track" />
    </>
  )
}
