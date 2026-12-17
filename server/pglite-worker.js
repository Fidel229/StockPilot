import { parentPort, workerData } from 'node:worker_threads';
import { PGlite } from '@electric-sql/pglite';
import { prepareStatement, translateSql } from './pg-sql.js';

const { control, data, dataDir } = workerData;
const controlView = new Int32Array(control);
const dataView = new Uint8Array(data);
const encoder = new TextEncoder();
const pg = new PGlite(dataDir || 'memory://');
const ready = pg.waitReady;

async function run(kind, sql, params) {
  const translated = translateSql(sql);
  if (!translated.trim()) return { rows: [], changes: 0 };
  if (kind === 'exec') {
    await pg.exec(translated);
    return { rows: [], changes: 0 };
  }
  const result = await pg.query(prepareStatement(sql), params || []);
  const rows = result.rows || [];
  return {
    rows,
    changes: result.affectedRows ?? 0,
    lastInsertRowid: rows[0]?.id,
  };
}

function send(payload) {
  const bytes = encoder.encode(JSON.stringify(payload));
  if (bytes.length > dataView.length) {
    const fallback = encoder.encode(
      JSON.stringify({ ok: false, error: { message: 'Résultat PGlite trop volumineux.' } }),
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
    await ready;
    const result = await run(message.kind, message.sql, message.params || []);
    send({ ok: true, ...result });
  } catch (error) {
    send({
      ok: false,
      error: {
        message: error?.message || 'Erreur PGlite.',
        code: error?.code,
        detail: error?.detail,
        constraint: error?.constraint,
      },
    });
  }
});
