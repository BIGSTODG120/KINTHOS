import { useEffect, useRef, useState, type ReactNode } from 'react'

import { HERO } from '../lib/hero'

// Scroll moves the page. It does not hijack the wheel. A small circle set into
// the headline opens into the artwork panel as the section scrolls, and the
// copy stays below the panel so no words ever sit on the logo.
//
// The loop sleeps when the section is off screen or has caught up. Reduced
// motion gets a plain hero: headline, artwork, copy, no animation.

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const smooth = (t: number) => t * t * (3 - 2 * t)

type Props = {
  text: string
  /** Which word the circle sits in front of. Defaults to the last. */
  at?: number
  image: { src: string; alt: string }
  children?: ReactNode
  /** How much page scroll the opening takes, in screen heights. Defaults to the landing hero setting. */
  length?: number
}

export function IrisHero({ text, at, image, children, length = HERO.length }: Props) {
  const host = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const dot = useRef<HTMLSpanElement>(null)
  const line = useRef<HTMLParagraphElement>(null)
  const hint = useRef<HTMLParagraphElement>(null)
  const outro = useRef<HTMLDivElement>(null)
  const [calm, setCalm] = useState(false)
  const words = text.split(' ')
  const slot = clamp(at ?? words.length - 1, 0, words.length)

  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    setCalm(reduced)
    if (reduced) return

    const el = host.current!
    let p = 0
    let raf = 0
    let landed = false
    let then = performance.now()
    let onScreen = false
    let running = false

    const wake = () => {
      if (running || !onScreen) return
      running = true
      then = performance.now()
      raf = requestAnimationFrame(tick)
    }
    addEventListener('scroll', wake, { passive: true })
    addEventListener('resize', wake)
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      wake()
    })
    io.observe(el)

    function tick() {
      if (!onScreen) {
        running = false
        return
      }
      const now = performance.now()
      const dt = Math.min(0.05, (now - then) / 1000)
      then = now
      const box = el.getBoundingClientRect()
      const h = window.innerHeight
      const target = clamp(-box.top / Math.max(1, box.height - h), 0, 1)
      p = Math.abs(target - p) > 0.5 || Math.abs(target - p) < 0.0001 ? target : p + (target - p) * (1 - Math.exp(-dt * 7))
      const k = clamp(p / 0.88, 0, 1)

      // The circle grows from the dot inside the headline, in the panel's own
      // coordinates, until it covers the whole panel and nothing else.
      const frame = panel.current!.getBoundingClientRect()
      const d = dot.current!.getBoundingClientRect()
      const r0 = d.width / 2
      const x = d.left - frame.left + r0
      const y = d.top - frame.top + d.height / 2
      const m = smooth(k)
      const dx = Math.max(x, frame.width - x)
      const dy = Math.max(y, frame.height - y)
      const rEnd = Math.hypot(dx, dy) + 4
      const r = r0 * (rEnd / r0) ** (k * 0.75 + k * k * 0.25)
      panel.current!.style.clipPath = `circle(${r.toFixed(2)}px at ${x.toFixed(2)}px ${y.toFixed(2)}px)`
      // At rest the circle has the dot's own size. Hide the panel then, so the
      // dot does not show a gold speck of artwork under it.
      panel.current!.style.opacity = k > 0.02 ? '1' : '0'

      // The panel lifts and settles, so it reads as a window opening rather
      // than a photo being blown up.
      panel.current!.style.transform = `translateY(${((1 - m) * 14).toFixed(2)}px)`
      // The copy starts right under the panel, so a short panel never leaves a
      // hole in the middle of the screen.
      outro.current!.style.top = `${(panel.current!.offsetTop + panel.current!.offsetHeight + 20).toFixed(0)}px`

      line.current!.style.opacity = (1 - clamp((k - 0.28) / 0.34, 0, 1)).toFixed(3)
      hint.current!.style.opacity = (0.8 * (1 - clamp(p / 0.05, 0, 1))).toFixed(3)

      // Written straight to the node: this must not depend on a React render
      // landing in the same frame as the scroll. The two points come from the
      // one hero switch in src/app/lib/hero.ts.
      if (!landed && p > HERO.arrive) {
        landed = true
        outro.current!.dataset.arrived = 'true'
      } else if (landed && p < HERO.leave) {
        landed = false
        outro.current!.dataset.arrived = 'false'
      }
      if (p === target) {
        running = false
        return
      }
      raf = requestAnimationFrame(tick)
    }

    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      removeEventListener('scroll', wake)
      removeEventListener('resize', wake)
    }
  }, [text, slot])

  const headline = (hidden: boolean) => (
    <p
      ref={hidden ? undefined : line}
      aria-hidden={hidden || undefined}
      className="absolute inset-0 flex items-center justify-center px-[6vw] text-center"
    >
      <span className="max-w-[19ch] text-balance text-[clamp(2.4rem,6.4vw,5.6rem)] font-semibold leading-[0.98] tracking-[-0.05em]">
        {words.map((word, i) => (
          <span key={`${word}-${i}`}>
            {i === slot && (
              <>
                <span
                  ref={hidden ? undefined : dot}
                  aria-hidden
                  className="round mr-[0.2em] ml-[0.04em] inline-block size-[0.62em] rounded-full bg-cyan align-[-0.02em] shadow-[0_0_40px_rgb(35_217_235/0.55)]"
                />
                {hidden && <span className="sr-only"> </span>}
              </>
            )}
            <span className="inline-block py-[0.08em] [clip-path:inset(0_-0.5em)]">
              <span className="iris-rise inline-block" style={{ animationDelay: `${0.15 + i * 0.06}s` }}>
                {word}
              </span>
            </span>
            {i < words.length - 1 ? ' ' : null}
          </span>
        ))}
      </span>
    </p>
  )

  if (calm) {
    return (
      <section className="mx-auto flex w-full max-w-[1080px] flex-col items-center px-5 pb-14 pt-4 text-center sm:px-8">
        <p className="text-[12px] font-medium uppercase tracking-[0.22em] text-accent">Peer support, not clinical care</p>
        <h1 className="mt-4 max-w-[16ch] text-balance text-[42px] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-[56px]">{text}</h1>
        <img src={image.src} alt={image.alt} className="mt-8 h-auto w-full max-w-[760px] rounded-card ring-1 ring-white/10" />
        <div className="mt-8 max-w-[640px]">{children}</div>
      </section>
    )
  }

  return (
    <section ref={host} className="relative" style={{ height: `${(length + 1) * 100}svh` }}>
      <div ref={stage} className="sticky top-0 h-svh overflow-hidden bg-bg">
        {/* The artwork panel. Empty at first: the circle has no size. */}
        <div
          ref={panel}
          className="absolute left-1/2 top-[9vh] aspect-[3/2] w-[min(92vw,84vh)] -translate-x-1/2 overflow-hidden rounded-card ring-1 ring-white/10 will-change-transform"
          style={{ clipPath: 'circle(0px at 50% 50%)' }}
        >
          <img src={image.src} alt={image.alt} className="size-full object-cover" />
        </div>

        {headline(false)}

        <p
          ref={hint}
          aria-hidden
          className="pointer-events-none absolute bottom-[38vh] left-1/2 -translate-x-1/2 text-[12px] font-medium uppercase tracking-[0.3em] text-muted"
        >
          Scroll
        </p>

        <div
          ref={outro}
          data-arrived="false"
          className="iris-outro pointer-events-none absolute inset-x-0 z-10 flex flex-col items-center justify-start px-5 pb-10 [&_a,&_button]:pointer-events-auto"
        >
          {children}
        </div>

        <style>{`
          .iris-rise { animation: iris-up 1.1s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
          @keyframes iris-up { from { transform: translateY(110%); } }
          /* Hidden means gone: no click target and no focus stop before the
             panel has opened. Opacity alone would leave both. */
          .iris-outro { visibility: hidden; opacity: 0; transition: opacity 0.6s cubic-bezier(0.22, 1, 0.36, 1), visibility 0s linear 0.6s; }
          .iris-outro[data-arrived="true"] { visibility: visible; opacity: 1; transition: opacity 0.6s cubic-bezier(0.22, 1, 0.36, 1), visibility 0s; }
          .iris-outro :is(a, p, div) { transform: translateY(20px); opacity: 0; transition: transform 0.9s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.7s cubic-bezier(0.22, 1, 0.36, 1); }
          .iris-outro[data-arrived="true"] :is(a, p, div) { transform: none; opacity: 1; }
          .iris-outro[data-arrived="true"] :is(a) { transition-delay: 0.1s; }
        `}</style>
      </div>
    </section>
  )
}
