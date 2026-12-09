import { Router } from 'express'
import { z } from 'zod'
import { Product } from '../models.js'
import { HttpError, parse, requireAuth, adminOnly, text, optional, amount, objectId } from '../http.js'

const router = Router()
const count = z.number().int().min(0).max(1000000)
const schema = z.object({
  name: text(), brand: text(60), category: text(60), model: optional(60),
  sku: text(40).transform((s) => s.toUpperCase()),
  barcode: optional(40),
  purchasePrice: amount, sellingPrice: amount,
  gstRate: z.number().min(0).max(100),
  stock: count, lowStockAt: count.default(5),
})

// Staff never receive cost prices.
export const productView = (p, user) => {
  const o = p.toObject()
  if (user.role !== 'admin') delete o.purchasePrice
  return o
}

router.get('/products', requireAuth, async (req, res) => {
  const list = await Product.find({ active: true }).sort({ name: 1 })
  res.json(list.map((p) => productView(p, req.user)))
})

router.post('/products', requireAuth, adminOnly, async (req, res) => {
  const product = await Product.create(parse(schema, req.body))
  res.status(201).json(productView(product, req.user))
})

router.put('/products/:id', requireAuth, adminOnly, async (req, res) => {
  const body = parse(schema.extend({ expectedStock: count }), req.body)
  const { expectedStock, ...data } = body
  const _id = parse(objectId, req.params.id)
  // Refuse to overwrite stock that a sale or purchase changed while the form was open.
  const product = await Product.findOneAndUpdate(
    { _id, active: true, stock: expectedStock }, data, { returnDocument: 'after', runValidators: true })
  if (!product) {
    if (await Product.exists({ _id, active: true })) throw new HttpError(409, 'Stock changed while you were editing. Reopen the product and try again.')
    throw new HttpError(404, 'Product not found')
  }
  res.json(productView(product, req.user))
})

router.delete('/products/:id', requireAuth, adminOnly, async (req, res) => {
  const done = await Product.updateOne({ _id: parse(objectId, req.params.id), active: true }, { active: false })
  if (!done.matchedCount) throw new HttpError(404, 'Product not found')
  res.json({ ok: true })
})

export default router
