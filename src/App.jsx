import { useCallback, useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { api, token, DEMO } from './api.js'
import Login from './pages/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Products from './pages/Products.jsx'
import Billing from './pages/Billing.jsx'
import Purchases from './pages/Purchases.jsx'
import Reports from './pages/Reports.jsx'
import Staff from './components/Staff.jsx'

const pages = [
  { path: '/', label: 'Dashboard', short: 'Home', icon: 'M3 12l9-8 9 8M5 10v10h14V10', element: Dashboard, admin: true },
  { path: '/products', label: 'Products', short: 'Products', icon: 'M7 2h10v20H7zM11 18h2', element: Products },
  { path: '/billing', label: 'Sales & Billing', short: 'Billing', icon: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', element: Billing },
  { path: '/purchases', label: 'Purchases & Suppliers', short: 'Purchases', icon: 'M2 6h11v10H2zM13 9h4l4 4v3h-8M6 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z', element: Purchases, admin: true },
  { path: '/reports', label: 'Expenses & Reports', short: 'Reports', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2', element: Reports, admin: true },
]

const Icon = ({ d }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)

export default function App() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(Boolean(token.get()))
  const [staffOpen, setStaffOpen] = useState(false)
  const signOut = useCallback(() => { token.clear(); setUser(null); setStaffOpen(false) }, [])
  const closeStaff = useCallback(() => setStaffOpen(false), [])

  useEffect(() => {
    window.addEventListener('signed-out', signOut)
    if (token.get()) api('/auth/me').then((r) => setUser(r.user), () => {}).finally(() => setChecking(false))
    return () => window.removeEventListener('signed-out', signOut)
  }, [signOut])

  if (checking) return <p className="grid min-h-screen place-items-center text-slate-500">Loading…</p>
  if (!user) return <Login onLogin={setUser} />

  const allowed = pages.filter((p) => user.role === 'admin' || !p.admin)
  const home = user.role === 'admin' ? '/' : '/billing'
  const link = ({ isActive }) => isActive
    ? 'bg-linear-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25'
    : 'text-slate-600 hover:bg-white/70'
  const account = (
    <>
      {user.role === 'admin' && <button className="btn-soft btn-sm" onClick={() => setStaffOpen(true)}>Manage staff</button>}
      <button className="btn-soft btn-sm" onClick={signOut}>Sign out</button>
    </>
  )

  return (
    <div className="lg:flex">
      <aside className="no-print hidden lg:flex glass sticky top-4 m-4 h-[calc(100vh-2rem)] w-64 shrink-0 flex-col rounded-[2rem] p-4">
        <div className="mb-6 flex items-center gap-3 px-2">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-10 w-10" />
          <div className="leading-tight"><p className="font-extrabold">Mobile Shop</p><p className="text-xs text-slate-500">Manager</p></div>
        </div>
        <nav className="flex flex-col gap-1">
          {allowed.map((p) => (
            <NavLink key={p.path} to={p.path} end className={(s) => `flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold transition ${link(s)}`}>
              <Icon d={p.icon} />{p.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto rounded-2xl bg-white/60 p-3">
          <p className="truncate text-sm font-bold">{user.name}</p>
          <p className="mb-2 text-xs capitalize text-slate-500">{user.role}</p>
          <div className="flex flex-wrap gap-2">{account}</div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-4 pb-28 lg:pb-6 lg:pl-0">
        <div className="no-print mb-3 flex items-center justify-end gap-2 lg:hidden">
          <span className="mr-auto text-sm font-bold">{user.name} <span className="font-normal capitalize text-slate-500">· {user.role}</span></span>
          {account}
        </div>
        {DEMO && (
          <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-100 bg-indigo-50/80 px-4 py-2 text-xs text-indigo-900">
            <span><b>Demo version.</b> Data is saved only in this browser, not in MongoDB.</span>
            <button className="btn-soft btn-sm" onClick={() => { if (window.confirm('Reset all demo data?')) { localStorage.removeItem('shop_demo_data'); window.location.reload() } }}>Reset demo</button>
          </div>
        )}
        <Routes>
          {allowed.map((p) => <Route key={p.path} path={p.path} element={<p.element user={user} />} />)}
          <Route path="*" element={<Navigate to={home} replace />} />
        </Routes>
      </main>

      <nav className="no-print lg:hidden fixed inset-x-3 bottom-3 z-40 glass flex justify-around rounded-full p-1.5">
        {allowed.map((p) => (
          <NavLink key={p.path} to={p.path} end className={(s) => `flex flex-1 flex-col items-center rounded-full py-1.5 text-[10px] font-semibold ${link(s)}`}>
            <Icon d={p.icon} />{p.short}
          </NavLink>
        ))}
      </nav>
      {staffOpen && <Staff onClose={closeStaff} />}
    </div>
  )
}
