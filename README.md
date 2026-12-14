# KINTHOS

**No one carries it alone.**
Human connection first. AI-guided navigation. Built for everyone.

KINTHOS is a peer support web app for adults in the United States. It helps a person find reviewed national resources, read what peer support actually is, and start an AI-guided conversation that points to a real person when one is needed. It is not therapy, not an emergency service, and not a 24/7 hotline.

**Status: early build. Not launched. No clinical or legal review.** The lists below are the only claims this repository makes.

## Working today
- Public landing page with the owner-supplied artwork and a scroll-driven reveal.
- Public resources page: 50 states plus DC, reviewed national entries with a last-reviewed date, and an honest "not reviewed yet" note for every state that has no checked entry.
- AI chat: conversations in a sidebar, streamed Markdown replies, model picker, stop and regenerate, per-member daily limit. Keys stay on the server.
- Sign in with FreeBuff on a deployed site. Every member reply uses the owner's server-side FreeBuff key, so members pay nothing.
- Installable web app: manifest, icons, offline shell, standalone display on a home screen.
- Settings with usage, connection status and account deletion.

## Not built
Peer supporter profiles and handoff, group rooms, moderation tools, sponsor sharing, organization tenants, encrypted member keys, native apps. Do not describe these as features yet.

## Run it

```sh
bun install
bun run dev     # http://127.0.0.1:5173
bun run build   # dist/client and dist/ai_chat/index.js
bun run typecheck
```

Set `FREEBUFF_API_KEY` in `.env` for local work, or in Sites secrets after deploy.

Members can also bring their own OpenAI-compatible key in Settings (OpenAI, Groq, Together, OpenRouter). Each key is checked against the provider, encrypted with AES-GCM under `KEY_ENCRYPTION_SECRET`, and never sent back to the browser. Set that secret to a random string of 32 characters or more (`openssl rand -base64 48`). Without it the app refuses to store a member key and says why. It is a FreeBuff key (`fb_live_…`), not an OpenAI key. Only the request format is OpenAI-compatible. Give the key a monthly spend limit.

## Routes
Public: `/`, `/resources`
Members: `/app`, `/c/:id`, `/settings`

## Safety
- Crisis help is visible without signing in: call or text 988. Veterans can call 988 and press 1, or text 838255.
- The AI identifies itself, does not diagnose, does not prescribe, and hands off to crisis resources.
- No member count, testimonial, rating or response-time promise appears in the app.
- Every resource shows the date it was reviewed. A state with no checked entry shows the national set and says so.

## Privacy
Do not put real personal health messages in this repository, in issues, or in test data. Do not claim end-to-end encryption or HIPAA compliance. The AI provider's data terms must be reviewed before anyone sends real sensitive text.

## Brand
`public/brand/kinthos-master.webp` is the owner-supplied artwork, unchanged. `public/icons/` holds square crops of the same file for the home screen. Rights and trademark clearance are not verified.

## License
No license file yet. AGPL-3.0-only is the owner's stated preference and is not yet approved. Without a license, this code is not open source.
