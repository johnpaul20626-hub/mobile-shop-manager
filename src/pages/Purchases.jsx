import { useCallback, useState } from 'react'
import { api, inr, today, dateIN } from '../api.js'
import { PageHeader, Status, Empty, Modal, Field, useLoad, useAction } from '../ui.jsx'

const methods = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['bank', 'Bank transfer']]
const MethodSelect = ({ value, onChange }) => (
  <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
    {methods.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
  </select>
)
const due = (p) => (Math.round(p.total * 100) - Math.round(p.paid * 100)) / 100

function SupplierForm({ supplier, onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', phone: '', email: '', gstin: '', address: '', ...supplier })
  const [busy, run] = useAction()
  const submit = async (e) => {
    e.preventDefault()
    const { name, phone, email, gstin, address } = form
    const { ok } = await run(() => api(supplier ? `/suppliers/${supplier._id}` : '/suppliers', {
      method: supplier ? 'PUT' : 'POST', body: { name, phone, email, gstin, address },
    }), 'Supplier saved')
    if (ok) onSaved()
  }
  const input = (key, label, props) => (
    <Field label={label}><input className="input" value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} /></Field>
  )
  return (
    <Modal title={supplier ? 'Edit supplier' : 'Add supplier'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        {input('name', 'Supplier name', { required: true })}
        {input('phone', 'Phone', { required: true, inputMode: 'tel' })}
        {input('email', 'Email (optional)', { type: 'email' })}
        {input('gstin', 'GSTIN (optional)', { maxLength: 15 })}
        {input('address', 'Address (optional)', { maxLength: 250 })}
        <button className="btn-primary w-full" disabled={busy}>Save supplier</button>
      </form>
    </Modal>
  )
}

function PurchaseForm({ suppliers, products, onClose, onSaved }) {
  const emptyLine = { product: '', quantity: 1, unitCost: '' }
  const [form, setForm] = useState({ supplier: '', billNo: '', date: today(), paid: '', method: 'cash' })
  const [lines, setLines] = useState([emptyLine])
  const [requestId] = useState(() => crypto.randomUUID())
  const [busy, run] = useAction()
  const set = (key, value) => setForm({ ...form, [key]: value })
  const setLine = (i, patch) => setLines(lines.map((l, n) => (n === i ? { ...l, ...patch } : l)))
  const find = (id) => products.find((p) => p._id === id)
  const total = lines.reduce((sum, l) => {
    const taxable = Math.round(Number(l.unitCost) * 100) * Number(l.quantity)
    return sum + taxable + Math.round((taxable * (find(l.product)?.gstRate ?? 0)) / 100)
  }, 0) / 100

  const submit = async (e) => {
    e.preventDefault()
    const { ok } = await run(() => api('/purchases', {
      method: 'POST',
      body: {
        ...form, requestId, paid: Number(form.paid) || 0,
        items: lines.map((l) => ({ product: l.product, quantity: Number(l.quantity), unitCost: Number(l.unitCost) })),
      },
    }), 'Purchase saved and stock updated')
    if (ok) onSaved()
  }

  return (
    <Modal title="New purchase" wide onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Supplier">
            <select className="input" required value={form.supplier} onChange={(e) => set('supplier', e.target.value)}>
              <option value="">Select…</option>
              {suppliers.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="Supplier bill no."><input className="input" maxLength={40} value={form.billNo} onChange={(e) => set('billNo', e.target.value)} /></Field>
          <Field label="Date"><input className="input" type="date" required max={today()} value={form.date} onChange={(e) => set('date', e.target.value)} /></Field>
        </div>
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 rounded-2xl bg-white/60 p-3 sm:grid-cols-[3fr_1fr_1fr_auto]">
            <Field label="Product" className="col-span-3 sm:col-span-1">
              <select className="input" required value={l.product} onChange={(e) => setLine(i, { product: e.target.value, unitCost: find(e.target.value)?.purchasePrice ?? '' })}>
                <option value="">Select…</option>
                {products.map((p) => <option key={p._id} value={p._id}>{p.name} (stock {p.stock})</option>)}
              </select>
            </Field>
            <Field label="Qty"><input className="input" type="number" min="1" step="1" required value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} /></Field>
            <Field label="Unit cost (₹, before GST)"><input className="input" type="number" min="0" step="0.01" required value={l.unitCost} onChange={(e) => setLine(i, { unitCost: e.target.value })} /></Field>
            <button type="button" className="btn-danger" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, n) => n !== i))}>✕</button>
          </div>
        ))}
        <button type="button" className="btn-soft btn-sm" onClick={() => setLines([...lines, emptyLine])}>+ Add another product</button>
        <p className="text-right text-lg font-extrabold">Bill total incl. GST: {inr(total)}</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount paid now (₹)"><input className="input" type="number" min="0" step="0.01" max={total} value={form.paid} onChange={(e) => set('paid', e.target.value)} /></Field>
          <Field label="Payment method"><MethodSelect value={form.method} onChange={(v) => set('method', v)} /></Field>
        </div>
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Save purchase'}</button>
      </form>
    </Modal>
  )
}

function PaymentForm({ purchase, onClose, onSaved }) {
  const [form, setForm] = useState({ amount: due(purchase), method: 'cash', date: today() })
  const [requestId] = useState(() => crypto.randomUUID())
  const [busy, run] = useAction()
  const submit = async (e) => {
    e.preventDefault()
    const { ok } = await run(() => api('/payments', { method: 'POST', body: { ...form, amount: Number(form.amount), purchase: purchase._id, requestId } }), 'Payment recorded')
    if (ok) onSaved()
  }
  return (
    <Modal title={`Pay ${purchase.supplier?.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm">Outstanding on this purchase: <b>{inr(due(purchase))}</b></p>
        <Field label="Amount (₹)"><input className="input" type="number" min="0.01" step="0.01" max={due(purchase)} required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
        <Field label="Method"><MethodSelect value={form.method} onChange={(method) => setForm({ ...form, method })} /></Field>
        <Field label="Date"><input className="input" type="date" required max={today()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={busy}>Record payment</button>
      </form>
    </Modal>
  )
}

export default function Purchases() {
  const state = useLoad(async () => {
    const [suppliers, purchases, payments, products] = await Promise.all(['/suppliers', '/purchases', '/payments', '/products'].map((p) => api(p)))
    return { suppliers, purchases, payments, products }
  })
  const [dialog, setDialog] = useState(null)
  const [tab, setTab] = useState('purchases')
  const [busy, run] = useAction()
  const close = useCallback(() => setDialog(null), [])
  const saved = () => { close(); state.reload() }
  const d = state.data
  const outstanding = d?.suppliers.reduce((s, x) => s + x.outstanding, 0) ?? 0

  const remove = async (s) => {
    if (!window.confirm(`Delete supplier ${s.name}?`)) return
    const { ok } = await run(() => api(`/suppliers/${s._id}`, { method: 'DELETE' }), 'Supplier deleted')
    if (ok) state.reload()
  }

  return (
    <>
      <PageHeader title="Purchases & Suppliers" subtitle={`Total outstanding to suppliers: ${inr(outstanding)}`}>
        <button className="btn-soft" onClick={() => setDialog({ type: 'supplier' })}>+ Add supplier</button>
        <button className="btn-primary" disabled={!d?.suppliers.length} title={d?.suppliers.length ? '' : 'Add a supplier first'} onClick={() => setDialog({ type: 'purchase' })}>+ New purchase</button>
      </PageHeader>
      <Status {...state}>
        {d && (
          <div className="space-y-4">
            <section className="card rise overflow-x-auto">
              <h2 className="mb-2 font-bold">Suppliers</h2>
              {d.suppliers.length === 0 ? <Empty>No suppliers yet. Add one to record purchases.</Empty> : (
                <table className="table">
                  <thead><tr><th>Supplier</th><th>Contact</th><th>GSTIN</th><th className="!text-right">Purchased</th><th className="!text-right">Outstanding</th><th /></tr></thead>
                  <tbody>
                    {d.suppliers.map((s) => (
                      <tr key={s._id}>
                        <td><b>{s.name}</b><span className="block text-xs text-slate-500">{s.address}</span></td>
                        <td>{s.phone}<span className="block text-xs text-slate-500">{s.email}</span></td>
                        <td>{s.gstin || '—'}</td>
                        <td className="num">{inr(s.purchased)}</td>
                        <td className={`num font-bold ${s.outstanding > 0 ? 'text-rose-600' : ''}`}>{inr(s.outstanding)}</td>
                        <td className="whitespace-nowrap text-right">
                          <button className="btn-soft btn-sm mr-1" onClick={() => setDialog({ type: 'supplier', item: s })}>Edit</button>
                          <button className="btn-danger btn-sm" disabled={busy} onClick={() => remove(s)}>Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="card rise overflow-x-auto">
              <div className="mb-2 flex gap-2">
                {[['purchases', 'Purchase history'], ['payments', 'Supplier payments']].map(([k, l]) => (
                  <button key={k} className={`btn btn-sm ${tab === k ? 'bg-indigo-600 text-white' : 'bg-white/70'}`} onClick={() => setTab(k)}>{l}</button>
                ))}
              </div>
              {tab === 'purchases' && (d.purchases.length === 0 ? <Empty>No purchases yet.</Empty> : (
                <table className="table">
                  <thead><tr><th>Date</th><th>Supplier</th><th>Items</th><th className="!text-right">Total</th><th className="!text-right">Paid</th><th className="!text-right">Balance</th><th /></tr></thead>
                  <tbody>
                    {d.purchases.map((p) => (
                      <tr key={p._id}>
                        <td className="whitespace-nowrap">{dateIN(p.date)}<span className="block text-xs text-slate-500">{p.billNo}</span></td>
                        <td>{p.supplier?.name}</td>
                        <td className="min-w-48 text-xs">{p.items.map((i) => <div key={i.product + i.unitCost}>{i.quantity} × {i.name} @ {inr(i.unitCost)}</div>)}</td>
                        <td className="num">{inr(p.total)}</td>
                        <td className="num">{inr(p.paid)}</td>
                        <td className="num font-bold">{inr(due(p))}</td>
                        <td className="text-right">{due(p) > 0 ? <button className="btn-soft btn-sm" onClick={() => setDialog({ type: 'payment', item: p })}>Pay</button> : <span className="text-xs font-semibold text-emerald-600">Paid</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
              {tab === 'payments' && (d.payments.length === 0 ? <Empty>No payments yet.</Empty> : (
                <table className="table">
                  <thead><tr><th>Date</th><th>Supplier</th><th>Bill no.</th><th>Method</th><th className="!text-right">Amount</th></tr></thead>
                  <tbody>
                    {d.payments.map((p) => (
                      <tr key={p._id}><td>{dateIN(p.date)}</td><td>{p.supplier?.name}</td><td>{p.purchase?.billNo || '—'}</td><td className="uppercase text-xs">{p.method}</td><td className="num font-bold">{inr(p.amount)}</td></tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </section>
          </div>
        )}
      </Status>
      {dialog?.type === 'supplier' && <SupplierForm supplier={dialog.item} onClose={close} onSaved={saved} />}
      {dialog?.type === 'purchase' && <PurchaseForm suppliers={d.suppliers} products={d.products} onClose={close} onSaved={saved} />}
      {dialog?.type === 'payment' && <PaymentForm purchase={dialog.item} onClose={close} onSaved={saved} />}
    </>
  )
}
