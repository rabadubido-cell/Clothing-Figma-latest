# Threadline Operations

Next.js 16 App Router + React 19 + TypeScript + Tailwind CSS v4 application backed by Supabase Postgres and Supabase Auth.

Use only the repository-local pnpm/Node tooling described here. Do not add external platform lifecycle directories or commands.

## Source layout

- `src/app/(frontend)/`: public pages, authenticated admin UI, API route handlers, and route-local components.
- `src/backend/`: server-only authentication, access control, data access, and mutation handlers.
- `src/domain/`: framework-independent business rules and their colocated tests.
- `src/lib/`: shared server utilities, including the Postgres pool (`db.ts`) and Supabase clients (`supabase.ts`).
- `supabase/baseline/`: baseline `public` schema.
- `supabase/migrations/`: incremental database migrations.
- `supabase/repairs/`: explicit data-repair scripts; apply only when approved.
- `scripts/`: local build and replay utilities.
- `docs/`: implementation notes, diagrams, and integration readiness.

## Commands

```bash
pnpm dev
pnpm test
pnpm exec tsc --noEmit
pnpm build
pnpm start
pnpm format
```

`pnpm test -- --run` runs the Vitest suite once. `pnpm replay-schema` drops and rebuilds a local replay database from the baseline followed by the migrations; use it only against a disposable local database (`REPLAY_ADMIN_URL` / `REPLAY_DB` overrides are supported).

`pnpm build` produces `output: 'standalone'` and runs `scripts/prepare-standalone.mjs`, which copies `.next/static` and `public` into `.next/standalone` and removes bundled `.env*` files. `pnpm start` runs `.next/standalone/server.js` and loads the repository-root `.env` only if present. Never copy secrets into build artifacts or inspect/publish their values.

## Environment

Local/server variables are read from `.env`, which is ignored by Git:

- `DATABASE_URL`: Postgres/Supabase pooler connection string.
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`: Supabase Auth client configuration.
- `SUPABASE_SERVICE_ROLE_KEY`: server-only staff account management; never expose to the browser or render into output.
- `NEXT_PUBLIC_SITE_URL`: public site origin used for metadata, password-reset links, and customer auth callbacks. Required in production; development falls back to localhost/request origin.
- `PORT`: server listen port.
- `DATABASE_POOL_MAX`: optional Postgres pool cap (default `10`).
- `INTERNAL_WORKER_SECRET`: server-only bearer secret for the internal email-outbox worker endpoint; never expose it to the browser.
- `WEBHOOK_TOLERANCE_SECONDS`: optional webhook timestamp tolerance in seconds (default `300`, capped at `3600`).
- Provider server credentials use the canonical names in `docs/REAL_MODE_INTEGRATIONS.md`; live provider adapters remain disabled until implemented.

Do not ask for or print secret values in chat, code, logs, docs, or commits. Read `NEXT_PUBLIC_SITE_URL` at runtime; do not bake a URL into `next.config.ts`.

## Data and auth rules

- Use `src/lib/db.ts` on the server only. Keep multi-record mutations transactional where the operation requires it.
- Change schema only through `supabase/migrations/`; keep RLS and access rules in the same change.
- Validate and allowlist every user-facing mutation on the server and return structured errors. Do not rely on UI validation alone.
- Enforce role/ownership checks at the server boundary. Never grant admin or service-role capabilities to browser code.
- Validate webhook signatures and persist webhook events before side effects.
- Treat live data as protected. Destructive schema changes, bulk document updates, repairs, and live mutations require explicit user approval.
- Preserve existing data meaning when migrating; inspect affected rows before adding required/unique constraints or changing relationships.

## Frontend conventions

- Keep Tailwind utility classes in JSX; keep `styles.css` for global tokens/base rules.
- Server Components cannot contain event handlers; use a Client Component boundary where interaction is needed.
- Preserve labels, focus states, keyboard behavior, reduced-motion handling, and responsive overflow behavior when changing UI.
- Render useful empty/loading/error states and never expose internal error details to users.

## Verification

Before finishing code work:

1. Run `pnpm exec tsc --noEmit`.
2. Run `pnpm test -- --run`.
3. Run `pnpm build` and check the route output for unexpected dynamic/static changes.
4. Preview every requested route and fix runtime/build errors.
5. Confirm no secrets were added to tracked files or standalone output.

Do not claim live database changes or deployment verification without direct evidence.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
