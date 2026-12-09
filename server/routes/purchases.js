import { Router } from 'express'
import { z } from 'zod'
import { Product, Supplier, Purchase, SupplierPayment } from '../models.js'
import { HttpError, parse, requireAuth, adminOnly, transaction, text, optional, amount, quantity, objectId, day, istDate, todayIST } from '../http.js'
import { toPaise, toRupees } from '../../shared/billing.js'

const router = Router()
const admin = [requireAuth, adminOnly]
const method = z.enum(['cash', 'upi', 'card', 'bank'])
const notFuture = day.refine((d) => d <= todayIST(), 'cannot be in the future')

const supplierSchema = z.object({
  name: text(),
  phone: z.string().trim().regex(/^\+?[\d -]{7,15}$/, 'is not a valid phone number'),
  email: z.union([z.literal(''), z.email()]).default(''),
  gstin: z.string().trim().toUpperCase().regex(/^(\d{2}[A-Z0-9]{13})?$/, 'must be 15 characters').default(''),
  address: optional(250),
})

router.get('/suppliers', admin, async (_req, res) => {
  const [suppliers, sums] = await Promise.all([
    Supplier.find().sort({ name: 1 }).lean(),
    Purchase.aggregate([{ $group: { _id: '$supplier', total: { $sum: '$total' }, paid: { $sum: '$paid' } } }]),
  ])
  const by = new Map(sums.map((s) => [String(s._id), s]))
  res.json(suppliers.map((s) => {
    const t = by.get(String(s._id))
    return { ...s, purchased: t ? toRupees(toPaise(t.total)) : 0, outstanding: t ? toRupees(toPaise(t.total) - toPaise(t.paid)) : 0 }
  }))
})

router.post('/suppliers', admin, async (req, res) => {
  res.status(201).json(await Supplier.create(parse(supplierSchema, req.body)))
})

router.put('/suppliers/:id', admin, async (req, res) => {
  const s = await Supplier.findByIdAndUpdate(parse(objectId, req.params.id), parse(supplierSchema, req.body), { returnDocument: 'after', runValidators: true })
  if (!s) throw new HttpError(404, 'Supplier not found')
  res.json(s)
})

router.delete('/suppliers/:id', admin, async (req, res) => {
  const id = parse(objectId, req.params.id)
  if (await Purchase.exists({ supplier: id })) throw new HttpError(409, 'This supplier has purchase history and cannot be deleted')
  if (!(await Supplier.findByIdAndDelete(id))) throw new HttpError(404, 'Supplier not found')
  res.json({ ok: true })
})

router.get('/purchases', admin, async (_req, res) => {
  res.json(await Purchase.find().sort({ date: -1, createdAt: -1 }).limit(200).populate('supplier', 'name'))
})

router.post('/purchases', admin, async (req, res) => {
  const body = parse(z.object({
    requestId: z.uuid(),
    supplier: objectId,
    billNo: optional(40),
    date: notFuture,
    items: z.array(z.object({ product: objectId, quantity, unitCost: amount })).min(1, 'Add at least one product').max(100),
    paid: amount.default(0),
    method: method.default('cash'),
  }), req.body)
  const repeat = await Purchase.findOne({ requestId: body.requestId })
  if (repeat) return res.json(repeat)

  const purchase = await transaction(async (session, onFailure) => {
    if (!(await Supplier.findByIdAndUpdate(body.supplier, { $currentDate: { updatedAt: true } }, { session }))) throw new HttpError(404, 'Supplier not found')
    const items = []
    for (const i of body.items) {
      // Adds stock and remembers the latest cost price.
      const p = await Product.findOneAndUpdate(
        { _id: i.product, active: true },
        { $inc: { stock: i.quantity }, purchasePrice: i.unitCost },
        { session, returnDocument: 'before' })
      if (!p) throw new HttpError(404, 'A selected product no longer exists')
      onFailure(() => Product.updateOne({ _id: p._id }, { $inc: { stock: -i.quantity }, purchasePrice: p.purchasePrice }))
      const taxable = toPaise(i.unitCost) * i.quantity
      const gst = Math.round((taxable * p.gstRate) / 100)
      items.push({ product: p._id, name: p.name, quantity: i.quantity, unitCost: i.unitCost, gstRate: p.gstRate, taxable: toRupees(taxable), gst: toRupees(gst), total: toRupees(taxable + gst) })
    }
    const sum = (key) => items.reduce((s, i) => s + toPaise(i[key]), 0)
    const total = sum('total')
    if (toPaise(body.paid) > total) throw new HttpError(400, `Amount paid is more than the bill total of ₹${toRupees(total)}`)

    const [created] = await Purchase.create([{
      requestId: body.requestId, supplier: body.supplier, billNo: body.billNo, date: istDate(body.date),
      items, subtotal: toRupees(sum('taxable')), gst: toRupees(sum('gst')), total: toRupees(total), paid: body.paid,
    }], { session })
    onFailure(() => Purchase.deleteOne({ _id: created._id }))
    if (body.paid > 0) {
      await SupplierPayment.create([{ requestId: body.requestId, supplier: body.supplier, purchase: created._id, amount: body.paid, method: body.method, date: istDate(body.date) }], { session })
    }
    return created
  })
  res.status(201).json(purchase)
})

router.get('/payments', admin, async (_req, res) => {
  res.json(await SupplierPayment.find().sort({ date: -1, createdAt: -1 }).limit(200).populate('supplier', 'name').populate('purchase', 'billNo total'))
})

router.post('/payments', admin, async (req, res) => {
  const body = parse(z.object({
    requestId: z.uuid(), purchase: objectId, amount: amount.refine((n) => n > 0, 'must be more than 0'), method, date: notFuture,
  }), req.body)
  const repeat = await SupplierPayment.findOne({ requestId: body.requestId })
  if (repeat) return res.json(repeat)

  const payment = await transaction(async (session, onFailure) => {
    const p = await Purchase.findById(body.purchase).session(session)
    if (!p) throw new HttpError(404, 'Purchase not found')
    const due = toPaise(p.total) - toPaise(p.paid)
    if (toPaise(body.amount) > due) throw new HttpError(400, `Only ₹${toRupees(due)} is outstanding on this purchase`)
    const before = p.paid
    p.paid = toRupees(toPaise(p.paid) + toPaise(body.amount))
    await p.save({ session })
    onFailure(() => Purchase.updateOne({ _id: p._id }, { paid: before }))
    const [created] = await SupplierPayment.create([{ ...body, supplier: p.supplier, date: istDate(body.date) }], { session })
    return created
  })
  res.status(201).json(payment)
})

export default router
