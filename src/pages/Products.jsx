import { useCallback, useState } from 'react'
import { api, inr } from '../api.js'
import { PageHeader, Status, Empty, Modal, Field, StockBadge, useLoad, useAction } from '../ui.jsx'

const fields = [
  ['name', 'Product name'], ['brand', 'Brand'], ['category', 'Category'], ['model', 'Model', { required: false }],
  ['sku', 'SKU'], ['barcode', 'Barcode', { required: false }],
  ['purchasePrice', 'Purchase price (₹)', { number: true, step: '0.01' }], ['sellingPrice', 'Selling price, before GST (₹)', { number: true, step: '0.01' }],
  ['gstRate', 'GST rate (%)', { number: true, step: '0.01', max: 100 }], ['stock', 'Stock quantity', { number: true, step: '1' }],
  ['lowStockAt', 'Low-stock alert at', { number: true, step: '1' }],
]
const blank = { ...Object.fromEntries(fields.map(([k]) => [k, ''])), gstRate: 18, lowStockAt: 5 }

function ProductForm({ product, onClose, onSaved }) {
  const [form, setForm] = useState(product ? { ...blank, ...product } : blank)
  const [busy, run] = useAction()
  const submit = async (e) => {
    e.preventDefault()
    const body = Object.fromEntries(fields.map(([k, , o]) => [k, o?.number ? Number(form[k]) : form[k]]))
    if (product) body.expectedStock = product.stock
    const { ok } = await run(
      () => api(product ? `/products/${product._id}` : '/products', { method: product ? 'PUT' : 'POST', body }),
      product ? 'Product updated' : 'Product added')
    if (ok) onSaved()
  }
  return (
    <Modal title={product ? 'Edit product' : 'Add product'} onClose={onClose}>
      <form onSubmit={submit} className="grid grid-cols-2 gap-3">
        {fields.map(([key, label, o = {}]) => (
          <Field key={key} label={label} className={key === 'name' ? 'col-span-2' : ''}>
            <input className="input" name={key} type={o.number ? 'number' : 'text'} min={o.number ? 0 : undefined} max={o.max} step={o.step}
              required={o.required !== false} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
          </Field>
        ))}
        <div className="col-span-2 flex justify-end gap-2">
          <button type="button" className="btn-soft" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save product'}</button>
        </div>
      </form>
    </Modal>
  )
}

export default function Products({ user }) {
  const isAdmin = user.role === 'admin'
  const state = useLoad(() => api('/products'))
  const [filter, setFilter] = useState({ q: '', brand: '', category: '', low: false })
  const [editing, setEditing] = useState(undefined) // undefined = closed, null = new
  const [busy, run] = useAction()
  const close = useCallback(() => setEditing(undefined), [])
  const all = state.data ?? []
  const unique = (key) => [...new Set(all.map((p) => p[key]))].sort()
  const q = filter.q.trim().toLowerCase()
  const list = all.filter((p) =>
    (!q || [p.name, p.brand, p.model, p.sku, p.barcode].join(' ').toLowerCase().includes(q)) &&
    (!filter.brand || p.brand === filter.brand) &&
    (!filter.category || p.category === filter.category) &&
    (!filter.low || p.stock <= p.lowStockAt))
  const lowCount = all.filter((p) => p.stock <= p.lowStockAt).length

  const remove = async (p) => {
    if (!window.confirm(`Delete ${p.name}? Old invoices will keep their records.`)) return
    const { ok } = await run(() => api(`/products/${p._id}`, { method: 'DELETE' }), 'Product deleted')
    if (ok) state.reload()
  }

  return (
    <>
      <PageHeader title="Products" subtitle={isAdmin ? 'Manage your catalogue and stock' : 'View prices and stock'}>
        {isAdmin && <button className="btn-primary" onClick={() => setEditing(null)}>+ Add product</button>}
      </PageHeader>
      {lowCount > 0 && (
        <button className="rise mb-4 w-full rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-left text-sm font-semibold text-amber-900 cursor-pointer" onClick={() => setFilter({ ...filter, low: !filter.low })}>
          ⚠ {lowCount} product(s) low on stock. {filter.low ? 'Show all products' : 'Show only these'}
        </button>
      )}
      <div className="card rise mb-4 grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <input className="input" type="search" aria-label="Search products" placeholder="Search name, brand, model, SKU or barcode" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
        {['brand', 'category'].map((key) => (
          <select key={key} className="input" aria-label={`Filter by ${key}`} value={filter[key]} onChange={(e) => setFilter({ ...filter, [key]: e.target.value })}>
            <option value="">All {key === 'brand' ? 'brands' : 'categories'}</option>
            {unique(key).map((v) => <option key={v}>{v}</option>)}
          </select>
        ))}
      </div>
      <Status {...state}>
        <div className="card rise overflow-x-auto !p-2">
          {list.length === 0 ? <Empty>No products match.</Empty> : (
            <table className="table">
              <thead><tr><th>Product</th><th>Category</th><th>SKU / Barcode</th>{isAdmin && <th className="!text-right">Purchase</th>}<th className="!text-right">Selling</th><th className="!text-right">GST</th><th>Stock</th>{isAdmin && <th />}</tr></thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p._id}>
                    <td className="min-w-44"><b>{p.name}</b><span className="block text-xs text-slate-500">{p.brand} · {p.model}</span></td>
                    <td>{p.category}</td>
                    <td className="whitespace-nowrap">{p.sku}<span className="block text-xs text-slate-500">{p.barcode}</span></td>
                    {isAdmin && <td className="num">{inr(p.purchasePrice)}</td>}
                    <td className="num font-bold">{inr(p.sellingPrice)}</td>
                    <td className="num">{p.gstRate}%</td>
                    <td><StockBadge p={p} /></td>
                    {isAdmin && (
                      <td className="whitespace-nowrap text-right">
                        <button className="btn-soft btn-sm mr-1" onClick={() => setEditing(p)}>Edit</button>
                        <button className="btn-danger btn-sm" disabled={busy} onClick={() => remove(p)}>Delete</button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Status>
      {editing !== undefined && <ProductForm product={editing} onClose={close} onSaved={() => { close(); state.reload() }} />}
    </>
  )
}
