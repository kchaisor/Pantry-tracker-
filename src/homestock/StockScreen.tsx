import { useCallback, useEffect, useMemo, useState } from 'react'
import { CATEGORIES, homeStockApi, type Item, type StockStatus } from './api.ts'
import { ItemImage } from './ItemImage.tsx'
import { QuickAddSheet } from './QuickAddSheet.tsx'

const STATUSES: { value: StockStatus; label: string }[] = [
  { value: 'plenty', label: 'Plenty' },
  { value: 'low', label: 'Low' },
  { value: 'out', label: 'Out' },
]

interface Props {
  onError: (message: string) => void
}

export function StockScreen({ onError }: Props) {
  const [items, setItems] = useState<Item[] | null>(null)
  const [demo, setDemo] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [category, setCategory] = useState<string>('All')
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    try {
      const body = await homeStockApi.items()
      setItems(body.items)
      setDemo(body.demo)
      setLoadError(null)
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load items.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const patchLocal = (id: string, change: (item: Item) => Item) =>
    setItems((current) => current?.map((item) => (item.id === id ? change(item) : item)) ?? current)

  // Optimistic: show the change now, call the API, roll back and say why on failure.
  const run = async (item: Item, optimistic: (item: Item) => Item, call: () => Promise<{ item: Item }>) => {
    const before = item
    patchLocal(item.id, optimistic)
    try {
      const { item: saved } = await call()
      patchLocal(item.id, (current) => ({
        ...current,
        stock_status: saved.stock_status,
        pack_count: saved.pack_count,
      }))
    } catch (error) {
      patchLocal(item.id, () => before)
      onError(error instanceof Error ? error.message : 'Could not save that change.')
      void load()
    }
  }

  const setStatus = (item: Item, status: StockStatus) => {
    if (item.stock_status === status) return
    void run(item, (i) => ({ ...i, stock_status: status }), () => homeStockApi.setStatus(item.id, status))
  }

  const bump = (item: Item, delta: 1 | -1) => {
    if (item.pack_count == null || (delta === -1 && item.pack_count <= 0)) return
    void run(
      item,
      (i) => ({ ...i, pack_count: Math.max(0, (i.pack_count ?? 0) + delta) }),
      () => homeStockApi.bumpPack(item.id, delta),
    )
  }

  const visible = useMemo(
    () => (items ?? []).filter((item) => category === 'All' || item.category === category),
    [items, category],
  )
  const needAttention = visible.filter((item) => item.stock_status !== 'plenty').length

  return (
    <section aria-labelledby="hs-stock-title">
      <header className="hs-header">
        <div className="hs-header-row">
          <h1 id="hs-stock-title">Home Stock</h1>
          <button type="button" className="hs-btn hs-btn-primary" onClick={() => setAdding(true)}>
            + Add item
          </button>
        </div>
        <p className="hs-sub">
          {items === null ? 'Loading…' : `${visible.length} items · ${needAttention} to restock`}
          {demo ? <span className="hs-demo">Demo data</span> : null}
        </p>
        <div className="hs-pills" role="tablist" aria-label="Category filter">
          {['All', ...CATEGORIES].map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={category === name}
              className="hs-pill"
              onClick={() => setCategory(name)}
            >
              {name}
            </button>
          ))}
        </div>
      </header>

      {loadError ? (
        <div className="hs-empty" role="alert">
          <p>{loadError}</p>
          <button type="button" className="hs-btn" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : null}

      {items !== null && visible.length === 0 && !loadError ? (
        <div className="hs-empty">
          <p className="hs-empty-title">Nothing here yet</p>
          <p>{category === 'All' ? 'Add your first item to start tracking.' : `No items in ${category}.`}</p>
        </div>
      ) : null}

      <ul className="hs-list">
        {visible.map((item) => (
          <li key={item.id} className="hs-card" data-status={item.stock_status}>
            <div className="hs-card-top">
              <ItemImage url={item.image_url} name={item.name} category={item.category} size={56} />
              <div className="hs-card-text">
                <h2>{item.name}</h2>
                {item.preferred_brand_size ? <p className="hs-meta">{item.preferred_brand_size}</p> : null}
                <p className="hs-kicker">{item.category}</p>
              </div>
              {item.pack_count != null ? (
                <div className="hs-counter" role="group" aria-label={`Packs of ${item.name}`}>
                  <button
                    type="button"
                    aria-label={`One fewer pack of ${item.name}`}
                    disabled={item.pack_count <= 0}
                    onClick={() => bump(item, -1)}
                  >
                    −
                  </button>
                  <output aria-live="polite">
                    <strong>{item.pack_count}</strong>
                    <span>packs</span>
                  </output>
                  <button type="button" aria-label={`One more pack of ${item.name}`} onClick={() => bump(item, 1)}>
                    +
                  </button>
                </div>
              ) : null}
            </div>
            <div className="hs-status" role="group" aria-label={`Stock level of ${item.name}`}>
              {STATUSES.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  data-value={value}
                  aria-pressed={item.stock_status === value}
                  onClick={() => setStatus(item, value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>

      {adding ? (
        <QuickAddSheet
          onClose={() => setAdding(false)}
          onCreated={() => {
            setAdding(false)
            void load()
          }}
        />
      ) : null}
    </section>
  )
}
