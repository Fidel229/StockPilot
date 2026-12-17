let backend;
if (process.env.DATABASE_URL) {
  backend = await import('./db-postgres.js');
} else {
  // Spécificateur calculé volontairement : le bundler Vercel ne doit embarquer
  // ni PGlite ni node:sqlite dans la fonction PostgreSQL.
  const backendFile =
    process.env.STOCKPILOT_PGLITE_DIR || process.env.STOCKPILOT_PGLITE === '1'
      ? './db-pglite.js'
      : './db-sqlite.js';
  backend = await import(backendFile);
}

export const db = backend.db;
export const transaction = backend.transaction;
export const initializeSchema = backend.initializeSchema;
export const DB_PATH = backend.DB_PATH;
export function nowIso() {
  return new Date().toISOString();
}
export function todayLocal(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
export function isEmail(value) {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
