import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { User } from '../models.js'
import { HttpError, parse, requireAuth, adminOnly, jwtSecret, text, objectId } from '../http.js'

const router = Router()
const view = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active })
const email = z.string().trim().toLowerCase().pipe(z.email())
const password = z.string().min(8, 'must be at least 8 characters').max(72)

router.post('/auth/login', async (req, res) => {
  const body = parse(z.object({ email, password: z.string().min(1).max(72) }), req.body)
  const user = await User.findOne({ email: body.email })
  if (user?.lockedUntil > new Date()) throw new HttpError(429, 'Too many attempts. Try again in 5 minutes.')
  if (!user?.active || !(await bcrypt.compare(body.password, user.passwordHash))) {
    if (user) {
      const failed = user.failedLogins + 1
      await User.updateOne({ _id: user._id }, failed >= 8
        ? { failedLogins: 0, lockedUntil: new Date(Date.now() + 5 * 60000) }
        : { failedLogins: failed })
    }
    throw new HttpError(401, 'Wrong email or password')
  }
  await User.updateOne({ _id: user._id }, { failedLogins: 0, $unset: { lockedUntil: 1 } })
  // "v" ties the token to the current password, so a password reset signs out old sessions.
  const token = jwt.sign({ sub: user.id, v: user.passwordHash.slice(-8) }, jwtSecret(), { expiresIn: '8h' })
  res.json({ token, user: view(user) })
})

router.get('/auth/me', requireAuth, (req, res) => res.json({ user: view(req.user) }))

// ---- staff management (admin only) ----
router.get('/users', requireAuth, adminOnly, async (_req, res) => {
  res.json((await User.find().sort({ role: 1, name: 1 })).map(view))
})

router.post('/users', requireAuth, adminOnly, async (req, res) => {
  const body = parse(z.object({ name: text(60), email, password }), req.body)
  const user = await User.create({
    name: body.name, email: body.email, role: 'staff', passwordHash: await bcrypt.hash(body.password, 12),
  })
  res.status(201).json(view(user))
})

async function staffById(id) {
  const user = await User.findById(parse(objectId, id))
  if (!user) throw new HttpError(404, 'Staff member not found')
  if (user.role !== 'staff') throw new HttpError(403, 'Admin accounts cannot be changed here')
  return user
}

router.put('/users/:id', requireAuth, adminOnly, async (req, res) => {
  const body = parse(z.object({ name: text(60), email, active: z.boolean(), password: password.optional() }), req.body)
  const user = await staffById(req.params.id)
  Object.assign(user, { name: body.name, email: body.email, active: body.active })
  if (body.password) user.passwordHash = await bcrypt.hash(body.password, 12)
  await user.save()
  res.json(view(user))
})

router.delete('/users/:id', requireAuth, adminOnly, async (req, res) => {
  await (await staffById(req.params.id)).deleteOne()
  res.json({ ok: true })
})

export default router
