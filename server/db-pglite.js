import { createSyncDb } from './sync-bridge.js';
import { SCHEMA } from './pg-schema.js';

const dataDir = process.env.STOCKPILOT_PGLITE_DIR || 'memory://';

export const DB_PATH = `PGlite (${dataDir === 'memory://' ? 'mémoire' : dataDir})`;

export const db = createSyncDb(new URL('./pglite-worker.js', import.meta.url), { dataDir });

export function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      /* ignore rollback errors */
    }
    throw error;
  }
}

export function initializeSchema() {
  db.exec(SCHEMA);
}

initializeSchema();
