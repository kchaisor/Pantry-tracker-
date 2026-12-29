import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CATEGORIES } from './api.ts'
import HomeStockApp from './HomeStockApp.tsx'

const css = readFileSync(new URL('./homestock.css', import.meta.url), 'utf8')

/** Text between the braces of the block that opens at `open` (index of "{"). */
function block(source: string, open: number): { body: string; end: number } {
  let depth = 0
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++
    if (source[i] === '}' && --depth === 0) return { body: source.slice(open + 1, i), end: i + 1 }
  }
  throw new Error('unbalanced braces')
}

const DESKTOP = '@media (min-width: 1024px)'
const start = css.indexOf(DESKTOP)
const desktop = block(css, css.indexOf('{', start))
const phoneCss = css.slice(0, start) + css.slice(desktop.end)

describe('desktop layout markup', () => {
  const html = renderToStaticMarkup(createElement(HomeStockApp))

  it('keeps the bottom tab bar with all three tabs for phones', () => {
    expect(html).toMatch(/<nav class="hs-tabbar" aria-label="Home Stock">/)
    const tabbar = html.slice(html.indexOf('hs-tabbar'))
    for (const label of ['Stock', 'Deals', 'Restock']) expect(tabbar).toContain(`<span>${label}</span>`)
  })

  it('renders the sidebar with nav, category filters and Add item for desktop', () => {
    const sidebar = html.slice(html.indexOf('<aside class="hs-sidebar">'), html.indexOf('</aside>'))
    expect(sidebar).toContain('Home Stock')
    expect(sidebar).toContain('aria-label="Sections"')
    for (const label of ['Stock', 'Deals', 'Restock']) expect(sidebar).toContain(`<span>${label}</span>`)
    expect(sidebar).toMatch(/hs-side-link" aria-current="page"[^>]*><svg[^]*?<span>Stock<\/span>/)
    for (const name of ['All', ...CATEGORIES]) expect(sidebar.replace(/&amp;/g, '&')).toContain(`>${name}</button>`)
    expect(sidebar).toContain('+ Add item')
  })

  it('resets the phone category filter when the bottom tab bar changes screens', () => {
    const source = readFileSync(new URL('./HomeStockApp.tsx', import.meta.url), 'utf8')
    const tabbar = source.slice(source.indexOf('<nav className="hs-tabbar"'))
    expect(tabbar).toMatch(/if \(tab !== id && !window\.matchMedia\('\(min-width: 1024px\)'\)\.matches\) setCategory\('All'\)/)
  })

  it('still renders the phone category pills inside the Stock screen', () => {
    expect(html).toContain('hs-pills hs-pills-mobile')
  })
})

describe('desktop layout CSS', () => {
  it('has exactly one top-level 1024px media layer, with the 1360px rule nested inside it', () => {
    expect(css.split(DESKTOP).length - 1).toBe(1)
    expect(desktop.body).toContain('@media (min-width: 1360px)')
    expect(phoneCss).not.toContain('1360px')
    expect(desktop.body).toMatch(/repeat\(3, minmax\(0, 1fr\)\)/)
    expect(desktop.body).toMatch(/repeat\(4, minmax\(0, 1fr\)\)/)
  })

  it('hides the desktop-only pieces by default, so phones never render or focus them', () => {
    expect(phoneCss).toMatch(/\.hs-sidebar,\s*\.hs-table-wrap\s*\{\s*display:\s*none;/)
    expect(desktop.body).toMatch(/\.hs-sidebar\s*\{[^}]*display:\s*flex/)
    expect(desktop.body).toMatch(/\.hs-table-wrap\s*\{[^}]*display:\s*block/)
  })

  it('hides the tab bar, pills, header Add button and phone Deals cards only at 1024px and wider', () => {
    const hidden = desktop.body.match(/([^{}]+)\{\s*display:\s*none;\s*\}/)?.[1] ?? ''
    for (const selector of ['.hs-tabbar', '.hs-pills-mobile', '.hs-add-mobile', '.hs-deals-cards']) {
      expect(hidden).toContain(selector)
      const phoneRules = phoneCss.match(/[^{}]+\{[^{}]*\}/g)?.filter((rule) => rule.includes(selector)) ?? []
      expect(phoneRules.some((rule) => /display:\s*none/.test(rule))).toBe(false)
    }
    expect(phoneCss).toMatch(/\.hs-tabbar\s*\{[^}]*position:\s*fixed/)
  })

  it('keeps 44px tap targets on the new controls', () => {
    for (const selector of ['.hs-side-link,\n  .hs-side-cat', '.hs-sort']) {
      const at = desktop.body.indexOf(selector)
      expect(at).toBeGreaterThan(-1)
      expect(block(desktop.body, desktop.body.indexOf('{', at)).body).toMatch(/min-height:\s*44px/)
    }
  })
})
