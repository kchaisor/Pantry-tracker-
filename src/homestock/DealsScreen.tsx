import { useCallback, useEffect, useState } from 'react'
import { homeStockApi, type Deal } from './api.ts'
import { formatUnitPrice, safeUrl, timeAgo } from './format.ts'
import { DealsTable } from './DealsTable.tsx'
import { ItemImage } from './ItemImage.tsx'

export function DealsScreen() {
  const [deals, setDeals] = useState<Deal[] | null>(null)
  const [demo, setDemo] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const body = await homeStockApi.deals()
      setDeals(body.deals)
      setDemo(body.demo)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load deals.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const hits = deals?.filter((d) => d.target_beaten).length ?? 0

  return (
    <section aria-labelledby="hs-deals-title">
      <header className="hs-header">
        <div className="hs-header-row">
          <h1 id="hs-deals-title">Deals</h1>
        </div>
        <p className="hs-sub">
          {deals === null ? 'Loading…' : `${hits} target${hits === 1 ? '' : 's'} hit`}
          {demo ? <span className="hs-demo">Demo data</span> : null}
        </p>
      </header>

      {error ? (
        <div className="hs-empty" role="alert">
          <p>{error}</p>
          <button type="button" className="hs-btn" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : null}
      {deals !== null && deals.length === 0 && !error ? (
        <div className="hs-empty">
          <p className="hs-empty-title">No items to compare</p>
          <p>Add items on the Stock tab, then prices will show here.</p>
        </div>
      ) : null}

      <ul className="hs-list hs-deals-cards">
        {deals?.map((deal) => (
          <DealCard key={deal.item_id} deal={deal} />
        ))}
      </ul>
      {deals && deals.length > 0 ? <DealsTable deals={deals} /> : null}
    </section>
  )
}

function DealCard({ deal }: { deal: Deal }) {
  const best = deal.best_snapshot
  const hasTarget = deal.target_unit_price != null
  const label = best?.unit_label || deal.unit_label
  const link = safeUrl(best?.product_url)
  return (
    <li className="hs-card" data-hit={deal.target_beaten}>
      <div className="hs-card-top">
        <ItemImage url={deal.image_url} name={deal.name} category={deal.category} size={48} />
        <div className="hs-card-text">
          <h2>{deal.name}</h2>
          <p className="hs-kicker">{deal.category}</p>
        </div>
        {deal.target_beaten ? <span className="hs-badge-hit">Buy Target Hit</span> : null}
      </div>

      <dl className="hs-compare">
        <div>
          <dt>Live best unit price</dt>
          <dd className={best ? 'hs-num' : 'hs-num hs-none'}>{best ? formatUnitPrice(best.unit_price, label) : 'No price yet'}</dd>
        </div>
        <div>
          <dt>Target</dt>
          <dd className={hasTarget ? 'hs-num' : 'hs-num hs-none'}>
            {hasTarget ? formatUnitPrice(deal.target_unit_price as number, deal.unit_label) : 'No target set'}
          </dd>
        </div>
      </dl>

      {best ? (
        <p className="hs-foot">
          <span className="hs-store">{best.store}</span>
          <span>Checked {timeAgo(best.checked_at)}</span>
          {link ? (
            <a href={link} target="_blank" rel="noopener noreferrer">
              View ↗
            </a>
          ) : null}
        </p>
      ) : (
        <p className="hs-foot">Waiting for the first price check.</p>
      )}
    </li>
  )
}
