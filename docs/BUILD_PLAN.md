# KINTHOS build and expansion plan

This plan exists so the app grows without inventing features. Each phase ends with a test a person can run. Nothing is called done before that.

## What already exists in the market

Checked 13 December 2026 on official pages.

- **7 Cups**: listener chat, group rooms, 24/7 trained listeners. https://www.7cups.com/about/faq.php
- **Togetherall**: moderated peer support sold to institutions. https://togetherall.com/en-us/
- **HeyPeers**: peer groups, coaches, tools for organizations. https://organizations.heypeers.com/our-approach
- **NAMI Connection**: peer-led recovery groups, often virtual. https://www.nami.org/support-groups/nami-connection/

Human chat, groups and moderation are solved problems for them. KINTHOS cannot win on "we also have chat". It also cannot call any feature unreplicable. A funded competitor can copy any screen.

## What is defensible

A single feature is copyable. A habit of proof is harder to copy.

1. **A public review ledger.** Every state resource carries a date, the agency, the exact URL and the initials of the reviewer. A `ResourceReview` table records each change. Users can see when a number was last checked. No competitor publishes this.
2. **A receipt for consent.** Every share, invite and revocation is an event the member can read in plain words, with a time stamp. Not a settings toggle that hides behind a promise.
3. **No invented availability.** A supporter card shows real current availability from a schedule. When nobody is on, the app says so and shows national resources. We never fake a queue.
4. **Open safety rules.** The crisis routing rules, the moderation rules and the AI limits live in this repository under a license, so a clinic can audit them before adopting the app.
5. **A veteran path without a military skin.** The pathway is present in state selection and supporter filters, not a separate camo product.

These are the "unreplicable" parts in practice: verifiable data, member-readable audit, honest availability, public rules. Everything else is table stakes.

## Phases

### Phase 1: State resource ledger
- `ResourceReview` table, reviewer initials, change history.
- Admin screen to add a state entry and mark it reviewed.
- Test: adding a reviewed entry for one state shows its date and source. An unreviewed state still shows only the national set.

### Phase 2: Member AI key
- Per-member encrypted key with AES-GCM and a server secret `KEY_ENCRYPTION_SECRET`.
- The key never returns to the browser, only "set" or "not set".
- Providers: FreeBuff first. OpenAI-compatible endpoints next. Anthropic needs its own adapter and is not supported until then.
- Test: save a key, reload, chat uses it, delete it, chat falls back to the owner key or asks for one.

### Phase 3: Supporter directory and handoff
- Credential record with issuer, scope, expiry and verification date. No clinician claim.
- Availability from a schedule, not a green dot.
- Handoff requires an accept from the supporter before the member sees a name.
- Test: a request with no supporter online never says someone accepted.

### Phase 4: Groups and moderation
- Rooms with rules, report, mute, block and leave.
- Moderator actions on a separate log.
- Test: a blocked member's messages stop arriving for the blocker.

### Phase 5: Organization tenants
- Separate tenant, explicit member authorization, no group transcripts by default.
- Test: a tenant cannot read a member outside its consent scope.

## Rules for every phase

- No member count, rating, testimonial or response-time claim until the numbers are real and measured.
- Every button either works or is disabled with a reason.
- A test log goes with each phase. A screenshot is not a test.
- Any feature that touches health text waits for the provider data terms review.

## Still open before a public launch

- LICENSE decision (AGPL-3.0-only is proposed, not applied).
- Privacy policy and terms.
- Crisis text review by a peer support lead and counsel.
- Real device install test on iOS and Android.
- Accessibility audit against WCAG 2.2 AA.
- Backup and restore test on D1.
- Incident contact and on-call owner.
