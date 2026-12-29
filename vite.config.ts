import { rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Project Pages URL is https://<user>.github.io/Pantry-tracker-/
// (the repo name includes a trailing hyphen). Local dev/preview stay at "/".
const pages = process.env.GITHUB_PAGES === 'true'
let outDir = resolve('dist')

export default defineConfig({
  base: pages ? '/Pantry-tracker-/' : '/',
  plugins: [
    react(),
    ...(pages
      ? [{
          name: 'exclude-homestock-photos-from-pages',
          apply: 'build' as const,
          configResolved(config: { root: string; build: { outDir: string } }) {
            outDir = resolve(config.root, config.build.outDir)
          },
          closeBundle() {
            rmSync(join(outDir, 'homestock-photos'), { recursive: true, force: true })
          },
        }]
      : []),
  ],
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
})
