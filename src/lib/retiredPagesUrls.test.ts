import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../../', import.meta.url))
const retired = ['kchaisor.github.io', 'Pantry-tracker-'].join('/')

function files(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return files(path)
    return entry.isFile() ? [path] : []
  })
}

describe('retired GitHub Pages site', () => {
  it('is not referenced by the app, scripts or Apps Script', () => {
    const offenders = ['src', 'scripts', 'apps-script']
      .flatMap(files)
      .filter((path) => readFileSync(join(root, path)).toString('latin1').includes(retired))
    expect(offenders).toEqual([])
  })
})
