import { db } from '../db.js';
import { buildBuckets, formatDateKey, periodRange, round2, startOfDay } from '../utils.js';
import { computeStockValue } from './stock.js';

function decorateAlertRow(p) {
  return {
    ...p,
    status: p.quantity <= 0 ? 'out' : 'low',
    stock_value: round2(p.quantity * p.purchase_price),
  };
}

export function buildEntriesExitsSeries(companyId, period, range) {
  const buckets = buildBuckets(period);
  const startIso = range.start.toISOString();
  const endIso = range.end.toISOString();
  const movements = db
    .prepare(
      `SELECT type, quantity_change, operation_date, created_at
       FROM movements
       WHERE company_id = ? AND type IN ('entry','exit') AND created_at >= ? AND created_at <= ?
       ORDER BY created_at ASC, id ASC`,
    )
    .all(companyId, startIso, endIso);

  const data = buckets.map((b) => ({
    key: b.key,
    label: b.label,
    entries: 0,
    exits: 0,
  }));
  const byKey = new Map(data.map((d) => [d.key, d]));

  for (const m of movements) {
    let key = null;
    if (period === 'today') {
      const created = new Date(m.created_at);
      const hour = created.getHours();
      key = `h${Math.min(5, Math.floor(hour / 4))}`;
    } else if (period === 'year') {
      key = String(m.operation_date).slice(0, 7);
    } else {
      key = m.operation_date;
    }
    const bucket = byKey.get(key);
    if (!bucket) continue;
    if (m.type === 'entry') bucket.entries += m.quantity_change;
    if (m.type === 'exit') bucket.exits += Math.abs(m.quantity_change);
  }
  return data;
}

export function buildStockValueSeries(companyId, period, range) {
  const buckets = buildBuckets(period);
  const startIso = range.start.toISOString();
  const endIso = range.end.toISOString();
  const prior = db
    .prepare(
      `SELECT stock_value_after FROM movements
       WHERE company_id = ? AND created_at < ?
       ORDER BY created_at DESC, id DESC LIMIT 1`,
    )
    .get(companyId, startIso);
  const movements = db
    .prepare(
      `SELECT stock_value_after, created_at FROM movements
       WHERE company_id = ? AND created_at >= ? AND created_at <= ?
       ORDER BY created_at ASC, id ASC`,
    )
    .all(companyId, startIso, endIso);

  let pointer = 0;
  let current = prior ? prior.stock_value_after : 0;
  return buckets.map((b) => {
    const end = new Date(Math.min(b.end.getTime(), range.end.getTime() + 1));
    const endIsoBucket = end.toISOString();
    while (pointer < movements.length && movements[pointer].created_at <= endIsoBucket) {
      current = movements[pointer].stock_value_after;
      pointer += 1;
    }
    return { key: b.key, label: b.label, value: round2(current) };
  });
}

export function getCategoryDistribution(companyId) {
  const rows = db
    .prepare(
      `SELECT COALESCE(c.name, 'Sans catégorie') AS name, COALESCE(c.color, '#94A3B8') AS color,
              COUNT(p.id) AS count, COALESCE(SUM(p.quantity), 0) AS units,
              COALESCE(SUM(p.quantity * p.purchase_price), 0) AS value
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.company_id = ? AND p.status = 'active'
       GROUP BY c.id, c.name, c.color
       HAVING COUNT(p.id) > 0
       ORDER BY count DESC, LOWER(COALESCE(c.name, 'Sans catégorie'))`,
    )
    .all(companyId)
    .map((row) => ({
      ...row,
      value: round2(row.value),
      percent: 0,
    }));
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  for (const row of rows) row.percent = total > 0 ? Math.round((row.count / total) * 1000) / 10 : 0;
  return rows;
}

export function getStockAlerts(companyId, limit = 50) {
  return db
    .prepare(
      `SELECT p.id, p.name, p.sku, p.image, p.quantity, p.alert_threshold, p.purchase_price, p.sale_price,
              c.name AS category_name, c.color AS category_color
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.company_id = ? AND p.status = 'active' AND p.quantity <= p.alert_threshold
       ORDER BY (p.quantity > 0) ASC, p.quantity ASC, p.name COLLATE NOCASE
       LIMIT ?`,
    )
    .all(companyId, limit)
    .map(decorateAlertRow);
}

export function getDashboard(companyId, period = 'month') {
  const safePeriod = ['today', 'week', 'month', 'year'].includes(period) ? period : 'month';
  const range = periodRange(safePeriod);
  const startIso = range.start.toISOString();
  const endIso = range.end.toISOString();

  const productStats = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0) AS total_products,
         COALESCE(SUM(CASE WHEN status = 'archived' THEN 1 ELSE 0 END), 0) AS archived_products,
         COALESCE(SUM(CASE WHEN status = 'active' AND quantity > 0 AND quantity <= alert_threshold THEN 1 ELSE 0 END), 0) AS low_stock,
         COALESCE(SUM(CASE WHEN status = 'active' AND quantity <= 0 THEN 1 ELSE 0 END), 0) AS out_of_stock,
         COALESCE(SUM(CASE WHEN status = 'active' THEN quantity ELSE 0 END), 0) AS active_units,
         COALESCE(SUM(CASE WHEN status = 'active' THEN quantity * purchase_price ELSE 0 END), 0) AS active_value,
         COALESCE(SUM(quantity * sale_price), 0) AS potential_sale_value
       FROM products WHERE company_id = ?`,
    )
    .get(companyId);

  const periodMovements = db
    .prepare(
      `SELECT COUNT(*) AS n FROM movements
       WHERE company_id = ? AND type != 'revaluation' AND created_at >= ? AND created_at <= ?`,
    )
    .get(companyId, startIso, endIso).n;
  const totalMovements = db
    .prepare("SELECT COUNT(*) AS n FROM movements WHERE company_id = ? AND type != 'revaluation'")
    .get(companyId).n;

  const totalValue = computeStockValue(companyId);

  const stats = {
    total_products: productStats.total_products,
    archived_products: productStats.archived_products,
    total_value: totalValue,
    active_value: round2(productStats.active_value),
    low_stock: productStats.low_stock,
    out_of_stock: productStats.out_of_stock,
    active_units: productStats.active_units,
    potential_sale_value: round2(productStats.potential_sale_value),
    movements_period: periodMovements,
    movements_total: totalMovements,
  };

  const recentActivities = db
    .prepare(
      `SELECT a.id, a.type, a.product_id, a.product_name, a.detail, a.created_at, u.name AS user_name
       FROM activities a LEFT JOIN users u ON u.id = a.user_id
       WHERE a.company_id = ?
       ORDER BY a.created_at DESC, a.id DESC LIMIT 8`,
    )
    .all(companyId);

  return {
    period: safePeriod,
    range: { from: startIso, to: endIso },
    stats,
    charts: {
      entriesExits: buildEntriesExitsSeries(companyId, safePeriod, range),
      stockValue: buildStockValueSeries(companyId, safePeriod, range),
      categoryDistribution: getCategoryDistribution(companyId),
    },
    alerts: getStockAlerts(companyId),
    recentActivities,
  };
}

export function resolveRange(from, to) {
  const now = new Date();
  let start = startOfDay(now);
  let end = now;
  if (from) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(from));
    if (m) start = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0);
  }
  if (to) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(to));
    if (m) end = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999);
  }
  if (start.getTime() > now.getTime()) start = startOfDay(now);
  if (end.getTime() > now.getTime()) end = now;
  return {
    start,
    end,
    from: formatDateKey(start),
    to: formatDateKey(end),
  };
}
