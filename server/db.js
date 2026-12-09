import mongoose from 'mongoose'
import { models } from './models.js'
import { bootstrap } from './seedData.js'

// Cached on globalThis so warm serverless invocations reuse one connection pool.
const cache = (globalThis.__shopDb ??= { promise: null })

export function connectDB() {
  if (!cache.promise) {
    const uri = process.env.MONGODB_URI
    if (!uri) return Promise.reject(new Error('MONGODB_URI is not set'))
    cache.promise = (async () => {
      await mongoose.connect(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 8000 })
      await Promise.all(Object.values(models).map((m) => m.init())) // collections + indexes
      await bootstrap()
      return mongoose.connection
    })().catch(async (err) => {
      cache.promise = null
      await mongoose.disconnect().catch(() => {})
      throw err
    })
  }
  return cache.promise
}

export async function disconnectDB() {
  cache.promise = null
  await mongoose.disconnect()
}
