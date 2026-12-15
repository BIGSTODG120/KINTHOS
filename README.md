# KINTHOS

**No one carries it alone.**

Human connection first. AI-guided navigation. Built for everyone.

KINTHOS is a free, open source peer support web app for adults in the United States. Crisis help stays one tap away. Local resources show the date a person last checked them. An AI guide helps someone think through the next step and steps back when a person is needed.

![The KINTHOS landing page: artwork under "No one carries it alone", with Find support and Find local help buttons](docs/screenshots/landing.jpg)

**Status: early build, not launched. No clinical or legal review.** Every claim below matches the code in this repository today. Nothing here promises a launch date.

**No hosted site.** This GitHub repository is the only official release. There is no live site to sign up for. Run it on your own computer, or host your own copy under the license.

## What it feels like

- **Help first, sign-in later.** Call 988 sits on every page. With no network, a bar adds call 911. A person in a hard moment does not have to find the number first.
- **Find help near you.** Pick a state and see official services with the date each one was last checked. If nobody has checked that state yet, the app says so and shows the national options instead of guessing.
- **An AI guide that stays in its lane.** It listens, helps someone think, and says plainly that it is an AI. It does not diagnose, prescribe or pretend to be a clinician. When a person is needed, it points to real help.
- **A real person when you want one.** The peer supporter directory lists people who agreed to be listed, with the credential, who issued it and when a person checked it. Contact goes straight to that person.
- **A room to talk with others.** Open a group room, post, remove your own message, close your room and make an invite link. A member can flag a message. A moderator can hide it or close the room.
- **Your data, your key, your call.** Export your data as one JSON file. Delete all chats or all account data at any time. Bring your own provider key in Settings, or use the owner key. A saved key is never sent back to the browser.
- **No theatre.** No member counts, no testimonials, no star ratings, no promised reply times. If a feature is not built, it is not sold as one.

### An AI guide that knows its limits

![A real KINTHOS chat reply to a question about caregiver burnout, with the 988 and 911 lines shown](docs/screenshots/chat.jpg)

This reply came from the running app with a live owner key in the local `.env` file. The app uses a fixed local development user when hosted sign-in is not set. For the screenshots, that local user set the display name Sam. There are no seeded conversations or sample members in this repository.

### Every number has a date

![The KINTHOS resources page showing checked national entries with reviewed dates and a state picker](docs/screenshots/resources.jpg)

The four national entries are live. A state entry goes in only after a person checks the official page. The ledger records each change. Anyone can report a wrong number without an account.

### Your data and your key

![KINTHOS Settings showing the member API key form, connection status, data export and deletion controls](docs/screenshots/settings.jpg)

Settings shows usage and reset time, connection status, admin tools, a display name, data export and deletion. The display name is what rooms show. It is separate from the FreeBuff sign-in name, and rooms keep the name they were made with.

The export downloads the member's display name, sign-in name and email, account id, usage, conversations, messages, opened rooms and own room posts. It never includes API keys. Account deletion removes chats, messages, the saved key and room posts, deletes empty rooms the member opened, closes rooms others wrote in, and keeps the resource ledger and every report as the record.

A member can paste an OpenAI-compatible key for OpenAI, Groq, Together or OpenRouter in Settings, with no env file needed. The key is checked once with that provider, encrypted with AES-256-GCM under `KEY_ENCRYPTION_SECRET`, and tied to that member and provider. Only the last four characters are shown. Without `KEY_ENCRYPTION_SECRET` the app refuses to store a member key and says so.

## Try it in five minutes with your own API key

You need [Bun](https://bun.sh). Chrome or Edge is needed only for the browser checks. No hosted account, credit card or cloud setup is needed to run the app locally.

1. **Get the code and install it.**

   ```sh
   git clone https://github.com/BIGSTODG120/KINTHOS.git
   cd KINTHOS
   bun install
   ```

2. **Make your local settings file.** `.env` is git-ignored and must stay out of Git.

   ```sh
   cp .env.example .env
   ```

   Open `.env` and add your own AI key. Pick one:

   - **FreeBuff key**: set `FREEBUFF_API_KEY` to a key from https://freebuff.com/account/api.
   - **Groq free key**: create a key at https://console.groq.com/keys, then set `OWNER_AI_PROVIDER=groq` and `OWNER_AI_KEY` to that key. The free tier needs no credit card and has a small daily limit, so use it to test.

   Your key stays in `.env` on your computer. It is never printed by the app, never sent to the browser and never committed. The screenshots in this README were taken this way, and no key appears in them.

3. **Start the app.**

   ```sh
   bun run dev
   ```

   Open http://127.0.0.1:5173. Local mode uses the fixed `dev-user` account and a local database. If the server is still starting, the page retries twice and then shows a **Try again** button.

4. **Walk through it.**
   - Scroll the landing page. The panel opens and the way in appears.
   - Select **Open app**, pick one of the six prompts or type a message, and press Enter. The reply comes from your key.
   - Open **Resources** and pick a state. Reviewed entries appear where they exist. An unchecked state says so and shows the national set.
   - Open **Settings**. Try a display name. Add your own provider key under **Your API key**. Export your data. Delete the test chat when you are done. It is removed for good.

5. **Run the checks.** See [Checks](#checks) below. The unit tests and secret check need no key. The browser check makes two real AI replies and needs the dev server running.

## What a person can do today

- **Public landing page** with the owner artwork and a short scroll opening. Scroll moves the page. Nothing hijacks the wheel, and the way in shows after one small nudge.
- **Resources page**: 50 states plus DC. Reviewed national entries with a last-reviewed date. A state with no checked entry says "not reviewed yet" and shows the national options. Anyone can report a wrong number without an account.
- **AI chat**: an empty chat asks "What can I help you with?" with six choices that fill the message box. Streamed Markdown replies, model picker, stop and regenerate, 50 replies a day per member. Keys stay on the server.
- **Knowledge files**: five short guidance notes the assistant gets with every reply. Crisis steps (988, 911, veterans 988 then press 1 or text 838255), what peer support is, finding help in a state, starting a hard conversation, and what happens to message text.
- **Group rooms**: open a room, post, remove your own message, close your own room, and make an invite link that opens the room for another signed-in member. A moderator can close any room and remove any message.
- **Moderation**: a member can flag a room message. A moderator reads the queue, hides the message or closes the report. The report keeps the text it captured.
- **Peer supporter directory**: a public page that stays empty until an admin adds a real person who agreed to be listed, with the credential, who issued it and the date it was checked. There is no in-app handoff yet.
- **Privacy and terms pages** written from the code. They say plainly that a lawyer has not reviewed them, and name the operator and the AGPL-3.0-only license. Both pages share one last-updated date and change with the code.
- **Installable web app**: manifest, icons, offline shell, and an offline crisis bar with 988 and 911 on every page.
- **Report limits**: 20 resource reports a day for the whole app and 5 a day from one IP address. Only a SHA-256 hash of the address with a fixed prefix is stored. Never the raw IP.
- **Monitoring**: one JSON log line per server error, a public health probe, and a moderator status page for the worker instance.

## What is not built yet

- Email and password accounts. Sign-in is FreeBuff only.
- An in-app handoff request where a member asks a supporter and waits for acceptance. The directory gives direct contact instead.
- State-by-state resource entries with checked numbers. The ledger and admin form are ready. Today the four national entries are live, and each state entry goes in only after a person checks the official page. The import helper checks reviewer names before it sends anything.
- Real peer supporter rows. They need a real person who agrees to be listed.
- Sponsor sharing, organization tenants, native apps, a hosted alert service and uptime history.
- A multi-tenant admin or a white-label control panel. White label today means a fork.

Monitoring covers one worker instance and stores nothing. The health script can post to a webhook you run.

The phases and what is left are in [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md).

## White label for licensed specialists

A licensed peer support specialist or group can run this code under their own name for their own clients. This is allowed under AGPL-3.0-only when the AGPL terms are met and the KINTHOS brand is not used. You get the crisis bar, the checked-resource ledger, the group rooms, the moderation queue, the member key vault and the honest empty states.

There is no switch for this yet. Today it is a fork and rebrand. The changes are small:

- **Keep**: the AGPL-3.0 license and the source offer to network users. Keep the crisis bar, the "not reviewed yet" rule and the no-fake-claims rule if you want the product to stay honest.
- **Change for your brand**: `BRAND` and `TAGLINE` in `src/shared/config.ts`, the names in `src/app/pages/Landing.tsx`, `Supporters.tsx` and `README.md`, the artwork in `public/brand/` and the icons in `public/icons/`, the operator name in `Terms.tsx`, `Privacy.tsx` and `Legal.tsx`, and `public/manifest.webmanifest`.
- **Bring your own**: hosting and secrets, an AI key with a spending limit, your own moderator list, your own checked state or local resources, and your own legal review before launch.

## Run it

You need Bun (https://bun.sh). The browser and offline checks also need Chrome or Edge.

Copy `.env.example` to `.env` and set one AI key. Chat will not answer without one. `.env` is git-ignored and must stay that way.

```sh
bun install
bun run dev     # http://127.0.0.1:5173
bun run build   # dist/client and dist/ai_chat/index.js
bun run typecheck
bun test tests
bun scripts/d1-check.mjs        # ledger against local D1 (dev server running)
bun scripts/offline-check.mjs   # production build with the network off, after bun run build (needs Chrome or Edge)
bun run e2e                    # Chrome drives the running app: retry, chat, stop, limit, rooms, export, deletion (dev server running)
bun run secrets                # fails if a real key sits in a file Git tracks
bun run health                 # checks /api/health, exit 1 when unhealthy (for an external cron)
bun run import:resources       # validates a JSON file of checked state entries, then sends them to the local ledger
bun scripts/docs-screenshots.mjs # refreshes docs/screenshots from the local dev server (uses the AI key, clears local member data)
```

The landing hero entrance is one switch: `HERO_ENTRANCE` in `src/app/lib/hero.ts`. `'short'` opens the panel in half a screen of scroll and shows the copy early. `'long'` is the original 1.2 screens with the copy held until the panel is almost open.

Set `FREEBUFF_API_KEY` in `.env` for local work, or as a host secret on your own copy. No credit card? Groq's free tier needs none. Create a key at https://console.groq.com/keys, then set both lines in `.env` and leave `FREEBUFF_API_KEY` empty:

```
OWNER_AI_PROVIDER=groq
OWNER_AI_KEY=gsk_...
```

The model picker then offers Groq's models. Groq's terms say API inputs and outputs are not used for training unless you allow it, and not kept by default.

The rest of the setup is in [.env.example](.env.example): `KEY_ENCRYPTION_SECRET` (32 characters or more, random) to store member keys, and `ADMIN_EMAILS` for the moderator pages. A hosted copy also needs `FREEBUFF_CLIENT_ID` and `APP_ORIGIN` for real sign-in, plus `FREEBUFF_ISSUER` when your sign-in client uses a non-default issuer. Without the client ID and origin, a hosted copy refuses every sign-in.

## Host your own copy

There is no hosted KINTHOS site. To run your own copy:

1. Create a D1 database with `bunx wrangler d1 create kinthos`, then put its `database_id` in `wrangler.jsonc`. The binding must stay `DB`.
2. Set the host secrets with `bunx wrangler secret put`. Set the AI key as `FREEBUFF_API_KEY`, or set `OWNER_AI_PROVIDER` and `OWNER_AI_KEY`. Also set `KEY_ENCRYPTION_SECRET` and `ADMIN_EMAILS`.
3. Set the sign-in secrets `FREEBUFF_CLIENT_ID`, `APP_ORIGIN` and, if your client uses a non-default issuer, `FREEBUFF_ISSUER`. Register the sign-in client for your own origin. Without the client ID and origin, a hosted copy refuses every sign-in.
4. Run `bun run build`, then `bunx wrangler deploy`.

Tables are created on the first request. Read `wrangler.jsonc` and `.env.example` before you deploy.

## Routes

- Public: `/`, `/resources`, `/supporters`, `/privacy`, `/terms`
- Members: `/app`, `/c/:id`, `/settings`, `/rooms`, `/rooms/:id`
- Moderators: `/admin/reviews`, `/admin/moderation`, `/admin/supporters`, `/admin/monitor`

`ADMIN_EMAILS` is a comma list of the accounts that can use the moderator pages. Locally the word `dev-user` also works on 127.0.0.1.

## Safety

- Crisis help is visible without signing in: call or text 988. Veterans can call 988 and press 1, or text 838255. Immediate danger: call 911.
- The AI identifies itself, does not diagnose, does not prescribe, and hands off to crisis resources.
- No member count, testimonial, rating or response-time promise appears in the app.
- Every resource shows the date it was reviewed. A state with no checked entry shows the national set and says so.
- No one watches the app around the clock. Rooms and reports need a named moderator.

## Privacy

Do not put real personal health messages in this repository, in issues, or in test data. Do not claim end-to-end encryption or HIPAA compliance. Message text is read by the chosen AI provider (FreeBuff, Groq or the member's own provider). Check that provider's terms before anyone sends real sensitive text.

Report a security problem privately through the [Security tab](https://github.com/BIGSTODG120/KINTHOS/security). See [SECURITY.md](SECURITY.md). Never put a real key or another person's data in an issue.

## Get involved

- Open an issue for a bug or a question: https://github.com/BIGSTODG120/KINTHOS/issues
- Read [CONTRIBUTING.md](CONTRIBUTING.md) before you send a change.
- Keep real health messages, personal data and API keys out of issues, pull requests and tests.
- Report a security problem privately through the Security tab.

## Checks

`.github/workflows/ci.yml` runs the typecheck, the unit tests and the secret check on every push and pull request. The browser check, the offline check, the ledger check and the health script run on the developer's machine and are listed above.

## Brand

KINTHOS is Copyright (C) 2026 NYTHIS OBSIDIAN AI INC. The KINTHOS name, the artwork in `public/brand/kinthos-master.webp` and the square crops in `public/icons/` belong to NYTHIS OBSIDIAN AI INC. They are not covered by the code license. The artwork file is the owner-supplied file, unchanged.

## License

AGPL-3.0-only. See [LICENSE](LICENSE). The source code is licensed under the GNU Affero General Public License version 3. The KINTHOS name, artwork and text are not licensed under it. A peer support specialist may run this code under their own name for licensed specialists, as long as the AGPL terms are met and the KINTHOS brand and artwork are not used.
