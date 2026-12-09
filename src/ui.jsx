import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

const ToastContext = createContext(() => {})
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const push = useCallback((message, type = 'success') => {
    const id = crypto.randomUUID()
    setToasts((t) => [...t, { id, message, type }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500)
  }, [])
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="no-print fixed top-3 inset-x-3 z-[60] flex flex-col items-center gap-2 pointer-events-none" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} role={t.type === 'error' ? 'alert' : 'status'} className="rise glass rounded-full px-5 py-2.5 text-sm font-semibold">
            <span className={t.type === 'error' ? 'text-rose-600' : 'text-emerald-600'}>{t.type === 'error' ? '✕ ' : '✓ '}</span>
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// Loads data and exposes loading / error state plus a reload function.
export function useLoad(loader, deps = []) {
  const [state, setState] = useState({ data: null, error: '', loading: true })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    setState((s) => ({ ...s, loading: true, error: '' }))
    loader().then(
      (data) => live && setState({ data, error: '', loading: false }),
      (e) => live && setState({ data: null, error: e.message, loading: false }),
    )
    return () => { live = false }
  }, [...deps, tick])
  return { ...state, reload: () => setTick((t) => t + 1) }
}

// Runs a save/delete action with a busy flag and success / error toasts.
export function useAction() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = async (action, success) => {
    setBusy(true)
    try {
      const result = await action()
      if (success) toast(success)
      return { ok: true, result }
    } catch (e) {
      toast(e.message, 'error')
      return { ok: false }
    } finally {
      setBusy(false)
    }
  }
  return [busy, run]
}

export function Status({ loading, error, reload, data, children }) {
  if (error) return (
    <div className="card text-center"><p className="mb-3 text-rose-600">{error}</p><button className="btn-soft" onClick={reload}>Try again</button></div>
  )
  if (loading && !data) return (
    <div className="card flex justify-center py-12" role="status" aria-label="Loading">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
    </div>
  )
  return data ? children : null
}

export const PageHeader = ({ title, subtitle, children }) => (
  <header className="rise mb-5 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{title}</h1>
      <p className="text-sm text-slate-500">{subtitle}</p>
    </div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </header>
)

export function Modal({ title, onClose, wide, children }) {
  useEffect(() => {
    const key = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])
  return createPortal(
    <div className="modal-layer fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/30 p-2 sm:p-6">
      <div role="dialog" aria-modal="true" aria-label={title} className={`modal-box rise glass !bg-white/90 w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[92vh] overflow-y-auto rounded-3xl p-5`}>
        <div className="no-print mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="btn-soft btn-sm" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export const Field = ({ label, className = '', children }) => (
  <label className={`block ${className}`}>
    <span className="mb-1 block text-xs font-semibold text-slate-500">{label}</span>
    {children}
  </label>
)

export const Empty = ({ children }) => <p className="py-8 text-center text-sm text-slate-500">{children}</p>

export const StockBadge = ({ p }) => {
  const [style, label] = p.stock === 0 ? ['bg-rose-100 text-rose-700', 'Out of stock']
    : p.stock <= p.lowStockAt ? ['bg-amber-100 text-amber-800', `Low · ${p.stock}`]
      : ['bg-emerald-100 text-emerald-700', `${p.stock} in stock`]
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{label}</span>
}
