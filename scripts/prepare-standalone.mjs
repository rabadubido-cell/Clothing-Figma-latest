import { existsSync } from 'node:fs'
import { access, cp, readdir, rm } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const standalone = path.join(root, '.next', 'standalone')

await access(standalone)

await rm(path.join(standalone, '.next', 'static'), { recursive: true, force: true })
await cp(path.join(root, '.next', 'static'), path.join(standalone, '.next', 'static'), {
  recursive: true,
})

const publicDir = path.join(root, 'public')
if (existsSync(publicDir)) {
  await rm(path.join(standalone, 'public'), { recursive: true, force: true })
  await cp(publicDir, path.join(standalone, 'public'), { recursive: true })
}

for (const entry of await readdir(standalone)) {
  if (entry === '.env' || entry.startsWith('.env.')) {
    await rm(path.join(standalone, entry), { recursive: true, force: true })
  }
}

console.log('Prepared standalone output with static assets and no bundled env files.')
