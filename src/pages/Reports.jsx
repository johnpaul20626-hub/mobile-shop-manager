import { useState } from 'react'
import { api, inr, today, dateIN, isoDay, downloadCSV } from '../api.js'
import { PageHeader, Status, Empty, Field, useLoad, useAction } from '../ui.jsx'

const categories = ['Rent', 'Salary', 'Electricity', 'Internet', 'Transport', 'Maintenance', 'Marketing', 'Other']
const blank = () => ({ title: '', category: 'Other', amount: '', date: today(), paymentMethod: 'cash' })

export default function Reports() {
  const [range, setRange] = useState({ from: `${today().slice(0, 8)}01`, to: today() })
  const [group, setGroup] = useState('day')
  const [form, setForm] = useState(blank)
  const [busy, run] = useAction()
  const valid = range.from && range.to && range.from <= range.to
  const state = useLoad(async () => {
    if (!valid) throw new Error('Choose a start date that is not after the end date.')
    const q = new URLSearchParams({ ...range, group })
    const [report, expenses] = await Promise.all([api(`/reports?${q}`), api(`/expenses?${q}`)])
    return { report, expenses }
  }, [range.from, range.to, group])
  const d = state.data
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    const { _id, title, category, amount, date, paymentMethod } = form
    const { ok } = await run(() => api(_id ? `/expenses/${_id}` : '/expenses', {
      method: _id ? 'PUT' : 'POST', body: { title, category, amount: Number(amount), date, paymentMethod },
    }), _id ? 'Expense updated' : 'Expense added')
    if (ok) { setForm(blank()); state.reload() }
  }
  const remove = async (x) => {
    if (!window.confirm(`Delete expense "${x.title}"?`)) return
    const { ok } = await run(() => api(`/expenses/${x._id}`, { method: 'DELETE' }), 'Expense deleted')
    if (ok) { if (form._id === x._id) setForm(blank()); state.reload() }
  }

  const exportReport = () => downloadCSV(`report_${range.from}_to_${range.to}.csv`,
    [group === 'day' ? 'Date' : 'Month', 'Invoices', 'Sales incl GST', 'GST', 'Discount', 'Net sales', 'Cost of goods', 'Gross profit', 'Expenses'],
    d.report.rows.map((r) => [r.period, r.invoices, r.sales, r.gst, r.discount, r.netSales, r.cost, r.grossProfit, r.expenses]))
  const exportExpenses = () => downloadCSV(`expenses_${range.from}_to_${range.to}.csv`,
    ['Date', 'Title', 'Category', 'Payment method', 'Amount'],
    d.expenses.map((x) => [isoDay(x.date), x.title, x.category, x.paymentMethod, x.amount]))

  const t = d?.report.totals
  return (
    <>
      <PageHeader title="Expenses & Reports" subtitle="Sales, expenses and estimated gross profit">
        <button className="btn-soft" disabled={!d?.report.rows.length} onClick={exportReport}>Export report CSV</button>
        <button className="btn-soft" disabled={!d?.expenses.length} onClick={exportExpenses}>Export expenses CSV</button>
      </PageHeader>

      <form onSubmit={submit} className="card rise mb-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Field label="Title"><input className="input" required maxLength={100} value={form.title} onChange={set('title')} /></Field>
        <Field label="Category"><select className="input" value={form.category} onChange={set('category')}>{categories.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Amount (₹)"><input className="input" type="number" min="0.01" step="0.01" required value={form.amount} onChange={set('amount')} /></Field>
        <Field label="Date"><input className="input" type="date" required max={today()} value={form.date} onChange={set('date')} /></Field>
        <Field label="Payment method">
          <select className="input" value={form.paymentMethod} onChange={set('paymentMethod')}>
            <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank transfer</option>
          </select>
        </Field>
        <div className="flex items-end gap-2">
          <button className="btn-primary flex-1 !py-2.5" disabled={busy}>{form._id ? 'Save' : 'Add expense'}</button>
          {form._id && <button type="button" className="btn-soft !py-2.5" onClick={() => setForm(blank())}>Cancel</button>}
        </div>
      </form>

      <div className="card rise mb-4 flex flex-wrap items-end gap-3">
        <Field label="From"><input className="input" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></Field>
        <Field label="To"><input className="input" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></Field>
        <Field label="Group by"><select className="input" value={group} onChange={(e) => setGroup(e.target.value)}><option value="day">Daily</option><option value="month">Monthly</option></select></Field>
        <button className="btn-soft" onClick={() => setRange({ from: today(), to: today() })}>Today</button>
        <button className="btn-soft" onClick={() => setRange({ from: `${today().slice(0, 8)}01`, to: today() })}>This month</button>
        <button className="btn-soft" onClick={() => { setRange({ from: `${today().slice(0, 4)}-01-01`, to: today() }); setGroup('month') }}>This year</button>
      </div>

      <Status {...state}>
        {d && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              {[['Sales (incl. GST)', t.sales], ['Expenses', t.expenses], ['Est. gross profit', t.grossProfit], ['After expenses', t.grossProfit - t.expenses]].map(([label, value]) => (
                <div key={label} className="card rise">
                  <p className="text-xs font-semibold text-slate-500">{label}</p>
                  <p className={`truncate text-xl sm:text-2xl font-extrabold ${value < 0 ? 'text-rose-600' : ''}`}>{inr(Math.round(value * 100) / 100)}</p>
                </div>
              ))}
            </div>
            <section className="card rise overflow-x-auto">
              <h2 className="font-bold">{group === 'day' ? 'Daily' : 'Monthly'} summary</h2>
              <p className="mb-2 text-xs text-slate-500">Gross profit = sales before GST, after discount, minus the purchase price of items sold. It is an estimate.</p>
              {d.report.rows.length === 0 ? <Empty>No sales or expenses in this period.</Empty> : (
                <table className="table">
                  <thead><tr><th>{group === 'day' ? 'Date' : 'Month'}</th><th className="!text-right">Invoices</th><th className="!text-right">Sales</th><th className="!text-right">GST</th><th className="!text-right">Gross profit</th><th className="!text-right">Expenses</th></tr></thead>
                  <tbody>
                    {d.report.rows.map((r) => (
                      <tr key={r.period}><td className="whitespace-nowrap font-semibold">{r.period}</td><td className="num">{r.invoices}</td><td className="num">{inr(r.sales)}</td><td className="num">{inr(r.gst)}</td><td className="num">{inr(r.grossProfit)}</td><td className="num">{inr(r.expenses)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <section className="card rise overflow-x-auto">
              <h2 className="mb-2 font-bold">Expenses</h2>
              {d.expenses.length === 0 ? <Empty>No expenses in this period.</Empty> : (
                <table className="table">
                  <thead><tr><th>Date</th><th>Title</th><th>Category</th><th>Method</th><th className="!text-right">Amount</th><th /></tr></thead>
                  <tbody>
                    {d.expenses.map((x) => (
                      <tr key={x._id}>
                        <td className="whitespace-nowrap">{dateIN(x.date)}</td><td className="font-semibold">{x.title}</td><td>{x.category}</td><td className="uppercase text-xs">{x.paymentMethod}</td><td className="num font-bold">{inr(x.amount)}</td>
                        <td className="whitespace-nowrap text-right">
                          <button className="btn-soft btn-sm mr-1" onClick={() => { setForm({ ...x, date: isoDay(x.date) }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Edit</button>
                          <button className="btn-danger btn-sm" disabled={busy} onClick={() => remove(x)}>Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        )}
      </Status>
    </>
  )
}
