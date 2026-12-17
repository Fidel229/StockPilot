import { db, nowIso, transaction, initializeSchema } from './db.js';
import { hashPassword } from './auth.js';
import { computeStockValue, logActivity, notifyCompany } from './services/stock.js';
import { formatDateKey, round2 } from './utils.js';

const DAY = 24 * 60 * 60 * 1000;

const CUSTOMERS = [
  'Client comptoir',
  'Awa SOGLO',
  'Boutique Étoile',
  'Jean-Marc DOSSOU',
  'Fatou ALASSANE',
  'Résidence Les Palmiers',
  'Rachidi BIO',
  'Cyber Espace Calavi',
  'Mariam TOURÉ',
  'Entreprise BJ Services',
  'Client comptoir',
  'Sylvain KPOBI',
];

const PRODUCTS = [
  {
    key: 'samsung',
    name: 'Samsung Galaxy A15 128 Go',
    sku: 'TEL-SAM-A15',
    category: 'Téléphones',
    supplier: 'Smartphones Import Bénin',
    purchase: 125000,
    sale: 149000,
    initial: 24,
    target: 3,
    threshold: 5,
    entries: [102, 68, 36, 11],
    entryQtys: [30, 25, 20, 10],
    salesCount: 26,
    location: 'Rayon A1 — Vitrine 1',
    image: '/products/samsung-a15.svg',
    description: 'Smartphone 6,5" AMOLED, 128 Go, 4 Go RAM, batterie 5000 mAh. Neuf, scellé, garanti 12 mois.',
  },
  {
    key: 'redmi',
    name: 'Redmi Note 13 256 Go',
    sku: 'TEL-RED-N13',
    category: 'Téléphones',
    supplier: 'Global Tech Distribution',
    purchase: 155000,
    sale: 189000,
    initial: 18,
    target: 0,
    threshold: 4,
    entries: [100, 66, 32, 8],
    entryQtys: [25, 20, 15, 8],
    salesCount: 24,
    location: 'Rayon A2 — Vitrine 2',
    image: '/products/redmi-note-13.svg',
    description: 'Smartphone 6,67" AMOLED 120 Hz, 256 Go, caméra 108 MP. Très forte demande.',
  },
  {
    key: 'tecno',
    name: 'Tecno Spark 20 128 Go',
    sku: 'TEL-TEC-SP20',
    category: 'Téléphones',
    supplier: 'AfriPhone Supply',
    purchase: 82000,
    sale: 99000,
    initial: 22,
    target: 12,
    threshold: 5,
    entries: [104, 63, 27],
    entryQtys: [25, 20, 15],
    salesCount: 22,
    location: 'Rayon A3 — Vitrine 1',
    image: '/products/tecno-spark-20.svg',
    description: 'Smartphone 6,6" 90 Hz, 128 Go, 8 Go RAM, batterie 5000 mAh. Excellent rapport qualité/prix.',
  },
  {
    key: 'infinix',
    name: 'Infinix Hot 40i 128 Go',
    sku: 'TEL-INF-H40',
    category: 'Téléphones',
    supplier: 'AfriPhone Supply',
    purchase: 78000,
    sale: 94000,
    initial: 20,
    target: 8,
    threshold: 5,
    entries: [101, 57, 21],
    entryQtys: [20, 15, 12],
    salesCount: 20,
    location: 'Rayon A4 — Vitrine 2',
    image: '/products/infinix-hot-40.svg',
    description: 'Smartphone 6,6" 90 Hz, 128 Go, caméra 50 MP, charge rapide 18 W.',
  },
  {
    key: 'chargeur',
    name: 'Chargeur USB-C 25W',
    sku: 'ACC-CHG-USBC',
    category: 'Accessoires',
    supplier: 'Accessoires Plus',
    purchase: 4500,
    sale: 7500,
    initial: 120,
    target: 38,
    threshold: 15,
    entries: [105, 50, 18],
    entryQtys: [150, 120, 100],
    salesCount: 34,
    location: 'Bac B1 — Comptoir',
    image: '/products/chargeur-usbc.svg',
    description: 'Chargeur secteur USB-C 25 W, compatible Samsung, Tecno, Infinix et Redmi. Câble non inclus.',
  },
  {
    key: 'ecouteurs',
    name: 'Écouteurs Bluetooth Pro',
    sku: 'ACC-ECO-BT',
    category: 'Accessoires',
    supplier: 'Accessoires Plus',
    purchase: 12500,
    sale: 19500,
    initial: 60,
    target: 7,
    threshold: 10,
    entries: [98, 48, 14],
    entryQtys: [50, 40, 20],
    salesCount: 28,
    location: 'Bac B2 — Comptoir',
    image: '/products/ecouteurs-bt.svg',
    description: 'Écouteurs sans fil avec boîtier de charge, Bluetooth 5.3, micro intégré, autonomie 24 h.',
  },
  {
    key: 'coque',
    name: 'Coque de protection Galaxy A15',
    sku: 'ACC-COQ-A15',
    category: 'Accessoires',
    supplier: 'Accessoires Plus',
    purchase: 1500,
    sale: 3500,
    initial: 180,
    target: 64,
    threshold: 20,
    entries: [103, 43, 10],
    entryQtys: [200, 180, 100],
    adjustments: [{ daysAgo: 18, delta: -6, reason: 'Inventaire physique — écarts constatés', comment: 'Comptage trimestriel : 6 coques détériorées retirées du stock.' }],
    salesCount: 32,
    location: 'Bac B3 — Comptoir',
    image: '/products/coque-a15.svg',
    description: 'Coque souple anti-choc avec coins renforcés, compatible Samsung Galaxy A15 4G/5G.',
  },
  {
    key: 'verre',
    name: 'Verre trempé universel',
    sku: 'ACC-VER-UNI',
    category: 'Accessoires',
    supplier: 'Accessoires Plus',
    purchase: 500,
    sale: 1500,
    initial: 250,
    target: 25,
    threshold: 30,
    entries: [97, 39],
    entryQtys: [250, 200],
    salesCount: 30,
    location: 'Bac B4 — Comptoir',
    image: '/products/verre-trempe.svg',
    description: 'Protection d\'écran en verre trempé 9H, pose facile sans bulles. Formats universels.',
  },
  {
    key: 'powerbank',
    name: 'Power bank 20 000 mAh',
    sku: 'INF-PWB-20K',
    category: 'Informatique',
    supplier: 'Global Tech Distribution',
    purchase: 12000,
    sale: 18500,
    initial: 35,
    target: 14,
    threshold: 8,
    entries: [106, 54, 16],
    entryQtys: [30, 25, 15],
    adjustments: [{ daysAgo: 12, delta: 2, reason: 'Inventaire physique — écarts constatés', comment: '2 unités retrouvées dans le carton de réserve.' }],
    salesCount: 24,
    location: 'Bac C1 — Rayon informatique',
    image: '/products/powerbank.svg',
    description: 'Batterie externe 20 000 mAh, charge rapide 22,5 W, double USB-A et USB-C, écran LED.',
  },
  {
    key: 'clavier',
    name: 'Clavier & souris sans fil',
    sku: 'INF-KEY-MS',
    category: 'Informatique',
    supplier: 'Global Tech Distribution',
    purchase: 11000,
    sale: 17500,
    initial: 24,
    target: 9,
    threshold: 6,
    entries: [99, 46, 13],
    entryQtys: [18, 15, 10],
    salesCount: 18,
    location: 'Bac C2 — Rayon informatique',
    image: '/products/clavier-souris.svg',
    description: 'Ensemble compact clavier AZERTY et souris optique sans fil 2,4 GHz, silencieux.',
  },
  {
    key: 'ventilateur',
    name: 'Ventilateur rechargeable',
    sku: 'ELE-VEN-REC',
    category: 'Électroménager',
    supplier: 'AfriPhone Supply',
    purchase: 15000,
    sale: 22500,
    initial: 18,
    target: 5,
    threshold: 4,
    entries: [94, 37],
    entryQtys: [15, 12],
    salesCount: 15,
    location: 'Rayon D1 — Réserve',
    image: '/products/ventilateur.svg',
    description: 'Ventilateur de table rechargeable avec LED, 3 vitesses, batterie 4 000 mAh. Idéal en cas de coupure.',
  },
  {
    key: 'bouilloire',
    name: 'Bouilloire électrique 1,7 L',
    sku: 'ELE-BOU-17L',
    category: 'Électroménager',
    supplier: 'AfriPhone Supply',
    purchase: 9500,
    sale: 15500,
    initial: 20,
    target: 6,
    threshold: 3,
    entries: [95, 41],
    entryQtys: [16, 12],
    salesCount: 14,
    location: 'Rayon D2 — Réserve',
    image: '/products/bouilloire.svg',
    description: 'Bouilloire électrique 1,7 L, 2 200 W, arrêt automatique, base rotative 360°.',
  },
  {
    key: 'sac',
    name: 'Sac à dos ordinateur 15,6"',
    sku: 'AUT-SAC-PC',
    category: 'Autres',
    supplier: 'Accessoires Plus',
    purchase: 8000,
    sale: 14000,
    initial: 15,
    target: 3,
    threshold: 5,
    entries: [93, 31],
    entryQtys: [12, 8],
    salesCount: 11,
    location: 'Rayon E1 — Réserve',
    image: '/products/sac-dos.svg',
    description: 'Sac à dos tissu résistant, compartiment ordinateur 15,6", poche avant et port USB.',
  },
];

const CATEGORIES = [
  ['Téléphones', 'Smartphones neufs et reconditionnés', '#2F6BFF'],
  ['Accessoires', 'Chargeurs, écouteurs, coques et protections', '#7C3AED'],
  ['Informatique', 'Ordinateurs, périphériques et stockage', '#0891B2'],
  ['Électroménager', 'Petit électroménager du quotidien', '#D97706'],
  ['Vêtements', 'Prêt-à-porter et textiles', '#DB2777'],
  ['Autres', 'Produits divers', '#64748B'],
];

const SUPPLIERS = [
  {
    name: 'Moussa BIO TCHANÉ',
    company_name: 'Smartphones Import Bénin',
    phone: '+229 01 97 45 12 30',
    email: 'contact@smartphones-import.demo',
    address: 'Zone des marchés de Dantokpa, Cotonou',
    notes: 'Grossiste agréé — garantie distributeur 12 mois. Coordonnées fictives (démonstration).',
  },
  {
    name: 'Clarisse AGBODJAN',
    company_name: 'Global Tech Distribution',
    phone: '+229 01 96 22 48 10',
    email: 'commandes@globaltech.demo',
    address: 'Boulevard de la Marina, Cotonou',
    notes: 'Importateur de téléphones, produits informatiques et power banks. Coordonnées fictives (démonstration).',
  },
  {
    name: 'Ibrahim SOULÉ',
    company_name: 'AfriPhone Supply',
    phone: '+229 01 95 71 03 22',
    email: 'ventes@afriphone.demo',
    address: 'Quartier Zongo, Porto-Novo',
    notes: 'Fournisseur des marques Tecno, Infinix et petit électroménager. Coordonnées fictives (démonstration).',
  },
  {
    name: 'Nadège KOSSOU',
    company_name: 'Accessoires Plus',
    phone: '+229 01 94 60 88 41',
    email: 'hello@accessoiresplus.demo',
    address: 'Rue 12.045, Cotonou',
    notes: 'Accessoires téléphones vendus en gros et demi-gros. Coordonnées fictives (démonstration).',
  },
];

function saleDaysAgo(j, n, productIndex) {
  const base = 108 * (1 - ((j + 1) / n) ** 0.85);
  return base + 0.03 + (j % 3) * 0.025 + (productIndex % 4) * 0.018;
}

function buildProductEvents(product, productIndex, now) {
  const totalAvailable = product.initial + product.entryQtys.reduce((s, q) => s + q, 0) + (product.adjustments || []).reduce((s, a) => s + a.delta, 0);
  const totalSales = totalAvailable - product.target;
  if (totalSales < 0) throw new Error(`Données de démo incohérentes pour ${product.name}`);
  const n = product.salesCount;
  const baseQty = Math.floor(totalSales / n);
  const remainder = totalSales % n;
  const sales = [];
  for (let j = 0; j < n; j += 1) {
    const qty = baseQty + (j < remainder ? 1 : 0);
    if (qty <= 0) continue;
    let reason = 'Vente';
    if (j > 0 && j % 17 === 0) reason = 'Produit endommagé';
    else if (j > 0 && j % 23 === 0) reason = 'Utilisation interne';
    sales.push({
      kind: 'exit',
      daysAgo: saleDaysAgo(j, n, productIndex),
      qty,
      reason,
      counterparty: reason === 'Vente' ? CUSTOMERS[(j * 3 + productIndex * 5) % CUSTOMERS.length] : reason === 'Utilisation interne' ? 'Service interne' : null,
      comment: reason === 'Vente' ? (j % 4 === 0 ? 'Vente comptoir — paiement Mobile Money' : 'Vente comptoir') : reason === 'Produit endommagé' ? 'Article défectueux retiré de la vente' : 'Utilisation par l\'équipe du magasin',
    });
  }
  const entries = product.entries.map((daysAgo, i) => ({
    kind: 'entry',
    daysAgo,
    qty: product.entryQtys[i],
    unitPrice: product.purchase,
    comment: i === 0 ? 'Réassort initial de la saison' : 'Réapprovisionnement magasin',
  }));
  const adjustments = (product.adjustments || []).map((a) => ({ kind: 'adjustment', ...a }));

  // Merge chronologically. If a sale would exceed available stock, pull the next planned
  // replenishment forward so the stock never becomes negative, while keeping final totals exact.
  const pendingEntries = [...entries].sort((a, b) => b.daysAgo - a.daysAgo);
  const others = [...sales, ...adjustments].sort((a, b) => b.daysAgo - a.daysAgo);
  const output = [];
  let stock = product.initial;
  const takeStock = (qty) => { stock -= qty; };

  for (const ev of others) {
    while (pendingEntries.length && pendingEntries[0].daysAgo >= ev.daysAgo) {
      const entry = pendingEntries.shift();
      stock += entry.qty;
      output.push(entry);
    }
    const needed = ev.kind === 'exit' ? ev.qty : ev.delta < 0 ? -ev.delta : 0;
    let pulled = 0;
    while (stock < needed && pendingEntries.length) {
      const entry = pendingEntries.shift();
      pulled += 1;
      output.push({ ...entry, daysAgo: ev.daysAgo + 0.0006 * pulled + 0.0002 });
      stock += entry.qty;
    }
    if (ev.kind === 'exit') {
      if (stock < ev.qty) throw new Error(`Stock négatif pendant le seed pour ${product.name}`);
      takeStock(ev.qty);
      output.push(ev);
    } else {
      if (stock + ev.delta < 0) throw new Error(`Ajustement impossible pendant le seed pour ${product.name}`);
      stock += ev.delta;
      output.push(ev);
    }
  }
  for (const entry of pendingEntries) {
    stock += entry.qty;
    output.push(entry);
  }
  if (stock !== product.target) {
    throw new Error(`Stock final incohérent pour ${product.name}: ${stock} au lieu de ${product.target}`);
  }
  return output.map((ev) => ({ ...ev, productKey: product.key, productIndex }));
}

function seedDemoInternal() {
  const now = new Date();
  const year = now.getFullYear();
  const companyCreated = new Date(now.getTime() - 130 * DAY);

  const companyId = Number(
    db
      .prepare('INSERT INTO companies (name, logo, address, phone, email, currency, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(
        'TechZone Bénin',
        '/logo-techzone.svg',
        'Avenue Jean-Paul II, Cotonou, Bénin',
        '+229 01 97 12 34 56',
        'contact@techzone.demo',
        'FCFA',
        companyCreated.toISOString(),
      ).lastInsertRowid,
  );

  const insertUser = db.prepare(
    `INSERT INTO users (company_id, name, email, password_hash, role, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)`,
  );
  const adminId = Number(
    insertUser.run(companyId, 'Adèle HOUNSOU', 'admin@stockpilot.demo', hashPassword('Admin123!'), 'admin', companyCreated.toISOString()).lastInsertRowid,
  );
  const managerId = Number(
    insertUser.run(companyId, 'Koffi ADJOVI', 'gestion@stockpilot.demo', hashPassword('Gestion123!'), 'manager', companyCreated.toISOString()).lastInsertRowid,
  );

  const categoryIds = {};
  const insertCategory = db.prepare('INSERT INTO categories (company_id, name, description, color, created_at) VALUES (?, ?, ?, ?, ?)');
  for (const [name, description, color] of CATEGORIES) {
    const info = insertCategory.run(companyId, name, description, color, new Date(companyCreated.getTime() + 60000).toISOString());
    categoryIds[name] = Number(info.lastInsertRowid);
  }

  const supplierIds = {};
  const insertSupplier = db.prepare(
    `INSERT INTO suppliers (company_id, name, company_name, phone, email, address, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const s of SUPPLIERS) {
    const ts = new Date(companyCreated.getTime() + 120000).toISOString();
    const info = insertSupplier.run(companyId, s.name, s.company_name, s.phone, s.email, s.address, s.notes, ts, ts);
    supplierIds[s.company_name] = Number(info.lastInsertRowid);
  }

  const productIds = {};
  const insertProduct = db.prepare(
    `INSERT INTO products (company_id, name, sku, category_id, description, purchase_price, sale_price, quantity,
       alert_threshold, supplier_id, location, image, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'active', ?, ?)`,
  );
  for (const p of PRODUCTS) {
    const ts = new Date(now.getTime() - 125 * DAY).toISOString();
    const info = insertProduct.run(
      companyId,
      p.name,
      p.sku,
      categoryIds[p.category],
      p.description,
      p.purchase,
      p.sale,
      p.threshold,
      supplierIds[p.supplier],
      p.location,
      p.image,
      ts,
      ts,
    );
    productIds[p.key] = Number(info.lastInsertRowid);
  }

  const supplierNameById = Object.fromEntries(Object.entries(supplierIds).map(([name, id]) => [id, name]));

  // --- Initial stock (125 days ago) ---
  const initialEvents = PRODUCTS.map((p, index) => ({
    kind: 'initial',
    productKey: p.key,
    timestamp: new Date(now.getTime() - 125 * DAY + index * 7000),
  })).sort((a, b) => a.timestamp - b.timestamp);

  let stockValue = 0;
  for (const ev of initialEvents) {
    const p = PRODUCTS.find((x) => x.key === ev.productKey);
    const productId = productIds[p.key];
    const createdAt = ev.timestamp.toISOString();
    db.prepare('UPDATE products SET quantity = ?, created_at = ?, updated_at = ? WHERE id = ?').run(p.initial, createdAt, createdAt, productId);
    stockValue = round2(stockValue + p.initial * p.purchase);
    db.prepare(
      `INSERT INTO movements (company_id, product_id, type, quantity_change, qty_before, qty_after, unit_price,
         reason, reference, counterparty, comment, operation_date, user_id, stock_value_after, created_at)
       VALUES (?, ?, 'initial', ?, 0, ?, ?, 'Stock initial', NULL, NULL, 'Inventaire d''ouverture', ?, ?, ?, ?)`,
    ).run(companyId, productId, p.initial, p.initial, p.purchase, formatDateKey(ev.timestamp), adminId, stockValue, createdAt);
    logActivity(companyId, adminId, 'product_added', productId, p.name, `Produit ajouté avec ${p.initial} unité(s) en stock initial`, createdAt);
  }

  // --- Entries, exits and adjustments ---
  const allEvents = [];
  PRODUCTS.forEach((p, index) => {
    for (const ev of buildProductEvents(p, index, now)) {
      allEvents.push({ ...ev, timestamp: new Date(now.getTime() - ev.daysAgo * DAY - index * 11000) });
    }
  });
  allEvents.sort((a, b) => a.timestamp - b.timestamp);

  const getProduct = db.prepare('SELECT * FROM products WHERE id = ?');
  let entryCounter = 0;
  for (const ev of allEvents) {
    const p = PRODUCTS.find((x) => x.key === ev.productKey);
    const productId = productIds[p.key];
    const product = getProduct.get(productId);
    const createdAt = ev.timestamp.toISOString();
    const opDate = formatDateKey(ev.timestamp);
    const supplierId = supplierIds[p.supplier];

    if (ev.kind === 'entry') {
      entryCounter += 1;
      const qtyBefore = product.quantity;
      const qtyAfter = qtyBefore + ev.qty;
      const newCost = round2((qtyBefore * product.purchase_price + ev.qty * ev.unitPrice) / qtyAfter);
      db.prepare('UPDATE products SET quantity = ?, purchase_price = ?, updated_at = ? WHERE id = ?').run(qtyAfter, newCost, createdAt, productId);
      stockValue = computeStockValue(companyId);
      const reference = `FA-${year}-${String(entryCounter).padStart(4, '0')}`;
      db.prepare(
        `INSERT INTO movements (company_id, product_id, type, quantity_change, qty_before, qty_after, unit_price,
           reason, reference, counterparty, comment, operation_date, user_id, stock_value_after, created_at)
         VALUES (?, ?, 'entry', ?, ?, ?, ?, 'Entrée de marchandises', ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        companyId,
        productId,
        ev.qty,
        qtyBefore,
        qtyAfter,
        ev.unitPrice,
        reference,
        supplierId,
        ev.comment || null,
        opDate,
        entryCounter % 3 === 0 ? managerId : adminId,
        stockValue,
        createdAt,
      );
      logActivity(companyId, entryCounter % 3 === 0 ? managerId : adminId, 'entry', productId, p.name, `Entrée de ${ev.qty} unité(s) — ${supplierNameById[supplierId]}`, createdAt);
    } else if (ev.kind === 'exit') {
      const qtyBefore = product.quantity;
      const qtyAfter = qtyBefore - ev.qty;
      db.prepare('UPDATE products SET quantity = ?, updated_at = ? WHERE id = ?').run(qtyAfter, createdAt, productId);
      stockValue = computeStockValue(companyId);
      const userId = (ev.reason === 'Vente' ? entryCounter : entryCounter + 1) % 4 === 0 ? managerId : adminId;
      db.prepare(
        `INSERT INTO movements (company_id, product_id, type, quantity_change, qty_before, qty_after, unit_price,
           reason, reference, counterparty, comment, operation_date, user_id, stock_value_after, created_at)
         VALUES (?, ?, 'exit', ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`,
      ).run(companyId, productId, -ev.qty, qtyBefore, qtyAfter, product.purchase_price, ev.reason, ev.counterparty || null, ev.comment || null, opDate, userId, stockValue, createdAt);
      logActivity(companyId, userId, 'exit', productId, p.name, `Sortie de ${ev.qty} unité(s) — ${ev.reason}`, createdAt);
    } else if (ev.kind === 'adjustment') {
      const qtyBefore = product.quantity;
      const qtyAfter = qtyBefore + ev.delta;
      db.prepare('UPDATE products SET quantity = ?, updated_at = ? WHERE id = ?').run(qtyAfter, createdAt, productId);
      stockValue = computeStockValue(companyId);
      db.prepare(
        `INSERT INTO movements (company_id, product_id, type, quantity_change, qty_before, qty_after, unit_price,
           reason, reference, counterparty, comment, operation_date, user_id, stock_value_after, created_at)
         VALUES (?, ?, 'adjustment', ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?)`,
      ).run(companyId, productId, ev.delta, qtyBefore, qtyAfter, product.purchase_price, ev.reason, ev.comment || null, opDate, adminId, stockValue, createdAt);
      logActivity(companyId, adminId, 'adjustment', productId, p.name, `Ajustement d'inventaire : ${qtyBefore} → ${qtyAfter} (${ev.delta > 0 ? '+' : ''}${ev.delta})`, createdAt);
    }
  }

  // Final sanity check
  for (const p of PRODUCTS) {
    const row = getProduct.get(productIds[p.key]);
    if (row.quantity !== p.target) throw new Error(`Seed incohérent pour ${p.name}: ${row.quantity} ≠ ${p.target}`);
  }

  // --- Demo notifications (last 3 days + current stock alerts) ---
  const cutoff = new Date(now.getTime() - 3 * DAY).toISOString();
  const recent = db
    .prepare(
      `SELECT m.*, p.name AS product_name FROM movements m JOIN products p ON p.id = m.product_id
       WHERE m.company_id = ? AND m.type IN ('entry','exit') AND m.created_at >= ?
       ORDER BY m.created_at DESC, m.id DESC`,
    )
    .all(companyId, cutoff);
  for (const m of recent) {
    if (m.type === 'entry') {
      notifyCompany(companyId, {
        type: 'entry',
        title: 'Entrée de stock enregistrée',
        message: `${m.product_name} : +${m.quantity_change} unité(s) — stock actuel ${m.qty_after}.`,
        productId: m.product_id,
        prefKey: 'entries',
        createdAt: m.created_at,
      });
    } else {
      notifyCompany(companyId, {
        type: 'exit',
        title: 'Sortie de stock enregistrée',
        message: `${m.product_name} : −${Math.abs(m.quantity_change)} unité(s) (${m.reason}) — stock actuel ${m.qty_after}.`,
        productId: m.product_id,
        prefKey: 'exits',
        createdAt: m.created_at,
      });
    }
  }
  const alertRows = db
    .prepare(
      `SELECT p.*, (SELECT MAX(created_at) FROM movements WHERE product_id = p.id AND type = 'exit') AS last_exit
       FROM products p WHERE p.company_id = ? AND p.status = 'active' AND p.quantity <= p.alert_threshold`,
    )
    .all(companyId);
  for (const p of alertRows) {
    const at = p.last_exit || now.toISOString();
    if (p.quantity <= 0) {
      notifyCompany(companyId, {
        type: 'out_of_stock',
        title: 'Rupture de stock',
        message: `« ${p.name} » est en rupture de stock (0 unité). Un réapprovisionnement est nécessaire.`,
        productId: p.id,
        prefKey: 'out_of_stock',
        createdAt: new Date(new Date(at).getTime() + 1500).toISOString(),
      });
    } else {
      notifyCompany(companyId, {
        type: 'low_stock',
        title: 'Stock faible',
        message: `« ${p.name} » a atteint son seuil d'alerte : ${p.quantity} unité(s) restante(s) (seuil ${p.alert_threshold}).`,
        productId: p.id,
        prefKey: 'low_stock',
        createdAt: new Date(new Date(at).getTime() + 1500).toISOString(),
      });
    }
  }

  // Mark older notifications as read to demonstrate read/unread states
  for (const userId of [adminId, managerId]) {
    const rows = db.prepare('SELECT id FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC').all(userId);
    for (const row of rows.slice(4)) db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(row.id);
  }
}

const ALL_TABLES = ['notifications', 'activities', 'movements', 'products', 'suppliers', 'categories', 'password_resets', 'sessions', 'users', 'companies'];

export function seedDemo() {
  db.exec('BEGIN IMMEDIATE');
  try {
    seedDemoInternal();
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    throw error;
  }
}

export function seedIfEmpty() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM companies').get().n;
  if (count > 0) return false;
  seedDemo();
  return true;
}

export function resetDatabase() {
  db.exec('PRAGMA foreign_keys = OFF;');
  for (const table of ALL_TABLES) db.exec(`DROP TABLE IF EXISTS ${table};`);
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema();
  seedDemo();
}

export const DEMO_ACCOUNTS = {
  admin: { email: 'admin@stockpilot.demo', password: 'Admin123!' },
  manager: { email: 'gestion@stockpilot.demo', password: 'Gestion123!' },
};
