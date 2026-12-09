import { useEffect, useRef, Suspense } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Scene from './three/Scene'
import Overlay from './ui/Overlay'
import { useScrollJourney } from './scroll/useScrollJourney'
import { state } from './lib/journey'

export default function App() {
  const api = useScrollJourney()
  const veil = useRef()

  useEffect(() => {
    const move = (e) => {
      state.pointer.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1))
    }
    window.addEventListener('pointermove', move, { passive: true })
    // intro: the page breathes in from white
    gsap.fromTo(veil.current, { autoAlpha: 1 }, { autoAlpha: 0, duration: 1.6, delay: 0.25, ease: 'power2.inOut' })
    gsap.fromTo('.t-hero > *', { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1.4, delay: 0.5, stagger: 0.12, ease: 'power3.out' })
    return () => window.removeEventListener('pointermove', move)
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
        gsap.fromTo('.t-hero > *', { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1.4, delay: 0.6, stagger: 0.12, ease: 'power3.out' })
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
