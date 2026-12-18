/**
 * StockPilot — API integration test suite.
 *
 * Spawns the real Express server against an isolated temporary SQLite database
 * (STOCKPILOT_DB + NODE_ENV=test + dedicated port) and exercises the complete
 * business flow: auth, tenant isolation, roles, stock movements, concurrency,
 * immutability, notifications, reports and dashboard consistency.
 *
 * Run with:  npm.cmd run test:api
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.TEST_PORT) || 3199;
const BASE = `http://127.0.0.1:${PORT}`;
const DB_FILE = path.join(__dirname, '.tmp-api-test.db');
const PGLITE_DIR = path.join(__dirname, '.tmp-api-test-pg');
const USE_PGLITE = process.env.STOCKPILOT_TEST_BACKEND === 'pglite';

/* ------------------------------ Tiny test harness ------------------------------ */
const results = [];
let currentSection = '';
function section(title) {
  currentSection = title;
  console.log(`\n\x1b[1m▸ ${title}\x1b[0m`);
}
async function step(name, fn) {
  try {
    await fn();
    results.push({ section: currentSection, name, ok: true });
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (error) {
    results.push({ section: currentSection, name, ok: false, error: error.message });
    console.log(`  \x1b[31m✗ ${name}\x1b[0m\n      ${error.message}`);
  }
}
function expectStatus(res, status, ctx = '') {
  if (res.status !== status) {
    throw new Error(`${ctx} — expected HTTP ${status}, got ${res.status}: ${JSON.stringify(res.data).slice(0, 400)}`);
  }
  return res.data;
}
function expectEq(actual, expected, label) {
  if (actual !== expected) throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function expectTrue(cond, label) {
  if (!cond) throw new Error(label);
}
function expectClose(actual, expected, label, tol = 0.02) {
  if (Math.abs(Number(actual) - Number(expected)) > tol) throw new Error(`${label}: expected ~${expected}, got ${actual}`);
}

/* --------------------------------- HTTP client --------------------------------- */
class Client {
  constructor() {
    this.cookie = '';
  }
  async request(method, urlPath, body, headers = {}) {
    const res = await fetch(`${BASE}${urlPath}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(this.cookie ? { Cookie: this.cookie } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of setCookies) {
      const pair = c.split(';')[0];
      const [name, value] = pair.split('=');
      if (name === 'sp_session') this.cookie = value ? `sp_session=${value}` : '';
    }
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: res.status, data, headers: res.headers };
  }
  get(p) { return this.request('GET', p); }
  post(p, b, h) { return this.request('POST', p, b ?? {}, h); }
  put(p, b) { return this.request('PUT', p, b ?? {}); }
  patch(p, b) { return this.request('PATCH', p, b ?? {}); }
  del(p) { return this.request('DELETE', p); }
}

/* ------------------------------ Server lifecycle ------------------------------ */
let child = null;
let serverLog = '';
function removeDbFiles() {
  for (const suffix of ['', '-wal', '-shm']) {
    try { fs.rmSync(DB_FILE + suffix, { force: true }); } catch { /* ignore */ }
  }
  try { fs.rmSync(PGLITE_DIR, { recursive: true, force: true }); } catch { /* ignore */ }
}
function startServer() {
  return new Promise((resolve, reject) => {
    child = spawn(process.execPath, ['server/index.js'], {
      cwd: ROOT,
      env: {
        ...process.env,
        PORT: String(PORT),
        NODE_ENV: 'test',
        EXPOSE_RESET_TOKEN: 'true',
        ...(USE_PGLITE ? { STOCKPILOT_PGLITE_DIR: PGLITE_DIR } : { STOCKPILOT_DB: DB_FILE }),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let buffer = '';
    const timer = setTimeout(
      () => reject(new Error(`Server start timeout. Log:\n${buffer}`)),
      USE_PGLITE ? 120000 : 20000,
    );
    const onData = (chunk) => {
      buffer += chunk.toString();
      serverLog += chunk.toString();
      if (buffer.includes('StockPilot API pr')) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', (c) => { buffer += c.toString(); serverLog += c.toString(); });
    child.on('exit', (code) => {
      clearTimeout(timer);
      if (!buffer.includes('StockPilot API pr')) reject(new Error(`Server exited (code ${code}). Log:\n${buffer}`));
    });
  });
}
function stopServer() {
  return new Promise((resolve) => {
    const target = child;
    if (!target || target.exitCode !== null || target.signalCode !== null) return resolve();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(killTimer);
      setTimeout(resolve, 250);
    };
    const killTimer = setTimeout(() => {
      if (finished) return;
      try { target.kill('SIGKILL'); } catch { /* ignore */ }
      finish();
    }, 3000);
    target.once('exit', finish);
    try { target.kill(); } catch { finish(); }
  });
}

/* ---------------------------------- Helpers ---------------------------------- */
const pad = (n) => String(n).padStart(2, '0');
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgoKey = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return dateKey(d); };
const today = dateKey(new Date());

const S = {};
const A = new Client();
const B = new Client();
let M = new Client();

const createProduct = (client, overrides) =>
  client.post('/api/products', {
    name: 'Produit de test',
    sku: `SKU-${Math.random().toString(36).slice(2, 9).toUpperCase()}`,
    category_id: S.catA,
    supplier_id: S.supA,
    purchase_price: 1000,
    sale_price: 1500,
    quantity: 10,
    alert_threshold: 4,
    location: 'Rayon test',
    description: 'Produit créé par la suite de tests',
    ...overrides,
  });

function checkChain(movements, expectedQty, label) {
  const asc = [...movements].sort((a, b) => a.id - b.id);
  expectTrue(asc.length > 0, `${label}: no movements`);
  expectEq(asc[0].qty_before, 0, `${label}: first movement qty_before`);
  for (let i = 1; i < asc.length; i += 1) {
    expectEq(asc[i].qty_before, asc[i - 1].qty_after, `${label}: qty_before chain at movement ${asc[i].id}`);
  }
  for (const m of asc) {
    expectTrue(m.qty_after >= 0 && m.qty_before >= 0, `${label}: negative stock around movement ${m.id}`);
    expectEq(m.quantity_change, m.qty_after - m.qty_before, `${label}: quantity_change cohérent ${m.id}`);
  }
  expectEq(asc[asc.length - 1].qty_after, expectedQty, `${label}: final qty_after`);
  return asc;
}

async function main() {
  removeDbFiles();
  try {
    await startServer();
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
    return;
  }

  /* ============================== 1. Boot & auth ============================== */
  section('1. Démarrage, authentification et sécurité de base');
  await step('GET /api/health répond ok', async () => {
    const res = await new Client().get('/api/health');
    const data = expectStatus(res, 200);
    expectEq(data.ok, true, 'health.ok');
    const h = res.headers;
    expectEq(h.get('x-content-type-options'), 'nosniff', 'nosniff header');
    expectEq(h.get('x-frame-options'), 'DENY', 'frame header');
    expectTrue(!h.get('x-powered-by'), 'x-powered-by should be disabled');
  });
  await step('Un utilisateur non connecté est rejeté (401)', async () => {
    expectStatus(await new Client().get('/api/auth/me'), 401);
    expectStatus(await new Client().get('/api/products'), 401);
    expectStatus(await new Client().get('/api/dashboard'), 401);
  });
  await step('Inscription de l’entreprise A (admin) + catégories par défaut', async () => {
    const res = await A.post('/api/auth/register', {
      companyName: 'Boutique Alpha', name: 'Alice Admin', email: 'alice@alpha.test', password: 'Admin123!',
    });
    const data = expectStatus(res, 201);
    expectEq(data.user.role, 'admin', 'role');
    expectEq(data.company.currency, 'FCFA', 'default currency');
    expectTrue(A.cookie.startsWith('sp_session='), 'session cookie not set');
    expectEq(data.user.notif_prefs.low_stock, true, 'default notif prefs');
    const me = expectStatus(await A.get('/api/auth/me'), 200);
    S.adminA = me.user;
    S.companyA = me.company;
    const cats = expectStatus(await A.get('/api/categories'), 200).categories;
    expectEq(cats.length, 6, 'default categories count for new company');
  });
  await step('Inscription de l’entreprise B (autre société)', async () => {
    const data = expectStatus(
      await B.post('/api/auth/register', { companyName: 'Boutique Beta', name: 'Bob Admin', email: 'bob@beta.test', password: 'Admin123!' }),
      201,
    );
    S.adminB = data.user;
    expectTrue(S.adminB.company_id !== S.adminA.company_id, 'companies must be distinct');
  });
  await step('E-mail déjà utilisé refusé (409) et mot de passe faible refusé (400)', async () => {
    expectStatus(await new Client().post('/api/auth/register', { companyName: 'Doublon', name: 'X Y', email: 'alice@alpha.test', password: 'Admin123!' }), 409);
    expectStatus(await new Client().post('/api/auth/register', { companyName: 'Faible', name: 'X Y', email: 'faible@test.local', password: 'abcdefgh' }), 400);
    expectStatus(await new Client().post('/api/auth/register', { companyName: 'Faible', name: 'X Y', email: 'faible@test.local', password: 'court1' }), 400);
  });
  await step('Requête mutante d’une origine étrangère refusée (403)', async () => {
    const res = await A.post('/api/categories', { name: 'CSRF' }, { Origin: 'https://evil.example' });
    expectStatus(res, 403);
  });
  await step('Mauvais identifiants refusés (401)', async () => {
    expectStatus(await new Client().post('/api/auth/login', { email: 'alice@alpha.test', password: 'Mauvais123!' }), 401);
    expectStatus(await new Client().post('/api/auth/login', { email: 'inconnu@test.local', password: 'Admin123!' }), 401);
  });

  /* ========================= 2. Référentiel & produits ======================== */
  section('2. Catégories, fournisseurs et produits');
  await step('Création catégorie + doublon refusé + couleur invalide refusée', async () => {
    const data = expectStatus(await A.post('/api/categories', { name: 'Gadgets test', description: 'Catégorie de test', color: '#2F6BFF' }), 201);
    S.catA = data.category.id;
    expectStatus(await A.post('/api/categories', { name: 'gadgets TEST', color: '#123456' }), 409);
    expectStatus(await A.post('/api/categories', { name: 'Couleur', color: 'rouge' }), 400);
    const listB = expectStatus(await B.get('/api/categories'), 200).categories;
    expectTrue(!listB.some((c) => c.id === S.catA), 'la catégorie de A ne doit pas apparaître chez B');
  });
  await step('Création fournisseur + validation e-mail', async () => {
    const data = expectStatus(await A.post('/api/suppliers', {
      name: 'Koffi Fournisseur', company_name: 'Koffi Import SARL', phone: '+229 01 90 00 00 01', email: 'koffi@import.test', address: 'Cotonou', notes: 'Fournisseur de test',
    }), 201);
    S.supA = data.supplier.id;
    expectStatus(await A.post('/api/suppliers', { name: 'Bad', email: 'pas-un-email' }), 400);
    const dataB = expectStatus(await B.post('/api/suppliers', { name: 'Fournisseur Beta', company_name: 'Beta Supply' }), 201);
    S.supB = dataB.supplier.id;
  });
  await step('Création produit A avec stock initial (10 unités) et mouvement initial', async () => {
    const res = await createProduct(A, {
      name: 'Produit A — Écouteurs test', sku: 'SKU-PROD-A', purchase_price: 1000, sale_price: 1500, quantity: 10, alert_threshold: 4,
    });
    const data = expectStatus(res, 201, 'create product A');
    S.prodA = data.product;
    expectEq(data.product.quantity, 10, 'quantité initiale');
    expectEq(data.product.stock_status, 'ok', 'stock_status');
    expectEq(data.product.stock_value, 10000, 'stock_value');
    expectEq(data.product.margin, 500, 'margin');
    const detail = expectStatus(await A.get(`/api/products/${S.prodA.id}`), 200);
    expectEq(detail.movements.length, 1, 'un mouvement initial');
    expectEq(detail.movements[0].type, 'initial', 'type du mouvement initial');
    expectEq(detail.movements[0].qty_after, 10, 'qty_after initial');
  });
  await step('SKU unique par entreprise : doublon refusé chez A (409), autorisé chez B', async () => {
    expectStatus(await createProduct(A, { name: 'Doublon SKU', sku: 'SKU-PROD-A' }), 409);
    const dataB = expectStatus(await createProduct(B, {
      name: 'Produit B — Beta', sku: 'SKU-PROD-A', category_id: expectStatus(await B.get('/api/categories'), 200).categories[0].id, supplier_id: S.supB,
      purchase_price: 1000, sale_price: 1500, quantity: 5, alert_threshold: 2,
    }), 201);
    S.prodB = dataB.product;
    expectEq(S.prodB.sku, 'SKU-PROD-A', 'même SKU dans une autre entreprise');
  });
  await step('Validations produit : prix négatif, quantité négative, nom vide → 400', async () => {
    expectStatus(await createProduct(A, { name: 'Prix négatif', purchase_price: -5 }), 400);
    expectStatus(await createProduct(A, { name: 'Qté négative', quantity: -1 }), 400);
    expectStatus(await createProduct(A, { name: 'A', sku: 'SKU-X' }), 400);
    expectStatus(await createProduct(A, { name: 'Sans catégorie', category_id: 999999 }), 400);
    expectStatus(await createProduct(A, { name: 'Image invalide', image: 'javascript:alert(1)' }), 400);
  });

  /* ======================= 3. Scénario clé : entrée / sortie ================== */
  section('3. Scénario clé : modification, entrée +20, sortie −5, refus de sur-sortie');
  await step('Modification du produit : nom, prix de vente et prix d’achat (réévaluation)', async () => {
    const data = expectStatus(await A.put(`/api/products/${S.prodA.id}`, {
      name: 'Produit A — Écouteurs Bluetooth', sale_price: 1600, purchase_price: 1100,
    }), 200);
    S.prodA = data.product;
    expectEq(data.product.name, 'Produit A — Écouteurs Bluetooth', 'nom modifié');
    expectEq(data.product.sale_price, 1600, 'prix de vente modifié');
    expectEq(data.product.purchase_price, 1100, 'prix d’achat modifié');
    expectEq(data.product.stock_value, 11000, 'valeur du stock après réévaluation');
    const hist = expectStatus(await A.get(`/api/products/${S.prodA.id}`), 200).movements;
    const reval = hist.find((m) => m.type === 'revaluation');
    expectTrue(Boolean(reval), 'mouvement de réévaluation manquant');
    expectEq(reval.quantity_change, 0, 'réévaluation quantité nulle');
    expectEq(reval.qty_before, 10, 'réévaluation qty_before');
    expectEq(reval.qty_after, 10, 'réévaluation qty_after');
  });
  await step('Entrée de +20 unités à 1200 FCFA : stock 30, coût moyen pondéré 1166,6667', async () => {
    const data = expectStatus(await A.post('/api/movements/entry', {
      product_id: S.prodA.id, quantity: 20, supplier_id: S.supA, unit_price: 1200,
      operation_date: today, reference: 'BL-2026-001', comment: 'Réassort de test',
    }), 201, 'entry +20');
    expectEq(data.movement.type, 'entry', 'type');
    expectEq(data.movement.quantity_change, 20, 'quantity_change');
    expectEq(data.movement.qty_before, 10, 'qty_before');
    expectEq(data.movement.qty_after, 30, 'qty_after');
    expectEq(data.movement.unit_price, 1200, 'unit_price du mouvement');
    expectEq(data.product.quantity, 30, 'quantité produit');
    expectClose(data.product.purchase_price, 1166.6667, 'coût moyen pondéré', 0.001);
    expectClose(data.product.stock_value, 35000, 'valeur du stock après entrée');
    S.movEntryId = data.movement.id;
  });
  await step('Entrée invalide : quantité 0, fournisseur d’une autre société, date future → 400', async () => {
    expectStatus(await A.post('/api/movements/entry', { product_id: S.prodA.id, quantity: 0, supplier_id: S.supA, unit_price: 1200 }), 400);
    expectStatus(await A.post('/api/movements/entry', { product_id: S.prodA.id, quantity: 5, supplier_id: S.supB, unit_price: 1200 }), 400);
    expectStatus(await A.post('/api/movements/entry', { product_id: S.prodA.id, quantity: 5, supplier_id: S.supA, unit_price: 1200, operation_date: daysAgoKey(-3) }), 400);
    expectStatus(await A.post('/api/movements/entry', { product_id: S.prodA.id, quantity: 5, unit_price: 1200 }), 400);
  });
  await step('Sortie de 5 unités (motif Vente) : stock 25, valeur 29 166,67', async () => {
    const data = expectStatus(await A.post('/api/movements/exit', {
      product_id: S.prodA.id, quantity: 5, reason: 'Vente', counterparty: 'Client test', operation_date: today, comment: 'Vente de test',
    }), 201, 'exit 5');
    expectEq(data.movement.type, 'exit', 'type');
    expectEq(data.movement.quantity_change, -5, 'quantity_change');
    expectEq(data.movement.qty_before, 30, 'qty_before');
    expectEq(data.movement.qty_after, 25, 'qty_after');
    expectEq(data.product.quantity, 25, 'quantité produit');
    expectClose(data.product.stock_value, 29166.67, 'valeur du stock après sortie');
    S.movExitId = data.movement.id;
  });
  await step('Sortie supérieure au stock refusée (409) sans aucun effet', async () => {
    const before = expectStatus(await A.get(`/api/products/${S.prodA.id}`), 200);
    const res = await A.post('/api/movements/exit', { product_id: S.prodA.id, quantity: 999, reason: 'Vente' });
    const err = expectStatus(res, 409, 'sur-sortie');
    expectTrue(/insuffisant|rupture/i.test(err.error || ''), 'message d’erreur explicite attendu');
    const after = expectStatus(await A.get(`/api/products/${S.prodA.id}`), 200);
    expectEq(after.product.quantity, 25, 'quantité inchangée après refus');
    expectEq(after.movements.length, before.movements.length, 'aucun mouvement créé après refus');
    expectClose(after.product.stock_value, 29166.67, 'valeur inchangée');
  });
  await step('Sortie invalide : motif inconnu, quantité nulle, quantité négative → 400', async () => {
    expectStatus(await A.post('/api/movements/exit', { product_id: S.prodA.id, quantity: 1, reason: 'Motif bidon' }), 400);
    expectStatus(await A.post('/api/movements/exit', { product_id: S.prodA.id, quantity: 0, reason: 'Vente' }), 400);
    expectStatus(await A.post('/api/movements/exit', { product_id: S.prodA.id, quantity: -3, reason: 'Vente' }), 400);
  });
  await step('Tableau de bord mis à jour : 1 produit, 25 unités, valeur 29 166,67, 3 mouvements', async () => {
    const d = expectStatus(await A.get('/api/dashboard?period=today'), 200);
    expectEq(d.stats.total_products, 1, 'total_products');
    expectEq(d.stats.active_units, 25, 'active_units');
    expectClose(d.stats.total_value, 29166.67, 'total_value');
    expectClose(d.stats.active_value, 29166.67, 'active_value');
    expectEq(d.stats.low_stock, 0, 'low_stock');
    expectEq(d.stats.out_of_stock, 0, 'out_of_stock');
    expectEq(d.stats.movements_period, 3, 'movements_period (hors réévaluation)');
    expectEq(d.stats.movements_total, 3, 'movements_total');
    expectEq(d.alerts.length, 0, 'aucune alerte');
    const acts = d.recentActivities.map((a) => a.type);
    expectTrue(acts.includes('entry') && acts.includes('exit') && acts.includes('product_updated'), 'activités récentes entry/exit/update');
    // Pour la période « aujourd'hui », les buckets sont des tranches de 4 h (h0…h5)
    expectEq(d.charts.entriesExits.length, 6, 'six tranches horaires');
    expectEq(d.charts.entriesExits.reduce((s, b) => s + b.entries, 0), 20, 'chart entries du jour');
    expectEq(d.charts.entriesExits.reduce((s, b) => s + b.exits, 0), 5, 'chart exits du jour');
    expectEq(d.charts.categoryDistribution.find((c) => c.name === 'Gadgets test')?.value, 29166.67, 'répartition catégorie');
    const lastVal = d.charts.stockValue[d.charts.stockValue.length - 1];
    expectClose(lastVal.value, 29166.67, 'dernier point valeur du stock');
  });
  await step('Historique complet et filtrable : 4 mouvements tracés pour le produit', async () => {
    const res = expectStatus(await A.get(`/api/movements?product_id=${S.prodA.id}&limit=50`), 200);
    expectEq(res.pagination.total, 4, 'total mouvements');
    const types = res.items.map((m) => m.type).sort();
    expectEq(JSON.stringify(types), JSON.stringify(['entry', 'exit', 'initial', 'revaluation']), 'types présents');
    checkChain(res.items, 25, 'Produit A');
    for (const m of res.items) {
      expectEq(m.user_name, 'Alice Admin', 'utilisateur tracé');
      expectTrue(typeof m.stock_value_after === 'number', 'stock_value_after présent');
    }
    const onlyEntries = expectStatus(await A.get(`/api/movements?type=entry&product_id=${S.prodA.id}`), 200);
    expectEq(onlyEntries.pagination.total, 1, 'filtre type=entry');
    const onlyExits = expectStatus(await A.get(`/api/movements?type=exit&product_id=${S.prodA.id}`), 200);
    expectEq(onlyExits.pagination.total, 1, 'filtre type=exit');
    expectEq(onlyExits.items[0].counterparty, 'Client test', 'contrepartie de sortie');
    const search = expectStatus(await A.get('/api/movements?search=BL-2026-001'), 200);
    expectEq(search.pagination.total, 1, 'recherche référence');
    expectEq(search.items[0].type, 'entry', 'résultat recherche');
    const dated = expectStatus(await A.get(`/api/movements?from=${today}&to=${today}`), 200);
    expectEq(dated.pagination.total, 4, 'filtre date du jour');
    const past = expectStatus(await A.get(`/api/movements?to=${daysAgoKey(2)}`), 200);
    expectEq(past.pagination.total, 0, 'filtre date passée');
    const paged = expectStatus(await A.get('/api/movements?limit=2&page=2'), 200);
    expectEq(paged.items.length, 2, 'pagination page 2');
    expectEq(paged.pagination.pages, 2, 'nombre de pages');
  });
  await step('Immuabilité : PUT / PATCH / DELETE sur un mouvement → 405, données inchangées', async () => {
    const id = S.movExitId;
    expectStatus(await A.put(`/api/movements/${id}`, { quantity_change: -1, reason: 'Triche' }), 405);
    expectStatus(await A.patch(`/api/movements/${id}`, { reason: 'Triche' }), 405);
    expectStatus(await A.del(`/api/movements/${id}`), 405);
    const res = expectStatus(await A.get(`/api/movements?product_id=${S.prodA.id}&type=exit`), 200);
    expectEq(res.pagination.total, 1, 'toujours une seule sortie');
    expectEq(res.items[0].quantity_change, -5, 'mouvement intact');
    const dash = expectStatus(await A.get('/api/dashboard?period=today'), 200);
    expectEq(dash.stats.active_units, 25, 'stock inchangé');
  });

  /* ====================== 4. Archivage, suppression, référentiels ============= */
  section('4. Archivage, suppression protégée et référentiels');
  await step('Préparation : produits D (archivage, 5 u.) et E (rupture, 0 u.)', async () => {
    S.prodD = expectStatus(await createProduct(A, {
      name: 'Produit D — Archivage', sku: 'SKU-PROD-D', purchase_price: 500, sale_price: 800, quantity: 5, alert_threshold: 2,
    }), 201).product;
    S.prodE = expectStatus(await createProduct(A, {
      name: 'Produit E — Rupture test', sku: 'SKU-PROD-E', purchase_price: 300, sale_price: 500, quantity: 0, alert_threshold: 3, supplier_id: null,
    }), 201).product;
  });
  await step('Suppression d’une catégorie ou d’un fournisseur utilisés refusée (409)', async () => {
    expectStatus(await A.del(`/api/categories/${S.catA}`), 409);
    expectStatus(await A.del(`/api/suppliers/${S.supA}`), 409);
    const cat = expectStatus(await A.post('/api/categories', { name: 'Catégorie vide' }), 201).category;
    expectStatus(await A.del(`/api/categories/${cat.id}`), 200);
    const sup = expectStatus(await A.post('/api/suppliers', { name: 'Fournisseur vide' }), 201).supplier;
    expectStatus(await A.del(`/api/suppliers/${sup.id}`), 200);
    expectStatus(await A.del(`/api/categories/${S.catA}`), 409);
  });
  await step('Produit D archivé : opérations bloquées, exclu des actifs, stock toujours valorisé', async () => {
    const arch = expectStatus(await A.post(`/api/products/${S.prodD.id}/archive`), 200);
    expectEq(arch.action, 'archived', 'action archive');
    expectStatus(await A.post(`/api/products/${S.prodD.id}/archive`), 400);
    expectStatus(await A.post('/api/movements/entry', { product_id: S.prodD.id, quantity: 1, supplier_id: S.supA, unit_price: 500 }), 409);
    expectStatus(await A.post('/api/movements/exit', { product_id: S.prodD.id, quantity: 1, reason: 'Vente' }), 409);
    expectStatus(await A.post('/api/movements/adjustment', { product_id: S.prodD.id, new_quantity: 9, reason: 'Test archivé' }), 409);
    expectStatus(await A.put(`/api/products/${S.prodD.id}`, { name: 'Interdit' }), 409);
    const opts = expectStatus(await A.get('/api/products/options'), 200).products;
    expectTrue(!opts.some((p) => p.id === S.prodD.id), 'produit archivé absent des options');
    const archived = expectStatus(await A.get('/api/products?status=archived&limit=50'), 200);
    expectTrue(archived.items.some((p) => p.id === S.prodD.id), 'produit archivé consultable');
    expectEq(archived.items.find((p) => p.id === S.prodD.id).stock_status, 'archived', 'stock_status archived');
    const d = expectStatus(await A.get('/api/dashboard'), 200);
    expectEq(d.stats.total_products, 2, 'actifs = A + E');
    expectEq(d.stats.archived_products, 1, 'archived_products');
    expectEq(d.stats.out_of_stock, 1, 'E en rupture');
    expectClose(d.stats.total_value, 31666.67, 'valeur totale incluant le stock archivé de D');
    expectEq(d.stats.active_value, 29166.67, 'valeur active hors D');
    const counts = expectStatus(await A.get('/api/products?status=all&limit=50'), 200).counts;
    expectEq(counts.active, 2, 'counts.active');
    expectEq(counts.archived, 1, 'counts.archived');
  });
  await step('Produit E archivé puis supprimé définitivement (aucun mouvement) ; D restauré', async () => {
    expectStatus(await A.post(`/api/products/${S.prodE.id}/archive`), 200);
    const d1 = expectStatus(await A.get('/api/dashboard'), 200);
    expectEq(d1.stats.out_of_stock, 0, 'rupture archivée exclue des alertes');
    expectEq(d1.stats.archived_products, 2, 'deux archivés');
    const del = expectStatus(await A.del(`/api/products/${S.prodE.id}`), 200);
    expectEq(del.action, 'deleted', 'suppression définitive sans mouvement');
    expectStatus(await A.get(`/api/products/${S.prodE.id}`), 404);
    const delD = expectStatus(await A.del(`/api/products/${S.prodD.id}`), 200);
    expectEq(delD.action, 'archived', 'suppression avec mouvements = archivage');
    const restore = expectStatus(await A.post(`/api/products/${S.prodD.id}/restore`), 200);
    expectEq(restore.action, 'restored', 'restauration');
    expectStatus(await A.post(`/api/products/${S.prodD.id}/restore`), 400);
    const d2 = expectStatus(await A.get('/api/dashboard'), 200);
    expectEq(d2.stats.total_products, 2, 'A + D actifs');
    expectEq(d2.stats.archived_products, 0, 'aucun archivé');
  });

  /* =================== 5. Ajustements, seuils et notifications =============== */
  section('5. Ajustements d’inventaire, alertes de seuil et notifications');
  await step('Ajustement admin 25 → 4 : écart −21 tracé et notification « stock faible »', async () => {
    expectStatus(await A.post('/api/movements/adjustment', { product_id: S.prodA.id, new_quantity: 4, reason: 'Inventaire physique' }), 201);
    expectStatus(await A.post('/api/movements/adjustment', { product_id: S.prodA.id, new_quantity: 4, reason: 'Aucun changement' }), 400);
    const detail = expectStatus(await A.get(`/api/products/${S.prodA.id}`), 200);
    expectEq(detail.product.quantity, 4, 'quantité après ajustement');
    expectEq(detail.product.stock_status, 'low', 'stock_status low');
    const adj = detail.movements.find((m) => m.type === 'adjustment');
    expectEq(adj.quantity_change, -21, 'écart ajustement');
    expectEq(adj.qty_before, 25, 'qty_before ajustement');
    expectEq(adj.qty_after, 4, 'qty_after ajustement');
    expectEq(adj.user_name, 'Alice Admin', 'utilisateur ajustement');
    const dash = expectStatus(await A.get('/api/dashboard'), 200);
    expectEq(dash.stats.low_stock, 1, 'low_stock');
    expectEq(dash.stats.out_of_stock, 0, 'out_of_stock');
    expectEq(dash.alerts.length, 1, 'une alerte');
    expectEq(dash.alerts[0].status, 'low', 'alerte low');
    const notifs = expectStatus(await A.get('/api/notifications?limit=60'), 200);
    const low = notifs.items.find((n) => n.type === 'low_stock' && n.product_id === S.prodA.id);
    expectTrue(Boolean(low), 'notification low_stock manquante');
    expectTrue(/seuil/i.test(low.message), 'message de seuil explicite');
  });
  await step('Sortie des 4 dernières unités : rupture, notification et nouvelle sortie refusée', async () => {
    expectStatus(await A.post('/api/movements/exit', { product_id: S.prodA.id, quantity: 4, reason: 'Vente' }), 201);
    expectStatus(await A.post('/api/movements/exit', { product_id: S.prodA.id, quantity: 1, reason: 'Vente' }), 409);
    const dash = expectStatus(await A.get('/api/dashboard'), 200);
    expectEq(dash.stats.low_stock, 0, 'low_stock');
    expectEq(dash.stats.out_of_stock, 1, 'out_of_stock');
    expectEq(dash.alerts[0].status, 'out', 'alerte out');
    const notifs = expectStatus(await A.get('/api/notifications?limit=60'), 200);
    const out = notifs.items.find((n) => n.type === 'out_of_stock' && n.product_id === S.prodA.id);
    expectTrue(Boolean(out), 'notification out_of_stock manquante');
    // 5 pour le produit A (1 entrée, 2 sorties, 1 faible, 1 rupture) + 1 à la création du produit E (rupture)
    expectEq(notifs.unread, 6, 'six notifications non lues avant le réapprovisionnement');
    expectEq(notifs.items.filter((n) => n.type === 'entry').length, 1, 'une notification d’entrée');
    expectEq(notifs.items.filter((n) => n.type === 'exit').length, 2, 'deux notifications de sortie');
  });
  await step('Réapprovisionnement de 6 unités : sortie de rupture, stock sain', async () => {
    expectStatus(await A.post('/api/movements/entry', { product_id: S.prodA.id, quantity: 6, supplier_id: S.supA, unit_price: 1200 }), 201);
    const p = expectStatus(await A.get(`/api/products/${S.prodA.id}`), 200).product;
    expectEq(p.quantity, 6, 'quantité');
    expectEq(p.stock_status, 'ok', 'stock_status ok');
    expectClose(p.purchase_price, 1200, 'coût moyen après rupture');
    expectClose(p.stock_value, 7200, 'valeur produit A');
    const dash = expectStatus(await A.get('/api/dashboard'), 200);
    expectEq(dash.stats.low_stock, 0, 'low_stock');
    expectEq(dash.stats.out_of_stock, 0, 'out_of_stock');
  });
  await step('Notifications : lecture, pagination, marquage et isolation par utilisateur', async () => {
    const list = expectStatus(await A.get('/api/notifications?limit=3'), 200);
    expectEq(list.items.length, 3, 'limite de pagination');
    expectEq(list.unread, 7, 'unread après le réapprovisionnement (6 + 1 entrée)');
    const one = expectStatus(await A.post(`/api/notifications/${list.items[0].id}/read`), 200);
    expectEq(one.unread, 6, 'unread après lecture');
    expectStatus(await A.post('/api/notifications/999999/read'), 404);
    const all = expectStatus(await A.post('/api/notifications/read-all'), 200);
    expectEq(all.unread, 0, 'unread après tout lire');
    const after = expectStatus(await A.get('/api/notifications?limit=60'), 200);
    expectTrue(after.items.every((n) => n.is_read === true), 'toutes les notifications sont lues');
    const notifsB = expectStatus(await B.get('/api/notifications'), 200);
    expectEq(notifsB.items.length, 0, 'B ne reçoit aucune notification de A');
  });

  /* ============================== 6. Rapports ================================= */
  section('6. Rapports (8 types) et cohérence des données');
  await step('Les 8 rapports répondent avec la structure attendue', async () => {
    const q = `from=${daysAgoKey(6)}&to=${today}`;
    const overview = expectStatus(await A.get(`/api/reports/overview?${q}`), 200);
    expectEq(overview.type, 'overview', 'type');
    expectEq(overview.products.length, 2, 'produits actifs');
    expectEq(overview.summary.total_units, 11, 'unités totales (A 6 + D 5)');
    const dash = expectStatus(await A.get('/api/dashboard'), 200);
    expectClose(overview.summary.total_value, dash.stats.total_value, 'overview.total_value = dashboard.total_value');
    expectEq(overview.summary.total_value, 9700, 'valeur : A 6 × 1200 (7200) + D 5 × 500 (2500)');

    const valuation = expectStatus(await A.get(`/api/reports/valuation?${q}`), 200);
    expectClose(valuation.summary.total_value, dash.stats.total_value, 'valuation.total_value');
    expectTrue(Array.isArray(valuation.by_category) && valuation.by_category.length >= 1, 'by_category');
    expectClose(valuation.by_category.reduce((s, c) => s + c.value, 0), valuation.summary.total_value, 'somme catégories');

    const low = expectStatus(await A.get(`/api/reports/low_stock?${q}`), 200);
    expectEq(low.products.length, 0, 'aucun produit en stock faible');
    const out = expectStatus(await A.get(`/api/reports/out_of_stock?${q}`), 200);
    expectEq(out.products.length, 0, 'aucun produit en rupture');
    const entries = expectStatus(await A.get(`/api/reports/entries?${q}`), 200);
    expectTrue(entries.items.length === 2, 'deux entrées (20 et 6)');
    expectTrue(entries.items.every((m) => m.product_name && m.quantity > 0), 'lignes entrées complètes');
    expectEq(entries.summary.total_units, 26, 'unités entrées');
    expectClose(entries.summary.total_value, 20 * 1200 + 6 * 1200, 'valeur des entrées');
    const exits = expectStatus(await A.get(`/api/reports/exits?${q}`), 200);
    expectEq(exits.items.length, 2, 'deux sorties (5 et 4)');
    expectEq(exits.summary.total_units, 9, 'unités sorties');
    const top = expectStatus(await A.get(`/api/reports/top_movements?${q}`), 200);
    expectEq(top.items.length, 1, 'seul le produit A a des entrées/sorties/ajustements');
    expectEq(top.items[0].sku, 'SKU-PROD-A', 'produit A en tête');
    expectEq(top.items[0].entries, 26, 'top : entrées A');
    expectEq(top.items[0].exits, 9, 'top : sorties A');
    expectEq(top.items[0].total_quantity, 35, 'top : quantité mouvementée');
    const evo = expectStatus(await A.get(`/api/reports/evolution?${q}`), 200);
    expectEq(evo.series.length, 7, 'sept buckets journaliers');
    expectTrue(evo.series.every((b) => typeof b.entries === 'number' && typeof b.value === 'number'), 'buckets complets');
    expectEq(evo.summary.total_entries, 26, 'evolution total entrées');
    expectEq(evo.summary.total_exits, 9, 'evolution total sorties');
    expectClose(evo.series[evo.series.length - 1].value, dash.stats.total_value, 'valeur finale évolution');
    expectStatus(await A.get('/api/reports/inconnu'), 404);
  });
  await step('Rapports stock faible / rupture reflètent les seuils après nouvel ajustement', async () => {
    expectStatus(await A.post('/api/movements/adjustment', { product_id: S.prodD.id, new_quantity: 2, reason: 'Inventaire D' }), 201);
    const low = expectStatus(await A.get(`/api/reports/low_stock?from=${today}&to=${today}`), 200);
    expectEq(low.products.length, 1, 'un produit en stock faible');
    expectEq(low.products[0].id, S.prodD.id, 'produit D');
    expectEq(low.products[0].missing_quantity, 0, 'seuil atteint: manque 0 pour revenir au seuil');
    expectEq(low.summary.count, 1, 'summary.count');
    const dash = expectStatus(await A.get('/api/dashboard'), 200);
    expectEq(dash.stats.low_stock, 1, 'dashboard low_stock');
    const top = expectStatus(await A.get(`/api/reports/top_movements?from=${today}&to=${today}`), 200);
    expectTrue(top.items.some((p) => p.id === S.prodD.id), 'D présent dans le top');
    expectStatus(await A.post('/api/movements/adjustment', { product_id: S.prodD.id, new_quantity: 5, reason: 'Retour stock initial D' }), 201);
  });

  /* ========================= 7. Équipe, rôles, préférences ==================== */
  section('7. Équipe, rôles, permissions et préférences de notification');
  await step('Admin crée un gestionnaire ; doublons et rôles invalides refusés', async () => {
    const data = expectStatus(await A.post('/api/users', {
      name: 'Gestionnaire Test', email: 'manager@alpha.test', password: 'Manager123!', role: 'manager',
    }), 201);
    S.manager = data.user;
    expectEq(data.user.role, 'manager', 'rôle créé');
    expectStatus(await A.post('/api/users', { name: 'Doublon', email: 'manager@alpha.test', password: 'Manager123!', role: 'manager' }), 409);
    expectStatus(await A.post('/api/users', { name: 'Faible', email: 'faible@alpha.test', password: 'motdepasse', role: 'manager' }), 400);
    expectStatus(await A.post('/api/users', { name: 'Rôle invalide', email: 'role@alpha.test', password: 'Manager123!', role: 'superadmin' }), 400);
    const login = expectStatus(await M.post('/api/auth/login', { email: 'manager@alpha.test', password: 'Manager123!' }), 200);
    expectEq(login.user.role, 'manager', 'connexion gestionnaire');
    expectEq(login.user.company_id, S.adminA.company_id, 'même entreprise');
  });
  await step('Le gestionnaire peut consulter et enregistrer entrées/sorties', async () => {
    for (const url of ['/api/auth/me', '/api/products', '/api/products/options', '/api/categories', '/api/suppliers', '/api/movements', '/api/dashboard', '/api/reports/overview', '/api/notifications', '/api/users', '/api/search?q=Produit', `/api/suppliers/${S.supA}`, `/api/products/${S.prodA.id}`]) {
      expectStatus(await M.get(url), 200, `GET ${url} par le gestionnaire`);
    }
    const entry = expectStatus(await M.post('/api/movements/entry', { product_id: S.prodD.id, quantity: 5, supplier_id: S.supA, unit_price: 500, reference: 'BL-GEST' }), 201);
    expectEq(entry.product.quantity, 10, 'D après entrée gestionnaire');
    expectEq(entry.movement.user_name, 'Gestionnaire Test', 'auteur de l’entrée');
    const exit = expectStatus(await M.post('/api/movements/exit', { product_id: S.prodD.id, quantity: 2, reason: 'Utilisation interne' }), 201);
    expectEq(exit.product.quantity, 8, 'D après sortie gestionnaire');
    expectStatus(await M.post('/api/movements/exit', { product_id: S.prodD.id, quantity: 99, reason: 'Vente' }), 409);
  });
  await step('Le gestionnaire est refusé (403) sur toutes les actions d’administration', async () => {
    const forbidden = [
      ['POST', '/api/products', { name: 'Interdit', sku: 'SKU-NO', category_id: S.catA, purchase_price: 10, sale_price: 20, quantity: 1, alert_threshold: 1 }],
      ['PUT', `/api/products/${S.prodA.id}`, { name: 'Interdit' }],
      ['POST', `/api/products/${S.prodA.id}/archive`, {}],
      ['POST', `/api/products/${S.prodA.id}/restore`, {}],
      ['DELETE', `/api/products/${S.prodA.id}`, undefined],
      ['POST', '/api/categories', { name: 'Interdite' }],
      ['PATCH', `/api/categories/${S.catA}`, { name: 'Interdite' }],
      ['DELETE', `/api/categories/${S.catA}`, undefined],
      ['POST', '/api/suppliers', { name: 'Interdit SARL' }],
      ['PATCH', `/api/suppliers/${S.supA}`, { name: 'Interdit' }],
      ['DELETE', `/api/suppliers/${S.supA}`, undefined],
      ['POST', '/api/movements/adjustment', { product_id: S.prodA.id, new_quantity: 50, reason: 'Interdit' }],
      ['PUT', '/api/company', { name: 'Interdit', currency: 'EUR' }],
      ['POST', '/api/users', { name: 'Interdit', email: 'interdit@alpha.test', password: 'Manager123!', role: 'admin' }],
      ['PATCH', `/api/users/${S.manager.id}`, { role: 'admin' }],
      ['PATCH', `/api/users/${S.adminA.id}`, { active: false }],
    ];
    for (const [method, url, body] of forbidden) {
      const res = await M.request(method, url, body);
      expectStatus(res, 403, `${method} ${url} par le gestionnaire`);
    }
    // L'état n'a pas changé
    const me = expectStatus(await A.get('/api/auth/me'), 200);
    expectEq(me.user.role, 'admin', 'admin toujours admin');
    const p = expectStatus(await A.get(`/api/products/${S.prodA.id}`), 200).product;
    expectEq(p.quantity, 6, 'stock inchangé après tentatives interdites');
  });
  await step('Changement de rôle immédiat : gestionnaire promu admin puis rétrogradé', async () => {
    let u = expectStatus(await A.patch(`/api/users/${S.manager.id}`, { role: 'admin' }), 200).user;
    expectEq(u.role, 'admin', 'promu admin');
    expectEq(expectStatus(await M.get('/api/auth/me'), 200).user.role, 'admin', 'rôle effectif immédiat');
    const cat = expectStatus(await M.post('/api/categories', { name: 'Catégorie gestionnaire promu' }), 201).category;
    expectStatus(await A.del(`/api/categories/${cat.id}`), 200);
    u = expectStatus(await A.patch(`/api/users/${S.manager.id}`, { role: 'manager' }), 200).user;
    expectEq(u.role, 'manager', 'rétrogradé');
    expectStatus(await M.post('/api/categories', { name: 'Encore interdit' }), 403);
  });
  await step('L’admin ne peut ni se désactiver ni se rétrograder lui-même (400)', async () => {
    expectStatus(await A.patch(`/api/users/${S.adminA.id}`, { active: false }), 400);
    expectStatus(await A.patch(`/api/users/${S.adminA.id}`, { role: 'manager' }), 400);
    const me = expectStatus(await A.get('/api/auth/me'), 200);
    expectEq(me.user.role, 'admin', 'rôle inchangé');
  });
  await step('Préférences de notification : désactiver « sorties » masque les notifications de sortie', async () => {
    const prefsOff = { low_stock: true, out_of_stock: true, entries: true, exits: false };
    const saved = expectStatus(await M.patch('/api/auth/notification-prefs', prefsOff), 200);
    expectEq(saved.prefs.exits, false, 'préférence exits=false');
    expectEq(expectStatus(await M.get('/api/auth/me'), 200).user.notif_prefs.exits, false, 'préférence persistée');
    expectStatus(await M.patch('/api/auth/notification-prefs', { ...prefsOff, exits: 'non' }), 400);
    const beforeM = expectStatus(await M.get('/api/notifications?limit=60'), 200).items.filter((n) => n.type === 'exit').length;
    const beforeA = expectStatus(await A.get('/api/notifications?limit=60'), 200).unread;
    expectStatus(await A.post('/api/movements/exit', { product_id: S.prodD.id, quantity: 1, reason: 'Vente', comment: 'Test préférence' }), 201);
    const afterM = expectStatus(await M.get('/api/notifications?limit=60'), 200).items.filter((n) => n.type === 'exit').length;
    expectEq(afterM, beforeM, 'aucune nouvelle notification de sortie pour le gestionnaire');
    const notifsA = expectStatus(await A.get('/api/notifications?limit=60'), 200);
    expectTrue(notifsA.unread > beforeA, 'l’admin reçoit toujours la notification de sortie');
    const savedOn = expectStatus(await M.patch('/api/auth/notification-prefs', { low_stock: true, out_of_stock: true, entries: true, exits: true }), 200);
    expectEq(savedOn.prefs.exits, true, 'préférence réactivée');
    // Une nouvelle sortie notifie de nouveau le gestionnaire
    const countBefore = expectStatus(await M.get('/api/notifications?limit=60'), 200).items.filter((n) => n.type === 'exit').length;
    expectStatus(await A.post('/api/movements/exit', { product_id: S.prodD.id, quantity: 1, reason: 'Vente' }), 201);
    const countAfter = expectStatus(await M.get('/api/notifications?limit=60'), 200).items.filter((n) => n.type === 'exit').length;
    expectTrue(countAfter > countBefore, 'notification de sortie à nouveau reçue');
  });
  await step('Réinitialisation du mot de passe d’un utilisateur par l’admin (sessions fermées)', async () => {
    expectStatus(await A.patch(`/api/users/${S.manager.id}`, { password: 'court' }), 400);
    const u = expectStatus(await A.patch(`/api/users/${S.manager.id}`, { password: 'Reset456!' }), 200).user;
    expectEq(u.active, true, 'utilisateur toujours actif');
    expectStatus(await M.get('/api/auth/me'), 401, 'session du gestionnaire invalidée');
    expectStatus(await new Client().post('/api/auth/login', { email: 'manager@alpha.test', password: 'Manager123!' }), 401);
    const relog = expectStatus(await M.post('/api/auth/login', { email: 'manager@alpha.test', password: 'Reset456!' }), 200);
    expectEq(relog.user.id, S.manager.id, 'reconnexion avec le nouveau mot de passe');
  });
  await step('Désactivation puis réactivation d’un utilisateur', async () => {
    const u = expectStatus(await A.patch(`/api/users/${S.manager.id}`, { active: false }), 200).user;
    expectEq(u.active, false, 'désactivé');
    expectStatus(await M.get('/api/auth/me'), 401, 'session fermée');
    const login = await new Client().post('/api/auth/login', { email: 'manager@alpha.test', password: 'Reset456!' });
    expectStatus(login, 403, 'connexion refusée pour compte désactivé');
    expectStatus(await A.patch(`/api/users/${S.manager.id}`, { active: true }), 200);
    expectStatus(await M.post('/api/auth/login', { email: 'manager@alpha.test', password: 'Reset456!' }), 200);
    S.managerPassword = 'Reset456!';
  });

  /* ===================== 8. Profil, entreprise et mots de passe ============== */
  section('8. Profil, entreprise, mot de passe et réinitialisation');
  await step('Mise à jour du profil (nom, e-mail) et contrôles d’unicité', async () => {
    const data = expectStatus(await M.patch('/api/auth/profile', { name: 'Gestionnaire Modifié', email: 'manager2@alpha.test' }), 200);
    expectEq(data.user.name, 'Gestionnaire Modifié', 'nom');
    expectEq(data.user.email, 'manager2@alpha.test', 'e-mail');
    S.managerEmail = 'manager2@alpha.test';
    expectStatus(await M.patch('/api/auth/profile', { name: 'Doublon', email: 'alice@alpha.test' }), 409);
    expectStatus(await M.patch('/api/auth/profile', { name: 'X', email: 'manager2@alpha.test' }), 400);
    expectStatus(await M.patch('/api/auth/profile', { name: 'Test', email: 'invalide' }), 400);
  });
  await step('Paramètres entreprise : nom, devise XOF, coordonnées ; gestionnaire refusé', async () => {
    const data = expectStatus(await A.put('/api/company', {
      name: 'Boutique Alpha SARL', currency: 'xof', address: 'Avenue Steinmetz, Cotonou', phone: '+229 01 21 30 45 67', email: 'contact@alpha.test', logo: null,
    }), 200);
    expectEq(data.company.name, 'Boutique Alpha SARL', 'nom entreprise');
    expectEq(data.company.currency, 'XOF', 'devise en majuscules');
    const meM = expectStatus(await M.get('/api/auth/me'), 200);
    expectEq(meM.company.name, 'Boutique Alpha SARL', 'entreprise vue par le gestionnaire');
    expectEq(meM.company.currency, 'XOF', 'devise vue par le gestionnaire');
    expectStatus(await M.put('/api/company', { name: 'Pirate', currency: 'EUR' }), 403);
    expectStatus(await A.put('/api/company', { name: 'Alpha', currency: 'XOF', logo: 'javascript:alert(1)' }), 400);
    expectStatus(await A.put('/api/company', { name: 'A', currency: 'XOF' }), 400);
  });
  await step('Changement de mot de passe : mauvais mot de passe actuel refusé, puis succès', async () => {
    expectStatus(await M.post('/api/auth/change-password', { currentPassword: 'Mauvais123!', newPassword: 'Nouveau123!' }), 400);
    expectStatus(await M.post('/api/auth/change-password', { currentPassword: S.managerPassword, newPassword: 'court1' }), 400);
    expectStatus(await M.post('/api/auth/change-password', { currentPassword: S.managerPassword, newPassword: 'Nouveau123!' }), 200);
    expectStatus(await new Client().post('/api/auth/login', { email: S.managerEmail, password: S.managerPassword }), 401);
    expectStatus(await new Client().post('/api/auth/login', { email: S.managerEmail, password: 'Nouveau123!' }), 200);
    S.managerPassword = 'Nouveau123!';
  });
  await step('Mot de passe oublié / réinitialisation : jeton à usage unique et sessions révoquées', async () => {
    const unknown = expectStatus(await new Client().post('/api/auth/forgot-password', { email: 'personne@nulle-part.test' }), 200);
    expectEq(unknown.resetToken, undefined, 'aucun jeton pour un e-mail inconnu');
    expectTrue(typeof unknown.message === 'string' && unknown.message.length > 10, 'message générique');
    expectStatus(await new Client().post('/api/auth/forgot-password', { email: 'pas-un-email' }), 400);
    const forgot = expectStatus(await new Client().post('/api/auth/forgot-password', { email: S.managerEmail }), 200);
    expectTrue(typeof forgot.resetToken === 'string' && forgot.resetToken.length === 64, 'jeton de réinitialisation renvoyé (mode démo)');
    expectTrue(typeof forgot.demoNotice === 'string', 'mention mode démonstration');
    expectStatus(await new Client().post('/api/auth/reset-password', { token: forgot.resetToken, password: 'abc' }), 400);
    expectStatus(await new Client().post('/api/auth/reset-password', { token: 'jeton-invalide-123456', password: 'Reinit456!' }), 400);
    expectStatus(await new Client().post('/api/auth/reset-password', { token: forgot.resetToken, password: 'Reinit456!' }), 200);
    expectStatus(await new Client().post('/api/auth/reset-password', { token: forgot.resetToken, password: 'Autre789!' }), 400);
    expectStatus(await M.get('/api/auth/me'), 401, 'sessions révoquées après réinitialisation');
    expectStatus(await new Client().post('/api/auth/login', { email: S.managerEmail, password: S.managerPassword }), 401);
    expectStatus(await M.post('/api/auth/login', { email: S.managerEmail, password: 'Reinit456!' }), 200);
    S.managerPassword = 'Reinit456!';
  });
  await step('Déconnexion : la session n’est plus valide', async () => {
    const temp = new Client();
    expectStatus(await temp.post('/api/auth/login', { email: 'alice@alpha.test', password: 'Admin123!' }), 200);
    expectStatus(await temp.get('/api/auth/me'), 200);
    expectStatus(await temp.post('/api/auth/logout'), 200);
    expectStatus(await temp.get('/api/auth/me'), 401);
    expectStatus(await A.get('/api/auth/me'), 200, 'la session de A reste active');
  });

  /* ===================== 9. Concurrence et intégrité du stock ================ */
  section('9. Concurrence : opérations simultanées et absence de stock négatif');
  await step('Création du produit C (10 unités) pour les tests de concurrence', async () => {
    const data = expectStatus(await createProduct(A, {
      name: 'Produit C — Concurrence', sku: 'SKU-PROD-C', purchase_price: 500, sale_price: 800, quantity: 10, alert_threshold: 2,
    }), 201);
    S.prodC = data.product;
  });
  await step('6 sorties simultanées de 3 unités sur 10 : exactement 3 réussies, 3 refusées, stock final 1', async () => {
    const reqs = Array.from({ length: 6 }, () =>
      A.post('/api/movements/exit', { product_id: S.prodC.id, quantity: 3, reason: 'Vente', comment: 'Concurrence sortie' }));
    const responses = await Promise.all(reqs);
    const ok = responses.filter((r) => r.status === 201).length;
    const conflict = responses.filter((r) => r.status === 409).length;
    expectEq(ok, 3, 'sorties réussies');
    expectEq(conflict, 3, 'sorties refusées (409)');
    const detail = expectStatus(await A.get(`/api/products/${S.prodC.id}`), 200);
    expectEq(detail.product.quantity, 1, 'stock final');
    expectEq(detail.product.stock_status, 'low', 'stock_status low (1 ≤ seuil 2)');
    const asc = checkChain(detail.movements, 1, 'Produit C');
    expectEq(asc.filter((m) => m.type === 'exit').length, 3, 'trois mouvements de sortie');
  });
  await step('5 entrées simultanées de 1 unité : toutes réussies, stock final 6', async () => {
    const responses = await Promise.all(Array.from({ length: 5 }, () =>
      A.post('/api/movements/entry', { product_id: S.prodC.id, quantity: 1, supplier_id: S.supA, unit_price: 500 })));
    expectEq(responses.filter((r) => r.status === 201).length, 5, 'entrées réussies');
    const detail = expectStatus(await A.get(`/api/products/${S.prodC.id}`), 200);
    expectEq(detail.product.quantity, 6, 'stock final');
    expectEq(detail.product.purchase_price, 500, 'coût moyen inchangé');
    checkChain(detail.movements, 6, 'Produit C après entrées');
  });
  await step('10 sorties simultanées de 1 unité sur 6 : 6 réussies, 4 refusées, stock final 0', async () => {
    const responses = await Promise.all(Array.from({ length: 10 }, () =>
      A.post('/api/movements/exit', { product_id: S.prodC.id, quantity: 1, reason: 'Vente', comment: 'Concurrence finale' })));
    expectEq(responses.filter((r) => r.status === 201).length, 6, 'sorties réussies');
    expectEq(responses.filter((r) => r.status === 409).length, 4, 'sorties refusées');
    const detail = expectStatus(await A.get(`/api/products/${S.prodC.id}`), 200);
    expectEq(detail.product.quantity, 0, 'stock final à zéro, jamais négatif');
    expectEq(detail.product.stock_status, 'out', 'rupture');
    checkChain(detail.movements, 0, 'Produit C final');
  });
  await step('Cohérence globale : chaînes de mouvements, valeur du stock et compteurs du tableau de bord', async () => {
    const products = expectStatus(await A.get('/api/products?status=all&limit=100'), 200).items;
    const dash = expectStatus(await A.get('/api/dashboard'), 200);
    let sumQty = 0;
    let sumValue = 0;
    let latestMovement = null;
    for (const p of products) {
      const detail = expectStatus(await A.get(`/api/products/${p.id}`), 200);
      const asc = checkChain(detail.movements, p.quantity, `Produit ${p.sku}`);
      for (const m of asc) {
        expectTrue(typeof m.stock_value_after === 'number' && m.stock_value_after >= 0, `stock_value_after valide ${p.sku} #${m.id}`);
        if (!latestMovement || m.id > latestMovement.id) latestMovement = m;
      }
      sumQty += p.quantity;
      sumValue += p.quantity * p.purchase_price;
    }
    // Le dernier mouvement validé (toutes opérations confondues) capture la valeur totale courante du stock
    expectClose(latestMovement.stock_value_after, dash.stats.total_value, 'stock_value_after du dernier mouvement = valeur totale actuelle');
    expectEq(dash.stats.total_products, products.filter((p) => p.status === 'active').length, 'total_products');
    expectEq(dash.stats.active_units, sumQty, 'active_units = somme des quantités');
    expectClose(dash.stats.total_value, sumValue, 'total_value = Σ quantité × prix d’achat');
    const allMovements = expectStatus(await A.get('/api/movements?limit=100'), 200);
    const revalCount = expectStatus(await A.get('/api/movements?type=revaluation&limit=1'), 200).pagination.total;
    expectEq(allMovements.pagination.total, dash.stats.movements_total + revalCount, 'total mouvements = movements_total + réévaluations');
    console.log(`      \x1b[2m→ ${products.length} produits, ${sumQty} unités, valeur ${dash.stats.total_value} (devise XOF)\x1b[0m`);
    S.expectedTotalValue = dash.stats.total_value;
    S.expectedUnits = dash.stats.active_units;
  });

  /* ============================ 10. Isolation multi-entreprises =============== */
  section('10. Isolation multi-entreprises (tenant)');
  await step('B ne voit ni ne modifie aucune donnée de A (produits, catégories, fournisseurs, utilisateurs)', async () => {
    expectStatus(await B.get(`/api/products/${S.prodA.id}`), 404);
    expectStatus(await B.put(`/api/products/${S.prodA.id}`, { name: 'Piraté' }), 404);
    expectStatus(await B.post(`/api/products/${S.prodA.id}/archive`), 404);
    expectStatus(await B.del(`/api/products/${S.prodA.id}`), 404);
    expectStatus(await B.post('/api/movements/exit', { product_id: S.prodA.id, quantity: 1, reason: 'Vente' }), 404);
    expectStatus(await B.post('/api/movements/entry', { product_id: S.prodA.id, quantity: 1, supplier_id: S.supB, unit_price: 100 }), 404);
    expectStatus(await B.post('/api/movements/adjustment', { product_id: S.prodA.id, new_quantity: 0, reason: 'Pirate' }), 404);
    const pA = expectStatus(await A.get(`/api/products/${S.prodA.id}`), 200).product;
    expectEq(pA.quantity, 6, 'produit A intact');
    expectEq(pA.name, 'Produit A — Écouteurs Bluetooth', 'nom intact');
    const listB = expectStatus(await B.get('/api/products?status=all&limit=100'), 200);
    expectEq(listB.pagination.total, 1, 'B ne voit que son produit');
    expectTrue(listB.items.every((p) => p.id === S.prodB.id), 'produits de B uniquement');
    expectStatus(await B.patch(`/api/categories/${S.catA}`, { name: 'Piratée' }), 404);
    expectStatus(await B.del(`/api/categories/${S.catA}`), 404);
    expectStatus(await B.get(`/api/suppliers/${S.supA}`), 404);
    expectStatus(await B.patch(`/api/suppliers/${S.supA}`, { name: 'Piraté' }), 404);
    expectStatus(await B.patch(`/api/users/${S.manager.id}`, { role: 'admin' }), 404);
    expectStatus(await B.patch(`/api/users/${S.adminA.id}`, { role: 'manager' }), 404);
    const supB = expectStatus(await B.get('/api/suppliers'), 200).suppliers;
    expectTrue(supB.every((s) => s.id !== S.supA), 'fournisseur A invisible chez B');
    const usersB = expectStatus(await B.get('/api/users'), 200).users;
    expectEq(usersB.length, 1, 'B ne voit que son propre utilisateur');
  });
  await step('B : tableau de bord, historique, rapports, recherche et notifications limités à son entreprise', async () => {
    const dashB = expectStatus(await B.get('/api/dashboard'), 200);
    expectEq(dashB.stats.total_products, 1, 'B : un produit');
    expectEq(dashB.stats.active_units, 5, 'B : 5 unités');
    expectEq(dashB.stats.total_value, 5000, 'B : valeur 5000');
    const movB = expectStatus(await B.get('/api/movements?limit=100'), 200);
    expectEq(movB.pagination.total, 1, 'B : un seul mouvement (initial)');
    expectEq(movB.items[0].product_id, S.prodB.id, 'mouvement de B');
    const repB = expectStatus(await B.get(`/api/reports/overview?from=${today}&to=${today}`), 200);
    expectEq(repB.products.length, 1, 'rapport B : un produit');
    expectEq(repB.products[0].sku, 'SKU-PROD-A', 'produit B');
    expectEq(repB.summary.total_value, 5000, 'valeur rapport B');
    for (const type of ['entries', 'exits', 'top_movements']) {
      const r = expectStatus(await B.get(`/api/reports/${type}?from=${daysAgoKey(6)}&to=${today}`), 200);
      expectEq((r.items || []).length, 0, `rapport ${type} vide chez B`);
    }
    const lowB = expectStatus(await B.get('/api/reports/low_stock'), 200);
    expectEq(lowB.products.length, 0, 'B : aucun produit en stock faible');
    const searchB = expectStatus(await B.get('/api/search?q=Produit%20A'), 200);
    expectEq(searchB.products.length, 0, 'recherche B ne trouve pas les produits de A');
    const searchB2 = expectStatus(await B.get('/api/search?q=Produit%20B'), 200);
    expectEq(searchB2.products.length, 1, 'recherche B trouve son produit');
    const notifB = expectStatus(await B.get('/api/notifications'), 200);
    expectTrue(notifB.items.every((n) => !String(n.message).includes('Produit A')), 'aucune notification de A chez B');
    // Tenter de lire/marquer une notification de A depuis B
    const notifA = expectStatus(await A.get('/api/notifications?limit=1'), 200).items[0];
    expectStatus(await B.post(`/api/notifications/${notifA.id}/read`), 404);
  });

  /* ===================== 11. Persistance, redémarrage, SPA =================== */
  section('11. Persistance après redémarrage et service de l’application');
  await step('Les données et sessions survivent à un redémarrage du serveur', async () => {
    await stopServer();
    await startServer();
    const me = expectStatus(await A.get('/api/auth/me'), 200, 'session persistée');
    expectEq(me.user.email, 'alice@alpha.test', 'même utilisateur');
    expectEq(me.company.currency, 'XOF', 'devise persistée');
    const dash = expectStatus(await A.get('/api/dashboard'), 200);
    expectEq(dash.stats.active_units, S.expectedUnits, 'unités persistées');
    expectClose(dash.stats.total_value, S.expectedTotalValue, 'valeur persistée');
    expectStatus(await new Client().post('/api/auth/login', { email: 'alice@alpha.test', password: 'Admin123!' }), 200);
  });
  await step('Le serveur sert le frontend (SPA) et renvoie du JSON 404 pour /api inconnu', async () => {
    const root = await fetch(`${BASE}/`);
    expectEq(root.status, 200, 'GET /');
    expectTrue((root.headers.get('content-type') || '').includes('text/html'), 'content-type HTML');
    const html = await root.text();
    expectTrue(html.includes('<div id="root">') && html.includes('StockPilot'), 'index.html du build');
    const spa = await fetch(`${BASE}/produits`);
    expectEq(spa.status, 200, 'GET /produits (route SPA)');
    expectTrue((await spa.text()).includes('<div id="root">'), 'fallback SPA');
    const api404 = await fetch(`${BASE}/api/route-inconnue`);
    expectEq(api404.status, 404, 'API inconnue');
    expectTrue((api404.headers.get('content-type') || '').includes('application/json'), '404 API en JSON');
    const asset = await fetch(`${BASE}/favicon.svg`);
    expectEq(asset.status, 200, 'fichier statique favicon.svg');
  });
  await step('Les ressources PWA sont servies (manifeste, service worker, icônes, page hors connexion, page /telecharger)', async () => {
    const html = await (await fetch(`${BASE}/`)).text();
    expectTrue(html.includes('rel="manifest" href="/manifest.webmanifest"'), 'manifeste référencé dans index.html');
    expectTrue(html.includes('apple-touch-icon'), 'icône Apple référencée');

    const manifestRes = await fetch(`${BASE}/manifest.webmanifest`);
    expectEq(manifestRes.status, 200, 'manifeste servi');
    expectTrue((manifestRes.headers.get('content-type') || '').includes('manifest+json'), 'content-type du manifeste');
    expectTrue((manifestRes.headers.get('cache-control') || '').includes('no-cache'), 'manifeste non mis en cache');
    const manifest = await manifestRes.json();
    expectEq(manifest.start_url, '/', 'start_url du manifeste');
    expectEq(manifest.display, 'standalone', 'mode standalone');
    expectTrue(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'), 'icône maskable 512x512');

    const sw = await fetch(`${BASE}/sw.js`);
    expectEq(sw.status, 200, 'service worker servi');
    expectTrue((sw.headers.get('content-type') || '').includes('javascript'), 'content-type du service worker');
    expectTrue((sw.headers.get('cache-control') || '').includes('no-cache'), 'service worker non mis en cache');
    const swText = await sw.text();
    expectTrue(swText.includes('/offline.html') && swText.includes("url.pathname.startsWith('/api/')"), 'service worker : hors connexion et API non mise en cache');

    for (const icon of ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png', '/icons/apple-touch-icon.png']) {
      const res = await fetch(`${BASE}${icon}`);
      expectEq(res.status, 200, `icône ${icon}`);
      expectTrue((res.headers.get('content-type') || '').includes('image/png'), `type PNG ${icon}`);
    }

    const offline = await fetch(`${BASE}/offline.html`);
    expectEq(offline.status, 200, 'page hors connexion servie');
    expectTrue((await offline.text()).includes('hors connexion'), 'contenu de la page hors connexion');

    const page = await fetch(`${BASE}/telecharger`);
    expectEq(page.status, 200, 'route /telecharger (fallback SPA)');
    expectTrue((await page.text()).includes('<div id="root">'), 'HTML du build pour /telecharger');
  });

  await stopServer();
  removeDbFiles();

  /* --------------------------------- Summary --------------------------------- */
  const failed = results.filter((r) => !r.ok);
  console.log(`\n\x1b[1m${'─'.repeat(62)}\x1b[0m`);
  console.log(`\x1b[1mRésultat : ${results.length - failed.length}/${results.length} tests réussis\x1b[0m`);
  if (failed.length) {
    console.log('\x1b[31mÉchecs :\x1b[0m');
    for (const f of failed) console.log(`  ✗ [${f.section}] ${f.name}\n    ${f.error}`);
    if (process.env.STOCKPILOT_TEST_LOG === '1') {
      const lines = serverLog.split(/\r?\n/);
      const picked = [];
      lines.forEach((line, i) => {
        if (/Erreur serveur|Erreur du worker|Error:|error:/.test(line)) {
          picked.push(lines.slice(i, i + 6).join('\n'));
        }
      });
      console.log('\n--- Journal serveur (erreurs) ---\n' + picked.slice(0, 25).join('\n---\n'));
    }
    process.exitCode = 1;
  } else {
    console.log('\x1b[32m✓ Tous les tests d’intégration API sont passés.\x1b[0m');
  }
}

main().catch(async (err) => {
  console.error('Erreur fatale du harness de test :', err);
  await stopServer();
  console.error(serverLog.slice(-2000));
  process.exitCode = 1;
});
