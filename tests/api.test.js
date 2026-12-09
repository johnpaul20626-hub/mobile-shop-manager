// End-to-end API tests against a throwaway MongoDB replica set (never your Atlas data).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { MongoMemoryServer, MongoMemoryReplSet } from 'mongodb-memory-server'

// STANDALONE=1 imitates a default local install (what MongoDB Compass connects to).
const standalone = process.env.STANDALONE === '1'

const password = randomBytes(12).toString('hex')
let mongo, server, base, admin, staff, disconnect

async function call(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  })
  return { status: res.status, body: await res.json() }
}
const login = async (email, pw = password) => (await call('/auth/login', { method: 'POST', body: { email, password: pw } })).body.token
const products = async (token = admin) => (await call('/products', { token })).body
const bySku = async (sku) => (await products()).find((p) => p.sku === sku)
const sell = (token, items, extra = {}) => call('/sales', { token, method: 'POST', body: { requestId: randomUUID(), items, paymentMethod: 'upi', ...extra } })
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())

before(async () => {
  mongo = standalone ? await MongoMemoryServer.create() : await MongoMemoryReplSet.create({ replSet: { count: 1 } })
  Object.assign(process.env, {
    MONGODB_URI: mongo.getUri('shoptest'), JWT_SECRET: randomBytes(48).toString('hex'),
    ADMIN_EMAIL: 'admin@test.local', ADMIN_PASSWORD: password, STAFF_EMAIL: 'staff@test.local', STAFF_PASSWORD: password,
  })
  const { default: app } = await import('../server/app.js')
  ;({ disconnectDB: disconnect } = await import('../server/db.js'))
  server = app.listen(0)
  base = `http://127.0.0.1:${server.address().port}/api`
  admin = await login('admin@test.local')
  staff = await login('staff@test.local')
}, { timeout: 120000 })

after(async () => { server?.close(); await disconnect?.(); await mongo?.stop() })

test('seeds exactly the 10 products at 18% GST', async () => {
  const list = await products()
  assert.equal(list.length, 10)
  assert.ok(list.every((p) => p.gstRate === 18))
  const prices = Object.fromEntries(list.map((p) => [p.name, p.sellingPrice]))
  assert.deepEqual(prices, {
    'iPhone 16': 65000, 'Samsung Galaxy A56': 35000, 'Redmi Note 14': 18000, 'OnePlus Nord CE 4': 25000,
    'Realme Buds Air 6': 3500, 'Boat Rockerz Headphones': 2000, 'Samsung 25W Charger': 1200, 'Type-C Cable': 400,
    'Bluetooth Speaker': 2500, 'Power Bank 20000mAh': 2000,
  })
})

test('stores bcrypt hashes, never plain passwords', async () => {
  const { User } = await import('../server/models.js')
  for (const u of await User.find().lean()) assert.match(u.passwordHash, /^\$2[aby]\$12\$/)
})

test('rejects bad logins and missing or forged tokens', async () => {
  assert.equal((await call('/auth/login', { method: 'POST', body: { email: 'admin@test.local', password: 'wrong-password' } })).status, 401)
  assert.equal((await call('/auth/login', { method: 'POST', body: { email: { $ne: null }, password: 'x' } })).status, 400)
  assert.equal((await call('/products')).status, 401)
  assert.equal((await call('/products', { token: admin.slice(0, -3) + 'abc' })).status, 401)
})

test('blocks staff from financial and admin routes on the server', async () => {
  for (const path of ['/dashboard', '/users', '/suppliers', '/purchases', '/payments', `/expenses?from=${today}&to=${today}`, `/reports?from=${today}&to=${today}`]) {
    assert.equal((await call(path, { token: staff })).status, 403, path)
  }
  const p = (await products(staff))[0]
  assert.equal(p.purchasePrice, undefined)
  for (const [method, path] of [['POST', '/products'], ['PUT', `/products/${p._id}`], ['DELETE', `/products/${p._id}`], ['POST', '/users'], ['POST', '/purchases'], ['POST', '/expenses']]) {
    assert.equal((await call(path, { token: staff, method, body: {} })).status, 403, `${method} ${path}`)
  }
})

test('product create, edit, delete and validation', async () => {
  const data = { name: 'Test Phone', brand: 'T', category: 'Mobiles', model: 'X', sku: 'tst-1', barcode: '111', purchasePrice: 50, sellingPrice: 100, gstRate: 18, stock: 2 }
  const post = (body) => call('/products', { token: admin, method: 'POST', body })
  const made = await post(data)
  assert.equal(made.status, 201)
  assert.equal(made.body.sku, 'TST-1')
  assert.equal((await post(data)).status, 409, 'duplicate SKU')
  assert.equal((await post({ ...data, sku: 'N1', barcode: '', stock: -1 })).status, 400)
  assert.equal((await post({ ...data, sku: 'N2', barcode: '', sellingPrice: 'free' })).status, 400)
  const url = `/products/${made.body._id}`
  const edited = await call(url, { token: admin, method: 'PUT', body: { ...data, gstRate: 12, expectedStock: 2 } })
  assert.equal(edited.body.gstRate, 12)
  assert.equal((await call(url, { token: admin, method: 'PUT', body: { ...data, expectedStock: 99 } })).status, 409, 'stale stock')
  assert.equal((await call(url, { token: admin, method: 'DELETE' })).status, 200)
  assert.equal((await products()).length, 10)
  const again = await post(data)
  assert.equal(again.status, 201, 'SKU is reusable after delete')
  await call(`/products/${again.body._id}`, { token: admin, method: 'DELETE' })
})

test('sale calculates GST, reduces stock, numbers invoices and ignores double submits', async () => {
  const cable = await bySku('GEN-TCC')
  const items = [{ product: cable._id, quantity: 2 }]
  const requestId = randomUUID()
  const first = await sell(staff, items, { requestId, discount: 100, expectedTotal: 826, price: 1 })
  assert.equal(first.status, 201, JSON.stringify(first.body))
  assert.deepEqual([first.body.subtotal, first.body.taxable, first.body.gst, first.body.total], [800, 700, 126, 826])
  assert.match(first.body.invoiceNo, /^INV\/\d\d-\d\d\/00001$/)
  assert.equal(first.body.items[0].costPrice, undefined)
  const repeat = await sell(staff, items, { requestId, discount: 100, expectedTotal: 826 })
  assert.equal(repeat.body.invoiceNo, first.body.invoiceNo)
  assert.equal((await bySku('GEN-TCC')).stock, cable.stock - 2)
  const second = await sell(admin, items, { expectedTotal: 944 })
  assert.match(second.body.invoiceNo, /00002$/)
})

test('never lets stock go negative, and a failed bill changes nothing', async () => {
  const cable = await bySku('GEN-TCC')
  const speaker = await bySku('GEN-BTS')
  const bad = await sell(admin, [{ product: cable._id, quantity: 1 }, { product: speaker._id, quantity: speaker.stock + 1 }], { expectedTotal: 0 })
  assert.equal(bad.status, 409)
  assert.equal((await bySku('GEN-TCC')).stock, cable.stock, 'rolled back')
  for (const quantity of [0, -1, 1.5]) assert.equal((await sell(admin, [{ product: cable._id, quantity }], { expectedTotal: 0 })).status, 400)
  assert.equal((await sell(admin, [{ product: cable._id, quantity: 1 }], { discount: 401, expectedTotal: 0 })).status, 400)
  assert.equal((await sell(admin, [{ product: cable._id, quantity: 1 }], { expectedTotal: 1 })).status, 409, 'price mismatch')
  // The invoice sequence has no gaps after the failures.
  assert.match((await sell(admin, [{ product: cable._id, quantity: 1 }], { expectedTotal: 472 })).body.invoiceNo, /00003$/)
})

test('simultaneous sales cannot oversell', async () => {
  const speaker = await bySku('GEN-BTS') // stock 3
  const results = await Promise.all(Array.from({ length: 6 }, () => sell(admin, [{ product: speaker._id, quantity: 1 }], { expectedTotal: 2950 })))
  assert.equal(results.filter((r) => r.status === 201).length, 3, JSON.stringify(results.map((r) => r.status)))
  assert.equal(results.filter((r) => r.status === 409).length, 3)
  assert.equal((await bySku('GEN-BTS')).stock, 0)
  const numbers = results.filter((r) => r.status === 201).map((r) => r.body.invoiceNo)
  assert.equal(new Set(numbers).size, 3)
})

test('a purchase that fails part-way leaves stock and cost unchanged', async () => {
  const supplier = (await call('/suppliers', { token: admin, method: 'POST', body: { name: 'Undo Co', phone: '9111111111' } })).body
  const cable = await bySku('GEN-TCC')
  const items = [{ product: cable._id, quantity: 7, unitCost: 1 }, { product: 'a'.repeat(24), quantity: 1, unitCost: 1 }]
  const res = await call('/purchases', { token: admin, method: 'POST', body: { requestId: randomUUID(), supplier: supplier._id, date: today, items } })
  assert.equal(res.status, 404)
  const now = await bySku('GEN-TCC')
  assert.deepEqual([now.stock, now.purchasePrice], [cable.stock, cable.purchasePrice])
  await call(`/suppliers/${supplier._id}`, { token: admin, method: 'DELETE' })
})

test('suppliers, purchases, payments and outstanding balance', async () => {
  const post = (path, body) => call(path, { token: admin, method: 'POST', body })
  const supplier = (await post('/suppliers', { name: 'Metro Distributors', phone: '9876543210' })).body
  const edited = await call(`/suppliers/${supplier._id}`, { token: admin, method: 'PUT', body: { name: 'Metro', phone: '9876543210' } })
  assert.equal(edited.body.name, 'Metro')
  const speaker = await bySku('GEN-BTS')
  const base = { supplier: supplier._id, date: today, items: [{ product: speaker._id, quantity: 10, unitCost: 1600 }], method: 'bank' }
  assert.equal((await post('/purchases', { ...base, requestId: randomUUID(), paid: 999999 })).status, 400)
  assert.equal((await bySku('GEN-BTS')).stock, 0, 'rolled back')
  const purchase = await post('/purchases', { ...base, requestId: randomUUID(), paid: 5000 })
  assert.equal(purchase.status, 201)
  assert.deepEqual([purchase.body.subtotal, purchase.body.gst, purchase.body.total], [16000, 2880, 18880])
  const after = await bySku('GEN-BTS')
  assert.deepEqual([after.stock, after.purchasePrice], [10, 1600])
  const pay = (amount) => post('/payments', { requestId: randomUUID(), purchase: purchase.body._id, amount, method: 'upi', date: today })
  assert.equal((await pay(13881)).status, 400, 'overpayment')
  assert.equal((await pay(3880)).status, 201)
  const [s] = (await call('/suppliers', { token: admin })).body
  assert.equal(s.outstanding, 10000)
  assert.equal((await call('/payments', { token: admin })).body.length, 2)
  assert.equal((await call(`/suppliers/${s._id}`, { token: admin, method: 'DELETE' })).status, 409)
  const spare = (await post('/suppliers', { name: 'Spare', phone: '9000000000' })).body
  assert.equal((await call(`/suppliers/${spare._id}`, { token: admin, method: 'DELETE' })).status, 200)
})

test('expenses, reports and dashboard come from stored records', async () => {
  const body = { title: 'Shop rent', category: 'Rent', amount: 1000, date: today, paymentMethod: 'bank' }
  const made = await call('/expenses', { token: admin, method: 'POST', body })
  assert.equal(made.status, 201)
  assert.equal((await call(`/expenses/${made.body._id}`, { token: admin, method: 'PUT', body: { ...body, amount: 1500 } })).body.amount, 1500)
  assert.equal((await call('/expenses', { token: admin, method: 'POST', body: { ...body, date: '2026-02-30' } })).status, 400)

  const { Sale } = await import('../server/models.js')
  const sales = await Sale.find().lean()
  const sum = (f) => Math.round(sales.reduce((s, x) => s + f(x) * 100, 0)) / 100
  const revenue = sum((s) => s.total)
  const profit = sum((s) => s.taxable - s.items.reduce((c, i) => c + i.costPrice * i.quantity, 0))

  for (const group of ['day', 'month']) {
    const { totals, rows } = (await call(`/reports?from=${today}&to=${today}&group=${group}`, { token: admin })).body
    assert.deepEqual([totals.sales, totals.expenses, totals.grossProfit, totals.invoices], [revenue, 1500, profit, sales.length])
    assert.equal(rows.length, 1)
  }
  assert.equal((await call('/reports?from=2020-01-01&to=2020-01-31', { token: admin })).body.rows.length, 0)

  const d = (await call('/dashboard', { token: admin })).body
  assert.equal(d.totalProducts, 10)
  assert.deepEqual([d.today.total, d.revenue.total, d.today.count], [revenue, revenue, sales.length])
  assert.equal(d.monthly.length, 12)
  assert.equal(d.monthly.at(-1).total, revenue)
  assert.ok(d.lowStock.some((p) => p.sku === 'OP-NCE4'))
  assert.equal(d.recent.length, Math.min(6, sales.length))
  assert.equal((await call(`/expenses/${made.body._id}`, { token: admin, method: 'DELETE' })).status, 200)
})

test('admin manages staff; disabling or resetting signs them out', async () => {
  const made = await call('/users', { token: admin, method: 'POST', body: { name: 'New', email: 'new@test.local', password } })
  assert.equal(made.status, 201)
  assert.equal(made.body.passwordHash, undefined)
  const session = await login('new@test.local')
  const url = `/users/${made.body.id}`
  const put = (body) => call(url, { token: admin, method: 'PUT', body: { name: 'New', email: 'new@test.local', active: true, ...body } })
  await put({ password: `${password}-2` })
  assert.equal((await call('/products', { token: session })).status, 401)
  const fresh = await login('new@test.local', `${password}-2`)
  await put({ active: false })
  assert.equal((await call('/products', { token: fresh })).status, 401)
  assert.equal((await call(url, { token: admin, method: 'DELETE' })).status, 200)
})

test('locks an account after repeated wrong passwords', async () => {
  const attempt = (pw) => call('/auth/login', { method: 'POST', body: { email: 'staff@test.local', password: pw } })
  for (let i = 0; i < 8; i++) await attempt('nope-nope')
  assert.equal((await attempt(password)).status, 429)
})
