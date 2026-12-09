import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calculateBill } from '../shared/billing.js'

test('adds 18% GST split equally into CGST and SGST', () => {
  const b = calculateBill([{ price: 65000, quantity: 1, gstRate: 18 }])
  assert.deepEqual([b.subtotal, b.cgst, b.sgst, b.gst, b.total], [65000, 5850, 5850, 11700, 76700])
})

test('applies the discount before GST', () => {
  const b = calculateBill([{ price: 1000, quantity: 2, gstRate: 18 }], 200)
  assert.deepEqual([b.taxable, b.gst, b.total], [1800, 324, 2124])
})

test('line figures always add up to the bill figures', () => {
  const b = calculateBill([
    { price: 333.33, quantity: 3, gstRate: 18 },
    { price: 99.99, quantity: 1, gstRate: 5 },
    { price: 0.01, quantity: 7, gstRate: 28 },
  ], 100)
  const sum = (k) => Math.round(b.lines.reduce((s, l) => s + l[k] * 100, 0)) / 100
  for (const [line, bill] of [['discount', 'discount'], ['taxable', 'taxable'], ['cgst', 'cgst'], ['sgst', 'sgst'], ['total', 'total']]) {
    assert.equal(sum(line), b[bill], bill)
  }
})

test('several lines with a shared discount do not drift by paise', () => {
  const b = calculateBill([
    { price: 400, quantity: 2, gstRate: 18 },
    { price: 1200, quantity: 1, gstRate: 18 },
    { price: 65000, quantity: 1, gstRate: 18 },
  ], 1000)
  assert.deepEqual([b.taxable, b.cgst, b.sgst, b.gst, b.total], [66000, 5940, 5940, 11880, 77880])
})
