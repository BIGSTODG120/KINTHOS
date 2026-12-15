# Security

KINTHOS is an early build. Reports are read and fixed as fast as one person can.

## Report a problem privately

Do not open a public issue for a security problem. Use the **Report a vulnerability** button in the [Security tab](https://github.com/BIGSTODG120/KINTHOS/security) of this repository on GitHub. That opens a private advisory only the maintainers can read.

Include what you did, what happened, and what part of the app it touches. Do not include real health messages, passwords, API keys or other people's data. Use a test account and made-up text.

## What counts as a security problem here

- A way to read another member's chats, messages, key or export.
- A stored API key, cookie or server secret that reaches the browser, the page HTML or the repository.
- A way around sign-in, the same-origin check, the daily reply limit, the report limits or the admin checks.
- A way to change or delete a resource entry, supporter entry or moderator record without an admin account.
- A message or name that runs script in another member's browser.
- A member key that can be read back in plain text.

## How a member API key is kept

- A key pasted in Settings is sent over HTTPS and checked once with the chosen provider before it is stored.
- Only OpenAI, Groq, Together and OpenRouter are accepted. The base URL comes from that fixed list, never from the browser or a stored row, and provider redirects are refused.
- The key is encrypted with AES-256-GCM. The encryption key is derived from `KEY_ENCRYPTION_SECRET` (32 characters or more). Each save uses a fresh random IV. The ciphertext is bound to the member's account id and the provider, so a copied row does not decrypt.
- The browser gets back the provider, the last four characters and the date. It never gets the key or the ciphertext.
- Saving a key makes one provider call. Each member is limited to 10 saves a minute in one worker instance.
- Removing a key deletes its row. Account deletion deletes it too.
- The key is decrypted on the server only for that member's replies. The operator can read it while a reply runs, so this is encryption at rest, not end-to-end secrecy from the server.

## Known limits, stated on purpose

- Message text is not end-to-end encrypted. The operator can read stored messages.
- The app is not HIPAA compliant.
- The report form trusts `X-Forwarded-For` only when `CF-Connecting-IP` is missing.
- Admin pages depend on `ADMIN_EMAILS` and the sign-in provider.

## If a key leaks

Rotate the key with its provider first, then move the new value into `.env` or hosting secrets. Run `bun run secrets` to check that no real key sits in a tracked file. A key in Git history stays there after a later commit deletes it, so rotation is the fix.
