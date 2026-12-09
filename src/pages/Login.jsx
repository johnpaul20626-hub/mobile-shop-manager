import { useState } from 'react'
import { api, token, DEMO } from '../api.js'
import { Field, useAction } from '../ui.jsx'

export default function Login({ onLogin }) {
  const [form, setForm] = useState({ email: '', password: '' })
  const [busy, run] = useAction()
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const signIn = async (body) => {
    const { ok, result } = await run(() => api('/auth/login', { method: 'POST', body }))
    if (ok) { token.set(result.token); onLogin(result.user) }
  }
  const submit = (e) => { e.preventDefault(); signIn(form) }

  if (DEMO) return (
    <div className="grid min-h-screen place-items-center p-4">
      <div className="card rise w-full max-w-sm space-y-3 !p-8 text-center">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="mx-auto h-14 w-14" />
        <h1 className="text-2xl font-extrabold tracking-tight">Mobile Shop Manager</h1>
        <p className="text-sm text-slate-500">Demo version. No password needed, and data stays in this browser.</p>
        <button className="btn-primary w-full" disabled={busy} onClick={() => signIn({ role: 'admin' })}>Enter as Admin</button>
        <button className="btn-soft w-full" disabled={busy} onClick={() => signIn({ role: 'staff' })}>Enter as Staff</button>
      </div>
    </div>
  )

  return (
    <div className="grid min-h-screen place-items-center p-4">
      <form onSubmit={submit} className="card rise w-full max-w-sm space-y-4 !p-8">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="mx-auto h-14 w-14" />
        <div className="text-center">
          <h1 className="text-2xl font-extrabold tracking-tight">Mobile Shop Manager</h1>
          <p className="text-sm text-slate-500">Sign in as Admin or Staff</p>
        </div>
        <Field label="Email"><input className="input" type="email" name="email" autoComplete="username" required value={form.email} onChange={set} /></Field>
        <Field label="Password"><input className="input" type="password" name="password" autoComplete="current-password" required value={form.password} onChange={set} /></Field>
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  )
}
