# Contributing to KINTHOS

KINTHOS is an early build. Small, clear changes are easiest to review.

## Before a large change

Open an issue first and say what you want to change and why. That avoids work that conflicts with the plan in [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md).

## What every change must keep true

- No fake data, no fake claims, no fake tests.
- Do not put real health messages, personal data or API keys in the repository, issues, pull requests or test data.
- Crisis numbers stay visible without sign-in. The AI must say it is an AI and must not diagnose or prescribe.
- Every button works or is disabled with a reason.
- Keep the KINTHOS brand out of forks. See the brand and license sections in [README.md](README.md).

## Run the checks

```sh
bun install
bun run typecheck
bun test tests
bun run secrets
```

The browser and offline checks in [docs/RUN_IT.md](docs/RUN_IT.md) need a running dev server.

## Report a security problem

Do not open a public issue. Use the Security tab on GitHub. See [SECURITY.md](SECURITY.md).

## License

By contributing, you agree that your changes are licensed under AGPL-3.0-only.
