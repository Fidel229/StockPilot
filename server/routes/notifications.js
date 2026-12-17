import express from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import { HttpError, parseId } from '../utils.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const limit = Math.min(60, Math.max(1, Number.parseInt(req.query.limit, 10) || 30));
  const items = db
    .prepare(
      `SELECT * FROM notifications WHERE company_id = ? AND user_id = ?
       ORDER BY created_at DESC, id DESC LIMIT ?`,
    )
    .all(req.user.company_id, req.user.id, limit)
    .map((n) => ({ ...n, is_read: Boolean(n.is_read) }));
  const unread = db
    .prepare('SELECT COUNT(*) AS n FROM notifications WHERE company_id = ? AND user_id = ? AND is_read = 0')
    .get(req.user.company_id, req.user.id).n;
  res.json({ items, unread });
});

router.post('/read-all', (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE company_id = ? AND user_id = ? AND is_read = 0').run(
    req.user.company_id,
    req.user.id,
  );
  res.json({ ok: true, unread: 0 });
});

router.post('/:id/read', (req, res) => {
  const id = parseId(req.params.id);
  const notification = db
    .prepare('SELECT id FROM notifications WHERE id = ? AND company_id = ? AND user_id = ?')
    .get(id, req.user.company_id, req.user.id);
  if (!notification) throw new HttpError(404, 'Notification introuvable.');
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
  const unread = db
    .prepare('SELECT COUNT(*) AS n FROM notifications WHERE company_id = ? AND user_id = ? AND is_read = 0')
    .get(req.user.company_id, req.user.id).n;
  res.json({ ok: true, unread });
});

export default router;
