// Used by both the browser (live preview) and the server (the figures that are saved).
// All arithmetic is done in paise (integers) to avoid floating point drift.
// Prices are GST-exclusive. A bill discount is spread across lines BEFORE GST.
export const toPaise = (rupees) => Math.round(Number(rupees) * 100)
export const toRupees = (paise) => paise / 100

// Splits `amount` paise in proportion to `weights`; the shares always add up exactly.
function split(amount, weights) {
  const sum = weights.reduce((s, w) => s + w, 0)
  const exact = weights.map((w) => (sum ? (amount * w) / sum : 0))
  const shares = exact.map(Math.floor)
  let left = sum ? amount - shares.reduce((s, x) => s + x, 0) : 0
  const order = exact.map((e, i) => i).sort((a, b) => (exact[b] % 1) - (exact[a] % 1))
  for (const i of order) {
    if (left <= 0) break
    shares[i] += 1
    left -= 1
  }
  return shares
}

export function calculateBill(items, discount = 0) {
  const lines = items.map((i) => ({ ...i, gross: toPaise(i.price) * i.quantity }))
  const subtotal = lines.reduce((s, l) => s + l.gross, 0)
  const disc = Math.min(Math.max(toPaise(discount) || 0, 0), subtotal)

  const lineDiscount = split(disc, lines.map((l) => l.gross))
  const taxables = lines.map((l, i) => l.gross - lineDiscount[i])

  // CGST is rounded once per GST rate (SGST is identical), then shared across that rate's
  // lines. Rounding line by line would let paise pile up on bills with several items.
  const halves = lines.map(() => 0)
  for (const rate of new Set(lines.map((l) => Number(l.gstRate)))) {
    const group = lines.flatMap((l, i) => (Number(l.gstRate) === rate ? [i] : []))
    const amounts = group.map((i) => taxables[i])
    const half = Math.round((amounts.reduce((s, a) => s + a, 0) * rate) / 200)
    split(half, amounts).forEach((share, n) => { halves[group[n]] = share })
  }

  const cgst = halves.reduce((s, h) => s + h, 0)
  const sgst = cgst
  const out = lines.map((l, i) => ({
    ...l,
    gross: toRupees(l.gross),
    discount: toRupees(lineDiscount[i]),
    taxable: toRupees(taxables[i]),
    cgst: toRupees(halves[i]),
    sgst: toRupees(halves[i]),
    total: toRupees(taxables[i] + halves[i] * 2),
  }))

  const taxable = subtotal - disc
  return {
    lines: out,
    subtotal: toRupees(subtotal),
    discount: toRupees(disc),
    taxable: toRupees(taxable),
    cgst: toRupees(cgst),
    sgst: toRupees(sgst),
    gst: toRupees(cgst + sgst),
    total: toRupees(taxable + cgst + sgst),
  }
}
