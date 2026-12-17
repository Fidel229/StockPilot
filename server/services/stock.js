import { db, nowIso, todayLocal, transaction as transactionWrapper } from '../db.js';
import { HttpError, parseLocalDate, round2, round4, startOfDay } from '../utils.js';
import { safeJson } from '../auth.js';

export const EXIT_REASONS = ['Vente', 'Utilisation interne', 'Produit endommagé', 'Perte', 'Autre'];

export function computeStockValue(companyId) {
  const row = db
    .prepare('SELECT COALESCE(SUM(quantity * purchase_price), 0) AS value FROM products WHERE company_id = ?')
    .get(companyId);
  return round2(row?.value || 0);
}

export function productStatus(product) {
  if (product.status === 'archived') return 'archived';
  if (product.quantity <= 0) return 'out';
  if (product.quantity <= product.alert_threshold) return 'low';
  return 'ok';
}

export function logActivity(companyId, userId, type, productId, productName, detail, createdAt = nowIso()) {
  db.prepare(
    `INSERT INTO activities (company_id, user_id, type, product_id, product_name, detail, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(companyId, userId ?? null, type, productId ?? null, productName ?? null, detail ?? null, createdAt);
}

/**
 * Create one notification per active user of the company whose preferences allow this type.
 * prefKey: low_stock | out_of_stock | entries | exits (null = always)
 */
export function notifyCompany(companyId, { type, title, message, productId = null, prefKey = null, createdAt = nowIso() }) {
  const users = db.prepare('SELECT id, notif_prefs FROM users WHERE company_id = ? AND active = 1').all(companyId);
  const insert = db.prepare(
    `INSERT INTO notifications (company_id, user_id, type, title, message, product_id, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
  );
  for (const user of users) {
    if (prefKey) {
      const prefs = safeJson(user.notif_prefs, {});
      if (prefs[prefKey] === false) continue;
    }
    insert.run(companyId, user.id, type, title, message, productId, createdAt);
  }
}

function validateOperationDate(value) {
  if (!value) return todayLocal();
  const parsed = parseLocalDate(value);
  if (!parsed) throw new HttpError(400, 'Date invalide (format attendu : AAAA-MM-JJ).');
  const today = startOfDay(new Date());
  if (parsed.date.getTime() > today.getTime()) throw new HttpError(400, 'La date ne peut pas être dans le futur.');
  if (parsed.y < 2000) throw new HttpError(400, 'La date est trop ancienne.');
  return value;
}

function getActiveProduct(companyId, productId) {
  const product = db.prepare('SELECT * FROM products WHERE id = ? AND company_id = ?').get(productId, companyId);
  if (!product) throw new HttpError(404, 'Produit introuvable.');
  if (product.status === 'archived') {
    throw new HttpError(409, 'Ce produit est archivé. Restaurez-le avant toute opération de stock.');
  }
  return product;
}

function assertSupplier(companyId, supplierId) {
  if (supplierId === null || supplierId === undefined || supplierId === '') return null;
  const supplier = db.prepare('SELECT id FROM suppliers WHERE id = ? AND company_id = ?').get(supplierId, companyId);
  if (!supplier) throw new HttpError(400, 'Fournisseur introuvable.');
  return supplier.id;
}

function getMovementWithMeta(movementId) {
  return db
    .prepare(
      `SELECT m.*, p.name AS product_name, p.sku AS product_sku, p.image AS product_image,
              u.name AS user_name
       FROM movements m
       JOIN products p ON p.id = m.product_id
       LEFT JOIN users u ON u.id = m.user_id
       WHERE m.id = ?`,
    )
    .get(movementId);
}

export function recordEntry({ companyId, userId, productId, quantity, unitPrice, supplierId, operationDate, reference, comment, createdAt = nowIso() }) {
  const opDate = validateOperationDate(operationDate);
  return transactionWrapper(() => {
    const product = getActiveProduct(companyId, productId);
    const supplier = assertSupplier(companyId, supplierId);
    if (!supplier) throw new HttpError(400, 'Le fournisseur est obligatoire pour une entrée de stock.');

    const qtyBefore = product.quantity;
    const qtyAfter = qtyBefore + quantity;
    const weightedCost = round4((qtyBefore * product.purchase_price + quantity * unitPrice) / qtyAfter);

    db.prepare(
      `UPDATE products SET quantity = ?, purchase_price = ?, supplier_id = ?, updated_at = ? WHERE id = ?`,
    ).run(qtyAfter, weightedCost, supplier, createdAt, product.id);

    const valueAfter = computeStockValue(companyId);
    const result = db
      .prepare(
        `INSERT INTO movements (company_id, product_id, type, quantity_change, qty_before, qty_after, unit_price,
           reason, reference, counterparty, comment, operation_date, user_id, stock_value_after, created_at)
         VALUES (?, ?, 'entry', ?, ?, ?, ?, 'Entrée de marchandises', ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        companyId,
        product.id,
        quantity,
        qtyBefore,
        qtyAfter,
        unitPrice,
        reference || null,
        supplier,
        comment || null,
        opDate,
        userId,
        valueAfter,
        createdAt,
      );
    const movementId = Number(result.lastInsertRowid);

    logActivity(companyId, userId, 'entry', product.id, product.name, `Entrée de ${quantity} unité(s)`, createdAt);
    notifyCompany(companyId, {
      type: 'entry',
      title: 'Entrée de stock enregistrée',
      message: `${product.name} : +${quantity} unité(s) — stock actuel ${qtyAfter}.`,
      productId: product.id,
      prefKey: 'entries',
      createdAt,
    });

    return { movement: getMovementWithMeta(movementId), product: db.prepare('SELECT * FROM products WHERE id = ?').get(product.id) };
  });
}

export function recordExit({ companyId, userId, productId, quantity, reason, operationDate, counterparty, comment, createdAt = nowIso() }) {
  const opDate = validateOperationDate(operationDate);
  return transactionWrapper(() => {
    const product = getActiveProduct(companyId, productId);
    const qtyBefore = product.quantity;
    if (quantity > qtyBefore) {
      throw new HttpError(
        409,
        qtyBefore === 0
          ? `Sortie impossible : « ${product.name} » est en rupture de stock.`
          : `Sortie impossible : stock insuffisant. Il reste seulement ${qtyBefore} unité(s) de « ${product.name} ».`,
      );
    }
    const qtyAfter = qtyBefore - quantity;
    db.prepare('UPDATE products SET quantity = ?, updated_at = ? WHERE id = ?').run(qtyAfter, createdAt, product.id);

    const valueAfter = computeStockValue(companyId);
    const result = db
      .prepare(
        `INSERT INTO movements (company_id, product_id, type, quantity_change, qty_before, qty_after, unit_price,
           reason, reference, counterparty, comment, operation_date, user_id, stock_value_after, created_at)
         VALUES (?, ?, 'exit', ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        companyId,
        product.id,
        -quantity,
        qtyBefore,
        qtyAfter,
        product.purchase_price,
        reason,
        counterparty || null,
        comment || null,
        opDate,
        userId,
        valueAfter,
        createdAt,
      );
    const movementId = Number(result.lastInsertRowid);

    logActivity(companyId, userId, 'exit', product.id, product.name, `Sortie de ${quantity} unité(s) — ${reason}`, createdAt);
    notifyCompany(companyId, {
      type: 'exit',
      title: 'Sortie de stock enregistrée',
      message: `${product.name} : −${quantity} unité(s) (${reason}) — stock actuel ${qtyAfter}.`,
      productId: product.id,
      prefKey: 'exits',
      createdAt,
    });

    // Stock alerts when crossing a threshold
    if (qtyAfter === 0 && qtyBefore > 0) {
      notifyCompany(companyId, {
        type: 'out_of_stock',
        title: 'Rupture de stock',
        message: `« ${product.name} » est maintenant en rupture de stock (0 unité).`,
        productId: product.id,
        prefKey: 'out_of_stock',
        createdAt,
      });
    } else if (qtyAfter > 0 && qtyAfter <= product.alert_threshold && qtyBefore > product.alert_threshold) {
      notifyCompany(companyId, {
        type: 'low_stock',
        title: 'Stock faible',
        message: `« ${product.name} » a atteint son seuil d'alerte : ${qtyAfter} unité(s) restante(s) (seuil ${product.alert_threshold}).`,
        productId: product.id,
        prefKey: 'low_stock',
        createdAt,
      });
    }

    return { movement: getMovementWithMeta(movementId), product: db.prepare('SELECT * FROM products WHERE id = ?').get(product.id) };
  });
}

export function recordAdjustment({ companyId, userId, productId, newQuantity, reason, operationDate, comment, createdAt = nowIso() }) {
  const opDate = validateOperationDate(operationDate);
  return transactionWrapper(() => {
    const product = getActiveProduct(companyId, productId);
    const qtyBefore = product.quantity;
    const qtyAfter = newQuantity;
    if (qtyAfter === qtyBefore) {
      throw new HttpError(400, "La nouvelle quantité est identique à la quantité actuelle : aucun ajustement nécessaire.");
    }
    const diff = qtyAfter - qtyBefore;

    db.prepare('UPDATE products SET quantity = ?, updated_at = ? WHERE id = ?').run(qtyAfter, createdAt, product.id);
    const valueAfter = computeStockValue(companyId);
    const result = db
      .prepare(
        `INSERT INTO movements (company_id, product_id, type, quantity_change, qty_before, qty_after, unit_price,
           reason, reference, counterparty, comment, operation_date, user_id, stock_value_after, created_at)
         VALUES (?, ?, 'adjustment', ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?)`,
      )
      .run(
        companyId,
        product.id,
        diff,
        qtyBefore,
        qtyAfter,
        product.purchase_price,
        reason,
        comment || null,
        opDate,
        userId,
        valueAfter,
        createdAt,
      );
    const movementId = Number(result.lastInsertRowid);

    logActivity(
      companyId,
      userId,
      'adjustment',
      product.id,
      product.name,
      `Ajustement d'inventaire : ${qtyBefore} → ${qtyAfter} (${diff > 0 ? '+' : ''}${diff})`,
      createdAt,
    );

    if (qtyAfter === 0 && qtyBefore > 0) {
      notifyCompany(companyId, {
        type: 'out_of_stock',
        title: 'Rupture de stock',
        message: `« ${product.name} » est passé à 0 unité après ajustement.`,
        productId: product.id,
        prefKey: 'out_of_stock',
        createdAt,
      });
    } else if (qtyAfter > 0 && qtyAfter <= product.alert_threshold && (qtyBefore > product.alert_threshold || qtyBefore === 0)) {
      notifyCompany(companyId, {
        type: 'low_stock',
        title: 'Stock faible',
        message: `« ${product.name} » est sous le seuil d'alerte : ${qtyAfter} unité(s) (seuil ${product.alert_threshold}).`,
        productId: product.id,
        prefKey: 'low_stock',
        createdAt,
      });
    }

    return { movement: getMovementWithMeta(movementId), product: db.prepare('SELECT * FROM products WHERE id = ?').get(product.id) };
  });
}
