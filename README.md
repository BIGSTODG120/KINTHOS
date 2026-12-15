# KINTHOS

**No one carries it alone.**
Human connection first. AI-guided navigation. Built for everyone.

KINTHOS is an open source peer support web app for adults in the United States. It puts crisis help one tap away, shows resources a person has checked, and gives people an AI guide that knows when to step aside. Free for members. AI points to the next step. People make the difference.

It is not therapy, not an emergency service, and not a 24/7 hotline.

**Status: early build, not launched. No clinical or legal review.** Everything below is true of this code today. Nothing here promises a launch date.

**No hosted site.** This GitHub repository is the only official release. There is no live site to sign up for. Run it locally, or host your own copy under the license.

## Why KINTHOS exists

- **The crisis line never hides.** Call 988 is one tap away on every page, public or signed in. With no network, a bar adds call 911 on every page, and the landing and resources pages show 988 and 911 without signing in. A person in a hard moment should not have to find the number first.
- **AI points, people carry.** The assistant listens, helps someone think, and says plainly that it is an AI. It does not diagnose, prescribe or act like a clinician. When a person is needed, the app shows where real help is.
- **Every number has a date.** Each resource shows the date it was last checked, and state entries name the person who checked them. If a state has not been checked, the page says so and shows the national set instead of guessing.
- **No theatre.** No member counts, no testimonials, no star ratings, no promised reply times. If a feature is not built, it is not sold as one.
- **Open to copy.** The code is AGPL-3.0-only. A licensed specialist or peer support group can run their own branded copy for their own community. The KINTHOS name and artwork stay with their owner.

## What a person can do today

- **Public landing page** with the owner artwork and a short scroll opening. Scroll moves the page. Nothing hijacks the wheel, and the way in shows after one small nudge.
- **Resources page**: 50 states plus DC. Reviewed national entries with a last-reviewed date. A state with no checked entry says "not reviewed yet" and shows the national options. Anyone can report a wrong number without an account.
- **AI chat**: an empty chat asks "What can I help you with?" with six choices that fill the message box. Streamed Markdown replies, model picker, stop and regenerate, 50 replies a day per member. Keys stay on the server.
- **Knowledge files**: five short guidance notes the assistant gets with every reply. Crisis steps (988, 911, veterans 988 then press 1 or text 838255), what peer support is, finding help in a state, starting a hard conversation, and what happens to message text.
- **Group rooms**: open a room, post, remove your own message, close your own room, and make an invite link that opens the room for another signed-in member. A moderator can close any room and remove any message.
- **Moderation**: a member can flag a room message. A moderator reads the queue, hides the message or closes the report. The report keeps the text it captured.
- **Peer supporter directory**: a public page that stays empty until an admin adds a real person who agreed to be listed, with the credential, who issued it and the date it was checked. Contact goes straight to that person. There is no in-app handoff yet.
- **Privacy and terms pages** written from the code. They say plainly that a lawyer has not reviewed them, and name the operator and the AGPL-3.0-only license.
- **Settings**: usage and reset time, connection status, admin tools, a display name, a JSON data export and deletion. The display name is what rooms show. It is separate from the FreeBuff sign-in name, and rooms keep the name they were made with. Export downloads the member's display name, sign-in name and email, account id, usage, conversations, messages, opened rooms and own room posts. It never includes API keys. Account deletion removes chats, messages, the saved key and room posts, deletes empty rooms the member opened, closes rooms others wrote in, and keeps the resource ledger and every report as the record.
- **Member API keys**: a member can bring an OpenAI-compatible key for OpenAI, Groq, Together or OpenRouter, pasted in Settings, no env file needed. The key is sent over HTTPS, checked once with that provider, encrypted with AES-256-GCM under `KEY_ENCRYPTION_SECRET`, and the ciphertext is tied to that member and provider. Only the last four characters are shown. The key is never sent back to the browser and never written to logs. Without `KEY_ENCRYPTION_SECRET` the app refuses to store a member key and says so.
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
bun run e2e                    # Chrome drives the running app: chat, stop, limit, rooms, export, deletion (dev server running)
bun run secrets                # fails if a real key sits in a file Git tracks
bun run health                 # checks /api/health, exit 1 when unhealthy (for an external cron)
bun run import:resources       # validates a JSON file of checked state entries, then sends them to the local ledger
```

The landing hero entrance is one switch: `HERO_ENTRANCE` in `src/app/lib/hero.ts`. `'short'` opens the panel in half a screen of scroll and shows the copy early. `'long'` is the original 1.2 screens with the copy held until the panel is almost open.

Set `FREEBUFF_API_KEY` in `.env` for local work, or as a host secret on your own copy.

No credit card? Groq's free tier needs none. Create a key at https://console.groq.com/keys, then set both lines in `.env` and leave `FREEBUFF_API_KEY` empty:

```
OWNER_AI_PROVIDER=groq
OWNER_AI_KEY=gsk_...
```

The model picker then offers Groq's models. The free tier has a small daily limit, so use it to test, not to launch. Groq's terms say API inputs and outputs are not used for training unless you allow it, and not kept by default.

The rest of the setup is in [.env.example](.env.example): `KEY_ENCRYPTION_SECRET` (32 characters or more, random) to store member keys, and `ADMIN_EMAILS` for the moderator pages. A hosted copy also needs `FREEBUFF_CLIENT_ID` and `APP_ORIGIN` for real sign-in, plus `FREEBUFF_ISSUER` when your sign-in client uses a non-default issuer. Without the client ID and origin, a hosted copy refuses every sign-in.

A member key pasted in Settings never touches `.env`. It is checked once with its provider, encrypted with a fresh random IV, and tied to the member and the provider. Provider redirects are refused and one member can try 10 saves a minute. Removing the key or deleting the account deletes the stored row. The key is decrypted on the server only to call the provider for that member's replies.

## Routes

- Public: `/`, `/resources`, `/supporters`, `/privacy`, `/terms`
- Members: `/app`, `/c/:id`, `/settings`, `/rooms`, `/rooms/:id`
- Moderators: `/admin/reviews`, `/admin/moderation`, `/admin/supporters`, `/admin/monitor`

`ADMIN_EMAILS` is a comma list of the accounts that can use the moderator pages. Locally the word `dev-user` also works on 127.0.0.1.

## Host your own copy

There is no hosted KINTHOS site. To run your own copy:

1. Create a D1 database with `bunx wrangler d1 create kinthos`, then put its `database_id` in `wrangler.jsonc`. The binding must stay `DB`.
2. Set the host secrets with `bunx wrangler secret put`. Set the AI key as `FREEBUFF_API_KEY`, or set `OWNER_AI_PROVIDER` and `OWNER_AI_KEY`. Also set `KEY_ENCRYPTION_SECRET` and `ADMIN_EMAILS`.
3. Set the sign-in secrets `FREEBUFF_CLIENT_ID`, `APP_ORIGIN` and, if your client uses a non-default issuer, `FREEBUFF_ISSUER`. Register the sign-in client for your own origin. Without the client ID and origin, a hosted copy refuses every sign-in.
4. Run `bun run build`, then `bunx wrangler deploy`.

Tables are created on the first request. Read `wrangler.jsonc` and `.env.example` before you deploy.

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

`.github/workflows/ci.yml` runs the typecheck, the unit tests and the secret check on every push and pull request. The browser check, the offline check and the health script run on the developer's machine and are listed above.

## White label for licensed specialists

A licensed peer support specialist or group can take this code and run it under their own name for their own clients. That is allowed under AGPL-3.0-only as long as the AGPL terms are met and the KINTHOS brand is not used.

- **Keep**: the AGPL-3.0 license and the source offer to network users. Keep the crisis bar, the "not reviewed yet" rule and the no-fake-claims rule if you want the product to stay honest.
- **Change for your brand**: `BRAND` and `TAGLINE` in `src/shared/config.ts`, the names in `src/app/pages/Landing.tsx`, `Supporters.tsx` and `README.md`, the artwork in `public/brand/` and the icons in `public/icons/`, the operator name in `Terms.tsx`, `Privacy.tsx` and `Legal.tsx`, and `public/manifest.webmanifest`.
- **Bring your own**: hosting and secrets, an AI key with a spending limit, your own moderator list, your own checked state or local resources, and your own legal review before launch.

There is no switch for this yet. Today it is a fork and rebrand.

## Brand
KINTHOS is Copyright (C) 2026 NYTHIS OBSIDIAN AI INC. The KINTHOS name, the artwork in `public/brand/kinthos-master.webp` and the square crops in `public/icons/` belong to NYTHIS OBSIDIAN AI INC. They are not covered by the code license. The artwork file is the owner-supplied file, unchanged.

## License
AGPL-3.0-only. See [LICENSE](LICENSE). The source code is licensed under the GNU Affero General Public License version 3. The KINTHOS name, artwork and text are not licensed under it. A peer support specialist may run this code under their own name for licensed specialists, as long as the AGPL terms are met and the KINTHOS brand and artwork are not used.
