import { useCallback, useRef, useState } from 'react'
import { api, inr, dateTimeIN } from '../api.js'
import { calculateBill } from '../../shared/billing.js'
import { PageHeader, Status, Empty, Field, StockBadge, useLoad, useAction, useToast } from '../ui.jsx'
import Invoice from '../components/Invoice.jsx'

export default function Billing() {
  const products = useLoad(() => api('/products'))
  const sales = useLoad(() => api('/sales'))
  const [cart, setCart] = useState({}) // { productId: quantity }
  const [code, setCode] = useState('')
  const [search, setSearch] = useState('')
  const [discount, setDiscount] = useState('')
  const [method, setMethod] = useState('cash')
  const [customer, setCustomer] = useState({ name: '', phone: '' })
  const [invoice, setInvoice] = useState(null)
  const [busy, run] = useAction()
  const toast = useToast()
  const requestId = useRef(crypto.randomUUID())
  const closeInvoice = useCallback(() => setInvoice(null), [])

  const all = products.data ?? []
  const items = Object.entries(cart).flatMap(([id, quantity]) => {
    const p = all.find((x) => x._id === id)
    return p ? [{ id, name: p.name, stock: p.stock, price: p.sellingPrice, gstRate: p.gstRate, quantity }] : []
  })
  const bill = calculateBill(items, Number(discount) || 0)
  const tooMuch = Number(discount) > bill.subtotal || Number(discount) < 0
  const short = items.some((i) => i.quantity > i.stock)
  const q = search.trim().toLowerCase()
  const matches = all.filter((p) => !q || [p.name, p.brand, p.sku, p.barcode].join(' ').toLowerCase().includes(q))

  const setQuantity = (id, quantity) => {
    const p = all.find((x) => x._id === id)
    if (quantity > p.stock) toast(`Only ${p.stock} of ${p.name} in stock`, 'error')
    const next = Math.min(Math.max(Math.floor(quantity) || 0, 0), p.stock)
    setCart((c) => {
      const copy = { ...c, [id]: next }
      if (!next) delete copy[id]
      return copy
    })
  }
  const add = (p) => setQuantity(p._id, (cart[p._id] || 0) + 1)

  // A USB barcode scanner types the code and presses Enter; typing it by hand works the same way.
  const scan = (e) => {
    e.preventDefault()
    const value = code.trim().toUpperCase()
    if (!value) return
    const p = all.find((x) => x.sku === value || x.barcode.toUpperCase() === value)
    if (!p) return toast(`No product with code ${value}. Search for it by name instead.`, 'error')
    add(p)
    setCode('')
  }

  const checkout = async (e) => {
    e.preventDefault()
    const { ok, result } = await run(() => api('/sales', {
      method: 'POST',
      body: {
        requestId: requestId.current,
        items: items.map((i) => ({ product: i.id, quantity: i.quantity })),
        discount: Number(discount) || 0,
        paymentMethod: method,
        customerName: customer.name,
        customerPhone: customer.phone,
        expectedTotal: bill.total,
      },
    }), 'Sale completed')
    products.reload()
    if (!ok) return
    requestId.current = crypto.randomUUID()
    setCart({}); setDiscount(''); setCustomer({ name: '', phone: '' }); setMethod('cash')
    setInvoice(result)
    sales.reload()
  }

  return (
    <>
      <PageHeader title="Sales & Billing" subtitle="Scan, add to cart and print a GST invoice" />
      <Status {...products}>
        <div className="grid items-start gap-4 xl:grid-cols-[1fr_26rem]">
          <section className="card rise">
            <form onSubmit={scan} className="mb-3 flex gap-2">
              <input className="input" aria-label="Barcode or SKU" placeholder="Scan barcode or type SKU, then Enter" value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
              <button className="btn-primary">Add</button>
            </form>
            <input className="input mb-3" type="search" aria-label="Search products" placeholder="Or search by name / brand" value={search} onChange={(e) => setSearch(e.target.value)} />
            {matches.length === 0 && <Empty>No products match.</Empty>}
            <div className="grid max-h-[28rem] gap-2 overflow-y-auto sm:grid-cols-2">
              {matches.map((p) => (
                <button key={p._id} type="button" disabled={p.stock === 0 || (cart[p._id] || 0) >= p.stock} onClick={() => add(p)}
                  className="rounded-2xl border border-white bg-white/65 p-3 text-left transition hover:-translate-y-0.5 hover:bg-white hover:shadow-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                  <span className="block text-sm font-bold">{p.name}</span>
                  <span className="mb-2 block text-xs text-slate-500">{p.sku} · GST {p.gstRate}%</span>
                  <span className="flex items-center justify-between gap-2"><b>{inr(p.sellingPrice)}</b><StockBadge p={p} /></span>
                </button>
              ))}
            </div>
          </section>

          <form onSubmit={checkout} className="card rise space-y-3">
            <h2 className="font-bold">Cart</h2>
            {items.length === 0 ? <Empty>Cart is empty.</Empty> : (
              <ul className="space-y-2">
                {items.map((i) => (
                  <li key={i.id} className="rounded-2xl bg-white/65 p-3">
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="font-semibold">{i.name}<span className="block text-xs font-normal text-slate-500">{inr(i.price)} each</span></span>
                      <b className="tabular-nums">{inr(i.price * i.quantity)}</b>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <button type="button" className="btn-soft btn-sm" aria-label={`Decrease ${i.name}`} onClick={() => setQuantity(i.id, i.quantity - 1)}>−</button>
                      <input className="input !w-16 !py-1 text-center" type="number" min="1" max={i.stock} aria-label={`Quantity of ${i.name}`} value={i.quantity} onChange={(e) => e.target.value && setQuantity(i.id, Number(e.target.value))} />
                      <button type="button" className="btn-soft btn-sm" aria-label={`Increase ${i.name}`} onClick={() => setQuantity(i.id, i.quantity + 1)}>+</button>
                      <button type="button" className="ml-auto text-xs font-semibold text-rose-600 cursor-pointer" onClick={() => setQuantity(i.id, 0)}>Remove</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Field label="Customer name (optional)"><input className="input" maxLength={80} value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} /></Field>
              <Field label="Phone (optional)"><input className="input" inputMode="tel" pattern="\+?\d{10,13}" title="10 to 13 digits" value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} /></Field>
            </div>
            <Field label="Discount (₹, applied before GST)"><input className="input" type="number" min="0" step="0.01" max={bill.subtotal} value={discount} onChange={(e) => setDiscount(e.target.value)} /></Field>
            <fieldset className="grid grid-cols-3 gap-1 rounded-full bg-white/60 p-1">
              <legend className="sr-only">Payment method</legend>
              {['cash', 'upi', 'card'].map((m) => (
                <label key={m} className={`cursor-pointer rounded-full py-2 text-center text-sm font-semibold transition ${method === m ? 'bg-indigo-600 text-white shadow' : 'text-slate-600'}`}>
                  <input type="radio" name="method" className="sr-only" checked={method === m} onChange={() => setMethod(m)} />
                  {m === 'upi' ? 'UPI' : m[0].toUpperCase() + m.slice(1)}
                </label>
              ))}
            </fieldset>
            <dl className="grid grid-cols-2 gap-y-1 text-sm [&>dd]:text-right [&>dd]:tabular-nums">
              <dt>Subtotal</dt><dd>{inr(bill.subtotal)}</dd>
              <dt>Discount</dt><dd>− {inr(bill.discount)}</dd>
              <dt>GST (CGST + SGST)</dt><dd>{inr(bill.gst)}</dd>
              <dt className="text-xl font-extrabold">Total</dt><dd className="text-xl font-extrabold">{inr(bill.total)}</dd>
            </dl>
            {tooMuch && <p className="text-sm text-rose-600">Discount must be between 0 and the subtotal.</p>}
            {short && <p className="text-sm text-rose-600">Some quantities are higher than the stock left.</p>}
            <button className="btn-primary w-full !py-3" disabled={busy || !items.length || tooMuch || short}>{busy ? 'Processing…' : 'Complete sale'}</button>
          </form>
        </div>
      </Status>

      <section className="card rise mt-4">
        <h2 className="mb-2 font-bold">Recent invoices</h2>
        <Status {...sales}>
          {sales.data?.length === 0 ? <Empty>No invoices yet.</Empty> : (
            <div className="max-h-96 overflow-auto"><table className="table">
              <thead><tr><th>Invoice</th><th>Customer</th><th>Payment</th><th className="!text-right">Total</th><th /></tr></thead>
              <tbody>
                {sales.data?.map((s) => (
                  <tr key={s._id}>
                    <td className="whitespace-nowrap"><b>{s.invoiceNo}</b><span className="block text-xs text-slate-500">{dateTimeIN(s.createdAt)}</span></td>
                    <td>{s.customerName || 'Walk-in'}</td>
                    <td className="uppercase text-xs">{s.paymentMethod}</td>
                    <td className="num font-bold">{inr(s.total)}</td>
                    <td className="text-right"><button className="btn-soft btn-sm" onClick={() => setInvoice(s)}>View / Print</button></td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </Status>
      </section>
      {invoice && <Invoice sale={invoice} onClose={closeInvoice} />}
    </>
  )
}
