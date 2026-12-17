import express from 'express';
import { requireAuth } from '../auth.js';
import { getDashboard } from '../services/analytics.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  res.json(getDashboard(req.user.company_id, String(req.query.period || 'month')));
});

export default router;
