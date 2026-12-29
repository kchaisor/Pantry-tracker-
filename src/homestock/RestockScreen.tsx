import { useCallback, useEffect, useState } from 'react'
import { homeStockApi, type Restock, type RestockEntry } from './api.ts'
import { formatMoney, formatUnitPrice, reasonLabel, safeUrl } from './format.ts'
import { ItemImage } from './ItemImage.tsx'

interface Props {
  onError: (message: string) => void
}

export function RestockScreen({ onError }: Props) {
  const [data, setData] = useState<Restock | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await homeStockApi.restock())
      setLoadError(null)
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load the restock list.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const approvedLocal = (id: string, approved: boolean) =>
    setData((current) =>
      current
        ? {
            ...current,
            stockUpNow: current.stockUpNow.map((e) => (e.item_id === id ? { ...e, approved_for_checkout: approved } : e)),
          }
        : current,
    )

  const toggleApprove = async (entry: RestockEntry) => {
    const next = !entry.approved_for_checkout
    setBusy(entry.item_id)
    approvedLocal(entry.item_id, next)
    try {
      await homeStockApi.approve(entry.item_id, next)
    } catch (e) {
      approvedLocal(entry.item_id, !next)
      onError(e instanceof Error ? e.message : 'Could not record the approval.')
    } finally {
      setBusy(null)
    }
  }

  const restocked = async (entry: RestockEntry) => {
    setBusy(entry.item_id)
    try {
      await homeStockApi.markRestocked(entry.item_id)
      await load()
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Could not mark it restocked.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-labelledby="hs-restock-title">
      <header className="hs-header">
        <div className="hs-header-row">
          <h1 id="hs-restock-title">Restock</h1>
        </div>
        <p className="hs-sub">
          {data === null ? 'Loading…' : 'What to buy next'}
          {data?.demo ? <span className="hs-demo">Demo data</span> : null}
        </p>
      </header>

      {loadError ? (
        <div className="hs-empty" role="alert">
          <p>{loadError}</p>
          <button type="button" className="hs-btn" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : null}

      {data ? (
        <div className="hs-restock-cols">
          <div className="hs-restock-col">
          <h2 className="hs-section">Stock-Up Now</h2>
          <p className="hs-note">Nothing is bought automatically. You approve every purchase.</p>
          {data.stockUpNow.length === 0 ? (
            <div className="hs-empty">
              <p className="hs-empty-title">No online stock-ups</p>
              <p>Items set to “Stock up online” show here when they run low or hit their target price.</p>
            </div>
          ) : (
            <ul className="hs-list">
              {data.stockUpNow.map((entry) => (
                <StockUpCard
                  key={entry.item_id}
                  entry={entry}
                  busy={busy === entry.item_id}
                  onApprove={() => void toggleApprove(entry)}
                  onRestocked={() => void restocked(entry)}
                />
              ))}
            </ul>
          )}
          </div>

          <div className="hs-restock-col hs-restock-baskets">
          <h2 className="hs-section">Store Baskets</h2>
          {data.storeBaskets.length === 0 ? (
            <div className="hs-empty">
              <p className="hs-empty-title">Baskets are empty</p>
              <p>Low or out-of-stock items for the shops will be grouped here.</p>
            </div>
          ) : (
            data.storeBaskets.map((basket) => (
              <div key={basket.store} className="hs-basket">
                <div className="hs-basket-head">
                  <h3>{basket.store}</h3>
                  <p className="hs-subtotal">
                    <span>Subtotal</span> <strong>{formatMoney(basket.subtotalAud)}</strong>
                  </p>
                </div>
                <ul>
                  {basket.items.map((entry) => (
                    <li key={entry.item_id} className="hs-basket-row">
                      <ItemImage url={entry.image_url} name={entry.name} category={entry.category} size={56} />
                      <div className="hs-card-text">
                        <p className="hs-row-name">{entry.name}</p>
                        <p className="hs-meta">
                          {reasonLabel(entry.reason)} ·{' '}
                          {entry.basket_price_aud != null ? formatMoney(entry.basket_price_aud) : 'price unknown'}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="hs-btn"
                        disabled={busy === entry.item_id}
                        onClick={() => void restocked(entry)}
                      >
                        Restocked
                      </button>
                    </li>
                  ))}
                </ul>
                {basket.items.some((entry) => entry.basket_price_aud == null) ? (
                  <p className="hs-foot">Subtotal covers items with a known price only.</p>
                ) : null}
              </div>
            ))
          )}
          </div>
        </div>
      ) : null}
    </section>
  )
}

function StockUpCard(props: { entry: RestockEntry; busy: boolean; onApprove: () => void; onRestocked: () => void }) {
  const { entry, busy } = props
  const best = entry.best_snapshot
  const link = safeUrl(best?.product_url)
  return (
    <li className="hs-card" data-hit={entry.reason === 'target_price_hit' || entry.reason === 'both'}>
      <div className="hs-card-top">
        <ItemImage url={entry.image_url} name={entry.name} category={entry.category} size={56} />
        <div className="hs-card-text">
          <h2>{entry.name}</h2>
          <p className="hs-reason">{reasonLabel(entry.reason)}</p>
        </div>
        {entry.approved_for_checkout ? <span className="hs-badge-ok">Approved</span> : null}
      </div>

      {best ? (
        <p className="hs-best">
          <strong>{formatMoney(best.price_aud)}</strong>
          <span>
            {formatUnitPrice(best.unit_price, best.unit_label || entry.unit_label)} at {best.store}
          </span>
        </p>
      ) : (
        <p className="hs-best hs-none">No price yet</p>
      )}

      <div className="hs-actions">
        {link ? (
          <a className="hs-btn hs-btn-link" href={link} target="_blank" rel="noopener noreferrer">
            Buy at {best?.store} ↗
          </a>
        ) : (
          <span className="hs-btn hs-btn-disabled">No buy link yet</span>
        )}
        <button
          type="button"
          className={entry.approved_for_checkout ? 'hs-btn hs-btn-approved' : 'hs-btn hs-btn-primary'}
          aria-pressed={entry.approved_for_checkout}
          disabled={busy}
          onClick={props.onApprove}
        >
          {entry.approved_for_checkout ? '✓ Approved (tap to undo)' : 'Approve'}
        </button>
        <button type="button" className="hs-btn" disabled={busy} onClick={props.onRestocked}>
          Mark restocked
        </button>
      </div>
    </li>
  )
}
