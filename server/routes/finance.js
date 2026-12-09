import { Router } from 'express'
import { z } from 'zod'
import { Product, Sale, Expense } from '../models.js'
import { HttpError, parse, requireAuth, adminOnly, text, amount, objectId, day, istDate, todayIST, dateRange, TZ } from '../http.js'
import { saleView } from './sales.js'
import { toPaise, toRupees } from '../../shared/billing.js'

const router = Router()
const admin = [requireAuth, adminOnly]
const round = (n) => toRupees(toPaise(n || 0))

const expenseSchema = z.object({
  title: text(), category: text(60),
  amount: amount.refine((n) => n > 0, 'must be more than 0'),
  date: day.refine((d) => d <= todayIST(), 'cannot be in the future'),
  paymentMethod: z.enum(['cash', 'upi', 'card', 'bank']),
})
const range = z.object({ from: day, to: day, group: z.enum(['day', 'month']).default('day') })
  .refine((r) => r.from <= r.to, { message: 'must not be after the end date', path: ['from'] })

router.get('/expenses', admin, async (req, res) => {
  const { from, to } = parse(range, req.query)
  res.json(await Expense.find({ date: dateRange(from, to) }).sort({ date: -1, createdAt: -1 }))
})

router.post('/expenses', admin, async (req, res) => {
  const body = parse(expenseSchema, req.body)
  res.status(201).json(await Expense.create({ ...body, date: istDate(body.date) }))
})

router.put('/expenses/:id', admin, async (req, res) => {
  const body = parse(expenseSchema, req.body)
  const e = await Expense.findByIdAndUpdate(parse(objectId, req.params.id), { ...body, date: istDate(body.date) }, { returnDocument: 'after', runValidators: true })
  if (!e) throw new HttpError(404, 'Expense not found')
  res.json(e)
})

router.delete('/expenses/:id', admin, async (req, res) => {
  if (!(await Expense.findByIdAndDelete(parse(objectId, req.params.id)))) throw new HttpError(404, 'Expense not found')
  res.json({ ok: true })
})

// Gross profit = sales value before GST (after discount) minus cost of the goods sold.
router.get('/reports', admin, async (req, res) => {
  const { from, to, group } = parse(range, req.query)
  const format = group === 'month' ? '%Y-%m' : '%Y-%m-%d'
  const key = (field) => ({ $dateToString: { format, date: field, timezone: TZ } })
  const [sales, expenses] = await Promise.all([
    Sale.aggregate([
      { $match: { createdAt: dateRange(from, to) } },
      { $set: { cost: { $sum: { $map: { input: '$items', in: { $multiply: ['$$this.costPrice', '$$this.quantity'] } } } } } },
      { $group: { _id: key('$createdAt'), invoices: { $sum: 1 }, sales: { $sum: '$total' }, gst: { $sum: '$gst' }, discount: { $sum: '$discount' }, netSales: { $sum: '$taxable' }, cost: { $sum: '$cost' } } },
    ]),
    Expense.aggregate([{ $match: { date: dateRange(from, to) } }, { $group: { _id: key('$date'), expenses: { $sum: '$amount' } } }]),
  ])

  const fields = ['invoices', 'sales', 'gst', 'discount', 'netSales', 'cost', 'expenses']
  const rows = new Map()
  for (const r of [...sales, ...expenses]) {
    const row = rows.get(r._id) || { period: r._id, ...Object.fromEntries(fields.map((f) => [f, 0])) }
    for (const f of fields) row[f] = round(row[f] + (r[f] || 0))
    rows.set(r._id, row)
  }
  const list = [...rows.values()].sort((a, b) => a.period.localeCompare(b.period))
    .map((r) => ({ ...r, grossProfit: round(r.netSales - r.cost) }))
  const totals = Object.fromEntries([...fields, 'grossProfit'].map((f) => [f, round(list.reduce((s, r) => s + r[f], 0))]))
  res.json({ rows: list, totals })
})

router.get('/dashboard', admin, async (req, res) => {
  const today = todayIST()
  const [y, m] = today.split('-').map(Number)
  const months = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(y, m - 12 + i, 1)).toISOString().slice(0, 7))
  const sum = (match) => Sale.aggregate([{ $match: match }, { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } }])

  const [totalProducts, todaySales, allSales, lowStock, recent, monthly] = await Promise.all([
    Product.countDocuments({ active: true }),
    sum({ createdAt: dateRange(today, today) }),
    sum({}),
    Product.find({ active: true, $expr: { $lte: ['$stock', '$lowStockAt'] } }).sort({ stock: 1 }),
    Sale.find().sort({ createdAt: -1 }).limit(6),
    Sale.aggregate([
      { $match: { createdAt: { $gte: istDate(`${months[0]}-01`) } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: TZ } }, total: { $sum: '$total' } } },
    ]),
  ])
  const byMonth = new Map(monthly.map((x) => [x._id, x.total]))
  res.json({
    totalProducts,
    today: { total: round(todaySales[0]?.total), count: todaySales[0]?.count || 0 },
    revenue: { total: round(allSales[0]?.total), count: allSales[0]?.count || 0 },
    lowStock,
    recent: recent.map((s) => saleView(s, req.user)),
    monthly: months.map((month) => ({ month, total: round(byMonth.get(month)) })),
  })
})

export default router
