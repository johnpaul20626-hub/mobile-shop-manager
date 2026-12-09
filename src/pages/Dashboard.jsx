import { Link } from 'react-router-dom'
import { api, inr, dateTimeIN } from '../api.js'
import { PageHeader, Status, Empty, StockBadge, useLoad } from '../ui.jsx'

const monthName = (m, opts = { month: 'short' }) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { ...opts, timeZone: 'UTC' })

function Chart({ data }) {
  const max = Math.max(...data.map((d) => d.total), 1)
  return (
    <div className="flex h-56 items-end gap-1.5 sm:gap-3" role="img" aria-label={`Monthly sales: ${data.map((d) => `${monthName(d.month)} ${inr(d.total)}`).join(', ')}`}>
      {data.map((d, i) => (
        <div key={d.month} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
          <span className={`${i < 6 ? 'left-0' : 'right-0'} pointer-events-none absolute -top-1 z-10 whitespace-nowrap rounded-full bg-slate-800 px-2 py-1 text-xs text-white opacity-0 transition group-hover:opacity-100`}>
            {monthName(d.month, { month: 'short', year: '2-digit' })}: {inr(d.total)}
          </span>
          <div className="rise w-full max-w-10 rounded-t-xl rounded-b-md bg-linear-to-t from-indigo-600 to-sky-400"
            style={{ height: d.total ? `${Math.max((d.total / max) * 85, 3)}%` : '3px', animationDelay: `${i * 35}ms` }} />
          <span className="mt-1 text-[10px] sm:text-xs text-slate-500">{monthName(d.month)}</span>
        </div>
      ))}
    </div>
  )
}

export default function Dashboard() {
  const state = useLoad(() => api('/dashboard'))
  const d = state.data
  const stats = d && [
    ['Total products', d.totalProducts, 'in catalogue'],
    ["Today's sales", inr(d.today.total), `${d.today.count} invoice(s)`],
    ['Total revenue', inr(d.revenue.total), `${d.revenue.count} invoice(s), incl. GST`],
    ['Low-stock alerts', d.lowStock.length, 'need restocking'],
  ]
  return (
    <>
      <PageHeader title="Dashboard" subtitle="Live figures from your database">
        <button className="btn-soft" onClick={state.reload} disabled={state.loading}>{state.loading ? 'Refreshing…' : 'Refresh'}</button>
      </PageHeader>
      <Status {...state}>
        {d && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              {stats.map(([label, value, hint], i) => (
                <div key={label} className="card rise" style={{ animationDelay: `${i * 70}ms` }}>
                  <p className="text-xs font-semibold text-slate-500">{label}</p>
                  <p className="my-1 truncate text-xl sm:text-3xl font-extrabold tracking-tight">{value}</p>
                  <p className="text-xs text-slate-500">{hint}</p>
                </div>
              ))}
            </div>
            <section className="card rise"><h2 className="mb-4 font-bold">Monthly sales (last 12 months)</h2><Chart data={d.monthly} /></section>
            <div className="grid gap-4 xl:grid-cols-2">
              <section className="card rise">
                <h2 className="mb-2 font-bold">Recent transactions</h2>
                {d.recent.length === 0 ? <Empty>No sales yet. <Link className="font-semibold text-indigo-600" to="/billing">Create the first bill</Link>.</Empty> : (
                  <div className="overflow-x-auto"><table className="table"><tbody>
                    {d.recent.map((s) => (
                      <tr key={s._id}>
                        <td><b>{s.invoiceNo}</b><span className="block text-xs text-slate-500">{dateTimeIN(s.createdAt)}</span></td>
                        <td className="uppercase text-xs">{s.paymentMethod}</td>
                        <td className="num font-bold">{inr(s.total)}</td>
                      </tr>
                    ))}
                  </tbody></table></div>
                )}
              </section>
              <section className="card rise">
                <h2 className="mb-2 font-bold">Low stock</h2>
                {d.lowStock.length === 0 ? <Empty>All products are well stocked.</Empty> : (
                  <ul>{d.lowStock.map((p) => (
                    <li key={p._id} className="flex items-center justify-between gap-2 border-t border-slate-900/5 py-3 text-sm first:border-0">
                      <span className="font-semibold">{p.name}</span><StockBadge p={p} />
                    </li>
                  ))}</ul>
                )}
              </section>
            </div>
          </div>
        )}
      </Status>
    </>
  )
}
