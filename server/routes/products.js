import express from 'express';
import { z } from 'zod';
import { db, nowIso, todayLocal, transaction } from '../db.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { HttpError, parseId, parsePagination, round2, zodMessage } from '../utils.js';
import { computeStockValue, logActivity, notifyCompany } from '../services/stock.js';

const router = express.Router();
router.use(requireAuth);

function decorate(product) {
  if (!product) return product;
  let stock_status = 'ok';
  if (product.status === 'archived') stock_status = 'archived';
  else if (product.quantity <= 0) stock_status = 'out';
  else if (product.quantity <= product.alert_threshold) stock_status = 'low';
  return {
    ...product,
    stock_status,
    stock_value: round2(product.quantity * product.purchase_price),
    margin: round2(product.sale_price - product.purchase_price),
  };
}

function getProductFull(companyId, id) {
  return db
    .prepare(
      `SELECT p.*, c.name AS category_name, c.color AS category_color,
              s.name AS supplier_contact, s.company_name AS supplier_company, s.phone AS supplier_phone, s.email AS supplier_email
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       WHERE p.id = ? AND p.company_id = ?`,
    )
    .get(id, companyId);
}

// Lightweight list used by select inputs in movement / product forms
router.get('/options', (req, res) => {
  const products = db
    .prepare(
      `SELECT id, name, sku, image, category_id, supplier_id, quantity, alert_threshold,
              purchase_price, sale_price, status
       FROM products WHERE company_id = ? AND status = 'active'
       ORDER BY name COLLATE NOCASE`,
    )
    .all(req.user.company_id)
    .map(decorate);
  res.json({ products });
});

router.get('/', (req, res) => {
  const companyId = req.user.company_id;
  const { page, limit, offset } = parsePagination(req.query, 8, 100);
  const status = ['active', 'archived', 'all'].includes(req.query.status) ? req.query.status : 'active';
  const stock = ['all', 'ok', 'low', 'out'].includes(req.query.stock) ? req.query.stock : 'all';
  const search = String(req.query.search || '').trim();
  const category = req.query.category && req.query.category !== 'all' ? Number(req.query.category) : null;
  const supplier = req.query.supplier && req.query.supplier !== 'all' ? Number(req.query.supplier) : null;

  const where = ['p.company_id = ?'];
  const params = [companyId];
  if (status !== 'all') {
    where.push('p.status = ?');
    params.push(status);
  }
  if (search) {
    where.push('(p.name LIKE ? OR p.sku LIKE ? OR p.location LIKE ? OR p.description LIKE ?)');
    const like = `%${search.replace(/[%_]/g, '')}%`;
    params.push(like, like, like, like);
  }
  if (Number.isInteger(category) && category > 0) {
    where.push('p.category_id = ?');
    params.push(category);
  }
  if (Number.isInteger(supplier) && supplier > 0) {
    where.push('p.supplier_id = ?');
    params.push(supplier);
  }
  if (stock === 'ok') where.push('p.quantity > p.alert_threshold');
  if (stock === 'low') where.push('p.quantity > 0 AND p.quantity <= p.alert_threshold');
  if (stock === 'out') where.push('p.quantity <= 0');

  const sortMap = {
    name: 'p.name COLLATE NOCASE',
    sku: 'p.sku COLLATE NOCASE',
    category: 'c.name COLLATE NOCASE',
    purchase_price: 'p.purchase_price',
    sale_price: 'p.sale_price',
    quantity: 'p.quantity',
    alert_threshold: 'p.alert_threshold',
    stock_value: '(p.quantity * p.purchase_price)',
    created_at: 'p.created_at',
  };
  const sort = sortMap[req.query.sort] || 'p.name COLLATE NOCASE';
  const order = String(req.query.order || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  const whereSql = where.join(' AND ');

  const total = db
    .prepare(
      `SELECT COUNT(*) AS n FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE ${whereSql}`,
    )
    .get(...params).n;

  const items = db
    .prepare(
      `SELECT p.*, c.name AS category_name, c.color AS category_color,
              s.name AS supplier_contact, s.company_name AS supplier_company
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       WHERE ${whereSql}
       ORDER BY ${sort} ${order}, p.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset)
    .map(decorate);

  const counts = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0) AS active,
         COALESCE(SUM(CASE WHEN status = 'archived' THEN 1 ELSE 0 END), 0) AS archived,
         COALESCE(SUM(CASE WHEN status = 'active' AND quantity > 0 AND quantity <= alert_threshold THEN 1 ELSE 0 END), 0) AS low,
         COALESCE(SUM(CASE WHEN status = 'active' AND quantity <= 0 THEN 1 ELSE 0 END), 0) AS out
       FROM products WHERE company_id = ?`,
    )
    .get(companyId);

  res.json({
    items,
    counts,
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  });
});

router.get('/:id', (req, res) => {
  const id = parseId(req.params.id);
  const product = getProductFull(req.user.company_id, id);
  if (!product) throw new HttpError(404, 'Produit introuvable.');
  const movements = db
    .prepare(
      `SELECT m.*, u.name AS user_name
       FROM movements m LEFT JOIN users u ON u.id = m.user_id
       WHERE m.product_id = ? AND m.company_id = ?
       ORDER BY m.created_at DESC, m.id DESC LIMIT 200`,
    )
    .all(id, req.user.company_id);
  res.json({ product: decorate(product), movements });
});

function emptyToNull(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = String(value).trim();
  return trimmed === '' ? null : trimmed;
}

const optionalId = z.preprocess((v) => (v === '' || v === undefined ? null : v), z.union([z.number().int().positive(), z.null()]));

const productSchema = z.object({
  name: z.string().trim().min(2, 'Le nom du produit est requis.').max(120),
  sku: z.string().trim().min(2, 'La référence SKU est requise.').max(50).regex(/^[A-Za-z0-9._\-/]+$/, 'Le SKU ne peut contenir que des lettres, chiffres, tirets, points et slashs.'),
  category_id: z.number({ message: 'La catégorie est requise.' }).int().positive('La catégorie est requise.'),
  description: z.preprocess(emptyToNull, z.string().max(2000, 'Description trop longue.').nullable().optional()),
  purchase_price: z.number({ message: "Le prix d'achat est requis." }).finite().min(0, "Le prix d'achat ne peut pas être négatif."),
  sale_price: z.number({ message: 'Le prix de vente est requis.' }).finite().min(0, 'Le prix de vente ne peut pas être négatif.'),
  quantity: z.number({ message: 'La quantité initiale est requise.' }).int('La quantité doit être un nombre entier.').min(0, 'La quantité ne peut pas être négative.').max(10_000_000),
  alert_threshold: z.number({ message: "Le seuil d'alerte est requis." }).int("Le seuil d'alerte doit être un nombre entier.").min(0, "Le seuil d'alerte ne peut pas être négatif.").max(10_000_000),
  supplier_id: optionalId.optional(),
  location: z.preprocess(emptyToNull, z.string().max(120).nullable().optional()),
  image: z.preprocess(emptyToNull, z.string().max(2_800_000, 'Image trop volumineuse (2 Mo maximum).').nullable().optional()),
});

function validateImage(image) {
  if (!image) return;
  if (/^data:image\/(png|jpe?g|webp|svg\+xml);base64,/i.test(image)) return;
  if (/^https?:\/\/[^\s]+$/i.test(image) && image.length <= 1000) return;
  if (/^\/[A-Za-z0-9_./-]+$/.test(image) && image.length <= 300) return;
  throw new HttpError(400, "Format d'image invalide. Utilisez un fichier PNG, JPG, WebP ou SVG.");
}

function assertCategory(companyId, categoryId) {
  const category = db.prepare('SELECT id FROM categories WHERE id = ? AND company_id = ?').get(categoryId, companyId);
  if (!category) throw new HttpError(400, 'Catégorie introuvable.');
}

function assertSupplier(companyId, supplierId) {
  if (!supplierId) return;
  const supplier = db.prepare('SELECT id FROM suppliers WHERE id = ? AND company_id = ?').get(supplierId, companyId);
  if (!supplier) throw new HttpError(400, 'Fournisseur introuvable.');
}

router.post('/', requireAdmin, (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const d = parsed.data;
  validateImage(d.image);

  const result = transaction(() => {
    const companyId = req.user.company_id;
    assertCategory(companyId, d.category_id);
    if (d.supplier_id) assertSupplier(companyId, d.supplier_id);
    const duplicate = db.prepare('SELECT id FROM products WHERE company_id = ? AND sku = ? COLLATE NOCASE').get(companyId, d.sku);
    if (duplicate) throw new HttpError(409, `Le SKU « ${d.sku} » est déjà utilisé par un autre produit.`);

    const now = nowIso();
    const inserted = db
      .prepare(
        `INSERT INTO products (company_id, name, sku, category_id, description, purchase_price, sale_price, quantity,
           alert_threshold, supplier_id, location, image, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'active', ?, ?)`,
      )
      .run(
        companyId,
        d.name,
        d.sku,
        d.category_id,
        d.description || null,
        d.purchase_price,
        d.sale_price,
        d.alert_threshold,
        d.supplier_id || null,
        d.location || null,
        d.image || null,
        now,
        now,
      );
    const productId = Number(inserted.lastInsertRowid);

    if (d.quantity > 0) {
      db.prepare('UPDATE products SET quantity = ? WHERE id = ?').run(d.quantity, productId);
      const valueAfter = computeStockValue(companyId);
      db.prepare(
        `INSERT INTO movements (company_id, product_id, type, quantity_change, qty_before, qty_after, unit_price,
           reason, reference, counterparty, comment, operation_date, user_id, stock_value_after, created_at)
         VALUES (?, ?, 'initial', ?, 0, ?, ?, 'Stock initial', NULL, NULL, NULL, ?, ?, ?, ?)`,
      ).run(companyId, productId, d.quantity, d.quantity, d.purchase_price, todayLocal(new Date(now)), req.user.id, valueAfter, now);
    }

    logActivity(
      companyId,
      req.user.id,
      'product_added',
      productId,
      d.name,
      d.quantity > 0 ? `Produit ajouté avec ${d.quantity} unité(s) en stock initial` : 'Produit ajouté',
      now,
    );

    if (d.quantity <= 0) {
      notifyCompany(companyId, {
        type: 'out_of_stock',
        title: 'Nouveau produit en rupture',
        message: `« ${d.name} » a été créé avec une quantité de 0.`,
        productId,
        prefKey: 'out_of_stock',
        createdAt: now,
      });
    } else if (d.quantity <= d.alert_threshold) {
      notifyCompany(companyId, {
        type: 'low_stock',
        title: 'Nouveau produit en stock faible',
        message: `« ${d.name} » démarre sous son seuil d'alerte : ${d.quantity} unité(s) (seuil ${d.alert_threshold}).`,
        productId,
        prefKey: 'low_stock',
        createdAt: now,
      });
    }
    return productId;
  });

  res.status(201).json({ product: decorate(getProductFull(req.user.company_id, result)) });
});

const productUpdateSchema = productSchema.omit({ quantity: true }).partial();

router.put('/:id', requireAdmin, (req, res) => {
  const id = parseId(req.params.id);
  const parsed = productUpdateSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  if (Object.keys(parsed.data).length === 0) throw new HttpError(400, 'Aucune modification à enregistrer.');
  const d = parsed.data;
  if (d.image !== undefined) validateImage(d.image);

  transaction(() => {
    const companyId = req.user.company_id;
    const product = db.prepare('SELECT * FROM products WHERE id = ? AND company_id = ?').get(id, companyId);
    if (!product) throw new HttpError(404, 'Produit introuvable.');
    if (product.status === 'archived') throw new HttpError(409, "Ce produit est archivé. Restaurez-le avant de le modifier.");
    if (d.category_id !== undefined) assertCategory(companyId, d.category_id);
    if (d.supplier_id) assertSupplier(companyId, d.supplier_id);
    if (d.sku && d.sku.toLowerCase() !== product.sku.toLowerCase()) {
      const duplicate = db.prepare('SELECT id FROM products WHERE company_id = ? AND sku = ? COLLATE NOCASE AND id != ?').get(companyId, d.sku, id);
      if (duplicate) throw new HttpError(409, `Le SKU « ${d.sku} » est déjà utilisé par un autre produit.`);
    }
    const now = nowIso();
    const next = {
      name: d.name ?? product.name,
      sku: d.sku ?? product.sku,
      category_id: d.category_id ?? product.category_id,
      description: d.description !== undefined ? d.description || null : product.description,
      purchase_price: d.purchase_price ?? product.purchase_price,
      sale_price: d.sale_price ?? product.sale_price,
      alert_threshold: d.alert_threshold ?? product.alert_threshold,
      supplier_id: d.supplier_id !== undefined ? d.supplier_id || null : product.supplier_id,
      location: d.location !== undefined ? d.location || null : product.location,
      image: d.image !== undefined ? d.image || null : product.image,
    };
    db.prepare(
      `UPDATE products SET name = ?, sku = ?, category_id = ?, description = ?, purchase_price = ?, sale_price = ?,
         alert_threshold = ?, supplier_id = ?, location = ?, image = ?, updated_at = ? WHERE id = ?`,
    ).run(
      next.name,
      next.sku,
      next.category_id,
      next.description,
      next.purchase_price,
      next.sale_price,
      next.alert_threshold,
      next.supplier_id,
      next.location,
      next.image,
      now,
      id,
    );

    const changes = [];
    if (next.name !== product.name) changes.push('nom');
    if (next.sku !== product.sku) changes.push('SKU');
    if (next.category_id !== product.category_id) changes.push('catégorie');
    if (next.description !== product.description) changes.push('description');
    if (next.purchase_price !== product.purchase_price) changes.push("prix d'achat");
    if (next.sale_price !== product.sale_price) changes.push('prix de vente');
    if (next.alert_threshold !== product.alert_threshold) changes.push("seuil d'alerte");
    if (next.supplier_id !== product.supplier_id) changes.push('fournisseur');
    if (next.location !== product.location) changes.push('emplacement');
    if (next.image !== product.image) changes.push('image');

    const priceChanged = Math.abs(next.purchase_price - product.purchase_price) > 1e-9;
    if (priceChanged && product.quantity > 0) {
      const valueAfter = computeStockValue(companyId);
      db.prepare(
        `INSERT INTO movements (company_id, product_id, type, quantity_change, qty_before, qty_after, unit_price,
           reason, reference, counterparty, comment, operation_date, user_id, stock_value_after, created_at)
         VALUES (?, ?, 'revaluation', 0, ?, ?, ?, 'Réévaluation du prix d''achat', NULL, NULL, ?, ?, ?, ?, ?)`,
      ).run(
        companyId,
        id,
        product.quantity,
        product.quantity,
        next.purchase_price,
        `Prix d'achat : ${product.purchase_price} → ${next.purchase_price}`,
        todayLocal(new Date(now)),
        req.user.id,
        valueAfter,
        now,
      );
    }

    logActivity(
      companyId,
      req.user.id,
      'product_updated',
      id,
      next.name,
      changes.length ? `Produit modifié : ${changes.join(', ')}` : 'Produit modifié',
      now,
    );
  });

  res.json({ product: decorate(getProductFull(req.user.company_id, id)) });
});

router.post('/:id/archive', requireAdmin, (req, res) => {
  const id = parseId(req.params.id);
  const product = db.prepare('SELECT * FROM products WHERE id = ? AND company_id = ?').get(id, req.user.company_id);
  if (!product) throw new HttpError(404, 'Produit introuvable.');
  if (product.status === 'archived') throw new HttpError(400, 'Ce produit est déjà archivé.');
  const now = nowIso();
  db.prepare("UPDATE products SET status = 'archived', updated_at = ? WHERE id = ?").run(now, id);
  logActivity(
    req.user.company_id,
    req.user.id,
    'product_archived',
    id,
    product.name,
    `Produit archivé${product.quantity > 0 ? ` (${product.quantity} unité(s) en stock)` : ''}`,
    now,
  );
  res.json({ action: 'archived', message: `« ${product.name} » a été archivé. Il reste consultable dans l'historique.` });
});

router.post('/:id/restore', requireAdmin, (req, res) => {
  const id = parseId(req.params.id);
  const product = db.prepare('SELECT * FROM products WHERE id = ? AND company_id = ?').get(id, req.user.company_id);
  if (!product) throw new HttpError(404, 'Produit introuvable.');
  if (product.status !== 'archived') throw new HttpError(400, "Ce produit n'est pas archivé.");
  const now = nowIso();
  db.prepare("UPDATE products SET status = 'active', updated_at = ? WHERE id = ?").run(now, id);
  logActivity(req.user.company_id, req.user.id, 'product_restored', id, product.name, 'Produit restauré', now);
  res.json({ action: 'restored', message: `« ${product.name} » est de nouveau actif.` });
});

router.delete('/:id', requireAdmin, (req, res) => {
  const id = parseId(req.params.id);
  const product = db.prepare('SELECT * FROM products WHERE id = ? AND company_id = ?').get(id, req.user.company_id);
  if (!product) throw new HttpError(404, 'Produit introuvable.');
  const movementCount = db.prepare('SELECT COUNT(*) AS n FROM movements WHERE product_id = ? AND company_id = ?').get(id, req.user.company_id).n;
  const now = nowIso();
  if (movementCount > 0) {
    if (product.status !== 'archived') {
      db.prepare("UPDATE products SET status = 'archived', updated_at = ? WHERE id = ?").run(now, id);
      logActivity(
        req.user.company_id,
        req.user.id,
        'product_archived',
        id,
        product.name,
        `Produit archivé pour préserver l'historique (${movementCount} mouvement(s))`,
        now,
      );
    }
    return res.json({
      action: 'archived',
      message: `« ${product.name} » possède ${movementCount} mouvement(s) : il a été archivé afin de préserver l'historique.`,
    });
  }
  db.prepare('DELETE FROM products WHERE id = ? AND company_id = ?').run(id, req.user.company_id);
  logActivity(req.user.company_id, req.user.id, 'product_deleted', id, product.name, 'Produit supprimé définitivement', now);
  res.json({ action: 'deleted', message: `« ${product.name} » a été supprimé définitivement.` });
});

export default router;
