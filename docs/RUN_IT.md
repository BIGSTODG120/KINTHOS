# Run, host and check KINTHOS

This is the technical guide. For the product story, see [README.md](../README.md).

**Status: early build, not launched. No clinical or legal review.** Every claim here matches the code in this repository today. Nothing here promises a launch date.

**No hosted site.** This GitHub repository is the only official release. Run it on your own computer, or host your own copy under the license.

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

The model picker then offers Groq's models. Groq's terms say API inputs and outputs are not used for training unless you allow it, and not kept by default. The free tier has a small daily limit, so use it to test, not to launch.

The rest of the setup is in [.env.example](../.env.example): `KEY_ENCRYPTION_SECRET` (32 characters or more, random) to store member keys, and `ADMIN_EMAILS` for the moderator pages. A hosted copy also needs `FREEBUFF_CLIENT_ID` and `APP_ORIGIN` for real sign-in, plus `FREEBUFF_ISSUER` when your sign-in client uses a non-default issuer. Without the client ID and origin, a hosted copy refuses every sign-in.

### Member API keys

A member can paste an OpenAI-compatible key for OpenAI, Groq, Together or OpenRouter in Settings, with no env file needed. The key is sent over HTTPS, checked once with that provider, encrypted with AES-256-GCM under `KEY_ENCRYPTION_SECRET`, and the ciphertext is tied to that member and provider. Only the last four characters are shown. The key is never sent back to the browser and never written to logs. Without `KEY_ENCRYPTION_SECRET` the app refuses to store a member key and says so. Provider redirects are refused and one member can try 10 saves a minute. Removing the key or deleting the account deletes the stored row. The key is decrypted on the server only to call the provider for that member's replies.

### Limits and monitoring

- **Daily reply limit**: 50 replies a day per member. A reply you stop still counts, because the request was already sent.
- **Report limits**: 20 resource reports a day for the whole app and 5 a day from one IP address. Only a SHA-256 hash of the address with a fixed prefix is stored. Never the raw IP.
- **Monitoring**: one JSON log line per server error, a public health probe, and a moderator status page for the worker instance. It covers one worker instance and stores nothing. The health script can post to a webhook you run.

### Known gaps

- Email and password accounts are not built. Sign-in is FreeBuff only.
- Sign-in is replaced by one fixed local development user on loopback when no hosted sign-in client is set.
- No in-app handoff request exists. The supporter directory gives direct contact instead.
- Only the four national resource entries are live. A state entry goes in only after a person checks the official page.
- No real peer supporter rows are seeded. They need a real person who agrees to be listed.
- Sponsor sharing, organization tenants, native apps, a hosted alert service and uptime history are not built.
- A multi-tenant admin and a white-label control panel are not built. White label today means a fork.

The phases and what is left are in [docs/BUILD_PLAN.md](BUILD_PLAN.md).

## Host your own copy

There is no hosted KINTHOS site. To run your own copy:

1. Create a D1 database with `bunx wrangler d1 create kinthos`, then put its `database_id` in `wrangler.jsonc`. The binding must stay `DB`.
2. Set the host secrets with `bunx wrangler secret put`. Set the AI key as `FREEBUFF_API_KEY`, or set `OWNER_AI_PROVIDER` and `OWNER_AI_KEY`. Also set `KEY_ENCRYPTION_SECRET` and `ADMIN_EMAILS`.
3. Set the sign-in secrets `FREEBUFF_CLIENT_ID`, `APP_ORIGIN` and, if your client uses a non-default issuer, `FREEBUFF_ISSUER`. Register the sign-in client for your own origin. Without the client ID and origin, a hosted copy refuses every sign-in.
4. Run `bun run build`, then `bunx wrangler deploy`.

Tables are created on the first request. Read `wrangler.jsonc` and `.env.example` before you deploy.

## Backup and restore (local D1)

This check passed on the local database on 15 December 2026. These commands use the local D1 database only. Do not add `--remote` unless you mean to act on a hosted database.

Export a backup:

```sh
bun x wrangler d1 export ai-chat --local --skip-confirmation --output backup.sql
```

The file holds the schema and the rows. Treat it as sensitive because it can hold member data and encrypted keys. Keep it out of Git.

To restore into a fresh local database:

1. Stop every local server that uses the `.wrangler` state, including `bun run dev` and any preview server.
2. Move `.wrangler/state/v3/d1` to a safe place, for example a temp folder. Keep it until the checks pass.
3. Restore the SQL file:

   ```sh
   bun x wrangler d1 execute ai-chat --local --file backup.sql
   ```

4. Start `bun run dev` and check `/api/health`, `/api/me`, `/api/rooms` and `/api/resources`.

The SQL export creates tables and inserts rows. It does not drop tables that already exist. Restore it only into an empty local D1 state.

## Routes

- Public: `/`, `/resources`, `/supporters`, `/privacy`, `/terms`
- Members: `/app`, `/c/:id`, `/settings`, `/rooms`, `/rooms/:id`
- Moderators: `/admin/reviews`, `/admin/moderation`, `/admin/supporters`, `/admin/monitor`

`ADMIN_EMAILS` is a comma list of the accounts that can use the moderator pages. Locally the word `dev-user` also works on 127.0.0.1.

## White label for licensed specialists

A licensed peer support specialist or group can take this code and run it under their own name for their own clients. That is allowed under AGPL-3.0-only as long as the AGPL terms are met and the KINTHOS brand is not used.

- **Keep**: the AGPL-3.0 license and the source offer to network users. Keep the crisis bar, the "not reviewed yet" rule and the no-fake-claims rule if you want the product to stay honest.
- **Change for your brand**: `BRAND` and `TAGLINE` in `src/shared/config.ts`, the names in `src/app/pages/Landing.tsx`, `Supporters.tsx` and `README.md`, the artwork in `public/brand/` and the icons in `public/icons/`, the operator name in `Terms.tsx`, `Privacy.tsx` and `Legal.tsx`, and `public/manifest.webmanifest`.
- **Bring your own**: hosting and secrets, an AI key with a spending limit, your own moderator list, your own checked state or local resources, and your own legal review before launch.

There is no switch for this yet. Today it is a fork and rebrand.

## Checks

`.github/workflows/ci.yml` runs the typecheck, the unit tests and the secret check on every push and pull request. The browser check, the offline check, the ledger check and the health script run on the developer's machine and are listed above.

## Brand and license

KINTHOS is Copyright (C) 2026 NYTHIS OBSIDIAN AI INC. The KINTHOS name, the artwork in `public/brand/kinthos-master.webp` and the square crops in `public/icons/` belong to NYTHIS OBSIDIAN AI INC. They are not covered by the code license. The artwork file is the owner-supplied file, unchanged.

AGPL-3.0-only. See [LICENSE](../LICENSE). The source code is licensed under the GNU Affero General Public License version 3. The KINTHOS name, artwork and text are not licensed under it. A peer support specialist may run this code under their own name for licensed specialists, as long as the AGPL terms are met and the KINTHOS brand and artwork are not used.
