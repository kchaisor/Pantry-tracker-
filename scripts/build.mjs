import { spawnSync } from 'node:child_process'

const copy = spawnSync(process.execPath, ['scripts/copy-expiry-ocr-assets.mjs'], {
  stdio: 'inherit',
  env: process.env,
})
if (copy.status !== 0) process.exit(copy.status ?? 1)

const pages = process.env.GITHUB_PAGES === 'true'
const env = { ...process.env }
if (pages) delete env.VITE_HOSTED
else env.VITE_HOSTED = 'true'

const vite = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], {
  stdio: 'inherit',
  env,
})
if (vite.status !== 0) process.exit(vite.status ?? 1)
if (pages) process.exit(0)

const next = spawnSync(process.execPath, ['node_modules/next/dist/bin/next', 'build'], {
  stdio: 'inherit',
  env,
})
process.exit(next.status ?? 1)
