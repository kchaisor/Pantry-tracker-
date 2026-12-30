import { useState, type ReactElement } from 'react'
import { safeImageUrl } from './format.ts'

export type ThumbSize = 48 | 56

// Simple outline icons on a 24 x 24 grid, one per fixed category.
const ICONS: Record<string, ReactElement> = {
  Pantry: (
    <>
      <rect x="6" y="3" width="12" height="3" rx="1" />
      <path d="M7 6v13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V6" />
      <path d="M9 11h6M9 15h6" />
    </>
  ),
  'Fridge & Freezer': (
    <>
      <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
      <path d="M9.5 4.5 12 6.5l2.5-2M9.5 19.5l2.5-2 2.5 2" />
    </>
  ),
  Bathroom: <path d="M12 3C9 7.5 6 10.5 6 14.5a6 6 0 0 0 12 0C18 10.5 15 7.5 12 3z" />,
  'Baby & Nappies': (
    <>
      <path d="M10 3h4v3h-4z" />
      <path d="M8.5 9a3.5 3.5 0 0 1 7 0v10a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2z" />
      <path d="M8.5 13h7" />
    </>
  ),
  'Cleaning & Laundry': (
    <>
      <circle cx="9" cy="14.5" r="5" />
      <circle cx="17" cy="8" r="3" />
      <circle cx="16.5" cy="17.5" r="1.5" />
    </>
  ),
  Household: (
    <>
      <path d="M3.5 11 12 4l8.5 7" />
      <path d="M6 9.5V20h12V9.5" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
}

/** The icon for a category; an unknown category falls back to the Household icon. */
function categoryIcon(category: string): ReactElement {
  return ICONS[category] ?? ICONS.Household
}

interface Props {
  url: string | null | undefined
  name: string
  category: string
  size: ThumbSize
}

/**
 * Square product thumbnail on a light tile. A missing or non-https URL, or an
 * image that fails to load, shows the category icon instead (labelled for screen readers).
 */
export function ItemImage({ url, name, category, size }: Props) {
  const src = safeImageUrl(url)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = src !== null && failedSrc !== src
  return (
    <span className={`hs-thumb hs-thumb-${size}`} data-fallback={!showImage}>
      {showImage ? (
        <img
          src={src}
          alt={name}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          role="img"
          aria-label={`${category} (no photo)`}
        >
          {categoryIcon(category)}
        </svg>
      )}
    </span>
  )
}
