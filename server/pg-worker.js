import { parentPort, workerData } from 'node:worker_threads';
import pg from 'pg';
import { prepareStatement, translateSql } from './pg-sql.js';

const { Client, types } = pg;

// node-postgres renvoie les BIGINT/NUMERIC en texte : on les convertit en nombres
// pour conserver le comportement des COUNT/SUM de SQLite.
types.setTypeParser(20, (value) => Number(value));
types.setTypeParser(1700, (value) => Number(value));

const { control, data, connectionString } = workerData;
const controlView = new Int32Array(control);
const dataView = new Uint8Array(data);
const encoder = new TextEncoder();

let client = null;
let connecting = null;
let inTransaction = false;

function sslOptions() {
  try {
    const url = new URL(connectionString);
    const mode = url.searchParams.get('sslmode');
    if (mode === 'disable') return false;
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '::1') return false;
    return { rejectUnauthorized: false };
  } catch {
    return false;
  }
}

async function getClient() {
  if (client) return client;
  if (!connecting) {
    connecting = (async () => {
      const next = new Client({
        connectionString,
        ssl: sslOptions(),
        application_name: 'stockpilot',
        connectionTimeoutMillis: 20000,
      });
      next.on('error', (error) => {
        console.error('[StockPilot] Connexion PostgreSQL perdue :', error.message);
        client = null;
        inTransaction = false;
      });
      await next.connect();
      client = next;
      return next;
    })();
  }
  try {
    return await connecting;
  } finally {
    connecting = null;
  }
}

function isConnectionError(error) {
  return (
    ['ECONNRESET', 'EPIPE', 'ETIMEDOUT', '08003', '08006', '57P01', '57P02', '57P03'].includes(error?.code) ||
    /connection (terminated|lost|closed)|client has encountered a connection error/i.test(error?.message || '')
  );
}

async function run(kind, sql, params) {
  const translated = translateSql(sql);
  if (!translated.trim()) return { rows: [], changes: 0 };
  const statement = kind === 'exec' ? translated : prepareStatement(sql);
  const attempt = async (activeClient) => {
    if (kind === 'exec') {
      const result = await activeClient.query(statement);
      return { rows: [], changes: result.rowCount ?? 0 };
    }
    const result = await activeClient.query(statement, params);
    const rows = result.rows || [];
    return {
      rows,
      changes: result.rowCount ?? 0,
      lastInsertRowid: rows[0]?.id,
    };
  };

  let active = await getClient();
  let result;
  try {
    result = await attempt(active);
  } catch (error) {
    if (!isConnectionError(error) || inTransaction) throw error;
    client = null;
    active = await getClient();
    result = await attempt(active);
  }

  if (/^\s*BEGIN\b/i.test(translated)) inTransaction = true;
  if (/^\s*(COMMIT|ROLLBACK)\b/i.test(translated)) inTransaction = false;
  return result;
}

function send(payload) {
  const bytes = encoder.encode(JSON.stringify(payload));
  if (bytes.length > dataView.length) {
    const fallback = encoder.encode(
      JSON.stringify({ ok: false, error: { message: 'Résultat PostgreSQL trop volumineux.' } }),
    );
    dataView.set(fallback);
    Atomics.store(controlView, 1, fallback.length);
    Atomics.store(controlView, 0, 1);
    Atomics.notify(controlView, 0);
    return;
  }
  dataView.set(bytes);
  Atomics.store(controlView, 1, bytes.length);
  Atomics.store(controlView, 0, 1);
  Atomics.notify(controlView, 0);
}

parentPort.on('message', async (message) => {
  try {
    const result = await run(message.kind, message.sql, message.params || []);
    send({ ok: true, ...result });
  } catch (error) {
    send({
      ok: false,
      error: {
        message: error?.message || 'Erreur PostgreSQL.',
        code: error?.code,
        detail: error?.detail,
        constraint: error?.constraint,
      },
    });
  }
});
