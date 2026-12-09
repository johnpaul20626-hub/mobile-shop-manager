// Stand-in for the Express API, used only by the GitHub Pages demo. Data lives in localStorage.
import { calculateBill, toPaise, toRupees } from '../shared/billing.js'
import { sampleProducts } from '../shared/sampleProducts.js'

const KEY = 'shop_demo_data'
const id = () => crypto.randomUUID().replace(/-/g, '').slice(0, 24)
const day = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(d))
const at = (d) => new Date(`${d}T00:00:00+05:30`).toISOString()
const sum = (list, f) => toRupees(list.reduce((s, x) => s + toPaise(f(x)), 0))
const due = (p) => toRupees(toPaise(p.total) - toPaise(p.paid))

function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status })
}

const fresh = () => ({
  users: [
    { id: 'admin', name: 'Demo Admin', email: 'admin@demo.example', role: 'admin', active: true },
    { id: 'staff', name: 'Demo Staff', email: 'staff@demo.example', role: 'staff', active: true },
  ],
  products: sampleProducts.map((p) => ({ ...p, _id: id() })),
  suppliers: [], sales: [], purchases: [], payments: [], expenses: [],
})

const load = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || fresh() } catch { return fresh() }
}

const find = (list, key, value, what) => list.find((x) => x[key] === value) || fail(`${what} not found`, 404)
const remove = (list, item) => list.splice(list.indexOf(item), 1)
const unique = (list, item, field) => {
  if (item[field] && list.some((x) => x !== item && x._id !== item._id && x[field] === item[field])) fail(`That ${field} is already in use`, 409)
}

export function demoApi(path, method, body, session) {
  const db = load()
  const result = handle(db, path, method, body, session)
  if (method !== 'GET') localStorage.setItem(KEY, JSON.stringify(db))
  return structuredClone(result)
}

function handle(db, path, method, body, session) {
  const url = new URL(path, 'http://demo')
  const [, resource, itemId] = url.pathname.split('/')
  const query = url.searchParams

  if (url.pathname === '/auth/login') {
    const user = find(db.users, 'id', body.role, 'Account')
    return { token: user.id, user }
  }
  const user = db.users.find((u) => u.id === session && u.active) || fail('Please sign in again', 401)
  if (url.pathname === '/auth/me') return { user }
  const isAdmin = user.role === 'admin'
  const adminOnly = () => isAdmin || fail('Only an admin can do this', 403)
  const hideCost = (p) => (isAdmin ? p : { ...p, purchasePrice: undefined })

  if (resource === 'products') {
    if (method === 'GET') return [...db.products].sort((a, b) => a.name.localeCompare(b.name)).map(hideCost)
    adminOnly()
    if (method === 'DELETE') { remove(db.products, find(db.products, '_id', itemId, 'Product')); return { ok: true } }
    const { expectedStock, ...data } = body
    data.sku = data.sku.trim().toUpperCase()
    if ([data.purchasePrice, data.sellingPrice, data.gstRate, data.stock].some((n) => !(n >= 0)) || !Number.isInteger(data.stock)) fail('Prices, GST and stock cannot be negative')
    const product = itemId ? find(db.products, '_id', itemId, 'Product') : { _id: id() }
    if (itemId && product.stock !== expectedStock) fail('Stock changed while you were editing. Reopen the product and try again.', 409)
    unique(db.products, { ...data, _id: product._id }, 'sku')
    unique(db.products, { ...data, _id: product._id }, 'barcode')
    Object.assign(product, data)
    if (!itemId) db.products.push(product)
    return product
  }

  if (resource === 'sales') {
    if (method === 'GET') return db.sales.filter((s) => isAdmin || s.createdBy === user.id).slice(0, 50)
    const repeat = db.sales.find((s) => s.requestId === body.requestId)
    if (repeat) return repeat
    const items = body.items.map(({ product, quantity }) => {
      const p = find(db.products, '_id', product, 'Product')
      if (!Number.isInteger(quantity) || quantity < 1) fail('Quantity must be at least 1')
      if (quantity > p.stock) fail(`Only ${p.stock} of ${p.name} in stock`, 409)
      return { product: p._id, name: p.name, sku: p.sku, quantity, price: p.sellingPrice, costPrice: p.purchasePrice, gstRate: p.gstRate }
    })
    if (!items.length) fail('Cart is empty')
    const { lines, ...totals } = calculateBill(items, body.discount)
    if (body.discount < 0 || body.discount > totals.subtotal) fail('Discount cannot be more than the subtotal')
    for (const line of lines) find(db.products, '_id', line.product, 'Product').stock -= line.quantity
    const [year, month] = day(Date.now()).split('-').map(Number)
    const start = month >= 4 ? year : year - 1
    const fy = `${String(start).slice(2)}-${String(start + 1).slice(2)}`
    const sale = {
      _id: id(), requestId: body.requestId,
      invoiceNo: `INV/${fy}/${String(db.sales.filter((s) => s.invoiceNo.includes(fy)).length + 1).padStart(5, '0')}`,
      items: lines, ...totals, paymentMethod: body.paymentMethod,
      customerName: body.customerName, customerPhone: body.customerPhone,
      shop: { name: 'Mobile & Electronics Shop (Demo)' },
      createdBy: user.id, createdByName: user.name, createdAt: new Date().toISOString(),
    }
    db.sales.unshift(sale)
    return sale
  }

  adminOnly()

  if (resource === 'users') {
    if (method === 'GET') return db.users
    if (method === 'DELETE') { remove(db.users, find(db.users, 'id', itemId, 'Staff member')); return { ok: true } }
    const { password, ...data } = body // the demo never stores passwords
    const member = itemId ? find(db.users, 'id', itemId, 'Staff member') : { id: id(), role: 'staff', active: true }
    if (db.users.some((u) => u !== member && u.email === data.email)) fail('That email is already in use', 409)
    Object.assign(member, data)
    if (!itemId) db.users.push(member)
    return member
  }

  if (resource === 'suppliers') {
    if (method === 'GET') {
      return db.suppliers.map((s) => {
        const mine = db.purchases.filter((p) => p.supplier === s._id)
        return { ...s, purchased: sum(mine, (p) => p.total), outstanding: sum(mine, due) }
      })
    }
    if (method === 'DELETE') {
      if (db.purchases.some((p) => p.supplier === itemId)) fail('This supplier has purchase history and cannot be deleted', 409)
      remove(db.suppliers, find(db.suppliers, '_id', itemId, 'Supplier'))
      return { ok: true }
    }
    const supplier = itemId ? find(db.suppliers, '_id', itemId, 'Supplier') : { _id: id() }
    Object.assign(supplier, body)
    if (!itemId) db.suppliers.push(supplier)
    return supplier
  }

  const named = (supplierId) => ({ name: db.suppliers.find((s) => s._id === supplierId)?.name })

  if (resource === 'purchases') {
    if (method === 'GET') return db.purchases.map((p) => ({ ...p, supplier: named(p.supplier) }))
    find(db.suppliers, '_id', body.supplier, 'Supplier')
    const items = body.items.map((i) => {
      const p = find(db.products, '_id', i.product, 'Product')
      if (!Number.isInteger(i.quantity) || i.quantity < 1 || !(i.unitCost >= 0)) fail('Check the quantity and unit cost')
      const taxable = toPaise(i.unitCost) * i.quantity
      const gst = Math.round((taxable * p.gstRate) / 100)
      return { ...i, name: p.name, gstRate: p.gstRate, taxable: toRupees(taxable), gst: toRupees(gst), total: toRupees(taxable + gst) }
    })
    const total = sum(items, (i) => i.total)
    if (body.paid > total) fail(`Amount paid is more than the bill total of ₹${total}`)
    for (const i of items) {
      const p = find(db.products, '_id', i.product, 'Product')
      p.stock += i.quantity
      p.purchasePrice = i.unitCost
    }
    const purchase = { _id: id(), supplier: body.supplier, billNo: body.billNo, date: at(body.date), items, total, paid: body.paid }
    db.purchases.unshift(purchase)
    if (body.paid > 0) db.payments.unshift({ _id: id(), supplier: body.supplier, purchase: purchase._id, amount: body.paid, method: body.method, date: purchase.date })
    return purchase
  }

  if (resource === 'payments') {
    if (method === 'GET') {
      return db.payments.map((x) => ({ ...x, supplier: named(x.supplier), purchase: db.purchases.find((p) => p._id === x.purchase) }))
    }
    const p = find(db.purchases, '_id', body.purchase, 'Purchase')
    if (!(body.amount > 0) || body.amount > due(p)) fail(`Only ₹${due(p)} is outstanding on this purchase`)
    p.paid = toRupees(toPaise(p.paid) + toPaise(body.amount))
    const payment = { _id: id(), supplier: p.supplier, purchase: p._id, amount: body.amount, method: body.method, date: at(body.date) }
    db.payments.unshift(payment)
    return payment
  }

  const within = (d) => day(d) >= query.get('from') && day(d) <= query.get('to')

  if (resource === 'expenses') {
    if (method === 'GET') return db.expenses.filter((e) => within(e.date)).sort((a, b) => b.date.localeCompare(a.date))
    if (method === 'DELETE') { remove(db.expenses, find(db.expenses, '_id', itemId, 'Expense')); return { ok: true } }
    if (!(body.amount > 0)) fail('Amount must be more than 0')
    const expense = itemId ? find(db.expenses, '_id', itemId, 'Expense') : { _id: id() }
    Object.assign(expense, body, { date: at(body.date) })
    if (!itemId) db.expenses.push(expense)
    return expense
  }

  if (resource === 'reports') {
    const size = query.get('group') === 'month' ? 7 : 10
    const sales = db.sales.filter((s) => within(s.createdAt))
    const expenses = db.expenses.filter((e) => within(e.date))
    const summarise = (s, e) => {
      const netSales = sum(s, (x) => x.taxable)
      const cost = sum(s, (x) => sum(x.items, (i) => i.costPrice * i.quantity))
      return {
        invoices: s.length, sales: sum(s, (x) => x.total), gst: sum(s, (x) => x.gst), discount: sum(s, (x) => x.discount),
        netSales, cost, expenses: sum(e, (x) => x.amount), grossProfit: toRupees(toPaise(netSales) - toPaise(cost)),
      }
    }
    const period = (d) => day(d).slice(0, size)
    const periods = [...new Set([...sales.map((s) => period(s.createdAt)), ...expenses.map((e) => period(e.date))])].sort()
    return {
      rows: periods.map((p) => ({ period: p, ...summarise(sales.filter((s) => period(s.createdAt) === p), expenses.filter((e) => period(e.date) === p)) })),
      totals: summarise(sales, expenses),
    }
  }

  if (resource === 'dashboard') {
    const today = day(Date.now())
    const [y, m] = today.split('-').map(Number)
    const todays = db.sales.filter((s) => day(s.createdAt) === today)
    return {
      totalProducts: db.products.length,
      today: { total: sum(todays, (s) => s.total), count: todays.length },
      revenue: { total: sum(db.sales, (s) => s.total), count: db.sales.length },
      lowStock: db.products.filter((p) => p.stock <= p.lowStockAt).sort((a, b) => a.stock - b.stock),
      recent: db.sales.slice(0, 6),
      monthly: Array.from({ length: 12 }, (_, i) => {
        const month = new Date(Date.UTC(y, m - 12 + i, 1)).toISOString().slice(0, 7)
        return { month, total: sum(db.sales.filter((s) => day(s.createdAt).startsWith(month)), (s) => s.total) }
      }),
    }
  }

  return fail('Not found', 404)
}
