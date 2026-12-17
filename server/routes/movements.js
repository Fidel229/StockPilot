import express from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { HttpError, parseId, parsePagination, parseLocalDate, zodMessage, endOfDay, startOfDay } from '../utils.js';
import { EXIT_REASONS, recordAdjustment, recordEntry, recordExit } from '../services/stock.js';

const router = express.Router();
router.use(requireAuth);

const TYPE_LABELS = {
  initial: 'Stock initial',
  entry: 'Entrée',
  exit: 'Sortie',
  adjustment: 'Ajustement',
  revaluation: 'Réévaluation',
};

router.get('/', (req, res) => {
  const companyId = req.user.company_id;
  const { page, limit, offset } = parsePagination(req.query, 12, 100);
  const where = ['m.company_id = ?'];
  const params = [companyId];

  if (req.query.type && req.query.type !== 'all') {
    const types = String(req.query.type)
      .split(',')
      .map((t) => t.trim())
      .filter((t) => TYPE_LABELS[t]);
    if (types.length) {
      where.push(`m.type IN (${types.map(() => '?').join(',')})`);
      params.push(...types);
    }
  }
  if (req.query.product_id && req.query.product_id !== 'all') {
    where.push('m.product_id = ?');
    params.push(parseId(req.query.product_id));
  }
  if (req.query.user_id && req.query.user_id !== 'all') {
    where.push('m.user_id = ?');
    params.push(parseId(req.query.user_id));
  }
  if (req.query.from) {
    const parsed = parseLocalDate(String(req.query.from));
    if (!parsed) throw new HttpError(400, 'Date de début invalide.');
    where.push('m.created_at >= ?');
    params.push(startOfDay(parsed.date).toISOString());
  }
  if (req.query.to) {
    const parsed = parseLocalDate(String(req.query.to));
    if (!parsed) throw new HttpError(400, 'Date de fin invalide.');
    where.push('m.created_at <= ?');
    params.push(endOfDay(parsed.date).toISOString());
  }
  const search = String(req.query.search || '').trim();
  if (search) {
    where.push('(p.name LIKE ? OR p.sku LIKE ? OR m.reference LIKE ? OR m.reason LIKE ? OR m.counterparty LIKE ? OR m.comment LIKE ?)');
    const like = `%${search.replace(/[%_]/g, '')}%`;
    params.push(like, like, like, like, like, like);
  }
  const whereSql = where.join(' AND ');
  const total = db
    .prepare(`SELECT COUNT(*) AS n FROM movements m JOIN products p ON p.id = m.product_id WHERE ${whereSql}`)
    .get(...params).n;
  const items = db
    .prepare(
      `SELECT m.*, p.name AS product_name, p.sku AS product_sku, p.image AS product_image, p.status AS product_status,
              u.name AS user_name, u.role AS user_role
       FROM movements m
       JOIN products p ON p.id = m.product_id
       LEFT JOIN users u ON u.id = m.user_id
       WHERE ${whereSql}
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset);
  res.json({
    items,
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  });
});

router.put('/:id', (_req, _res) => {
  throw new HttpError(405, "Un mouvement validé est immuable : il ne peut être ni modifié ni supprimé.");
});
router.patch('/:id', (_req, _res) => {
  throw new HttpError(405, "Un mouvement validé est immuable : il ne peut être ni modifié ni supprimé.");
});
router.delete('/:id', (_req, _res) => {
  throw new HttpError(405, "Un mouvement validé est immuable : il ne peut être ni modifié ni supprimé.");
});

const entrySchema = z.object({
  product_id: z.number({ message: 'Le produit est requis.' }).int().positive('Le produit est requis.'),
  quantity: z.number({ message: 'La quantité est requise.' }).int('La quantité doit être un nombre entier.').positive('La quantité doit être supérieure à 0.').max(10_000_000),
  supplier_id: z.number({ message: 'Le fournisseur est requis.' }).int().positive('Le fournisseur est requis.'),
  unit_price: z.number({ message: "Le prix d'achat unitaire est requis." }).finite().min(0, "Le prix d'achat ne peut pas être négatif."),
  operation_date: z.string().optional().nullable(),
  reference: z.string().trim().max(80).nullable().optional(),
  comment: z.string().trim().max(500).nullable().optional(),
});

router.post('/entry', (req, res) => {
  const parsed = entrySchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const d = parsed.data;
  const result = recordEntry({
    companyId: req.user.company_id,
    userId: req.user.id,
    productId: d.product_id,
    quantity: d.quantity,
    unitPrice: d.unit_price,
    supplierId: d.supplier_id,
    operationDate: d.operation_date || undefined,
    reference: d.reference || null,
    comment: d.comment || null,
  });
  res.status(201).json({
    ...result,
    message: `Entrée enregistrée : +${d.quantity} unité(s). Le stock a été mis à jour.`,
  });
});

const exitSchema = z.object({
  product_id: z.number({ message: 'Le produit est requis.' }).int().positive('Le produit est requis.'),
  quantity: z.number({ message: 'La quantité est requise.' }).int('La quantité doit être un nombre entier.').positive('La quantité doit être supérieure à 0.').max(10_000_000),
  reason: z.enum(EXIT_REASONS, { message: 'Le motif de sortie est requis.' }),
  operation_date: z.string().optional().nullable(),
  counterparty: z.string().trim().max(120).nullable().optional(),
  comment: z.string().trim().max(500).nullable().optional(),
});

router.post('/exit', (req, res) => {
  const parsed = exitSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const d = parsed.data;
  const result = recordExit({
    companyId: req.user.company_id,
    userId: req.user.id,
    productId: d.product_id,
    quantity: d.quantity,
    reason: d.reason,
    operationDate: d.operation_date || undefined,
    counterparty: d.counterparty || null,
    comment: d.comment || null,
  });
  res.status(201).json({
    ...result,
    message: `Sortie enregistrée : −${d.quantity} unité(s). Le stock a été mis à jour.`,
  });
});

const adjustmentSchema = z.object({
  product_id: z.number({ message: 'Le produit est requis.' }).int().positive('Le produit est requis.'),
  new_quantity: z.number({ message: 'La nouvelle quantité est requise.' }).int('La quantité doit être un nombre entier.').min(0, 'La quantité ne peut pas être négative.').max(10_000_000),
  reason: z.string().trim().min(3, 'Le motif de correction est obligatoire (3 caractères minimum).').max(300),
  operation_date: z.string().optional().nullable(),
  comment: z.string().trim().max(500).nullable().optional(),
});

router.post('/adjustment', requireAdmin, (req, res) => {
  const parsed = adjustmentSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const d = parsed.data;
  const result = recordAdjustment({
    companyId: req.user.company_id,
    userId: req.user.id,
    productId: d.product_id,
    newQuantity: d.new_quantity,
    reason: d.reason,
    operationDate: d.operation_date || undefined,
    comment: d.comment || null,
  });
  res.status(201).json({
    ...result,
    message: "Ajustement d'inventaire enregistré. La correction est tracée dans l'historique.",
  });
});

export default router;
