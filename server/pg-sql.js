export const ID_TABLES = new Set([
  'companies',
  'users',
  'categories',
  'suppliers',
  'products',
  'movements',
  'activities',
  'notifications',
]);

export function translateSql(input) {
  let sql = String(input);
  sql = sql.replace(/(\b[\w.]+)\s*=\s*\?\s+COLLATE\s+NOCASE/gi, 'LOWER($1) = LOWER(?)');
  sql = sql.replace(/(\bWHERE\b|\bAND\b|\bOR\b)(\s+)email\s*=\s*\?/gi, '$1$2LOWER(email) = LOWER(?)');
  sql = sql.replace(/(\b[\w.]+)\s+COLLATE\s+NOCASE/gi, 'LOWER($1)');
  sql = sql.replace(/COLLATE\s+NOCASE/gi, '');
  sql = sql.replace(/\bBEGIN\s+IMMEDIATE\b/gi, 'BEGIN');
  sql = sql.replace(/\bPRAGMA\b[^;]*;?/gi, '');
  sql = sql.replace(/\bDROP\s+TABLE\s+IF\s+EXISTS\s+([a-z_][a-z0-9_]*)/gi, 'DROP TABLE IF EXISTS $1 CASCADE');
  sql = sql.replace(/\bLIKE\b/gi, 'ILIKE');
  sql = sql.replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/gi, 'INSERT INTO');
  return sql;
}

export function toPgPlaceholders(sql) {
  let out = '';
  let index = 1;
  let inString = false;
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      if (inString && sql[i + 1] === "'") {
        out += "''";
        i += 1;
      } else {
        inString = !inString;
        out += ch;
      }
    } else if (ch === '?' && !inString) {
      out += `$${index}`;
      index += 1;
    } else {
      out += ch;
    }
  }
  return out;
}

export function prepareStatement(sql) {
  let prepared = translateSql(sql);
  const table = /^\s*INSERT\s+INTO\s+([a-z_][a-z0-9_]*)/i.exec(prepared);
  if (table && ID_TABLES.has(table[1].toLowerCase()) && !/\bRETURNING\b/i.test(prepared)) {
    prepared = `${prepared.replace(/;\s*$/, '').trimEnd()} RETURNING id`;
  }
  return toPgPlaceholders(prepared);
}
