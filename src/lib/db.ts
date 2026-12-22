import 'server-only'
import postgres from 'postgres'

const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  throw new Error('DATABASE_URL is not set. Add the Supabase pooler connection string to .env.')
}

// The pooler URL may carry options meant for other Postgres clients; strip the
// ones postgres.js does not understand before connecting.
const cleanedUrl = (() => {
  try {
    const url = new URL(connectionString)
    url.searchParams.delete('uselibpqcompat')
    return url.toString()
  } catch {
    return connectionString
  }
})()

declare global {
  // eslint-disable-next-line no-var
  var __operationsSql: postgres.Sql | undefined
}

const poolMax = Number(process.env.DATABASE_POOL_MAX)

const client =
  globalThis.__operationsSql ??
  postgres(cleanedUrl, {
    // The Supabase session pooler caps total clients (~15), so keep the pool
    // small and recycle idle connections to avoid EMAXCONNSESSION.
    prepare: false,
    max: Number.isInteger(poolMax) && poolMax > 0 ? poolMax : 5,
    idle_timeout: 20,
    max_lifetime: 60 * 30,
  })

globalThis.__operationsSql = client

/**
 * Shared server-side Postgres client for the Supabase `public` schema.
 * Use inside server components and route handlers only.
 */
export const sql = client

export type DbRow = Record<string, unknown>
