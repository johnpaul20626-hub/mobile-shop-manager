import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import { z } from 'zod'
import { User } from './models.js'

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status }
}

export function parse(schema, data) {
  const result = schema.safeParse(data ?? {})
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new HttpError(400, `${issue.path.join('.') || 'input'}: ${issue.message}`)
  }
  return result.data
}

export const jwtSecret = () => {
  const s = process.env.JWT_SECRET
  if (!s || s.length < 32) throw new Error('JWT_SECRET must be set to at least 32 characters')
  return s
}

// The user is re-read on every request, so disabling an account takes effect at once.
export async function requireAuth(req, _res, next) {
  const token = req.headers.authorization?.replace(/^Bearer /, '')
  const secret = jwtSecret()
  let payload
  try { payload = jwt.verify(token, secret, { algorithms: ['HS256'] }) } catch { throw new HttpError(401, 'Please sign in again') }
  const user = await User.findById(payload.sub)
  if (!user?.active || payload.v !== user.passwordHash.slice(-8)) throw new HttpError(401, 'Please sign in again')
  req.user = user
  next()
}

export function adminOnly(req, _res, next) {
  if (req.user.role !== 'admin') throw new HttpError(403, 'Only an admin can do this')
  next()
}

// MongoDB transactions need a replica set (Atlas has one). A default local install is a
// single "standalone" server, so there the writes run one at a time and are undone on failure.
let replicaSet
async function supportsTransactions() {
  const info = await mongoose.connection.db.admin().command({ hello: 1 })
  return Boolean(info.setName) || info.msg === 'isdbgrid'
}

let queue = Promise.resolve()
function oneAtATime(work) {
  const result = queue.then(async () => {
    const undo = []
    try {
      return await work(undefined, (step) => undo.push(step))
    } catch (err) {
      for (const step of undo.reverse()) await step()
      throw err
    }
  })
  queue = result.catch(() => {})
  return result
}

// work(session, onFailure): register an undo step with onFailure after each write.
export async function transaction(work) {
  replicaSet ??= await supportsTransactions()
  if (!replicaSet) return oneAtATime(work)
  const session = await mongoose.startSession()
  try {
    let result
    await session.withTransaction(async () => { result = await work(session, () => {}) })
    return result
  } finally {
    await session.endSession()
  }
}

// ---- shared field validators ----
export const text = (max = 100) => z.string().trim().min(1, 'is required').max(max)
export const optional = (max = 100) => z.string().trim().max(max).default('')
export const amount = z.number().min(0).max(1e9).transform((n) => Math.round(n * 100) / 100)
export const quantity = z.number().int().min(1).max(100000)
export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'is not a valid id')
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD').refine(
  (d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'is not a real date')

// ---- India Standard Time helpers (the shop's business day) ----
export const TZ = 'Asia/Kolkata'
export const istDate = (d) => new Date(`${d}T00:00:00+05:30`)
export const todayIST = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now)
export const dateRange = (from, to) => ({ $gte: istDate(from), $lt: new Date(istDate(to).getTime() + 86400000) })
