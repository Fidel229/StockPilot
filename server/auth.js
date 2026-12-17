import crypto from 'node:crypto';
import { db, nowIso } from './db.js';
import { HttpError } from './utils.js';

export const COOKIE_NAME = 'sp_session';
const SESSION_DAYS = 7;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, stored) {
  try {
    const [scheme, salt, hash] = String(stored).split('$');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(nowIso());
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    sha256(token),
    userId,
    expires.toISOString(),
    nowIso(),
  );
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
    path: '/',
  });
  return token;
}

export function clearSession(req, res) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

export function userPayload(user) {
  return {
    id: user.id,
    company_id: user.company_id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: Boolean(user.active),
    notif_prefs: safeJson(user.notif_prefs, {
      low_stock: true,
      out_of_stock: true,
      entries: true,
      exits: true,
    }),
    created_at: user.created_at,
  };
}

export function companyPayload(company) {
  return {
    id: company.id,
    name: company.name,
    logo: company.logo,
    address: company.address,
    phone: company.phone,
    email: company.email,
    currency: company.currency,
    created_at: company.created_at,
  };
}

export function safeJson(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

export function requireAuth(req, _res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return next(new HttpError(401, 'Vous devez être connecté.'));
  const session = db
    .prepare(
      `SELECT s.token_hash, s.expires_at, u.*
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
    .get(sha256(token));
  if (!session) return next(new HttpError(401, 'Session expirée, veuillez vous reconnecter.'));
  if (new Date(session.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(session.token_hash);
    return next(new HttpError(401, 'Session expirée, veuillez vous reconnecter.'));
  }
  if (!session.active) return next(new HttpError(403, 'Ce compte a été désactivé.'));
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(session.company_id);
  if (!company) return next(new HttpError(401, 'Entreprise introuvable.'));
  req.user = userPayload(session);
  req.company = companyPayload(company);
  req.sessionHash = session.token_hash;
  return next();
}

export function requireAdmin(req, _res, next) {
  if (req.user?.role !== 'admin') {
    return next(new HttpError(403, "Action réservée à l'administrateur."));
  }
  return next();
}

export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new HttpError(400, 'Le mot de passe doit contenir au moins 8 caractères.');
  }
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/\d/.test(password)) {
    throw new HttpError(400, 'Le mot de passe doit contenir au moins une lettre et un chiffre.');
  }
}
