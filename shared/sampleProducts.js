// [name, brand, category, model, sku, selling price, demo purchase price, demo stock]
const rows = [
  ['iPhone 16', 'Apple', 'Mobiles', 'iPhone 16', 'APL-IP16', 65000, 58000, 8],
  ['Samsung Galaxy A56', 'Samsung', 'Mobiles', 'Galaxy A56', 'SAM-A56', 35000, 30500, 12],
  ['Redmi Note 14', 'Xiaomi', 'Mobiles', 'Note 14', 'XIA-RN14', 18000, 15500, 15],
  ['OnePlus Nord CE 4', 'OnePlus', 'Mobiles', 'Nord CE 4', 'OP-NCE4', 25000, 21800, 4],
  ['Realme Buds Air 6', 'Realme', 'Audio', 'Buds Air 6', 'RLM-BA6', 3500, 2600, 20],
  ['Boat Rockerz Headphones', 'boAt', 'Audio', 'Rockerz', 'BOAT-RKZ', 2000, 1350, 18],
  ['Samsung 25W Charger', 'Samsung', 'Accessories', '25W Adapter', 'SAM-CHG25', 1200, 800, 30],
  ['Type-C Cable', 'Generic', 'Accessories', 'USB Type-C', 'GEN-TCC', 400, 180, 50],
  ['Bluetooth Speaker', 'Generic', 'Audio', 'Portable', 'GEN-BTS', 2500, 1700, 3],
  ['Power Bank 20000mAh', 'Generic', 'Accessories', '20000mAh', 'GEN-PB20K', 2000, 1400, 14],
]

export const sampleProducts = rows.map(([name, brand, category, model, sku, sellingPrice, purchasePrice, stock], i) => ({
  name, brand, category, model, sku, sellingPrice, purchasePrice, stock,
  barcode: `89000000000${String(i + 1).padStart(2, '0')}`,
  gstRate: 18,
  lowStockAt: 5,
}))
