# KINTHOS build and expansion plan

This plan exists so the app grows without inventing features. Each phase ends with a test a person can run. Nothing is called done before that.

Status checked 15 December 2026. Each phase below says what is built and what is still open.

## What already exists in the market

Checked 13 December 2026 on official pages.

- **7 Cups**: listener chat, group rooms, 24/7 trained listeners. https://www.7cups.com/about/faq.php
- **Togetherall**: moderated peer support sold to institutions. https://togetherall.com/en-us/
- **HeyPeers**: peer groups, coaches, tools for organizations. https://organizations.heypeers.com/our-approach
- **NAMI Connection**: peer-led recovery groups, often virtual. https://www.nami.org/support-groups/nami-connection/

Human chat, groups and moderation are solved problems for them. KINTHOS cannot win on "we also have chat". It also cannot call any feature unreplicable. A funded competitor can copy any screen.

## What is defensible

These are goals for the product. Only the public review ledger exists today.

A single feature is copyable. A habit of proof is harder to copy.

1. **A public review ledger.** Every state resource carries a date, the agency, the exact URL and the initials of the reviewer. A `ResourceReview` table records each change. Users can see when a number was last checked. No competitor publishes this.
2. **A receipt for consent.** Every share, invite and revocation is an event the member can read in plain words, with a time stamp. Not a settings toggle that hides behind a promise.
3. **No invented availability.** A supporter card shows real current availability from a schedule. When nobody is on, the app says so and shows national resources. We never fake a queue.
4. **Open safety rules.** The crisis routing rules, the moderation rules and the AI limits live in this repository under a license, so a clinic can audit them before adopting the app.
5. **A veteran path without a military skin.** The pathway is present in state selection and supporter filters, not a separate camo product.

These are the "unreplicable" parts in practice: verifiable data, member-readable audit, honest availability, public rules. Everything else is table stakes.

## Phases

### Phase 1: State resource ledger

Status: partly built.

- Built: the resource ledger table, the change history table, the admin form, and the import helper. The import helper checks reviewer names before it sends anything.
- Live: the four national entries. Each state entry goes in only after a person checks the official page. An unreviewed state says so and shows the national set.
- Open: state-by-state entries with checked numbers.
- Test: adding a reviewed entry for one state shows its date and source. An unreviewed state still shows only the national set.

### Phase 2: Member AI key

Status: built for OpenAI-compatible providers.

- Built: a per-member key encrypted with AES-256-GCM under `KEY_ENCRYPTION_SECRET`. Each save uses a fresh random IV. The ciphertext is bound to the member and the provider. The browser gets back only the provider, the last four characters and the date.
- Providers: OpenAI, Groq, Together and OpenRouter. FreeBuff or Groq as the owner key covers members without their own key. Anthropic needs its own adapter and is not supported.
- Test: save a key, reload, chat uses it, delete it, chat falls back to the owner key or asks for one.

### Phase 3: Supporter directory and handoff

Status: partly built.

- Built: the public directory page, the admin form, and credential, issuer and reviewed-date fields. The directory stays empty until a real person agrees to be listed.
- Open: schedule-based availability, the handoff request with an accept step, and real supporter rows.
- Test: a request with no supporter online never says someone accepted. A card shows real current availability from a schedule.

### Phase 4: Groups and moderation

Status: partly built.

- Built: rooms, the ability to remove your own message, close your own room, create an invite link, flag a message, and read the moderator queue. A moderator can hide a message, close a report, close a room and remove a message. A report keeps the text it captured.
- Open: mute, block and leave, room rules, and a separate moderator action log.
- Test: a blocked member's messages stop arriving for the blocker.

### Phase 5: Organization tenants

Status: not built.

- Separate tenant, explicit member authorization, no group transcripts by default.
- Test: a tenant cannot read a member outside its consent scope.

## Rules for every phase

- No member count, rating, testimonial or response-time claim until the numbers are real and measured.
- Every button either works or is disabled with a reason.
- A test log goes with each phase. A screenshot is not a test.
- Any feature that touches health text waits for the provider data terms review.

## Still open before a public launch

- Real checked state resource entries and real peer supporter rows.
- Clinical and legal review of the crisis content, privacy policy and terms. The privacy and terms pages exist and are written from the code, but no lawyer has reviewed them.
- End-to-end test of real FreeBuff sign-in and a second member account on a hosted copy.
- Real device install test on iOS and Android.
- Accessibility audit against WCAG 2.2 AA.
- Hosted D1 backup and restore test. The local D1 backup and restore test passed on 15 December 2026. See the note below. A hosted database restore still waits for hosting.
- Incident contact and on-call owner.

The license is settled: AGPL-3.0-only is applied in [LICENSE](../LICENSE).

## Local backup and restore check

Passed on 15 December 2026 on the local D1 database. The test exported a SQL backup, moved the local D1 state away, restored the backup into a fresh state with `wrangler d1 execute --local --file`, and checked rooms, room messages, invites, display name and the resource ledger through the running app. The pre-test backup was restored afterward to remove the test data. The steps are in [RUN_IT.md](RUN_IT.md#backup-and-restore-local-d1). The same test on a hosted D1 database is still open because there is no hosted site.

## Order to take the launch blockers next without hosting

Ranked by what can be finished without hosting a site, a phone or other people:

1. **Accessibility audit against WCAG 2.2 AA.** Can be done on the local app with keyboard, zoom, contrast and screen reader checks. The cost is time and care, not hosting.
2. **Real checked state resource entries.** Can be entered and dated locally in the admin ledger, one state at a time. Each entry needs a person to check the official page. The full set is long work, not blocked by hosting.
3. **Incident contact and on-call owner.** The owner can choose a named person and a contact path now. Real cover still needs someone who can answer.
4. **Real device install test on iOS and Android.** Needs physical phones. Without hosting, a secure public address or a tunnel is needed for install and offline tests.
5. **Real peer supporter rows.** Needs real people who agree to be listed and checked credentials. It cannot be finished alone.
6. **Clinical and legal review.** Needs a clinician and a lawyer. It cannot be finished alone and needs time and money.
7. **Real FreeBuff sign-in and a second member account test.** Needs a hosted copy and a registered sign-in client. This one waits for hosting.
8. **Hosted D1 backup and restore test.** Needs a hosted database. The local test is done.
