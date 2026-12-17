import express from 'express';
import { z } from 'zod';
import { db, nowIso, transaction } from '../db.js';
import { companyPayload, hashPassword, requireAdmin, requireAuth, userPayload, validatePassword } from '../auth.js';
import { HttpError, parseId, zodMessage } from '../utils.js';

export const companyRouter = express.Router();

companyRouter.get('/', requireAuth, (req, res) => {
  res.json({ company: req.company });
});

const companySchema = z.object({
  name: z.string().trim().min(2, "Le nom de l'entreprise est requis.").max(100),
  logo: z.string().max(2_800_000, 'Le logo est trop volumineux (2 Mo maximum).').nullable().optional(),
  address: z.string().trim().max(250).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.union([z.string().trim().email('Adresse e-mail invalide.').max(190), z.literal(''), z.null()]).optional(),
  currency: z.string().trim().min(1, 'La devise est requise.').max(10, 'Devise invalide.').default('FCFA'),
});

companyRouter.put('/', requireAuth, requireAdmin, (req, res) => {
  const parsed = companySchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const d = parsed.data;
  if (d.logo && !/^data:image\/(png|jpe?g|webp|svg\+xml);base64,/i.test(d.logo) && !/^https?:\/\//i.test(d.logo) && !/^\/[A-Za-z0-9_./-]+$/.test(d.logo)) {
    throw new HttpError(400, 'Format de logo invalide.');
  }
  db.prepare(
    `UPDATE companies SET name = ?, logo = ?, address = ?, phone = ?, email = ?, currency = ? WHERE id = ?`,
  ).run(d.name, d.logo || null, d.address || null, d.phone || null, d.email || null, d.currency.toUpperCase(), req.user.company_id);
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(req.user.company_id);
  res.json({ company: companyPayload(company) });
});

export const usersRouter = express.Router();

usersRouter.use(requireAuth);

usersRouter.get('/', (req, res) => {
  const users = db
    .prepare(
      `SELECT id, name, email, role, active, created_at FROM users
       WHERE company_id = ? ORDER BY CASE role WHEN 'admin' THEN 0 ELSE 1 END, name COLLATE NOCASE`,
    )
    .all(req.user.company_id);
  res.json({ users: users.map((u) => ({ ...u, active: Boolean(u.active) })) });
});

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Le nom complet est requis.').max(100),
  email: z.string().trim().toLowerCase().email('Adresse e-mail invalide.').max(190),
  password: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères.').max(200),
  role: z.enum(['admin', 'manager'], { message: 'Rôle invalide.' }),
});

usersRouter.post('/', requireAdmin, (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  validatePassword(parsed.data.password);
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(parsed.data.email)) {
    throw new HttpError(409, 'Cette adresse e-mail est déjà utilisée.');
  }
  const result = db
    .prepare(
      `INSERT INTO users (company_id, name, email, password_hash, role, active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
    )
    .run(req.user.company_id, parsed.data.name, parsed.data.email, hashPassword(parsed.data.password), parsed.data.role, nowIso());
  const user = db
    .prepare('SELECT id, name, email, role, active, created_at FROM users WHERE id = ?')
    .get(Number(result.lastInsertRowid));
  res.status(201).json({ user: { ...user, active: Boolean(user.active) } });
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2, 'Le nom complet est requis.').max(100).optional(),
  role: z.enum(['admin', 'manager'], { message: 'Rôle invalide.' }).optional(),
  active: z.boolean().optional(),
  password: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères.').max(200).optional(),
});

usersRouter.patch('/:id', requireAdmin, (req, res) => {
  const id = parseId(req.params.id);
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error));
  const target = db.prepare('SELECT * FROM users WHERE id = ? AND company_id = ?').get(id, req.user.company_id);
  if (!target) throw new HttpError(404, 'Utilisateur introuvable.');
  const d = parsed.data;
  if (id === req.user.id && d.active === false) throw new HttpError(400, 'Vous ne pouvez pas désactiver votre propre compte.');
  if (id === req.user.id && d.role === 'manager') throw new HttpError(400, 'Vous ne pouvez pas retirer votre propre rôle administrateur.');
  if (d.password) validatePassword(d.password);

  transaction(() => {
    if (d.name !== undefined) db.prepare('UPDATE users SET name = ? WHERE id = ?').run(d.name, id);
    if (d.role !== undefined) {
      if (target.role === 'admin' && d.role !== 'admin') {
        const otherAdmins = db
          .prepare("SELECT COUNT(*) AS n FROM users WHERE company_id = ? AND role = 'admin' AND active = 1 AND id != ?")
          .get(req.user.company_id, id).n;
        if (otherAdmins === 0) throw new HttpError(400, "L'entreprise doit conserver au moins un administrateur actif.");
      }
      db.prepare('UPDATE users SET role = ? WHERE id = ?').run(d.role, id);
    }
    if (d.active !== undefined) {
      if (target.role === 'admin' && target.active && !d.active) {
        const otherAdmins = db
          .prepare("SELECT COUNT(*) AS n FROM users WHERE company_id = ? AND role = 'admin' AND active = 1 AND id != ?")
          .get(req.user.company_id, id).n;
        if (otherAdmins === 0) throw new HttpError(400, "L'entreprise doit conserver au moins un administrateur actif.");
      }
      db.prepare('UPDATE users SET active = ? WHERE id = ?').run(d.active ? 1 : 0, id);
      if (!d.active) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    }
    if (d.password) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(d.password), id);
      if (id !== req.user.id) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    }
  });

  const updated = db.prepare('SELECT id, name, email, role, active, created_at FROM users WHERE id = ?').get(id);
  res.json({ user: { ...updated, active: Boolean(updated.active) } });
});

export function usersPayloadForAuth(user) {
  return userPayload(user);
}
