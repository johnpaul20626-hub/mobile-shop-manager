import { Router } from 'express'
import { z } from 'zod'
import { Product, Sale, Counter } from '../models.js'
import { calculateBill } from '../../shared/billing.js'
import { HttpError, parse, requireAuth, transaction, optional, amount, quantity, objectId, todayIST } from '../http.js'

const router = Router()
const schema = z.object({
  requestId: z.uuid(),
  items: z.array(z.object({ product: objectId, quantity })).min(1, 'Cart is empty').max(100),
  discount: amount.default(0),
  paymentMethod: z.enum(['cash', 'upi', 'card']),
  customerName: optional(80),
  customerPhone: z.string().trim().regex(/^(\+?\d{10,13})?$/, 'must be 10-13 digits').default(''),
  expectedTotal: amount,
})

// Indian financial year (April-March), e.g. "26-27". Invoice numbers stay within GST's 16 characters.
export function financialYear(date = new Date()) {
  const [y, m] = todayIST(date).split('-').map(Number)
  const start = m >= 4 ? y : y - 1
  return `${String(start).slice(2)}-${String(start + 1).slice(2)}`
}

export const saleView = (s, user) => {
  const o = s.toObject()
  delete o.requestId
  if (user.role !== 'admin') o.items.forEach((i) => delete i.costPrice)
  return o
}

router.post('/sales', requireAuth, async (req, res) => {
  const body = parse(schema, req.body)
  const repeat = await Sale.findOne({ requestId: body.requestId })
  if (repeat) return res.json(saleView(repeat, req.user))

  const wanted = new Map()
  for (const i of body.items) wanted.set(i.product, (wanted.get(i.product) || 0) + i.quantity)

  const sale = await transaction(async (session, onFailure) => {
    const items = []
    for (const [id, qty] of wanted) {
      // Conditional decrement: succeeds only if enough stock exists, so it can never go negative.
      const p = await Product.findOneAndUpdate(
        { _id: id, active: true, stock: { $gte: qty } },
        { $inc: { stock: -qty } },
        { session, returnDocument: 'after' })
      if (!p) {
        const found = await Product.findById(id).session(session)
        if (!found?.active) throw new HttpError(404, 'A product in the cart no longer exists')
        throw new HttpError(409, `Only ${found.stock} of ${found.name} in stock`)
      }
      onFailure(() => Product.updateOne({ _id: id }, { $inc: { stock: qty } }))
      items.push({ product: p._id, name: p.name, sku: p.sku, quantity: qty, price: p.sellingPrice, costPrice: p.purchasePrice, gstRate: p.gstRate })
    }

    const gross = items.reduce((s, i) => s + i.price * i.quantity, 0)
    if (body.discount > gross) throw new HttpError(400, 'Discount cannot be more than the subtotal')
    const { lines, ...totals } = calculateBill(items, body.discount)
    if (totals.total !== body.expectedTotal) throw new HttpError(409, 'Prices changed since this bill was shown. Check the new total and try again.')

    const fy = financialYear()
    const counter = await Counter.findByIdAndUpdate(fy, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after', session })
    onFailure(() => Counter.updateOne({ _id: fy }, { $inc: { seq: -1 } }))
    const [created] = await Sale.create([{
      invoiceNo: `INV/${fy}/${String(counter.seq).padStart(5, '0')}`,
      requestId: body.requestId,
      items: lines, ...totals,
      paymentMethod: body.paymentMethod,
      customerName: body.customerName,
      customerPhone: body.customerPhone,
      shop: {
        name: process.env.SHOP_NAME || 'Mobile & Electronics Shop',
        address: process.env.SHOP_ADDRESS || '',
        phone: process.env.SHOP_PHONE || '',
        gstin: process.env.SHOP_GSTIN || '',
      },
      createdBy: req.user._id,
      createdByName: req.user.name,
    }], { session })
    return created
  })
  res.status(201).json(saleView(sale, req.user))
})

// Admin sees every invoice; staff see the ones they raised. Invoices are never edited or deleted.
router.get('/sales', requireAuth, async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { createdBy: req.user._id }
  const list = await Sale.find(filter).sort({ createdAt: -1 }).limit(50)
  res.json(list.map((s) => saleView(s, req.user)))
})

export default router
