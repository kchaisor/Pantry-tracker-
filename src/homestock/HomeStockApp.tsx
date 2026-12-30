import { useCallback, useEffect, useRef, useState } from 'react'
import { CATEGORIES } from './api.ts'
import { DealsScreen } from './DealsScreen.tsx'
import { QuickAddSheet } from './QuickAddSheet.tsx'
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
  // Category filter and the add-item sheet live here so the desktop sidebar and the phone pills share them.
  const [category, setCategory] = useState<string>('All')
  const [adding, setAdding] = useState(false)
  const [stockVersion, setStockVersion] = useState(0)
  const [toast, setToast] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const showError = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), 4500)
  }, [])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(loadFonts, [])

  const openAdd = () => {
    setTab('stock')
    setAdding(true)
  }
  const pickCategory = (name: string) => {
    setCategory(name)
    setTab('stock')
  }

  return (
    <div className="hs-app">
      {/* Desktop only (>= 1024px): hidden with display:none below that, so it is not focusable on phones. */}
      <aside className="hs-sidebar">
        <p className="hs-sidebar-title">Home Stock</p>
        <nav aria-label="Sections">
          {TABS.map(({ id, label, icon }) => (
            <button key={id} type="button" className="hs-side-link" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d={icon} />
              </svg>
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="hs-side-group" role="group" aria-label="Category filter">
          <p className="hs-side-label" aria-hidden="true">
            Categories
          </p>
          {['All', ...CATEGORIES].map((name) => (
            <button
              key={name}
              type="button"
              className="hs-side-cat"
              aria-pressed={tab === 'stock' && category === name}
              onClick={() => pickCategory(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <button type="button" className="hs-btn hs-btn-primary hs-side-add" onClick={openAdd}>
          + Add item
        </button>
      </aside>

      <main className="hs-main">
        {tab === 'stock' ? (
          <StockScreen
            onError={showError}
            category={category}
            onCategory={setCategory}
            onAdd={openAdd}
            reloadKey={stockVersion}
          />
        ) : null}
        {tab === 'deals' ? <DealsScreen /> : null}
        {tab === 'restock' ? <RestockScreen onError={showError} /> : null}
      </main>

      {toast ? (
        <div className="hs-toast" role="alert">
          {toast}
        </div>
      ) : null}

      {adding ? (
        <QuickAddSheet
          onClose={() => setAdding(false)}
          onCreated={() => {
            setAdding(false)
            setStockVersion((v) => v + 1)
          }}
        />
      ) : null}

      <nav className="hs-tabbar" aria-label="Home Stock">
        {TABS.map(({ id, label, icon }) => (
          <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => {
              // Phone behaviour is unchanged: leaving Stock resets its category filter.
              if (tab !== id && !window.matchMedia('(min-width: 1024px)').matches) setCategory('All')
              setTab(id)
            }}>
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
