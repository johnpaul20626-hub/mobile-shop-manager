import bcrypt from 'bcryptjs'
import { User, Product } from './models.js'
import { sampleProducts } from '../shared/sampleProducts.js'

export { sampleProducts }

async function createUser(name, email, password, role) {
  if (!email || !password) return
  if (password.length < 8) throw new Error(`The ${role} password must be at least 8 characters`)
  const passwordHash = await bcrypt.hash(password, 12)
  await User.updateOne(
    { email: email.toLowerCase() },
    { $setOnInsert: { name, passwordHash, role } },
    { upsert: true },
  )
}

// Runs only while the database has no users: creates the first accounts and the 10 products.
export async function bootstrap() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, STAFF_EMAIL, STAFF_PASSWORD } = process.env
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || (await User.exists({}))) return
  if ((await Product.estimatedDocumentCount()) === 0) {
    await Product.bulkWrite(sampleProducts.map((p) => ({
      updateOne: { filter: { sku: p.sku, active: true }, update: { $setOnInsert: p }, upsert: true },
    })))
  }
  await createUser('Shop Staff', STAFF_EMAIL, STAFF_PASSWORD, 'staff')
  await createUser('Shop Admin', ADMIN_EMAIL, ADMIN_PASSWORD, 'admin') // last: marks setup complete
}
