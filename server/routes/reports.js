import express from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import { computeStockValue } from '../services/stock.js';
import { resolveRange } from '../services/analytics.js';
import { endOfDay, formatDateKey, round2, startOfDay } from '../utils.js';

const router = express.Router();
router.use(requireAuth);

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const REPORT_TITLES = {
  overview: 'État général du stock',
  valuation: "Valeur totale du stock",
  low_stock: 'Produits en stock faible',
  out_of_stock: 'Produits en rupture de stock',
  entries: 'Historique des entrées',
  exits: 'Historique des sorties',
  top_movements: 'Produits les plus mouvementés',
  evolution: 'Évolution des mouvements',
};

function reportBuckets(start, end) {
  const buckets = [];
  const first = startOfDay(start);
  const last = endOfDay(end);
  const dayMs = 24 * 60 * 60 * 1000;
  const days = Math.floor((startOfDay(end).getTime() - first.getTime()) / dayMs) + 1;
  if (days <= 31) {
    for (let d = new Date(first); d.getTime() <= last.getTime(); d.setDate(d.getDate() + 1)) {
      const s = new Date(d);
      const e = new Date(d);
      e.setDate(e.getDate() + 1);
      buckets.push({ type: 'day', label: `${String(s.getDate()).padStart(2, '0')}/${String(s.getMonth() + 1).padStart(2, '0')}`, start: s, end: e });
    }
  } else if (days <= 120) {
    for (let s = new Date(first); s.getTime() <= last.getTime(); s.setDate(s.getDate() + 7)) {
      const e = new Date(s);
      e.setDate(e.getDate() + 7);
      buckets.push({ type: 'week', label: `${String(s.getDate()).padStart(2, '0')}/${String(s.getMonth() + 1).padStart(2, '0')}`, start: new Date(s), end: e });
    }
  } else {
    const cursor = new Date(first.getFullYear(), first.getMonth(), 1);
    while (cursor.getTime() <= last.getTime()) {
      const s = new Date(cursor);
      const e = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      buckets.push({
        type: 'month',
        label: `${MONTHS_SHORT[s.getMonth()]} ${String(s.getFullYear()).slice(2)}`,
        start: s,
        end: e,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
  }
  return buckets;
}

function evolutionReport(companyId, start, end) {
  const buckets = reportBuckets(start, end);
  const fromIso = start.toISOString();
  const toExclusiveIso = new Date(endOfDay(end).getTime() + 1).toISOString();
  const fromKey = formatDateKey(start);
  const toKey = formatDateKey(end);

  const prior = db
    .prepare(
      `SELECT stock_value_after FROM movements WHERE company_id = ? AND created_at < ?
       ORDER BY created_at DESC, id DESC LIMIT 1`,
    )
    .get(companyId, fromIso);
  const valueMovements = db
    .prepare(
      `SELECT stock_value_after, created_at FROM movements
       WHERE company_id = ? AND created_at >= ? AND created_at < ? ORDER BY created_at ASC, id ASC`,
    )
    .all(companyId, fromIso, toExclusiveIso);
  const flowMovements = db
    .prepare(
      `SELECT type, quantity_change, operation_date FROM movements
       WHERE company_id = ? AND type IN ('entry','exit') AND operation_date >= ? AND operation_date <= ?`,
    )
    .all(companyId, fromKey, toKey);

  let pointer = 0;
  let current = prior ? prior.stock_value_after : 0;
  const startValue = round2(current);
  const series = [];
  for (const b of buckets) {
    const bucketEnd = new Date(Math.min(b.end.getTime(), endOfDay(end).getTime() + 1));
    while (pointer < valueMovements.length && valueMovements[pointer].created_at < bucketEnd.toISOString()) {
      current = valueMovements[pointer].stock_value_after;
      pointer += 1;
    }
    const bStartKey = formatDateKey(b.start);
    const bEndKey = formatDateKey(new Date(b.end.getTime() - 1));
    let entries = 0;
    let exits = 0;
    for (const m of flowMovements) {
      const op = m.operation_date;
      let match = false;
      if (b.type === 'day') match = op === bStartKey;
      else if (b.type === 'week') match = op >= bStartKey && op <= bEndKey;
      else match = op.slice(0, 7) === bStartKey.slice(0, 7);
      if (!match) continue;
      if (m.type === 'entry') entries += m.quantity_change;
      else exits += Math.abs(m.quantity_change);
    }
    series.push({ label: b.label, entries, exits, value: round2(current) });
  }
  const endValue = series.length ? series[series.length - 1].value : round2(current);
  const totalEntries = series.reduce((s, b) => s + b.entries, 0);
  const totalExits = series.reduce((s, b) => s + b.exits, 0);
  return {
    series,
    summary: {
      start_value: startValue,
      end_value: endValue,
      net_change: round2(endValue - startValue),
      total_entries: totalEntries,
      total_exits: totalExits,
      net_quantity: totalEntries - totalExits,
    },
  };
}

router.get('/:type', (req, res) => {
  const type = req.params.type;
  if (!REPORT_TITLES[type]) {
    return res.status(404).json({ error: 'Type de rapport inconnu.' });
  }
  const companyId = req.user.company_id;
  const range = resolveRange(req.query.from, req.query.to);
  const from = range.from;
  const to = range.to;
  const base = {
    type,
    title: REPORT_TITLES[type],
    period: { from, to },
    generatedAt: new Date().toISOString(),
  };

  if (type === 'overview') {
    const products = db
      .prepare(
        `SELECT p.id, p.name, p.sku, p.image, p.quantity, p.alert_threshold, p.purchase_price, p.sale_price, p.status,
                p.location, c.name AS category_name, s.company_name AS supplier_company, s.name AS supplier_name
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         LEFT JOIN suppliers s ON s.id = p.supplier_id
         WHERE p.company_id = ? AND p.status = 'active'
         ORDER BY c.name COLLATE NOCASE, p.name COLLATE NOCASE`,
      )
      .all(companyId)
      .map((p) => ({ ...p, stock_value: round2(p.quantity * p.purchase_price) }));
    const totalValue = computeStockValue(companyId);
    const summary = {
      total_products: products.length,
      total_units: products.reduce((s, p) => s + p.quantity, 0),
      total_value: totalValue,
      active_value: round2(products.reduce((s, p) => s + p.stock_value, 0)),
      potential_sale_value: round2(products.reduce((s, p) => s + p.quantity * p.sale_price, 0)),
      low_stock: products.filter((p) => p.quantity > 0 && p.quantity <= p.alert_threshold).length,
      out_of_stock: products.filter((p) => p.quantity <= 0).length,
    };
    return res.json({ ...base, products, summary });
  }

  if (type === 'valuation') {
    const products = db
      .prepare(
        `SELECT p.id, p.name, p.sku, p.quantity, p.purchase_price, p.sale_price, p.status,
                c.name AS category_name
         FROM products p LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.company_id = ? AND p.quantity > 0
         ORDER BY (p.quantity * p.purchase_price) DESC, p.name COLLATE NOCASE`,
      )
      .all(companyId)
      .map((p) => ({ ...p, stock_value: round2(p.quantity * p.purchase_price) }));
    const totalValue = computeStockValue(companyId);
    const activeValue = round2(products.filter((p) => p.status === 'active').reduce((s, p) => s + p.stock_value, 0));
    const byCategory = db
      .prepare(
        `SELECT COALESCE(c.name, 'Sans catégorie') AS name, COALESCE(SUM(p.quantity), 0) AS units,
                COALESCE(SUM(p.quantity * p.purchase_price), 0) AS value
         FROM products p LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.company_id = ? AND p.quantity > 0
         GROUP BY c.id, c.name ORDER BY value DESC`,
      )
      .all(companyId)
      .map((row) => ({ ...row, value: round2(row.value), share: totalValue > 0 ? Math.round((row.value / totalValue) * 1000) / 10 : 0 }));
    return res.json({
      ...base,
      products,
      by_category: byCategory,
      summary: {
        total_value: totalValue,
        active_value: activeValue,
        archived_value: round2(totalValue - activeValue),
        total_units: products.reduce((s, p) => s + p.quantity, 0),
        potential_margin: round2(products.reduce((s, p) => s + p.quantity * (p.sale_price - p.purchase_price), 0)),
      },
    });
  }

  if (type === 'low_stock' || type === 'out_of_stock') {
    const isOut = type === 'out_of_stock';
    const products = db
      .prepare(
        `SELECT p.id, p.name, p.sku, p.image, p.quantity, p.alert_threshold, p.purchase_price, p.sale_price,
                p.location, c.name AS category_name, s.company_name AS supplier_company, s.name AS supplier_name
         FROM products p LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN suppliers s ON s.id = p.supplier_id
         WHERE p.company_id = ? AND p.status = 'active' AND ${isOut ? 'p.quantity <= 0' : 'p.quantity > 0 AND p.quantity <= p.alert_threshold'}
         ORDER BY p.quantity ASC, p.name COLLATE NOCASE`,
      )
      .all(companyId)
      .map((p) => {
        const target = Math.max(isOut ? Math.max(p.alert_threshold, 1) - p.quantity : p.alert_threshold - p.quantity, 0);
        return {
          ...p,
          target_level: isOut ? Math.max(p.alert_threshold, 1) : p.alert_threshold,
          missing_quantity: target,
          restock_cost: round2(target * p.purchase_price),
        };
      });
    return res.json({
      ...base,
      products,
      summary: {
        count: products.length,
        missing_quantity: products.reduce((s, p) => s + p.missing_quantity, 0),
        restock_cost: round2(products.reduce((s, p) => s + p.restock_cost, 0)),
      },
    });
  }

  if (type === 'entries' || type === 'exits') {
    const isEntry = type === 'entries';
    const items = db
      .prepare(
        `SELECT m.id, m.operation_date, m.created_at, m.quantity_change, m.qty_before, m.qty_after, m.unit_price,
                m.reason, m.reference, m.comment,
                p.name AS product_name, p.sku AS product_sku, c.name AS category_name,
                u.name AS user_name,
                s.company_name AS supplier_company, s.name AS supplier_name,
                m.counterparty
         FROM movements m
         JOIN products p ON p.id = m.product_id
         LEFT JOIN categories c ON c.id = p.category_id
         LEFT JOIN users u ON u.id = m.user_id
         LEFT JOIN suppliers s ON CAST(s.id AS TEXT) = m.counterparty AND s.company_id = m.company_id
         WHERE m.company_id = ? AND m.type = ? AND m.operation_date >= ? AND m.operation_date <= ?
         ORDER BY m.created_at DESC, m.id DESC`,
      )
      .all(companyId, isEntry ? 'entry' : 'exit', from, to)
      .map((m) => ({
        ...m,
        quantity: Math.abs(m.quantity_change),
        total_value: round2(Math.abs(m.quantity_change) * (m.unit_price || 0)),
      }));
    const summary = isEntry
      ? {
          count: items.length,
          total_units: items.reduce((s, m) => s + m.quantity, 0),
          total_value: round2(items.reduce((s, m) => s + m.total_value, 0)),
        }
      : {
          count: items.length,
          total_units: items.reduce((s, m) => s + m.quantity, 0),
          total_cost_value: round2(items.reduce((s, m) => s + m.total_value, 0)),
        };
    return res.json({ ...base, items, summary });
  }

  if (type === 'top_movements') {
    const items = db
      .prepare(
        `SELECT p.id, p.name, p.sku, p.image, p.status, c.name AS category_name,
                COUNT(*) AS operation_count,
                COALESCE(SUM(CASE WHEN m.type = 'entry' THEN m.quantity_change ELSE 0 END), 0) AS entries,
                COALESCE(SUM(CASE WHEN m.type = 'exit' THEN -m.quantity_change ELSE 0 END), 0) AS exits,
                COALESCE(SUM(CASE WHEN m.type = 'adjustment' THEN ABS(m.quantity_change) ELSE 0 END), 0) AS adjustments,
                COALESCE(SUM(CASE WHEN m.type IN ('entry','exit') THEN ABS(m.quantity_change) ELSE 0 END), 0) AS total_quantity
         FROM movements m
         JOIN products p ON p.id = m.product_id
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE m.company_id = ? AND m.type IN ('entry','exit','adjustment')
           AND m.operation_date >= ? AND m.operation_date <= ?
         GROUP BY p.id, p.name, p.sku, p.image, p.status, c.name
         ORDER BY total_quantity DESC, operation_count DESC, p.name COLLATE NOCASE
         LIMIT 25`,
      )
      .all(companyId, from, to);
    return res.json({
      ...base,
      items,
      summary: {
        count: items.length,
        operations: items.reduce((s, p) => s + p.operation_count, 0),
        total_quantity: items.reduce((s, p) => s + p.total_quantity, 0),
      },
    });
  }

  // evolution
  const evolution = evolutionReport(companyId, range.start, range.end);
  return res.json({ ...base, ...evolution });
});

export default router;
