import express from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db, nowIso, transaction } from '../db.js';
import {
  clearSession,
  companyPayload,
  createSession,
  hashPassword,
  requireAuth,
  safeJson,
  sha256,
  userPayload,
  validatePassword,
  verifyPassword,
} from '../auth.js';
import { HttpError, zodMessage } from '../utils.js';

const router = express.Router();

const DEFAULT_CATEGORIES = [
  ['Téléphones', 'Smartphones neufs et reconditionnés', '#2F6BFF'],
  ['Accessoires', 'Chargeurs, écouteurs, coques et protections', '#7C3AED'],
  ['Informatique', 'Ordinateurs, périphériques et stockage', '#0891B2'],
  ['Électroménager', 'Petit électroménager du quotidien', '#D97706'],
  ['Vêtements', 'Prêt-à-porter et textiles', '#DB2777'],
  ['Autres', 'Produits divers', '#64748B'],
];

function readUser(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

function readCompany(id) {
  return db.prepare('SELECT * FROM companies WHERE id = ?').get(id);
}

const registerSchema = z.object({
  companyName: z.string().trim().min(2, "Le nom de l'entreprise doit contenir au moins 2 caractères.").max(100),
  name: z.string().trim().min(2, 'Le nom complet doit contenir au moins 2 caractères.').max(100),
  email: z.string().trim().toLowerCase().email('Adresse e-mail invalide.').max(190),
  password: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères.').max(200),
});

router.post('/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const { companyName, name, email, password } = parsed.data;
  validatePassword(password);

  const result = transaction(() => {
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) throw new HttpError(409, 'Un compte existe déjà avec cette adresse e-mail.');
    const now = nowIso();
    const company = db
      .prepare('INSERT INTO companies (name, email, currency, created_at) VALUES (?, ?, ?, ?)')
      .run(companyName, email, 'FCFA', now);
    const companyId = Number(company.lastInsertRowid);
    const insertCategory = db.prepare(
      'INSERT INTO categories (company_id, name, description, color, created_at) VALUES (?, ?, ?, ?, ?)',
    );
    for (const [catName, desc, color] of DEFAULT_CATEGORIES) {
      insertCategory.run(companyId, catName, desc, color, now);
    }
    const user = db
      .prepare(
        `INSERT INTO users (company_id, name, email, password_hash, role, active, created_at)
         VALUES (?, ?, ?, ?, 'admin', 1, ?)`,
      )
      .run(companyId, name, email, hashPassword(password), now);
    return { companyId, userId: Number(user.lastInsertRowid) };
  });

  createSession(res, result.userId);
  res.status(201).json({
    user: userPayload(readUser(result.userId)),
    company: companyPayload(readCompany(result.companyId)),
  });
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, "L'adresse e-mail est requise."),
  password: z.string().min(1, 'Le mot de passe est requis.'),
});

router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const { email, password } = parsed.data;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    throw new HttpError(401, 'E-mail ou mot de passe incorrect.');
  }
  if (!user.active) throw new HttpError(403, 'Ce compte a été désactivé. Contactez votre administrateur.');
  createSession(res, user.id);
  res.json({ user: userPayload(user), company: companyPayload(readCompany(user.company_id)) });
});

router.post('/logout', (req, res) => {
  clearSession(req, res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user, company: req.company });
});

const forgotSchema = z.object({
  email: z.string().trim().toLowerCase().email('Adresse e-mail invalide.'),
});

router.post('/forgot-password', (req, res) => {
  const parsed = forgotSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const user = db.prepare('SELECT * FROM users WHERE email = ? AND active = 1').get(parsed.data.email);
  const response = {
    message: 'Si un compte existe avec cette adresse, un lien de réinitialisation a été généré.',
  };
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
      sha256(token),
      user.id,
      expires,
      nowIso(),
    );
    // En production, ce jeton doit être envoyé par e-mail et jamais renvoyé par l'API.
    if (process.env.EXPOSE_RESET_TOKEN !== 'false') {
      response.resetToken = token;
      response.demoNotice =
        "Mode démonstration : aucun e-mail n'est envoyé. Le lien de réinitialisation est affiché directement ci-dessous.";
    }
  }
  res.json(response);
});

const resetSchema = z.object({
  token: z.string().min(10, 'Jeton de réinitialisation invalide.'),
  password: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères.').max(200),
});

router.post('/reset-password', (req, res) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  validatePassword(parsed.data.password);
  const record = db.prepare('SELECT * FROM password_resets WHERE token_hash = ?').get(sha256(parsed.data.token));
  if (!record || record.used_at || new Date(record.expires_at).getTime() < Date.now()) {
    throw new HttpError(400, 'Ce lien de réinitialisation est invalide ou expiré. Veuillez refaire une demande.');
  }
  transaction(() => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(parsed.data.password), record.user_id);
    db.prepare('UPDATE password_resets SET used_at = ? WHERE token_hash = ?').run(nowIso(), record.token_hash);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(record.user_id);
  });
  res.json({ message: 'Votre mot de passe a été réinitialisé. Vous pouvez maintenant vous connecter.' });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Le mot de passe actuel est requis.'),
  newPassword: z.string().min(8, 'Le nouveau mot de passe doit contenir au moins 8 caractères.').max(200),
});

router.post('/change-password', requireAuth, (req, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  validatePassword(parsed.data.newPassword);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!verifyPassword(parsed.data.currentPassword, user.password_hash)) {
    throw new HttpError(400, 'Le mot de passe actuel est incorrect.');
  }
  transaction(() => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(parsed.data.newPassword), user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(user.id, req.sessionHash);
  });
  res.json({ message: 'Mot de passe modifié avec succès.' });
});

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Le nom complet doit contenir au moins 2 caractères.').max(100),
  email: z.string().trim().toLowerCase().email('Adresse e-mail invalide.').max(190),
});

router.patch('/profile', requireAuth, (req, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const { name, email } = parsed.data;
  const conflict = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, req.user.id);
  if (conflict) throw new HttpError(409, 'Cette adresse e-mail est déjà utilisée par un autre compte.');
  db.prepare('UPDATE users SET name = ?, email = ? WHERE id = ?').run(name, email, req.user.id);
  res.json({ user: userPayload(readUser(req.user.id)) });
});

const prefsSchema = z.object({
  low_stock: z.boolean(),
  out_of_stock: z.boolean(),
  entries: z.boolean(),
  exits: z.boolean(),
});

router.patch('/notification-prefs', requireAuth, (req, res) => {
  const parsed = prefsSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  db.prepare('UPDATE users SET notif_prefs = ? WHERE id = ?').run(JSON.stringify(parsed.data), req.user.id);
  const user = readUser(req.user.id);
  res.json({ user: userPayload(user), prefs: safeJson(user.notif_prefs, parsed.data) });
});

export default router;
