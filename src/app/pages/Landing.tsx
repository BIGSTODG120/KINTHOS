import { ArrowRight, LifeBuoy, Users } from 'lucide-react'
import { Link } from 'react-router'

import { IrisHero } from '../components/IrisHero'
import { Logo } from '../components/Shell'

// The public front door. Every line is true today: no member counts, no
// testimonials, no response-time promises. The buttons go to real routes and
// crisis help is visible without signing in.
export function Landing() {
  return (
    <div className="min-h-dvh">
      <header className="relative z-20 mx-auto flex h-16 w-full max-w-[1080px] items-center justify-between gap-3 px-5 sm:px-8">
        <Logo to="/" />
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <Link to="/resources" className="hidden h-9 items-center rounded-control px-3 text-[13px] font-medium text-muted hover:bg-surface hover:text-fg sm:inline-flex">
            Resources
          </Link>
          <Link to="/supporters" className="hidden h-9 items-center rounded-control px-3 text-[13px] font-medium text-muted hover:bg-surface hover:text-fg sm:inline-flex">
            Peer supporters
          </Link>
          <a href="#crisis" aria-label="Urgent help" className="inline-flex h-9 items-center gap-2 rounded-control px-2.5 text-[13px] font-medium text-warning hover:bg-warning-soft sm:px-3">
            <LifeBuoy className="size-4" />
            <span className="hidden sm:inline">Urgent help</span>
            <span className="sm:hidden">Help</span>
          </a>
          <Link to="/app" className="inline-flex h-9 items-center rounded-control bg-accent px-3.5 text-[13px] font-semibold text-ink-soft hover:bg-[#5ce6f4]">
            Open app
          </Link>
        </nav>
      </header>

      <main>
        <IrisHero
          text="No one carries it alone."
          image={{ src: '/brand/kinthos-master.webp', alt: 'The KINTHOS artwork: four figures under a luminous K, above a sunrise lake' }}
        >
          <div className="mx-auto flex w-full max-w-[760px] flex-col items-center gap-4 text-center">
            <p className="max-w-xl text-[15.5px] leading-relaxed text-warm/80">
              Find resources for your state, learn what peer support looks like, and find a real peer supporter when you want one. AI points to the next step. People make the difference.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link to="/app" className="inline-flex h-12 items-center gap-2 rounded-control bg-accent px-6 text-[15px] font-medium text-ink-soft transition-colors hover:bg-[#5ce6f4]">
                Find support
                <ArrowRight className="size-4" />
              </Link>
              <Link to="/resources" className="inline-flex h-12 items-center rounded-control border border-warm/25 px-6 text-[15px] font-medium text-warm transition-colors hover:bg-warm/10">
                Find local help
              </Link>
            </div>
            <p className="text-[12.5px] text-warm/60">Free to use. You sign in when you start a conversation.</p>
          </div>
        </IrisHero>

        <section id="crisis" className="mx-auto w-full max-w-[1080px] px-5 pt-16 sm:px-8">
          <div className="rounded-card border border-warning/30 bg-warning-soft p-5 sm:p-6">
            <h2 className="text-[16px] font-semibold text-warning">If someone is in danger right now</h2>
            <p className="mt-2 max-w-3xl text-[14.5px] leading-relaxed text-fg">
              This app is not an emergency service and no one watches it around the clock. In the United States, call or text <strong>988</strong> for the Suicide and Crisis Lifeline. Veterans and service members can call 988 and press 1, or text 838255. If a life is in immediate danger, call 911.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href="tel:988" className="inline-flex h-10 items-center rounded-control bg-warning px-4 text-[14px] font-semibold text-ink-soft">Call 988</a>
              <a href="sms:988" className="inline-flex h-10 items-center rounded-control border border-warning/40 px-4 text-[14px] font-medium text-fg">Text 988</a>
              <a href="https://988lifeline.org/get-help/" target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-control border border-warning/40 px-4 text-[14px] font-medium text-fg">988lifeline.org</a>
            </div>
          </div>
        </section>

        <section id="how" className="mx-auto w-full max-w-[1080px] px-5 py-16 sm:px-8">
          <h2 className="text-[26px] font-semibold tracking-[-0.02em]">Three ways in</h2>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">Pick the one that fits today. You can change your mind at any point.</p>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              {
                icon: <LifeBuoy className="size-4" />,
                title: 'A clear next step',
                body: 'Choose your state and see official resources with the date each one was last reviewed. When a state has not been checked, the app says so and shows national options instead.',
              },
              {
                icon: <Users className="size-4" />,
                title: 'A real person',
                body: 'Open the peer supporter directory. Each listed person agreed to be listed. You see their credential, who issued it and when a person checked it, then contact them directly.',
              },
              {
                icon: <ArrowRight className="size-4" />,
                title: 'AI that stays in its lane',
                body: 'The assistant helps you think and find information. It does not diagnose, prescribe or pretend to be a clinician, and it points to crisis help when that matters more.',
              },
            ].map((card) => (
              <li key={card.title} className="rounded-card border border-line bg-surface p-5">
                <span className="grid size-9 place-items-center rounded-tile bg-accent-soft text-accent">{card.icon}</span>
                <h3 className="mt-4 text-[16px] font-semibold">{card.title}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-muted">{card.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto w-full max-w-[1080px] px-5 pb-16 sm:px-8">
          <div className="rounded-card border border-line bg-surface-2/60 p-6 sm:p-8">
            <h2 className="text-[20px] font-semibold tracking-[-0.01em]">What this is not</h2>
            <ul className="mt-4 grid gap-2 text-[14.5px] leading-relaxed text-muted sm:grid-cols-2">
              <li>Not therapy, diagnosis or medical advice.</li>
              <li>Not a 24/7 staffed hotline.</li>
              <li>Not a replacement for emergency services.</li>
              <li>Not endorsed by the VA, NAMI or SAMHSA.</li>
            </ul>
            <p className="mt-4 text-[13.5px] leading-relaxed text-faint">
              The app is still in build. Features appear here only after they work and pass a test, and nothing on this page promises a launch date.
            </p>
          </div>
        </section>

        <footer className="border-t border-line">
          <div className="mx-auto flex w-full max-w-[1080px] flex-wrap items-center justify-between gap-3 px-5 py-6 text-[12.5px] text-faint sm:px-8">
            <span>KINTHOS. Peer support and AI guidance are not emergency services or clinical treatment.</span>
            <span className="flex gap-4">
              <Link to="/resources" className="font-medium text-fg underline underline-offset-2">Resources</Link>
              <Link to="/supporters" className="font-medium text-fg underline underline-offset-2">Peer supporters</Link>
              <Link to="/privacy" className="font-medium text-fg underline underline-offset-2">Privacy</Link>
              <Link to="/terms" className="font-medium text-fg underline underline-offset-2">Terms</Link>
              <Link to="/app" className="font-medium text-fg underline underline-offset-2">Open the app</Link>
            </span>
          </div>
        </footer>
      </main>
    </div>
  )
}
