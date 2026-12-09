import express from 'express'
import helmet from 'helmet'
import mongoose from 'mongoose'
import { connectDB } from './db.js'
import auth from './routes/auth.js'
import products from './routes/products.js'
import sales from './routes/sales.js'
import purchases from './routes/purchases.js'
import finance from './routes/finance.js'

const app = express()
app.use(helmet())
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
app.use(express.json({ limit: '100kb' }))
app.use('/api', async (_req, _res, next) => { await connectDB(); next() })
app.get('/api/health', (_req, res) => res.json({ ok: true, database: mongoose.connection.readyState === 1 }))
app.use('/api', auth, products, sales, purchases, finance)
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }))

app.use((err, _req, res, _next) => {
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'value'
    return res.status(409).json({ error: `That ${field} is already in use` })
  }
  const status = err.status || (err.name === 'ValidationError' ? 400 : 500)
  if (status >= 500) console.error(err)
  res.status(status).json({ error: status >= 500 ? 'Server error. Check the server logs.' : err.message })
})

export default app
