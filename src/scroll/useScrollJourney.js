import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { state } from '../lib/journey'

gsap.registerPlugin(ScrollTrigger)

// One ScrollTrigger drives the whole film: a smoothed progress for the 3D
// and a scrubbed timeline for the type. Positions are in progress units.
export function useScrollJourney() {
  const api = useRef({})
  useLayoutEffect(() => {
    const proxy = { v: 0 }
    const ctx = gsap.context(() => {
      const drive = gsap.to(proxy, {
        v: 1,
        ease: 'none',
        scrollTrigger: { trigger: '#track', start: 'top top', end: 'bottom bottom', scrub: 1.1 },
        onUpdate: () => { if (!state.lock) state.progress = proxy.v },
      })
      api.current.drive = drive
      api.current.proxy = proxy

      const q = (s) => document.querySelector(`[data-t="${s}"]`)
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: '#track', start: 'top top', end: 'bottom bottom', scrub: 0.6 },
      })
      tl.set({}, {}, 1) // timeline length = 1
      const show = (el, a, b, from = { y: 30 }) =>
        tl.fromTo(el, { autoAlpha: 0, filter: 'blur(8px)', ...from }, { autoAlpha: 1, filter: 'blur(0px)', y: 0, x: 0, duration: b - a, ease: 'power2.out' }, a)
      const hide = (el, a, b, to = { y: -30 }) =>
        tl.fromTo(el, { autoAlpha: 1, filter: 'blur(0px)', y: 0, x: 0 }, { autoAlpha: 0, filter: 'blur(8px)', ...to, duration: b - a, ease: 'power2.in', immediateRender: false }, a)

      hide(q('hero'), 0.02, 0.06, { y: -50 })
      hide(q('mouse'), 0.0, 0.025, { y: 10 })
      show(q('fold'), 0.125, 0.15)
      hide(q('fold'), 0.39, 0.415)
      show(q('takeoff'), 0.445, 0.47, { x: -30 })
      hide(q('takeoff'), 0.53, 0.55)
      show(q('glide'), 0.575, 0.6, { x: -30 })
      hide(q('glide'), 0.665, 0.685)
      show(q('sunset'), 0.715, 0.74, { x: -30 })
      hide(q('sunset'), 0.795, 0.815)
      show(q('landing'), 0.885, 0.915)
      ;['end1', 'end2', 'end3', 'end4'].forEach((k, i) => show(q(k), 0.94 + i * 0.012, 0.965 + i * 0.012, { y: 14 }))
    })
    return () => ctx.revert()
  }, [])
  return api
}
