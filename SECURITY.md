# Security

KINTHOS is an early build. Reports are read and fixed as fast as one person can.

## Report a problem privately

Do not open a public issue for a security problem. Use the **Report a vulnerability** button in the Security tab of this repository on GitHub. That opens a private advisory only the maintainers can read.

Include what you did, what happened, and what part of the app it touches. Do not include real health messages, passwords, API keys or other people's data. Use a test account and made-up text.

## What counts as a security problem here

- A way to read another member's chats, messages, key or export.
- A stored API key, cookie or server secret that reaches the browser, the page HTML or the repository.
- A way around sign-in, the same-origin check, the daily reply limit, the report limits or the admin checks.
- A way to change or delete a resource entry, supporter entry or moderator record without an admin account.
- A message or name that runs script in another member's browser.
- A member key that can be read back in plain text.

## Known limits, stated on purpose

- Message text is not end-to-end encrypted. The operator can read stored messages.
- The app is not HIPAA compliant.
- The report form trusts `X-Forwarded-For` only when `CF-Connecting-IP` is missing.
- Admin pages depend on `ADMIN_EMAILS` and the sign-in provider.

## If a key leaks

Rotate the key with its provider first, then move the new value into `.env` or hosting secrets. Run `bun run secrets` to check that no real key sits in a tracked file. A key in Git history stays there after a later commit deletes it, so rotation is the fix.
