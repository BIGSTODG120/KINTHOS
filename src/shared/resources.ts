// Reviewed resources only. Every entry needs a public source, a last reviewed
// date and a short note that says what it does and does not do. The per-state
// table starts empty on purpose: no state has been checked by a person yet, so
// the app shows the national set and says so.
//
// Add a state entry only after someone opens the official page, confirms the
// number and hours, and writes the date here. Do not copy another state's text.

export type Resource = {
  id: string
  name: string
  what: string
  url: string
  phone?: string
  text?: string
  hours: string
  reviewed: string
}

export const REVIEWED_ON = '2026-12-13'

export const NATIONAL_RESOURCES: Resource[] = [
  {
    id: '988',
    name: '988 Suicide and Crisis Lifeline',
    what: 'Free, confidential support for people in distress, and for the people who care about them. Call or text.',
    url: 'https://988lifeline.org/get-help/',
    phone: '988',
    text: '988',
    hours: '24 hours a day, 7 days a week',
    reviewed: REVIEWED_ON,
  },
  {
    id: 'vcl',
    name: 'Veterans Crisis Line',
    what: 'For veterans, service members and their families. Call 988 and press 1, or text 838255. You do not need to be enrolled in VA care.',
    url: 'https://www.ptsd.va.gov/gethelp/crisis_help.asp',
    phone: '988',
    text: '838255',
    hours: '24 hours a day, 7 days a week',
    reviewed: REVIEWED_ON,
  },
  {
    id: 'samhsa',
    name: 'SAMHSA National Helpline',
    what: 'Information and referral for mental health and substance use. It is not a counselling line.',
    url: 'https://www.samhsa.gov/find-help/helplines/national-helpline',
    phone: '1-800-662-4357',
    hours: '24 hours a day, 7 days a week, in English and Spanish',
    reviewed: REVIEWED_ON,
  },
  {
    id: 'nami',
    name: 'NAMI HelpLine',
    what: 'Information, resource referrals and support from a national mental health organization. NAMI does not control this app and does not endorse it.',
    url: 'https://www.nami.org/nami-helpline/',
    hours: 'See the site for current hours',
    reviewed: REVIEWED_ON,
  },
]

/** Checked state entries, keyed by two-letter code. Empty until a person reviews one. */
export const STATE_RESOURCES: Record<string, Resource[]> = {}

export const stateResources = (code: string | null) => (code ? (STATE_RESOURCES[code] ?? []) : [])
