import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CATEGORIES } from './api.ts'
import { safeImageUrl } from './format.ts'
import { ItemImage } from './ItemImage.tsx'

const render = (props: { url: string | null | undefined; size?: 48 | 56; category?: string }) =>
  renderToStaticMarkup(
    createElement(ItemImage, { name: 'Full cream milk 2 L', category: 'Fridge & Freezer', size: 56, ...props }),
  )

describe('safeImageUrl', () => {
  it('keeps https URLs and drops everything else', () => {
    expect(safeImageUrl('https://x.test/a.jpg')).toBe('https://x.test/a.jpg')
    expect(safeImageUrl('/homestock-photos/full-cream-milk-2-l.webp')).toBe('/homestock-photos/full-cream-milk-2-l.webp')
    for (const bad of [null, undefined, '', 'http://x.test/a.jpg', 'javascript:alert(1)', 'data:image/png;base64,AA', '/a.jpg', '/homestock-photos/../a.webp', '//evil.test/a.webp', 'nope']) {
      expect(safeImageUrl(bad)).toBeNull()
    }
  })
})

describe('ItemImage', () => {
  it('renders a lazy, sized, contained image with the item name as alt text', () => {
    const html = render({ url: 'https://x.test/a.jpg', size: 48 })
    expect(html).toContain('<img')
    expect(html).toContain('src="https://x.test/a.jpg"')
    expect(html).toContain('alt="Full cream milk 2 L"')
    expect(html).toContain('loading="lazy"')
    expect(html).toContain('width="48"')
    expect(html).toContain('height="48"')
    expect(html).toContain('hs-thumb-48')
    expect(html).not.toContain('<svg')
  })

  it('shows a labelled category icon when there is no image', () => {
    for (const url of [null, undefined, '', 'http://x.test/a.jpg', 'javascript:alert(1)']) {
      const html = render({ url })
      expect(html, String(url)).not.toContain('<img')
      expect(html).toContain('<svg')
      expect(html).toContain('role="img"')
      expect(html).toContain('aria-label="Fridge &amp; Freezer (no photo)"')
    }
  })

  it('has a different icon for each of the six categories and a safe fallback', () => {
    const icons = CATEGORIES.map((category) => {
      const html = render({ url: null, category })
      expect(html).toContain(`aria-label="${category.replace('&', '&amp;')} (no photo)"`)
      return html.replace(/aria-label="[^"]*"/, '')
    })
    expect(new Set(icons).size).toBe(6)
    const unknown = render({ url: null, category: 'Garage' }).replace(/aria-label="[^"]*"/, '')
    expect(unknown).toBe(render({ url: null, category: 'Household' }).replace(/aria-label="[^"]*"/, ''))
  })
})
