import mongoose from 'mongoose'
const { Schema, model } = mongoose
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name, required: true })
const money = { type: Number, required: true, min: 0 }
const opts = { timestamps: true }

const user = new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['admin', 'staff'], default: 'staff' },
  active: { type: Boolean, default: true },
  failedLogins: { type: Number, default: 0 },
  lockedUntil: Date,
}, opts)

const product = new Schema({
  name: { type: String, required: true },
  brand: { type: String, required: true },
  category: { type: String, required: true },
  model: { type: String, default: '' },
  sku: { type: String, required: true, uppercase: true },
  barcode: { type: String, default: '' },
  purchasePrice: money,
  sellingPrice: money,
  gstRate: { type: Number, required: true, min: 0, max: 100 },
  stock: { type: Number, required: true, min: 0 },
  lowStockAt: { type: Number, default: 5, min: 0 },
  active: { type: Boolean, default: true }, // "deleted" products stay for old invoices
}, { ...opts, suppressReservedKeysWarning: true })
product.index({ sku: 1 }, { unique: true, partialFilterExpression: { active: true } })
product.index({ barcode: 1 }, { unique: true, partialFilterExpression: { active: true, barcode: { $gt: '' } } })

const supplier = new Schema({
  name: { type: String, required: true },
  phone: { type: String, required: true },
  email: String,
  gstin: String,
  address: String,
}, opts)

const sale = new Schema({
  invoiceNo: { type: String, required: true, unique: true },
  requestId: { type: String, required: true, unique: true }, // blocks double submits
  items: [{
    _id: false, product: ref('Product'), name: String, sku: String, quantity: Number,
    price: Number, costPrice: Number, gstRate: Number, gross: Number, discount: Number,
    taxable: Number, cgst: Number, sgst: Number, total: Number,
  }],
  subtotal: money, discount: money, taxable: money, cgst: money, sgst: money, gst: money, total: money,
  paymentMethod: { type: String, enum: ['cash', 'upi', 'card'], required: true },
  customerName: String,
  customerPhone: String,
  shop: { name: String, address: String, phone: String, gstin: String },
  createdBy: ref('User'),
  createdByName: String,
}, opts)
sale.index({ createdAt: -1 })

const purchase = new Schema({
  requestId: { type: String, required: true, unique: true },
  supplier: ref('Supplier'),
  billNo: { type: String, default: '' },
  date: { type: Date, required: true },
  items: [{ _id: false, product: ref('Product'), name: String, quantity: Number, unitCost: Number, gstRate: Number, taxable: Number, gst: Number, total: Number }],
  subtotal: money, gst: money, total: money,
  paid: money,
}, opts)

const supplierPayment = new Schema({
  requestId: { type: String, required: true, unique: true },
  supplier: ref('Supplier'),
  purchase: ref('Purchase'),
  amount: money,
  method: { type: String, enum: ['cash', 'upi', 'card', 'bank'], required: true },
  date: { type: Date, required: true },
}, opts)

const expense = new Schema({
  title: { type: String, required: true },
  category: { type: String, required: true },
  amount: money,
  date: { type: Date, required: true },
  paymentMethod: { type: String, enum: ['cash', 'upi', 'card', 'bank'], required: true },
}, opts)

// Small helper collection: last invoice number used in each financial year.
const counter = new Schema({ _id: String, seq: { type: Number, default: 0 } })

export const User = model('User', user)
export const Product = model('Product', product)
export const Supplier = model('Supplier', supplier)
export const Sale = model('Sale', sale)
export const Purchase = model('Purchase', purchase)
export const SupplierPayment = model('SupplierPayment', supplierPayment)
export const Expense = model('Expense', expense)
export const Counter = model('Counter', counter)
export const models = { User, Product, Supplier, Sale, Purchase, SupplierPayment, Expense, Counter }
