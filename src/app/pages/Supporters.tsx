import { ArrowLeft, Check, LifeBuoy, Mail, Phone } from 'lucide-react'
import { Link } from 'react-router'

import { stateName } from '../../shared/states'
import type { Supporter } from '../../shared/types'
import { Logo } from '../components/Shell'
import { Spinner } from '../components/ui'
import { useSupporters } from '../lib/api'

// Public. No sign in: someone looking for a person should not have to make an
// account first. Every card names the credential, who issued it and the date a
// person checked the entry. The page is empty until a real person agrees.
export function Supporters() {
  const supporters = useSupporters()
  const items = supporters.data?.items ?? []

  return (
    <div className="min-h-dvh">
      <header className="relative z-20 mx-auto flex h-16 w-full max-w-[880px] items-center justify-between gap-3 px-5 sm:px-8">
        <Logo to="/" />
        <span className="flex items-center gap-1">
          <a href="tel:988" className="inline-flex h-9 items-center gap-1.5 rounded-control px-2.5 text-[13px] font-semibold text-warning hover:bg-warning-soft">
            <LifeBuoy className="size-4" />
            Call 988
          </a>
          <Link to="/" className="inline-flex h-9 items-center gap-1.5 rounded-control px-2.5 text-[13px] font-medium text-muted hover:bg-surface hover:text-fg">
            <ArrowLeft className="size-4" />
            Back
          </Link>
        </span>
      </header>

      <main className="mx-auto w-full max-w-[880px] px-5 pb-20 pt-4 sm:px-8">
        <h1 className="max-w-[20ch] text-balance text-[34px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[44px]">Peer supporters</h1>
        <p className="mt-3 max-w-[62ch] text-[15.5px] leading-relaxed text-muted">
          Every person listed here agreed to be listed. Each entry names the credential they hold, who issued it, and the date a person checked it.
        </p>

        {supporters.isLoading && (
          <div className="mt-10 flex items-center gap-3 text-[13.5px] text-muted">
            <Spinner />
            Loading the directory…
          </div>
        )}

        {supporters.isError && (
          <p className="mt-8 rounded-card border border-line bg-surface-2/60 p-5 text-[14px] leading-relaxed text-fg">
            The directory did not load. Check your connection and open this page again. No one is contacted by this page.
          </p>
        )}

        {!supporters.isLoading && !supporters.isError && items.length === 0 && (
          <div className="mt-8 rounded-card border border-line bg-surface-2/60 p-5">
            <p className="text-[14.5px] text-fg">No peer supporters are listed yet.</p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
              This page fills only with real people who agreed to be listed. Until then, use the reviewed resources or start a conversation in the app.
            </p>
          </div>
        )}

        {items.length > 0 && (
          <ul className="mt-8 space-y-3">
            {items.map((person) => (
              <SupporterCard key={person.id} person={person} />
            ))}
          </ul>
        )}

        <section className="mt-10 rounded-card border border-line bg-surface-2/60 p-5">
          <h2 className="text-[15px] font-semibold">What a peer supporter does</h2>
          <p className="mt-2 max-w-[62ch] text-[14px] leading-relaxed text-muted">
            A peer supporter has lived experience and training to listen and walk beside you. They are not a clinician and they do not diagnose or prescribe. If life is in immediate danger, call 988 or call 911.
          </p>
        </section>

        <p className="mt-6 max-w-[62ch] text-[12.5px] leading-relaxed text-faint">
          Want to be listed? Ask the person who runs this app. Each entry is added by hand after the credential is checked, and the person can ask to be removed at any time.
        </p>
      </main>
    </div>
  )
}

function SupporterCard({ person }: { person: Supporter }) {
  const region = person.region === 'US' ? 'National (US)' : stateName(person.region)
  const phone = person.contact.replace(/[^0-9+]/g, '')
  return (
    <li className="rounded-card border border-line bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[16.5px] font-semibold">{person.name}</h2>
        <span className="text-[12.5px] text-faint">{region}</span>
      </div>
      <p className="mt-1 text-[13.5px] text-muted">{person.role}</p>
      <p className="mt-2 text-[13px] text-faint">
        {person.credential}, issued by {person.credentialBody}
      </p>
      <p className="mt-2 max-w-[62ch] text-[14px] leading-relaxed text-muted">{person.bio}</p>
      <p className="mt-2 text-[13px] text-faint">{person.available}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <a
          href={person.contactKind === 'email' ? `mailto:${person.contact}` : `tel:${phone}`}
          className="inline-flex h-9 items-center gap-1.5 rounded-control bg-accent px-3.5 text-[13.5px] font-semibold text-ink-soft hover:bg-[#5ce6f4]"
        >
          {person.contactKind === 'email' ? <Mail className="size-3.5" /> : <Phone className="size-3.5" />}
          {person.contactKind === 'email' ? 'Email' : 'Call'}
        </a>
        <span className="inline-flex items-center gap-1.5 text-[12px] text-success">
          <Check className="size-3.5" />
          Checked by {person.reviewer} on {person.reviewedOn}
        </span>
      </div>
      <p className="mt-2 text-[12px] leading-relaxed text-faint">
        Your message goes straight to this person. This app does not see it and does not route it.
      </p>
    </li>
  )
}
