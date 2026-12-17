import express from 'express';
import { z } from 'zod';
import { db, nowIso } from '../db.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { HttpError, parseId, zodMessage } from '../utils.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const suppliers = db
    .prepare(
      `SELECT s.*,
              (SELECT COUNT(*) FROM products p WHERE p.supplier_id = s.id AND p.company_id = s.company_id AND p.status = 'active') AS product_count,
              (SELECT COUNT(*) FROM movements m WHERE m.company_id = s.company_id AND m.type = 'entry' AND m.counterparty = CAST(s.id AS TEXT)) AS entry_count
       FROM suppliers s
       WHERE s.company_id = ?
       ORDER BY s.name COLLATE NOCASE`,
    )
    .all(req.user.company_id);
  res.json({ suppliers });
});

router.get('/:id', (req, res) => {
  const id = parseId(req.params.id);
  const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ? AND company_id = ?').get(id, req.user.company_id);
  if (!supplier) throw new HttpError(404, 'Fournisseur introuvable.');
  const products = db
    .prepare(
      `SELECT p.id, p.name, p.sku, p.image, p.quantity, p.alert_threshold, p.purchase_price, p.sale_price, p.status,
              c.name AS category_name
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.supplier_id = ? AND p.company_id = ? ORDER BY p.name COLLATE NOCASE`,
    )
    .all(id, req.user.company_id);
  const entries = db
    .prepare(
      `SELECT m.id, m.quantity_change, m.unit_price, m.reference, m.operation_date, m.created_at,
              m.qty_after, p.name AS product_name, p.sku AS product_sku, u.name AS user_name
       FROM movements m
       JOIN products p ON p.id = m.product_id
       LEFT JOIN users u ON u.id = m.user_id
       WHERE m.company_id = ? AND m.type = 'entry' AND m.counterparty = CAST(? AS TEXT)
       ORDER BY m.created_at DESC LIMIT 100`,
    )
    .all(req.user.company_id, id);
  res.json({ supplier, products, entries });
});

function emptyToNull(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = String(value).trim();
  return trimmed === '' ? null : trimmed;
}

const supplierSchema = z.object({
  name: z.string().trim().min(2, 'Le nom du contact est requis.').max(100),
  company_name: z.preprocess(emptyToNull, z.string().max(120).nullable().optional()),
  phone: z.preprocess(emptyToNull, z.string().max(40, 'Numéro de téléphone trop long.').nullable().optional()),
  email: z.preprocess(emptyToNull, z.union([z.string().email('Adresse e-mail invalide.').max(190), z.null()]).optional()),
  address: z.preprocess(emptyToNull, z.string().max(250).nullable().optional()),
  notes: z.preprocess(emptyToNull, z.string().max(1000).nullable().optional()),
});

router.post('/', requireAdmin, (req, res) => {
  const parsed = supplierSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const d = parsed.data;
  const now = nowIso();
  const result = db
    .prepare(
      `INSERT INTO suppliers (company_id, name, company_name, phone, email, address, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(req.user.company_id, d.name, d.company_name || null, d.phone || null, d.email || null, d.address || null, d.notes || null, now, now);
  res.status(201).json({ supplier: db.prepare('SELECT * FROM suppliers WHERE id = ?').get(Number(result.lastInsertRowid)) });
});

router.patch('/:id', requireAdmin, (req, res) => {
  const id = parseId(req.params.id);
  const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ? AND company_id = ?').get(id, req.user.company_id);
  if (!supplier) throw new HttpError(404, 'Fournisseur introuvable.');
  const parsed = supplierSchema.partial().safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const d = parsed.data;
  db.prepare(
    `UPDATE suppliers SET name = ?, company_name = ?, phone = ?, email = ?, address = ?, notes = ?, updated_at = ? WHERE id = ?`,
  ).run(
    d.name ?? supplier.name,
    d.company_name !== undefined ? d.company_name || null : supplier.company_name,
    d.phone !== undefined ? d.phone || null : supplier.phone,
    d.email !== undefined ? d.email || null : supplier.email,
    d.address !== undefined ? d.address || null : supplier.address,
    d.notes !== undefined ? d.notes || null : supplier.notes,
    nowIso(),
    id,
  );
  res.json({ supplier: db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id) });
});

router.delete('/:id', requireAdmin, (req, res) => {
  const id = parseId(req.params.id);
  const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ? AND company_id = ?').get(id, req.user.company_id);
  if (!supplier) throw new HttpError(404, 'Fournisseur introuvable.');
  const products = db.prepare('SELECT COUNT(*) AS n FROM products WHERE supplier_id = ? AND company_id = ?').get(id, req.user.company_id).n;
  const entries = db.prepare("SELECT COUNT(*) AS n FROM movements WHERE company_id = ? AND type = 'entry' AND counterparty = CAST(? AS TEXT)").get(req.user.company_id, id).n;
  if (products > 0) throw new HttpError(409, `Impossible de supprimer ce fournisseur : ${products} produit(s) lui sont associés.`);
  if (entries > 0) throw new HttpError(409, "Impossible de supprimer ce fournisseur : des approvisionnements sont enregistrés dans l'historique.");
  db.prepare('DELETE FROM suppliers WHERE id = ?').run(id);
  res.json({ ok: true });
});

export default router;
