import { useState, type FormEvent } from 'react'
import { CATEGORIES, homeStockApi, type NewItem, type OrderMode } from './api.ts'
import { safeImageUrl } from './format.ts'

const STORE_CHOICES = ['Coles', 'Woolworths', 'Amazon AU', 'Chemist Warehouse', 'Big W', 'eBay']

interface Props {
  onClose: () => void
  onCreated: () => void
}

export function QuickAddSheet({ onClose, onCreated }: Props) {
  const [name, setName] = useState('')
  const [category, setCategory] = useState<string>(CATEGORIES[0])
  const [packs, setPacks] = useState('')
  const [unit, setUnit] = useState('')
  const [target, setTarget] = useState('')
  const [photo, setPhoto] = useState('')
  const [mode, setMode] = useState<OrderMode>('store_basket')
  const [stores, setStores] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleStore = (store: string) =>
    setStores((current) => (current.includes(store) ? current.filter((s) => s !== store) : [...current, store]))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) {
      setError('Give the item a name.')
      return
    }
    if (photo.trim() !== '' && (safeImageUrl(photo.trim()) === null || !/^https:\/\//i.test(photo.trim()))) {
      setError('Photo URL must be a full https:// link.')
      return
    }
    const draft: NewItem = { name: name.trim(), category, order_mode: mode, preferred_stores: stores }
    if (photo.trim() !== '') draft.image_url = photo.trim()
    if (packs.trim() !== '') draft.pack_count = Number(packs)
    if (unit.trim() !== '') draft.unit_label = unit.trim()
    if (target.trim() !== '') draft.target_unit_price = Number(target)
    setSaving(true)
    setError(null)
    try {
      await homeStockApi.createItem(draft)
      onCreated()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add the item.')
      setSaving(false)
    }
  }

  return (
    <div className="hs-sheet-backdrop" onClick={onClose}>
      <form
        className="hs-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hs-add-title"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => void submit(event)}
      >
        <div className="hs-sheet-head">
          <h2 id="hs-add-title">Add item</h2>
          <button type="button" className="hs-btn" onClick={onClose}>
            Cancel
          </button>
        </div>

        <label className="hs-field">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" enterKeyHint="next" />
        </label>
        <label className="hs-field">
          <span>Category</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <div className="hs-field-row">
          <label className="hs-field">
            <span>Pack count (optional)</span>
            <input inputMode="numeric" pattern="[0-9]*" value={packs} onChange={(e) => setPacks(e.target.value)} />
          </label>
          <label className="hs-field">
            <span>Unit label</span>
            <input value={unit} placeholder="$/nappy" onChange={(e) => setUnit(e.target.value)} />
          </label>
        </div>
        <label className="hs-field">
          <span>Target unit price ($)</span>
          <input inputMode="decimal" value={target} placeholder="0.38" onChange={(e) => setTarget(e.target.value)} />
        </label>

        <label className="hs-field">
          <span>Photo URL (optional)</span>
          <input
            type="url"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={photo}
            placeholder="https://…"
            onChange={(e) => setPhoto(e.target.value)}
          />
        </label>

        <fieldset className="hs-field">
          <legend>Order mode</legend>
          <div className="hs-seg">
            <button type="button" aria-pressed={mode === 'store_basket'} onClick={() => setMode('store_basket')}>
              Store basket
            </button>
            <button type="button" aria-pressed={mode === 'stock_up_now'} onClick={() => setMode('stock_up_now')}>
              Stock up online
            </button>
          </div>
        </fieldset>

        <fieldset className="hs-field">
          <legend>Preferred stores</legend>
          <div className="hs-chips">
            {STORE_CHOICES.map((store) => (
              <button
                key={store}
                type="button"
                className="hs-pill"
                aria-pressed={stores.includes(store)}
                onClick={() => toggleStore(store)}
              >
                {store}
              </button>
            ))}
          </div>
        </fieldset>

        {error ? (
          <p className="hs-error" role="alert">
            {error}
          </p>
        ) : null}
        <button type="submit" className="hs-btn hs-btn-primary hs-btn-block" disabled={saving}>
          {saving ? 'Adding…' : 'Add item'}
        </button>
      </form>
    </div>
  )
}
