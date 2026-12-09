import { useState } from 'react'
import { api } from '../api.js'
import { Modal, Field, Status, Empty, useLoad, useAction } from '../ui.jsx'

const blank = { name: '', email: '', password: '', active: true }

export default function Staff({ onClose }) {
  const users = useLoad(() => api('/users'))
  const [form, setForm] = useState(blank)
  const [busy, run] = useAction()
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const staff = users.data?.filter((u) => u.role === 'staff') ?? []

  const submit = async (e) => {
    e.preventDefault()
    const { id, name, email, password, active } = form
    const body = id ? { name, email, active, ...(password && { password }) } : { name, email, password }
    const { ok } = await run(() => api(id ? `/users/${id}` : '/users', { method: id ? 'PUT' : 'POST', body }), id ? 'Staff updated' : 'Staff added')
    if (ok) { setForm(blank); users.reload() }
  }
  const remove = async (u) => {
    if (!window.confirm(`Delete ${u.name}'s account?`)) return
    const { ok } = await run(() => api(`/users/${u.id}`, { method: 'DELETE' }), 'Staff deleted')
    if (ok) { if (form.id === u.id) setForm(blank); users.reload() }
  }

  return (
    <Modal title="Manage staff" onClose={onClose}>
      <Status {...users}>
        {staff.length === 0 ? <Empty>No staff accounts yet.</Empty> : (
          <ul className="mb-4 space-y-2">
            {staff.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/70 p-3">
                <div className="mr-auto min-w-0">
                  <p className="text-sm font-bold">{u.name} {!u.active && <span className="text-xs text-rose-600">(disabled)</span>}</p>
                  <p className="truncate text-xs text-slate-500">{u.email}</p>
                </div>
                <button className="btn-soft btn-sm" onClick={() => setForm({ ...u, password: '' })}>Edit</button>
                <button className="btn-danger btn-sm" disabled={busy} onClick={() => remove(u)}>Delete</button>
              </li>
            ))}
          </ul>
        )}
      </Status>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input className="input" required maxLength={60} value={form.name} onChange={set('name')} /></Field>
        <Field label="Email"><input className="input" type="email" required value={form.email} onChange={set('email')} /></Field>
        <Field label={form.id ? 'New password (optional)' : 'Password (min 8)'} className="sm:col-span-2">
          <input className="input" type="password" autoComplete="new-password" minLength={8} maxLength={72} required={!form.id} value={form.password} onChange={set('password')} />
        </Field>
        {form.id && <label className="text-sm"><input type="checkbox" className="mr-2" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />Account active</label>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          {form.id && <button type="button" className="btn-soft" onClick={() => setForm(blank)}>Cancel</button>}
          <button className="btn-primary" disabled={busy}>{form.id ? 'Save changes' : 'Add staff'}</button>
        </div>
      </form>
    </Modal>
  )
}
