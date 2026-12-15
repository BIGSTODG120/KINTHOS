# KINTHOS

# No one carries it alone.

**Crisis help one tap away. Local resources with a date. An AI guide that knows when to step aside. Free. Open source. Built for people, not for engagement.**

![The KINTHOS landing page: the artwork under "No one carries it alone", with Find support and Find local help buttons](docs/screenshots/landing.jpg)

KINTHOS is a peer support app for adults in the United States. It does not try to keep you scrolling. It does not invent a crowd. It helps you find the next step and then gets out of your way.

**Early build, not launched. No clinical or legal review.** Every claim here matches the app today. Nothing here promises a launch date.

**No hosted site.** This GitHub page is the only official home. There is no sign-up link to a live site. Run it on your own computer, or host your own copy under the license.

## Most support apps ask for your attention. We would rather give you a way out.

The internet turned care into a feed. Tap, scroll, stay. KINTHOS starts from the other side. The crisis line is on every page. Every number shows the day a person checked it. And when the AI reaches the edge of what it can do, it says so and points to a human.

No member counts to inflate. No testimonials to stage. No fake people waiting in a room. What you see is what is actually built.

## What we refuse to fake

- **The crisis line never hides.** Call or text 988 sits on every page, signed in or not. Lose the network and a bar adds call 911. A hard moment should not start with a search.
- **Every number has a date.** Each resource shows the day a person last checked it. If a state has not been checked, the app says so and shows the national options instead of guessing.
- **The AI stays in its lane.** It says it is an AI. It does not diagnose, prescribe or play clinician. When a person is needed, it points to real help.
- **No fake crowd.** No member counts. No testimonials. No ratings. No made-up wait times. The supporter directory stays empty until a real person agrees to be listed and someone checks their credential.
- **Your data has an exit.** Take your data out in one file. Delete your chats or your account. No ad tracker. No analytics. No tricks built into the buttons.
- **Scroll moves the page.** No hijacked wheel. When you press stop, the answer stops.

### A guide that knows its limits

![A real KINTHOS chat reply to a question about caregiver burnout, with the 988 and 911 lines shown](docs/screenshots/chat.jpg)

This reply came from the app running on a local computer with a live AI key. No sample member and no sample conversation sits in this repository. The local development user set the display name Sam for the screenshot.

### Help that shows its receipts

![The KINTHOS resources page showing checked national entries with reviewed dates and a state picker](docs/screenshots/resources.jpg)

Four national entries are live and dated. A state entry goes in only after a person checks the official page. Anyone can report a wrong number without an account.

### Your data and your key

![KINTHOS Settings showing the member key form, connection status, data export and deletion controls](docs/screenshots/settings.jpg)

Settings lets you set a display name, bring your own AI provider key, export your data and delete it. A saved key is encrypted on the server and only the last four characters ever come back to the page. Full technical details are in the [run guide](docs/RUN_IT.md).

## What you get today

- **Crisis help that stays visible.** 988 on every page, 911 when the network is gone, and an installable offline shell that keeps both close.
- **A resources page for all 50 states and DC.** Checked national entries with review dates. A state with no checked entry says "not reviewed yet" and shows the national set. Anyone can report a wrong number without an account.
- **An AI chat that helps you think.** Six starting points, streamed replies, a model picker, stop and regenerate, and a limit of 50 replies a day per member. Keys stay on the server.
- **Group rooms with a spine.** Open a room, post, remove your own message, close your room and share an invite link. A member can flag a message. A moderator can hide it or close the room.
- **A peer supporter directory that tells the truth.** It stays empty until a real person agrees to be listed, with the credential, who issued it and the day it was checked. Contact goes straight to that person. There is no in-app handoff yet.
- **Settings with real control.** Usage and reset time, connection status, moderator tools for admins, display name, data export, delete chats and delete account.
- **Privacy and terms written from the code.** They say plainly that a lawyer has not reviewed them yet. Both pages share one last-updated date and change as the build changes.

## What it is not

KINTHOS is **not therapy, diagnosis or medical advice**. It is **not an emergency service** and **not a 24/7 hotline**. It is **not a replacement for 911 or 988**. It is **not endorsed by the VA, NAMI or SAMHSA**.

If a life is in immediate danger, call 911. For the Suicide and Crisis Lifeline, call or text 988. Veterans can call 988 and press 1, or text 838255.

## Run it on your computer

You do not need a cloud account. You need Bun and one AI key.

```sh
git clone https://github.com/BIGSTODG120/KINTHOS.git
cd KINTHOS
bun install
cp .env.example .env
bun run dev
```

Open `.env` and paste one AI key. A free Groq key is enough to test. Or use a FreeBuff key. Your key stays in that ignored file and never appears in the app, in the page or in Git. Then open http://127.0.0.1:5173.

Local mode uses one fixed development account. If the server is still starting, the page retries twice and then shows a **Try again** button.

Want the full guide, including hosting your own copy and every check? Read [docs/RUN_IT.md](docs/RUN_IT.md). For what is built, what is not and what comes next, read [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md).

## White label for the people who do the work

Licensed peer support specialists and groups can run KINTHOS under their own name, in their own look, for their own community. The license allows it when its terms are met and the KINTHOS brand is not used.

You keep the crisis bar, the checked-resource ledger, the group rooms, the moderation queue, the member key vault and the honest empty states. Change the name, the artwork, the icons and the operator details for your organization. Bring your own hosting, AI key with a spending limit, moderator list, checked local resources and legal review.

Today this means copying the code and making it yours. There is no switch yet. The exact file list is in [docs/RUN_IT.md](docs/RUN_IT.md).

## Open source. Open door.

KINTHOS is licensed under **AGPL-3.0-only**. See [LICENSE](LICENSE). You can use, study, change and share it. If you run a changed copy as a network service, you must offer its source under the same license.

The KINTHOS name, the artwork in `public/brand/` and the icons in `public/icons/` belong to NYTHIS OBSIDIAN AI INC. They are not covered by the code license. Copyright (C) 2026 NYTHIS OBSIDIAN AI INC. The artwork file is the owner-supplied file, unchanged.

## Build it in the open

- Found a bug or have a question? Open an issue: https://github.com/BIGSTODG120/KINTHOS/issues
- Want to send a change? Read [CONTRIBUTING.md](CONTRIBUTING.md) first.
- Never post real health messages, personal data or AI keys in an issue, a pull request or a test.
- Found a security problem? Report it privately through the [Security tab](https://github.com/BIGSTODG120/KINTHOS/security). See [SECURITY.md](SECURITY.md).
