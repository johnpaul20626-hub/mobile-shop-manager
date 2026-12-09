import { useState } from 'react'
import { api, token } from '../api.js'
import { Field, useAction } from '../ui.jsx'

export default function Login({ onLogin }) {
  const [form, setForm] = useState({ email: '', password: '' })
  const [busy, run] = useAction()
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    const { ok, result } = await run(() => api('/auth/login', { method: 'POST', body: form }))
    if (ok) { token.set(result.token); onLogin(result.user) }
  }

  return (
    <div className="grid min-h-screen place-items-center p-4">
      <form onSubmit={submit} className="card rise w-full max-w-sm space-y-4 !p-8">
        <img src="/icon.svg" alt="" className="mx-auto h-14 w-14" />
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
