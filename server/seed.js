import 'dotenv/config'
import { connectDB, disconnectDB } from './db.js'
import { User, Product } from './models.js'

if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env first.')
  process.exit(1)
}
await connectDB() // seeds an empty database
console.log(`Users: ${await User.countDocuments()}, active products: ${await Product.countDocuments({ active: true })}`)
await disconnectDB()
