import { inr, dateTimeIN } from '../api.js'
import { Modal } from '../ui.jsx'

export default function Invoice({ sale, onClose }) {
  const { shop } = sale
  return (
    <Modal title="Invoice" wide onClose={onClose}>
      <div className="rounded-2xl bg-white p-5 text-sm print:p-0">
        <div className="flex flex-wrap justify-between gap-3 border-b pb-3">
          <div>
            <p className="text-lg font-extrabold">{shop.name}</p>
            {shop.address && <p>{shop.address}</p>}
            {shop.phone && <p>Phone: {shop.phone}</p>}
            <p>GSTIN: {shop.gstin || 'not configured'}</p>
          </div>
          <div className="text-right">
            <p className="text-lg font-extrabold">TAX INVOICE</p>
            <p className="font-semibold">{sale.invoiceNo}</p>
            <p>{dateTimeIN(sale.createdAt)}</p>
            <p className="uppercase">Paid by {sale.paymentMethod}</p>
          </div>
        </div>
        <p className="py-2">Bill to: <b>{sale.customerName || 'Walk-in customer'}</b>{sale.customerPhone && ` · ${sale.customerPhone}`}</p>
        <div className="overflow-x-auto print:overflow-visible">
          <table className="table">
            <thead><tr><th>Item</th><th className="!text-right">Qty</th><th className="!text-right">Rate</th><th className="!text-right">Disc.</th><th className="!text-right">Taxable</th><th className="!text-right">CGST</th><th className="!text-right">SGST</th><th className="!text-right">Amount</th></tr></thead>
            <tbody>
              {sale.items.map((i) => (
                <tr key={i.product}>
                  <td className="min-w-40">{i.name}<span className="block text-xs text-slate-500">{i.sku} · GST {i.gstRate}%</span></td>
                  <td className="num">{i.quantity}</td><td className="num">{inr(i.price)}</td><td className="num">{inr(i.discount)}</td>
                  <td className="num">{inr(i.taxable)}</td><td className="num">{inr(i.cgst)}</td><td className="num">{inr(i.sgst)}</td><td className="num">{inr(i.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="ml-auto mt-3 grid w-72 grid-cols-2 gap-y-1 border-t pt-3 [&>dd]:text-right [&>dd]:tabular-nums">
          <dt>Subtotal</dt><dd>{inr(sale.subtotal)}</dd>
          <dt>Discount</dt><dd>− {inr(sale.discount)}</dd>
          <dt>Taxable value</dt><dd>{inr(sale.taxable)}</dd>
          <dt>CGST</dt><dd>{inr(sale.cgst)}</dd>
          <dt>SGST</dt><dd>{inr(sale.sgst)}</dd>
          <dt className="text-base font-extrabold">Total</dt><dd className="text-base font-extrabold">{inr(sale.total)}</dd>
        </dl>
        <p className="mt-6 text-xs text-slate-500">Billed by {sale.createdByName}. Computer-generated invoice.</p>
      </div>
      <div className="no-print mt-4 flex justify-end gap-2">
        <button className="btn-soft" onClick={onClose}>Close</button>
        <button className="btn-primary" onClick={() => window.print()}>Print invoice</button>
      </div>
    </Modal>
  )
}
