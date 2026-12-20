# Source organization

The source tree is divided by runtime responsibility so files are easy to locate and debug.

- `app/(frontend)`: Next.js public and staff pages, route handlers, route-private UI, and frontend-only helpers.
  - `_components`: non-routable React components grouped by feature.
  - `_lib`: frontend-only layout and rendering helpers.
  - `api`: thin HTTP boundaries; business and data behavior belongs in `backend` or `domain`.
- `backend`: server-only authentication, access control, Supabase-backed queries, and mutation handlers.
- `domain`: framework-independent business rules and their colocated tests.
- `lib`: shared server utilities intentionally used across boundaries, including Postgres and Supabase clients.

## Dependency direction

`app` may import from `backend`, `domain`, and `lib`. `backend` may import from `domain` and `lib`.
`domain` must remain independent of Next.js, React, and server-only runtime APIs.
`lib/db.ts` and `lib/supabase.ts` are server-only; never import them into client components.

Database schema lives under `supabase/baseline`, `supabase/migrations`, and `supabase/repairs`.
