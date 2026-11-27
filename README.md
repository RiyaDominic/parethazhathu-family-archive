# Parethazhathu Family — Family Heritage & Legacy

A private English and Malayalam family archive built with React, TypeScript, Vite, PostgreSQL and Supabase. Family members browse the tree and archive. Trusted administrators maintain records and invite relatives. Resend handles invitation and reminder email. New installations contain no family records.

## Start locally

Use Node.js 22.12+ or 24 LTS, npm, Docker and the Supabase CLI. On Windows, follow [the Windows guide](docs/WINDOWS.md).

1. Run `npm ci` and `supabase start` from the project root.
2. Copy `.env.example` to `.env.local`. Fill in the local Supabase URL and browser-safe anon key from `supabase status`.
3. Create the first administrator using the one-time instructions in [Deployment](docs/DEPLOYMENT.md). Keep service-role and provider keys in the backend.
4. Run `npm run dev`. Visit `http://127.0.0.1:5173`. Use that same origin in the redirect and Edge Function settings.
5. Set the backend secrets and verified email sender before inviting relatives. Configure the reminder schedule separately from migrations.

The public sign-in screen can be viewed before a backend is configured. Submitting the form explains the missing connection. Private routes require a real active session.

## Verify

| Command | Checks |
| --- | --- |
| `npm run typecheck` | Strict frontend TypeScript |
| `npm run lint` | Frontend ESLint rules |
| `npm test` | Translation keys, login form and family model tests |
| `npm run build` | Production bundle in dist |
| `npx playwright install chromium` then `npm run test:e2e` | Browser navigation, accessibility, login and archive workflows. Authenticated cases require local disposable backend keys as described in CI. |
| `npm run db:types` | Regenerate TypeScript declarations from the running local database |
| `npm run db:reset` | Rebuild only the disposable local database from migrations. Removes local data. |

The CI workflow includes PostgreSQL suites, Deno function tests, dependency checks and secret scanning. The [progress report](docs/PROGRESS.md) records the checks performed on this delivery and what still depends on a configured deployment.

## Project map

- `src/` contains public sign-in, the guarded bilingual portal, genealogy and import logic, content pages, and administration.
- `supabase/migrations/` contains the schema, authorization policies, graph queries and transactional workflows.
- `supabase/functions/` contains email, invitation, correction, image processing, signing and scheduled functions.
- `supabase/seed/` contains the explicit development-only stress generator.
- `e2e/`, `supabase/tests/` and adjacent unit tests hold the automated checks.

[Architecture decisions](docs/DECISIONS.md) · [Permissions](docs/PERMISSIONS.md) · [Security review](docs/SECURITY_REVIEW.md) · [Deployment](docs/DEPLOYMENT.md) · [Operations](docs/OPERATIONS.md)
