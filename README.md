# Mobile & Electronics Shop Management System

React + Vite + Tailwind CSS frontend, Node.js + Express API, MongoDB Atlas, JWT login. Deploys to Vercel as one project.

## Pages
1. **Dashboard** – products, today's sales, revenue, low stock, recent invoices, 12-month chart
2. **Products** – add, edit, delete, search, filter, low-stock alerts
3. **Sales & Billing** – barcode/SKU entry, cart, discount, GST, cash/UPI/card, printable invoice
4. **Purchases & Suppliers** – suppliers, purchases (adds stock), payments, outstanding balances
5. **Expenses & Reports** – expenses, daily/monthly figures, date filters, CSV export

## Roles
| | Admin | Staff |
|---|---|---|
| Dashboard, Purchases, Reports, staff management | Yes | No |
| Products | Full control | View only, no cost prices |
| Billing | All invoices | Create bills, see own invoices |

## 1. MongoDB Atlas
1. At cloud.mongodb.com create a free cluster.
2. **Database Access**: add a user with "Read and write to any database" and a strong password.
3. **Network Access**: allow your IP for local use. Vercel has no fixed IP on the free plan, so also add `0.0.0.0/0`; the database is then protected by that password.
4. **Connect > Drivers**: copy the connection string and put `/mobileshop` before the `?`.

## 2. Run locally (Node 22)
```bash
npm install
cp .env.example .env     # fill in the values
npm run seed             # creates the accounts and the 10 sample products
npm run dev              # http://localhost:5173
```

## 3. Deploy on Vercel
1. Push this folder to GitHub.
2. vercel.com > **Add New > Project** > import the repository (framework: Vite).
3. Add these Environment Variables: `MONGODB_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optionally `STAFF_EMAIL`, `STAFF_PASSWORD`, `SHOP_NAME`, `SHOP_ADDRESS`, `SHOP_PHONE`, `SHOP_GSTIN`.
4. Deploy, then open `/api/health`. It should return `{"ok":true,"database":true}`.
5. Sign in. The first request to an empty database creates the accounts and sample products, so no seed step is needed.

## Tests
```bash
npm test
```
Runs against a temporary local MongoDB (downloaded automatically the first time), never your Atlas data.

## How figures are calculated
- Selling prices are **before GST**. A bill discount is applied before GST.
- GST is split equally into CGST and SGST (sales within one state).
- Gross profit = sales before GST, after discount, minus the purchase price of the items sold.
- Business dates use India Standard Time. Invoice numbers restart each financial year (`INV/26-27/00001`).
- Purchase prices and stock in the sample products are made-up demo values.

## Limits (kept simple on purpose)
- Saved invoices, purchases and payments cannot be edited or cancelled. There are no returns.
- No inter-state IGST or HSN codes. Add these before using it for real tax filing.
- Recent invoices show the latest 50; purchase and payment history the latest 200.

## Layout
`src/` React app · `server/` Express API · `api/index.js` Vercel entry · `shared/billing.js` GST maths · `tests/`
