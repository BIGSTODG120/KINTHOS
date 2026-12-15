import { ArrowLeft, LifeBuoy } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { Logo } from './Shell'

/**
 * The date the legal text last changed. This is the only place the date lives:
 * both pages read it, so the two can never disagree. Change it in the same
 * commit as the text.
 */
export const LEGAL_UPDATED = '15 December 2026'

/**
 * The shared frame for the privacy and terms pages. Public, no sign in, and
 * linked from the landing page footer.
 */
export function LegalPage({ title, summary, children }: { title: string; summary: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-16 w-full max-w-[760px] items-center justify-between gap-3 px-5 sm:px-8">
        <Logo to="/" />
        <span className="flex items-center gap-1">
          <a href="tel:988" className="inline-flex h-9 items-center gap-1.5 rounded-control px-2.5 text-[13px] font-semibold text-warning hover:bg-warning-soft">
            <LifeBuoy className="size-4" /> Call 988
          </a>
          <Link to="/" className="inline-flex h-9 items-center gap-1.5 rounded-control px-2.5 text-[13px] font-medium text-muted hover:bg-surface hover:text-fg">
            <ArrowLeft className="size-4" /> Back
          </Link>
        </span>
      </header>
      <main className="mx-auto w-full max-w-[760px] px-5 pb-20 pt-4 sm:px-8">
        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em] sm:text-[36px]">{title}</h1>
        <p className="mt-3 max-w-[62ch] text-[15px] leading-relaxed text-muted">{summary}</p>
        <p className="mt-2 text-[12.5px] text-faint">Last updated {LEGAL_UPDATED}</p>
        <div className="mt-8 space-y-7">{children}</div>
        <footer className="mt-12 border-t border-line pt-5 text-[12.5px] leading-relaxed text-faint">
          This text describes what the code does today. A lawyer has not reviewed it. The operator of this deployment is responsible for the final text.{' '}
          <Link to="/resources" className="font-medium text-fg underline underline-offset-2">
            Resources
          </Link>{' '}
          <Link to="/supporters" className="font-medium text-fg underline underline-offset-2">
            Peer supporters
          </Link>
        </footer>
      </main>
    </div>
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{title}</h2>
      <div className="mt-2 space-y-2 text-[14px] leading-relaxed text-muted">{children}</div>
    </section>
  )
}
