import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { state, CH } from '../lib/journey'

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

      // a chapter title types itself in from below, letter by letter
      const enter = (sec, a, b) => {
        const chars = sec.querySelectorAll('.c')
        const d = b - a
        tl.fromTo(sec, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.0005 }, a)
        tl.fromTo(chars, { yPercent: 115, rotate: 7, opacity: 0 }, { yPercent: 0, rotate: 0, opacity: 1, duration: d * 0.55, stagger: (d * 0.45) / Math.max(chars.length, 1), ease: 'power3.out' }, a)
        const num = sec.querySelector('.num')
        if (num) tl.fromTo(num, { opacity: 0, x: -80 }, { opacity: 1, x: 0, duration: d, ease: 'power2.out' }, a)
        const cap = sec.querySelector(':scope > .cap')
        if (cap) tl.fromTo(cap, { opacity: 0, y: 24, filter: 'blur(6px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: d * 0.6, ease: 'power2.out' }, a + d * 0.45)
      }
      const leave = (sec, a, b) => {
        const chars = sec.querySelectorAll('.c')
        const d = b - a
        tl.fromTo(chars, { yPercent: 0, opacity: 1 }, { yPercent: -115, opacity: 0, duration: d * 0.6, stagger: (d * 0.4) / Math.max(chars.length, 1), ease: 'power2.in', immediateRender: false }, a)
        const num = sec.querySelector('.num')
        if (num) tl.fromTo(num, { opacity: 1, x: 0 }, { opacity: 0, x: 80, duration: d, ease: 'power2.in', immediateRender: false }, a)
        const cap = sec.querySelector(':scope > .cap')
        if (cap) tl.fromTo(cap, { opacity: 1, y: 0 }, { opacity: 0, y: -16, duration: d * 0.5, immediateRender: false }, a)
        tl.fromTo(sec, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.0005, immediateRender: false }, b)
      }

      tl.fromTo(q('hero'), { autoAlpha: 1, y: 0, filter: 'blur(0px)' }, { autoAlpha: 0, y: -60, filter: 'blur(10px)', duration: 0.022, ease: 'power2.in', immediateRender: false }, 0.012)
      tl.fromTo(q('mouse'), { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.012, immediateRender: false }, 0)
      enter(q('fold'), CH.unfold[1] - 0.003, CH.fold[0] + 0.01)
      leave(q('fold'), CH.turn[0] + 0.012, CH.turn[1] - 0.002)
      const ch = [
        ['takeoff', CH.takeoff], ['glide', CH.glide], ['sunset', CH.sunset], ['night', CH.night],
      ]
      ch.forEach(([id, [a, b]]) => {
        const late = id === 'takeoff' ? 0.035 : 0.018
        enter(q(id), a + late, a + late + 0.024)
        leave(q(id), b - 0.03, b - 0.008)
      })
      enter(q('landing'), 0.885, 0.915)
      ;['end1', 'end2', 'end3', 'end4'].forEach((k, i) =>
        tl.fromTo(q(k), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.02, ease: 'power2.out' }, CH.end[0] + 0.002 + i * 0.008))
    })
    return () => ctx.revert()
  }, [])
  return api
}
