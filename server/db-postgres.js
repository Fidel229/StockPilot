import 'pg';
import { createSyncDb } from './sync-bridge.js';
import { SCHEMA } from './pg-schema.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL manquant pour le backend PostgreSQL.');
}

export const DB_PATH = 'PostgreSQL (DATABASE_URL)';

export const db = createSyncDb(new URL('./pg-worker.js', import.meta.url), { connectionString });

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
