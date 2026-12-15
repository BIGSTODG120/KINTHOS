# KINTHOS

**No one carries it alone.**
Human connection first. AI-guided navigation. Built for everyone.

KINTHOS is a peer support web app for adults in the United States. It helps a person find reviewed national resources, read what peer support actually is, and start an AI-guided conversation that points to a real person when one is needed. It is not therapy, not an emergency service, and not a 24/7 hotline.

**Status: early build. Not launched. No clinical or legal review.** The lists below are the only claims this repository makes.

## Working today
- Public landing page with the owner-supplied artwork and a scroll-driven reveal.
- Public resources page: 50 states plus DC, reviewed national entries with a last-reviewed date, and an honest "not reviewed yet" note for every state that has no checked entry.
- AI chat: an empty chat offers a short "What can I help you with?" chooser that fills the message box, conversations in a sidebar, streamed Markdown replies, model picker, stop and regenerate, per-member daily limit. Keys stay on the server.
- Knowledge files: five short guidance notes the assistant gets with every reply, covering crisis steps (988, 911, veterans 988 then press 1), what peer support is, finding help in a state, starting a hard conversation, and what happens to message text. See `src/worker/knowledge.ts`.
- Sign in with FreeBuff on a deployed site. Every member reply uses the owner's server-side FreeBuff key, so members pay nothing.
- Group rooms for signed-in members: open a room, post, remove your own message, close your own room, and make an invite link that opens the room for another signed-in member. A moderator can close any room and remove any message.
- Moderation: a member can flag a room message, and a moderator reads the queue, hides the message or closes the report. The report keeps the text it captured.
- Peer supporter directory: a public page that stays empty until an admin adds a real person who agreed to be listed, with the credential, who issued it and the date it was checked.
- Privacy and terms pages written from the code. They say plainly that a lawyer has not reviewed them.
- Encrypted member API keys for OpenAI, Groq, Together and OpenRouter, as described below.
- Installable web app: manifest, icons, offline shell, and an offline crisis bar with 988 and 911 on every page.
- Settings with usage, connection status, admin tools, a JSON data export and deletion. Export downloads the member's account fields, usage, conversations, messages, opened rooms and own room posts. It never includes API keys. Account deletion removes chats, messages, the saved key and room posts, closes the member's rooms, and keeps the resource ledger and every report as the record.
- Public resource reports are capped at 20 a day for the whole app and 5 a day from one IP address. Only a SHA-256 hash of the address with a fixed prefix is stored. Never the raw IP.
- Basic monitoring: one JSON log line per server error, a public health probe, and a moderator status page with the database state, AI key, error count and row counts for the worker instance.

## Not built
Email and password accounts (sign-in is FreeBuff only), a scheduled handoff with a supporter, sponsor sharing, organization tenants, native apps, a hosted alert service and uptime history. Do not describe these as features yet. Monitoring covers one worker instance and stores nothing. The health script can post to a webhook you run.

## Run it

```sh
bun install
bun run dev     # http://127.0.0.1:5173
bun run build   # dist/client and dist/ai_chat/index.js
bun run typecheck
bun test tests
bun scripts/d1-check.mjs        # ledger against local D1 (dev server running)
bun scripts/offline-check.mjs   # production build with the network off (needs Chrome or Edge)
bun run e2e                    # Chrome drives the running app: chat, stop, limit, deletion (dev server running)
bun run secrets                # fails if a real key sits in a file Git tracks
bun run health                 # checks /api/health, exit 1 when unhealthy (for an external cron)
bun run import:resources       # validates a JSON file of checked state entries, then sends them to the local ledger
```

The landing hero entrance is one switch: `HERO_ENTRANCE` in `src/app/lib/hero.ts`. `'short'` opens the panel in half a screen of scroll and shows the copy early. `'long'` is the original 1.2 screens with the copy held until the panel is almost open.

Set `FREEBUFF_API_KEY` in `.env` for local work, or in Sites secrets after deploy.

No credit card? Groq's free tier needs none. Create a key at https://console.groq.com/keys, then set both lines in `.env` and leave `FREEBUFF_API_KEY` empty:

```
OWNER_AI_PROVIDER=groq
OWNER_AI_KEY=gsk_...
```

The model picker then offers Groq's models. The free tier has a small daily limit, so use it to test, not to launch.

Members can also bring their own OpenAI-compatible key in Settings (OpenAI, Groq, Together, OpenRouter). Each key is checked against the provider, encrypted with AES-GCM under `KEY_ENCRYPTION_SECRET`, and never sent back to the browser. The model picker lists that provider's own models, read from the provider with the member's key, because provider ids differ. Set that secret to a random string of 32 characters or more (`openssl rand -base64 48`). Without it the app refuses to store a member key and says why. It is a FreeBuff key (`fb_live_…`), not an OpenAI key. Only the request format is OpenAI-compatible. Give the key a monthly spend limit.

## Routes
Public: `/`, `/resources`, `/supporters`, `/privacy`, `/terms`
Members: `/app`, `/c/:id`, `/settings`, `/rooms`, `/rooms/:id`
Moderators: `/admin/reviews`, `/admin/moderation`, `/admin/supporters`, `/admin/monitor`

`ADMIN_EMAILS` is a comma list of the accounts that can use the moderator pages. Locally the word `dev-user` also works. The preview server does not receive every secret, so check admin pages on the dev server.

## Safety
- Crisis help is visible without signing in: call or text 988. Veterans can call 988 and press 1, or text 838255.
- The AI identifies itself, does not diagnose, does not prescribe, and hands off to crisis resources.
- No member count, testimonial, rating or response-time promise appears in the app.
- Every resource shows the date it was reviewed. A state with no checked entry shows the national set and says so.

## Privacy
Do not put real personal health messages in this repository, in issues, or in test data. Do not claim end-to-end encryption or HIPAA compliance. The AI provider's data terms must be reviewed before anyone sends real sensitive text.

## Brand
KINTHOS is Copyright (C) 2026 NYTHIS OBSIDIAN AI INC. The KINTHOS name, the artwork in `public/brand/kinthos-master.webp` and the square crops in `public/icons/` belong to NYTHIS OBSIDIAN AI INC. They are not covered by the code license. The artwork file is the owner-supplied file, unchanged.

## License
AGPL-3.0-only. See `LICENSE`. The source code is licensed under the GNU Affero General Public License version 3. The KINTHOS name, artwork and text are not licensed under it. A peer support specialist may run this code under their own name for licensed specialists, as long as the AGPL terms are met and the KINTHOS brand and artwork are not used.
