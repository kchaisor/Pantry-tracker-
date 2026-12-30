import { useMemo, useState } from 'react'
import type { Deal } from './api.ts'
import { defaultDir, formatPercentVsTarget, percentVsTarget, sortDeals, type DealSortKey, type SortDir } from './dealsSort.ts'
import { formatUnitPrice, safeUrl, timeAgo } from './format.ts'
import { ItemImage } from './ItemImage.tsx'

const LABELS: Record<DealSortKey, string> = {
  item: 'Item',
  unit: 'Live best unit price',
  pct: '% vs target',
  checked: 'Checked',
}

/** Desktop Deals (>= 1024px). Hidden below that by CSS; the phone keeps the cards. */
export function DealsTable({ deals }: { deals: Deal[] }) {
  const [sort, setSort] = useState<{ key: DealSortKey; dir: SortDir } | null>(null)
  const rows = useMemo(() => sortDeals(deals, sort?.key ?? null, sort?.dir ?? 'asc'), [deals, sort])

  const choose = (key: DealSortKey) =>
    setSort((current) =>
      current?.key === key ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: defaultDir(key) },
    )
  const header = (key: DealSortKey) => {
    const active = sort?.key === key ? sort.dir : null
    return (
      <th scope="col" aria-sort={active ? (active === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button type="button" className="hs-sort" onClick={() => choose(key)}>
          <span>{LABELS[key]}</span>
          <span className="hs-sort-arrow" aria-hidden="true">
            {active === 'asc' ? '▲' : active === 'desc' ? '▼' : '↕'}
          </span>
        </button>
      </th>
    )
  }

  return (
    <div className="hs-table-wrap">
      <table className="hs-table">
        <caption className="hs-sr-only">Deals. Use the column buttons to sort.</caption>
        <thead>
          <tr>
            {header('item')}
            {header('unit')}
            <th scope="col">Target</th>
            {header('pct')}
            <th scope="col">Store / seller</th>
            {header('checked')}
            <th scope="col">Deal</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((deal) => {
            const best = deal.best_snapshot
            const label = best?.unit_label || deal.unit_label
            const link = safeUrl(best?.product_url)
            return (
              <tr key={deal.item_id} data-hit={deal.target_beaten}>
                <th scope="row">
                  <span className="hs-td-item">
                    <ItemImage url={deal.image_url} name={deal.name} category={deal.category} size={48} />
                    <span className="hs-td-name">
                      <span className="hs-row-name">{deal.name}</span>
                      <span className="hs-kicker">{deal.category}</span>
                    </span>
                  </span>
                </th>
                <td className="hs-td-num">
                  {best ? formatUnitPrice(best.unit_price, label) : <span className="hs-none">No price yet</span>}
                </td>
                <td className="hs-td-num">
                  {deal.target_unit_price != null ? (
                    formatUnitPrice(deal.target_unit_price, deal.unit_label)
                  ) : (
                    <span className="hs-none">No target set</span>
                  )}
                </td>
                <td className="hs-td-num">{formatPercentVsTarget(percentVsTarget(deal))}</td>
                <td>
                  {best ? (
                    <>
                      <span className="hs-store">{best.store}</span>
                      {best.seller_name && best.seller_name !== best.store ? (
                        <span className="hs-seller">{best.seller_name}</span>
                      ) : null}
                    </>
                  ) : (
                    <span className="hs-none">—</span>
                  )}
                </td>
                <td className="hs-td-checked">{best ? timeAgo(best.checked_at) : <span className="hs-none">—</span>}</td>
                <td className="hs-td-deal">
                  {deal.target_beaten ? <span className="hs-badge-hit">Buy Target Hit</span> : null}
                  {link ? (
                    <a href={link} target="_blank" rel="noopener noreferrer">
                      View ↗
                    </a>
                  ) : null}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
