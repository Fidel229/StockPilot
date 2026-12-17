import express from 'express';
import { z } from 'zod';
import { db, nowIso } from '../db.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { HttpError, parseId, zodMessage } from '../utils.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const categories = db
    .prepare(
      `SELECT c.id, c.name, c.description, c.color, c.created_at,
              COALESCE(SUM(CASE WHEN p.status = 'active' THEN 1 ELSE 0 END), 0) AS product_count,
              COALESCE(SUM(CASE WHEN p.id IS NOT NULL THEN 1 ELSE 0 END), 0) AS total_count,
              COALESCE(SUM(CASE WHEN p.status = 'active' THEN p.quantity ELSE 0 END), 0) AS total_quantity,
              COALESCE(SUM(CASE WHEN p.status = 'active' THEN p.quantity * p.purchase_price ELSE 0 END), 0) AS stock_value
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.company_id = c.company_id
       WHERE c.company_id = ?
       GROUP BY c.id, c.name, c.description, c.color, c.created_at
       ORDER BY c.name COLLATE NOCASE`,
    )
    .all(req.user.company_id)
    .map((c) => ({ ...c, stock_value: Math.round(c.stock_value * 100) / 100 }));
  res.json({ categories });
});

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Le nom de la catégorie est requis.').max(60),
  description: z.string().trim().max(240).nullable().optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Couleur invalide.').optional(),
});

router.post('/', requireAdmin, (req, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const { name, description, color } = parsed.data;
  const existing = db.prepare('SELECT id FROM categories WHERE company_id = ? AND name = ? COLLATE NOCASE').get(req.user.company_id, name);
  if (existing) throw new HttpError(409, 'Une catégorie porte déjà ce nom.');
  const result = db
    .prepare('INSERT INTO categories (company_id, name, description, color, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.company_id, name, description || null, color || '#2F6BFF', nowIso());
  const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ category });
});

router.patch('/:id', requireAdmin, (req, res) => {
  const id = parseId(req.params.id);
  const parsed = categorySchema.partial().safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const category = db.prepare('SELECT * FROM categories WHERE id = ? AND company_id = ?').get(id, req.user.company_id);
  if (!category) throw new HttpError(404, 'Catégorie introuvable.');
  const d = parsed.data;
  if (d.name) {
    const conflict = db
      .prepare('SELECT id FROM categories WHERE company_id = ? AND name = ? COLLATE NOCASE AND id != ?')
      .get(req.user.company_id, d.name, id);
    if (conflict) throw new HttpError(409, 'Une autre catégorie porte déjà ce nom.');
  }
  db.prepare('UPDATE categories SET name = ?, description = ?, color = ? WHERE id = ?').run(
    d.name ?? category.name,
    d.description !== undefined ? d.description || null : category.description,
    d.color ?? category.color,
    id,
  );
  res.json({ category: db.prepare('SELECT * FROM categories WHERE id = ?').get(id) });
});

router.delete('/:id', requireAdmin, (req, res) => {
  const id = parseId(req.params.id);
  const category = db.prepare('SELECT * FROM categories WHERE id = ? AND company_id = ?').get(id, req.user.company_id);
  if (!category) throw new HttpError(404, 'Catégorie introuvable.');
  const count = db.prepare('SELECT COUNT(*) AS n FROM products WHERE category_id = ? AND company_id = ?').get(id, req.user.company_id).n;
  if (count > 0) {
    throw new HttpError(409, `Impossible de supprimer cette catégorie : elle contient ${count} produit(s). Déplacez-les vers une autre catégorie d'abord.`);
  }
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  res.json({ ok: true });
});

export default router;
