# Phase 2: test environment (once per project)

Goal: every run starts from the same known state, touches no real service, and is fast.

## Database

- PHP feature and Filament tests: the project's test DB, usually sqlite `:memory:` via `phpunit.xml`. Confirm `DB_CONNECTION`/`DB_DATABASE` there before the first run.
- E2E: a dedicated DB (e.g. `<app>_e2e`) with its own env file. Reset and seed it before each E2E run:
  ```bash
  php artisan migrate:fresh --seed --seeder=E2eSeeder --env=e2e
  ```
  `E2eSeeder` creates fixed users per role, the catalog and the orders the flows need. Fixed ids and emails, no randomness.
- Laravel: when serving with `--env=e2e`, `APP_ENV` must be `e2e` inside `.env.e2e`, or `artisan serve` children fall back to `.env`.
- Refuse to run if the configured DB is the dev or production DB.

## External services: fakes, never real

| Service | Test setting |
|---|---|
| Payments | Fake/sandbox driver selected by config; a fake that can succeed or fail on demand |
| SMS/WhatsApp OTP | Disabled; the OTP is returned in the API response (local/testing only) |
| Mail, push, broadcast | `log` / array drivers |
| Queues | `sync`, so effects happen inside the request |
| Webhooks | Call the endpoint with a correctly signed fixture payload |
| Shipping, e-invoice, chat | Fake adapters behind the same contracts |

## Logins (E2E)

- A Playwright setup project logs in once per role and saves `storageState` files (`e2e/.auth/<role>.json`). Git-ignore them.
- Template: `<skill-dir>/templates/auth.setup.ts`.

## Playwright in the project (E2E only)

```bash
pnpm add -D @playwright/test            # hard-links from the shared pnpm store
pnpm exec playwright install chromium   # shared browser cache, once per machine
```
Ask the user before adding the dev dependency. Config template: `<skill-dir>/templates/playwright.config.ts`.
