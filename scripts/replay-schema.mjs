import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import postgres from 'postgres'

const args = process.argv.slice(2)
const argument = (name) => {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : undefined
}

const adminUrl =
  argument('--admin-url') ??
  process.env.REPLAY_ADMIN_URL ??
  'postgres://postgres@127.0.0.1:5432/postgres'
const targetName = argument('--db') ?? process.env.REPLAY_DB ?? 'threadline_replay'
if (!/^[a-z_][a-z0-9_]*$/.test(targetName)) {
  throw new Error('Database name must use lowercase letters, digits, and underscores.')
}

const root = process.cwd()
const baselinePath = path.join(root, 'supabase', 'baseline', 'threadline_public_schema.sql')
const migrationsDir = path.join(root, 'supabase', 'migrations')
const firstIncrementalMigration = '20261217000000'

const admin = postgres(adminUrl, { max: 1, onnotice: () => {} })
const targetUrl = new URL(adminUrl)
targetUrl.pathname = `/${targetName}`

try {
  await admin.unsafe(
    `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${targetName}' and pid <> pg_backend_pid()`,
  )
  await admin.unsafe(`drop database if exists ${targetName}`)
  await admin.unsafe(`create database ${targetName}`)
} finally {
  await admin.end()
}

const target = postgres(targetUrl.toString(), { max: 1, onnotice: () => {} })
const stripPsqlMeta = (text) =>
  text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('\\'))
    .join('\n')

try {
  await target.unsafe(`
    do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
    do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
    do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
    create schema if not exists auth;
    create table if not exists auth.users (id uuid primary key);
    create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
  `)

  const baseline = await readFile(baselinePath, 'utf8')
  await target.unsafe(stripPsqlMeta(baseline))
  console.log(`baseline applied: supabase/baseline/threadline_public_schema.sql`)

  const migrationFiles = (await readdir(migrationsDir))
    .filter((file) => file.endsWith('.sql') && file >= firstIncrementalMigration)
    .sort()

  for (const file of migrationFiles) {
    const migration = await readFile(path.join(migrationsDir, file), 'utf8')
    await target.unsafe(stripPsqlMeta(migration))
    console.log(`migration applied: ${file}`)
  }

  const [{ tables }] = await target`
    select count(*)::int as tables from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE'
  `
  const [{ policies }] = await target`
    select count(*)::int as policies from pg_policies where schemaname = 'public'
  `
  console.log(`replay complete: database=${targetName} tables=${tables} policies=${policies}`)
} finally {
  await target.end()
}
