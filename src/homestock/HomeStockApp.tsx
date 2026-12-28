import { useCallback, useEffect, useRef, useState } from 'react'
import { DealsScreen } from './DealsScreen.tsx'
import { RestockScreen } from './RestockScreen.tsx'
import { StockScreen } from './StockScreen.tsx'
import './homestock.css'

// Fontshare pairing: Cabinet Grotesk Extrabold + Satoshi Medium. Fetched one family per
// request because the combined f[]= URL serves General Sans in place of Satoshi.
const FONT_LINKS = [
  { rel: 'preconnect', href: 'https://api.fontshare.com' },
  { rel: 'preconnect', href: 'https://cdn.fontshare.com', crossOrigin: 'anonymous' },
  {
    rel: 'stylesheet',
    href: 'https://api.fontshare.com/v2/css?f[]=cabinet-grotesk@500,700,800&display=swap',
  },
  {
    rel: 'stylesheet',
    href: 'https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700&display=swap',
  },
]

function loadFonts() {
  for (const spec of FONT_LINKS) {
    if (document.head.querySelector(`link[rel="${spec.rel}"][href="${spec.href}"]`)) continue
    const link = document.createElement('link')
    link.rel = spec.rel
    link.href = spec.href
    if (spec.crossOrigin) link.crossOrigin = spec.crossOrigin
    document.head.appendChild(link)
  }
}

type Tab = 'stock' | 'deals' | 'restock'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'stock', label: 'Stock', icon: 'M4 7h16M4 12h16M4 17h10' },
  { id: 'deals', label: 'Deals', icon: 'M5 12l5 5L19 7' },
  { id: 'restock', label: 'Restock', icon: 'M5 6h14l-1.5 9h-11zM9 20h.01M16 20h.01' },
]

export default function HomeStockApp() {
  const [tab, setTab] = useState<Tab>('stock')
  const [toast, setToast] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const showError = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), 4500)
  }, [])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(loadFonts, [])

  return (
    <div className="hs-app">
      <main className="hs-main">
        {tab === 'stock' ? <StockScreen onError={showError} /> : null}
        {tab === 'deals' ? <DealsScreen /> : null}
        {tab === 'restock' ? <RestockScreen onError={showError} /> : null}
      </main>

      {toast ? (
        <div className="hs-toast" role="alert">
          {toast}
        </div>
      ) : null}

      <nav className="hs-tabbar" aria-label="Home Stock">
        {TABS.map(({ id, label, icon }) => (
          <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d={icon} />
            </svg>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
