// Creates .env for a local run with random secrets. Never overwrites an existing .env.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'

if (existsSync('.env')) {
  console.log('.env already exists, so nothing was changed. Your logins are inside it.')
  process.exit(0)
}
const password = () => randomBytes(9).toString('base64url')
const values = {
  JWT_SECRET: randomBytes(48).toString('hex'),
  ADMIN_EMAIL: 'admin@shop.local',
  ADMIN_PASSWORD: password(),
  STAFF_EMAIL: 'staff@shop.local',
  STAFF_PASSWORD: password(),
  SHOP_NAME: 'Mobile & Electronics Shop',
}
let env = readFileSync('.env.example', 'utf8')
for (const [key, value] of Object.entries(values)) env = env.replace(new RegExp(`^${key}=.*$`, 'm'), () => `${key}=${value}`)
writeFileSync('.env', env, { mode: 0o600 })
console.log(`Created .env (database: local MongoDB, mobileshop)
  Admin: ${values.ADMIN_EMAIL}  /  ${values.ADMIN_PASSWORD}
  Staff: ${values.STAFF_EMAIL}  /  ${values.STAFF_PASSWORD}
Now run:  npm run dev`)
