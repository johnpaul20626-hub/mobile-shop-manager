# Mobile & Electronics Shop Management System

React + Vite + Tailwind CSS frontend, Node.js + Express API, MongoDB Atlas, JWT login. Deploys to Vercel as one project.

**Live demo:** https://johnpaul20626-hub.github.io/mobile-shop-manager/
The demo is frontend only: data is saved in your browser, not in MongoDB, and there are no passwords. Run the app locally (below) for the real server, database and login.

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

## Run on your computer (local MongoDB)
Needs [Node.js](https://nodejs.org) 20.19 or newer and MongoDB Community Server running locally. MongoDB Compass is only the viewer; the server must be installed and running too.

```bash
git clone https://github.com/johnpaul20626-hub/mobile-shop-manager.git
cd mobile-shop-manager
npm install
npm run setup     # creates .env and prints your admin and staff passwords
npm run dev       # then open http://localhost:5173
```

The first sign-in creates the accounts and the 10 sample products. In Compass, connect to `mongodb://localhost:27017` and open the **mobileshop** database to see the data.

Passwords in `.env` are used only while the database has no users. To start over, drop the `mobileshop` database in Compass and restart.

## Updating the live demo
```bash
npm run build:demo
npx gh-pages@6 -d dist --nojekyll
```

## Deploying online (optional, later)
Vercel cannot reach a database on your computer, so a live site needs an online database such as a free MongoDB Atlas cluster.
1. In Atlas create a cluster and database user, and under Network Access allow `0.0.0.0/0`.
2. In Vercel import this repository and set `MONGODB_URI` (the Atlas string, with `/mobileshop` before the `?`), `JWT_SECRET` (32+ random characters), `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
3. Deploy and open `/api/health`; it should return `{"ok":true,"database":true}`.

## Tests
```bash
npm test
```
Runs against a temporary MongoDB (downloaded automatically the first time), never your own data. The suite runs twice: as a replica set and as a standalone server.

## How figures are calculated
- Selling prices are **before GST**. A bill discount is applied before GST.
- GST is split equally into CGST and SGST (sales within one state).
- Gross profit = sales before GST, after discount, minus the purchase price of the items sold.
- Business dates use India Standard Time. Invoice numbers restart each financial year (`INV/26-27/00001`).
- Purchase prices and stock in the sample products are made-up demo values.

## Limits (kept simple on purpose)
- On a standalone local MongoDB, a failed sale or purchase is undone by the app, but a power cut or crash in the middle of one could leave it half saved. A replica set or Atlas does not have this gap.
- Saved invoices, purchases and payments cannot be edited or cancelled. There are no returns.
- No inter-state IGST or HSN codes. Add these before using it for real tax filing.
- Recent invoices show the latest 50; purchase and payment history the latest 200.

## Layout
`src/` React app · `server/` Express API · `api/index.js` Vercel entry · `shared/billing.js` GST maths · `tests/`
