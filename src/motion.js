import gsap from 'gsap'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

export function mountMotion() {
  const media = gsap.matchMedia()
  let lenis
  media.add('(prefers-reduced-motion: no-preference)', () => {
    lenis = new Lenis({
      duration: 0.85,
      smoothWheel: true,
      prevent: element => element.closest('dialog, input, textarea, select') !== null,
    })
    const tick = time => lenis.raf(time * 1000)
    gsap.ticker.add(tick)

    gsap.from('.welcome, .soundbox, .assistant', {
      opacity: 0.45,
      y: 15,
      duration: 0.46,
      stagger: 0.08,
      ease: 'power2.out',
      clearProps: 'opacity,transform',
    })
    const tap = event => {
      if (!(event.target instanceof Element)) return
      const control = event.target.closest('button:not(:disabled)')
      if (!control) return
      gsap.fromTo(control, { scale: 0.975 }, {
        scale: 1,
        duration: 0.32,
        ease: 'back.out(2)',
        overwrite: true,
        clearProps: 'transform',
      })
    }
    document.addEventListener('click', tap)
    return () => {
      document.removeEventListener('click', tap)
      gsap.ticker.remove(tick)
      lenis.destroy()
      lenis = undefined
    }
  })
  return target => {
    if (typeof target === 'number') {
      if (lenis) lenis.scrollTo(target)
      else window.scrollTo({ top: target, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    } else if (lenis) {
      const offset = -Math.max(12, parseFloat(getComputedStyle(target).scrollMarginTop) || 0)
      lenis.scrollTo(target, { offset })
    } else target.scrollIntoView({ block: 'start' })
  }
}
