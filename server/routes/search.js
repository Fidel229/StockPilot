import express from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import { round2 } from '../utils.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json({ products: [], suppliers: [], categories: [] });
  const like = `%${q.replace(/[%_]/g, '')}%`;
  const companyId = req.user.company_id;
  const products = db
    .prepare(
      `SELECT p.id, p.name, p.sku, p.image, p.quantity, p.alert_threshold, p.status, p.purchase_price, p.sale_price,
              c.name AS category_name
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.company_id = ? AND (p.name LIKE ? OR p.sku LIKE ?)
       ORDER BY p.status = 'active' DESC, p.name COLLATE NOCASE LIMIT 6`,
    )
    .all(companyId, like, like)
    .map((p) => ({
      ...p,
      stock_value: round2(p.quantity * p.purchase_price),
      stock_status: p.status === 'archived' ? 'archived' : p.quantity <= 0 ? 'out' : p.quantity <= p.alert_threshold ? 'low' : 'ok',
    }));
  const suppliers = db
    .prepare(
      `SELECT id, name, company_name, phone FROM suppliers
       WHERE company_id = ? AND (name LIKE ? OR company_name LIKE ? OR phone LIKE ?)
       ORDER BY name COLLATE NOCASE LIMIT 4`,
    )
    .all(companyId, like, like, like);
  const categories = db
    .prepare('SELECT id, name, color FROM categories WHERE company_id = ? AND name LIKE ? ORDER BY name COLLATE NOCASE LIMIT 4')
    .all(companyId, like);
  res.json({ products, suppliers, categories });
});

export default router;
