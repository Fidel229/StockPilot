import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  UserPlus,
  UserRound,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { get, patch, post, put } from '../lib/api.js';
import { formatDate } from '../lib/format.js';
import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  Spinner,
  Toggle,
  cx,
} from '../components/ui.jsx';

const CURRENCIES = ['FCFA', 'XOF', 'EUR', 'USD', 'GBP', 'CAD', 'MAD', 'DZD', 'TND', 'GHS', 'NGN', 'KES', 'CDF', 'CHF'];

const ALL_TABS = [
  { key: 'entreprise', label: "Entreprise", icon: Building2, adminOnly: true, desc: 'Informations, logo et devise' },
  { key: 'profil', label: 'Mon profil', icon: UserRound, desc: 'Nom et adresse e-mail' },
  { key: 'securite', label: 'Sécurité', icon: KeyRound, desc: 'Mot de passe' },
  { key: 'notifications', label: 'Notifications', icon: Bell, desc: 'Alertes et préférences' },
  { key: 'equipe', label: 'Équipe & accès', icon: Users, adminOnly: true, desc: 'Utilisateurs et rôles' },
];

function Alert({ tone = 'red', children }) {
  const tones = {
    red: 'border-red-200 bg-red-50 text-red-700',
    green: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    amber: 'border-amber-200 bg-amber-50 text-amber-800',
  };
  return (
    <div className={cx('flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[13px] font-medium animate-fade-in', tones[tone])} role={tone === 'red' ? 'alert' : 'status'}>
      {tone === 'green' ? <CheckCircle2 size={17} className="mt-0.5 shrink-0" /> : <AlertTriangle size={17} className="mt-0.5 shrink-0" />}
      <div className="min-w-0 leading-relaxed">{children}</div>
    </div>
  );
}

/* ------------------------------ Company section ---------------------------- */
function CompanySection() {
  const { company, refresh } = useAuth();
  const toast = useToast();
  const fileRef = useRef(null);
  const [form, setForm] = useState({ name: '', logo: '', address: '', phone: '', email: '', currency: 'FCFA' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!company) return;
    setForm({
      name: company.name || '',
      logo: company.logo || '',
      address: company.address || '',
      phone: company.phone || '',
      email: company.email || '',
      currency: company.currency || 'FCFA',
    });
  }, [company]);

  const setField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(false);
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const handleFile = (file) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|svg\+xml)$/i.test(file.type)) {
      setErrors((e) => ({ ...e, logo: 'Format non supporté. Utilisez PNG, JPG, WebP ou SVG.' }));
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      setErrors((e) => ({ ...e, logo: 'Logo trop volumineux (1,5 Mo maximum).' }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setField('logo', String(reader.result));
      setErrors((e) => ({ ...e, logo: undefined }));
    };
    reader.readAsDataURL(file);
  };

  const submit = async (e) => {
    e.preventDefault();
    setServerError('');
    setSaved(false);
    const errs = {};
    if (form.name.trim().length < 2) errs.name = "Le nom de l'entreprise est requis.";
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = 'Adresse e-mail invalide.';
    if (!form.currency.trim()) errs.currency = 'La devise est requise.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      await put('/company', {
        name: form.name.trim(),
        logo: form.logo || null,
        address: form.address.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        currency: form.currency.trim().toUpperCase(),
      });
      await refresh();
      setSaved(true);
      toast.success('Entreprise mise à jour', 'Les informations de votre entreprise ont été enregistrées.');
    } catch (err) {
      setServerError(err.message || "L'enregistrement a échoué.");
    } finally {
      setSaving(false);
    }
  };

  const logoIsData = form.logo.startsWith('data:');
  const logoIsUrl = form.logo && !logoIsData && !form.logo.startsWith('/');

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      {serverError ? <Alert>{serverError}</Alert> : null}
      {saved ? <Alert tone="green">Les informations de l&apos;entreprise ont bien été enregistrées.</Alert> : null}

      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
        <p className="text-[13px] font-bold text-ink">Logo de l&apos;entreprise</p>
        <p className="mt-0.5 text-xs text-slate-500">Affiché dans la barre latérale et sur vos documents exportés.</p>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
          <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {form.logo ? <img src={form.logo} alt="Logo de l'entreprise" className="h-full w-full object-contain p-1.5" /> : <Building2 size={30} className="text-slate-300" />}
          </span>
          <div className="min-w-0 flex-1">
            {errors.logo ? <p className="mb-2 text-xs font-medium text-red-600">{errors.logo}</p> : null}
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ''; }} />
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" icon={Camera} onClick={() => fileRef.current?.click()}>{form.logo ? 'Changer le logo' : 'Importer un logo'}</Button>
              {form.logo ? <Button variant="ghost" size="sm" icon={Trash2} onClick={() => setField('logo', '')}>Retirer</Button> : null}
            </div>
            <div className="mt-2.5">
              <Input
                className="h-9 bg-white text-xs"
                placeholder="Ou URL du logo : https://…"
                value={logoIsUrl ? form.logo : ''}
                onChange={(e) => setField('logo', e.target.value.trim())}
                aria-label="URL du logo"
              />
              {logoIsData ? <p className="mt-1.5 text-[11px] text-slate-400">Image importée depuis votre appareil (PNG, JPG, WebP ou SVG · 1,5 Mo max.).</p> : null}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Nom de l'entreprise" htmlFor="co-name" required error={errors.name} className="sm:col-span-2">
          <Input id="co-name" icon={Building2} value={form.name} invalid={Boolean(errors.name)} onChange={(e) => setField('name', e.target.value)} placeholder="Ex. TechZone Bénin" maxLength={100} />
        </Field>
        <Field label="Devise" htmlFor="co-currency" required error={errors.currency} hint="Utilisée pour tous les montants de l'application.">
          <Select id="co-currency" value={CURRENCIES.includes(form.currency) ? form.currency : '__custom'} onChange={(e) => setField('currency', e.target.value === '__custom' ? '' : e.target.value)}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value="__custom">Autre devise…</option>
          </Select>
          {!CURRENCIES.includes(form.currency) ? (
            <Input className="mt-2" value={form.currency} invalid={Boolean(errors.currency)} onChange={(e) => setField('currency', e.target.value.toUpperCase())} placeholder="Code de la devise (ex. GNF)" maxLength={10} aria-label="Code de devise personnalisé" />
          ) : null}
        </Field>
        <Field label="Téléphone" htmlFor="co-phone" optional>
          <Input id="co-phone" icon={Phone} value={form.phone} onChange={(e) => setField('phone', e.target.value)} placeholder="Ex. +229 01 21 30 45 67" maxLength={40} />
        </Field>
        <Field label="Adresse e-mail" htmlFor="co-email" optional error={errors.email}>
          <Input id="co-email" type="email" icon={Mail} value={form.email} invalid={Boolean(errors.email)} onChange={(e) => setField('email', e.target.value)} placeholder="contact@entreprise.com" maxLength={190} />
        </Field>
        <Field label="Adresse" htmlFor="co-address" optional>
          <Input id="co-address" icon={MapPin} value={form.address} onChange={(e) => setField('address', e.target.value)} placeholder="Ex. Avenue Steinmetz, Cotonou, Bénin" maxLength={250} />
        </Field>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
        <p className="hidden text-xs text-slate-400 sm:block">Entreprise créée le {formatDate(company?.created_at)}</p>
        <Button type="submit" loading={saving} icon={Save}>Enregistrer les modifications</Button>
      </div>
    </form>
  );
}

/* ------------------------------- Profile section --------------------------- */
function ProfileSection() {
  const { user, company, isAdmin, refresh } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ name: user?.name || '', email: user?.email || '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setServerError('');
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Votre nom complet est requis.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = 'Adresse e-mail invalide.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      await patch('/auth/profile', { name: form.name.trim(), email: form.email.trim() });
      await refresh();
      toast.success('Profil mis à jour', 'Vos informations personnelles ont été enregistrées.');
    } catch (err) {
      setServerError(err.message || 'Mise à jour impossible.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-4 sm:flex-row sm:items-center">
        <Avatar name={user?.name} size="xl" className="!rounded-2xl !text-2xl" />
        <div className="min-w-0">
          <p className="truncate text-lg font-bold tracking-tight text-ink">{user?.name}</p>
          <p className="truncate text-sm text-slate-500">{user?.email}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge tone={isAdmin ? 'blue' : 'violet'}>{isAdmin ? 'Administrateur' : 'Gestionnaire de stock'}</Badge>
            <Badge tone="gray">{company?.name}</Badge>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-4" noValidate>
        {serverError ? <Alert>{serverError}</Alert> : null}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nom complet" htmlFor="pf-profile-name" required error={errors.name}>
            <Input id="pf-profile-name" icon={UserRound} value={form.name} invalid={Boolean(errors.name)} onChange={(e) => { setForm({ ...form, name: e.target.value }); setErrors({ ...errors, name: undefined }); }} maxLength={100} />
          </Field>
          <Field label="Adresse e-mail" htmlFor="pf-profile-email" required error={errors.email}>
            <Input id="pf-profile-email" type="email" icon={Mail} value={form.email} invalid={Boolean(errors.email)} onChange={(e) => { setForm({ ...form, email: e.target.value }); setErrors({ ...errors, email: undefined }); }} maxLength={190} />
          </Field>
        </div>
        <div className="rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
          Votre rôle et votre entreprise sont gérés par l&apos;administrateur. Modifier votre adresse e-mail ne change pas votre mot de passe.
        </div>
        <div className="flex justify-end border-t border-slate-100 pt-4">
          <Button type="submit" loading={saving} icon={Save}>Enregistrer le profil</Button>
        </div>
      </form>
    </div>
  );
}

/* ------------------------------ Security section --------------------------- */
function SecuritySection() {
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setServerError('');
    const errs = {};
    if (!form.currentPassword) errs.currentPassword = 'Saisissez votre mot de passe actuel.';
    if (form.newPassword.length < 8) errs.newPassword = 'Le nouveau mot de passe doit contenir au moins 8 caractères.';
    else if (!/[A-Za-zÀ-ÿ]/.test(form.newPassword) || !/\d/.test(form.newPassword)) errs.newPassword = 'Ajoutez au moins une lettre et un chiffre.';
    else if (form.newPassword === form.currentPassword) errs.newPassword = "Le nouveau mot de passe doit être différent de l'actuel.";
    if (form.confirm !== form.newPassword) errs.confirm = 'Les deux mots de passe ne correspondent pas.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const res = await post('/auth/change-password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      toast.success('Mot de passe modifié', res.message || 'Votre mot de passe a été mis à jour.');
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      setErrors({});
    } catch (err) {
      setServerError(err.message || 'Modification impossible.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {serverError ? <Alert>{serverError}</Alert> : null}
      <div className="flex items-start gap-3 rounded-2xl border border-electric-100 bg-electric-50/60 p-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-electric-600 shadow-sm"><ShieldCheck size={18} /></span>
        <div>
          <p className="text-[13.5px] font-bold text-ink">Protégez votre compte</p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">Choisissez un mot de passe d&apos;au moins 8 caractères comprenant une lettre et un chiffre. Vos autres sessions ouvertes seront déconnectées après le changement.</p>
        </div>
      </div>
      <Field label="Mot de passe actuel" htmlFor="sec-current" required error={errors.currentPassword}>
        <Input id="sec-current" type="password" icon={Lock} value={form.currentPassword} invalid={Boolean(errors.currentPassword)} onChange={(e) => { setForm({ ...form, currentPassword: e.target.value }); setErrors({ ...errors, currentPassword: undefined }); }} autoComplete="current-password" placeholder="••••••••" />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Nouveau mot de passe" htmlFor="sec-new" required error={errors.newPassword} hint="8 caractères minimum, avec lettre et chiffre.">
          <Input id="sec-new" type="password" icon={KeyRound} value={form.newPassword} invalid={Boolean(errors.newPassword)} onChange={(e) => { setForm({ ...form, newPassword: e.target.value }); setErrors({ ...errors, newPassword: undefined }); }} autoComplete="new-password" placeholder="••••••••" />
        </Field>
        <Field label="Confirmer le nouveau mot de passe" htmlFor="sec-confirm" required error={errors.confirm}>
          <Input id="sec-confirm" type="password" icon={KeyRound} value={form.confirm} invalid={Boolean(errors.confirm)} onChange={(e) => { setForm({ ...form, confirm: e.target.value }); setErrors({ ...errors, confirm: undefined }); }} autoComplete="new-password" placeholder="••••••••" />
        </Field>
      </div>
      <div className="flex justify-end border-t border-slate-100 pt-4">
        <Button type="submit" loading={saving} icon={KeyRound}>Modifier le mot de passe</Button>
      </div>
    </form>
  );
}

/* --------------------------- Notifications section ------------------------- */
const PREF_ITEMS = [
  { key: 'low_stock', label: 'Stock faible', description: 'Être notifié lorsqu’un produit atteint ou passe sous son seuil d’alerte.' },
  { key: 'out_of_stock', label: 'Rupture de stock', description: 'Être notifié lorsqu’un produit tombe à quantité zéro.' },
  { key: 'entries', label: 'Entrées de stock', description: 'Recevoir une notification à chaque entrée enregistrée par un utilisateur.' },
  { key: 'exits', label: 'Sorties de stock', description: 'Recevoir une notification à chaque sortie enregistrée par un utilisateur.' },
];

function NotificationsSection() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const [prefs, setPrefs] = useState(user?.notif_prefs || { low_stock: true, out_of_stock: true, entries: true, exits: true });
  const [savingKey, setSavingKey] = useState('');

  useEffect(() => {
    if (user?.notif_prefs) setPrefs(user.notif_prefs);
  }, [user]);

  const toggle = async (key, value) => {
    const previous = { ...prefs };
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    setSavingKey(key);
    try {
      await patch('/auth/notification-prefs', next);
      await refresh();
      toast.success('Préférence enregistrée', `Notifications « ${PREF_ITEMS.find((p) => p.key === key)?.label} » ${value ? 'activées' : 'désactivées'}.`);
    } catch (err) {
      setPrefs(previous);
      toast.error('Enregistrement impossible', err.message);
    } finally {
      setSavingKey('');
    }
  };

  const allOn = PREF_ITEMS.every((p) => prefs[p.key]);
  const toggleAll = async () => {
    const value = !allOn;
    const previous = { ...prefs };
    const next = Object.fromEntries(PREF_ITEMS.map((p) => [p.key, value]));
    setPrefs(next);
    setSavingKey('all');
    try {
      await patch('/auth/notification-prefs', next);
      await refresh();
      toast.success('Préférences enregistrées', value ? 'Toutes les notifications sont activées.' : 'Toutes les notifications sont désactivées.');
    } catch (err) {
      setPrefs(previous);
      toast.error('Enregistrement impossible', err.message);
    } finally {
      setSavingKey('');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-electric-600 shadow-sm"><Bell size={17} /></span>
          <div>
            <p className="text-[13.5px] font-bold text-ink">Notifications dans l&apos;application</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500">Choisissez les événements pour lesquels vous souhaitez recevoir une alerte dans la cloche. Les préférences sont propres à votre compte.</p>
          </div>
        </div>
        <Button variant="secondary" size="sm" onClick={toggleAll} loading={savingKey === 'all'} className="shrink-0 self-start sm:self-auto">{allOn ? 'Tout désactiver' : 'Tout activer'}</Button>
      </div>
      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
        {PREF_ITEMS.map((item) => (
          <div key={item.key} className="p-4 sm:px-5">
            <Toggle
              id={`pref-${item.key}`}
              checked={Boolean(prefs[item.key])}
              onChange={(value) => toggle(item.key, value)}
              disabled={Boolean(savingKey) && savingKey !== item.key}
              label={item.label}
              description={item.description}
            />
          </div>
        ))}
      </div>
      <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-slate-400">
        <Check size={13} className="mt-0.5 shrink-0 text-emerald-500" /> Les modifications sont enregistrées automatiquement et s&apos;appliquent immédiatement. Les notifications déjà reçues restent consultables dans la cloche.
      </p>
    </div>
  );
}

/* -------------------------------- Team section ----------------------------- */
const EMPTY_USER = { name: '', email: '', role: 'manager', password: '' };

function TeamSection() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_USER);
  const [addErrors, setAddErrors] = useState({});
  const [addServerError, setAddServerError] = useState('');
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [deactivating, setDeactivating] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [resetForm, setResetForm] = useState({ password: '', confirm: '' });
  const [resetErrors, setResetErrors] = useState({});
  const [resetting, setResetting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await get('/users');
      setUsers(res.users);
    } catch (err) {
      setError(err.message || 'Impossible de charger les utilisateurs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openAdd = () => {
    setAddForm(EMPTY_USER);
    setAddErrors({});
    setAddServerError('');
    setAddOpen(true);
  };

  const submitAdd = async (e) => {
    e.preventDefault();
    setAddServerError('');
    const errs = {};
    if (addForm.name.trim().length < 2) errs.name = 'Le nom complet est requis.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addForm.email.trim())) errs.email = 'Adresse e-mail invalide.';
    if (addForm.password.length < 8) errs.password = 'Au moins 8 caractères.';
    else if (!/[A-Za-zÀ-ÿ]/.test(addForm.password) || !/\d/.test(addForm.password)) errs.password = 'Ajoutez au moins une lettre et un chiffre.';
    setAddErrors(errs);
    if (Object.keys(errs).length) return;
    setAdding(true);
    try {
      await post('/users', { name: addForm.name.trim(), email: addForm.email.trim(), role: addForm.role, password: addForm.password });
      toast.success('Utilisateur ajouté', `« ${addForm.name.trim()} » peut maintenant se connecter avec le rôle ${addForm.role === 'admin' ? 'administrateur' : 'gestionnaire'}.`);
      setAddOpen(false);
      load();
    } catch (err) {
      setAddServerError(err.message || 'Création impossible.');
    } finally {
      setAdding(false);
    }
  };

  const updateUser = async (target, payload, successMessage) => {
    setBusyId(target.id);
    try {
      await patch(`/users/${target.id}`, payload);
      toast.success('Utilisateur mis à jour', successMessage);
      await load();
      return true;
    } catch (err) {
      toast.error('Modification impossible', err.message);
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const changeRole = (target, role) => {
    if (role === target.role) return;
    updateUser(target, { role }, `Le rôle de ${target.name} est désormais ${role === 'admin' ? 'administrateur' : 'gestionnaire'}.`);
  };

  const confirmDeactivate = async () => {
    if (!deactivateTarget) return;
    setDeactivating(true);
    const ok = await updateUser(deactivateTarget, { active: false }, `Le compte de ${deactivateTarget.name} a été désactivé et ses sessions fermées.`);
    setDeactivating(false);
    if (ok) setDeactivateTarget(null);
  };

  const reactivate = (target) => updateUser(target, { active: true }, `Le compte de ${target.name} est de nouveau actif.`);

  const submitReset = async (e) => {
    e.preventDefault();
    const errs = {};
    if (resetForm.password.length < 8) errs.password = 'Au moins 8 caractères.';
    else if (!/[A-Za-zÀ-ÿ]/.test(resetForm.password) || !/\d/.test(resetForm.password)) errs.password = 'Ajoutez au moins une lettre et un chiffre.';
    if (resetForm.confirm !== resetForm.password) errs.confirm = 'Les mots de passe ne correspondent pas.';
    setResetErrors(errs);
    if (Object.keys(errs).length) return;
    setResetting(true);
    const ok = await updateUser(resetTarget, { password: resetForm.password }, `Le mot de passe de ${resetTarget.name} a été réinitialisé. Communiquez-lui le nouveau mot de passe de façon sécurisée.`);
    setResetting(false);
    if (ok) setResetTarget(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-[15px] font-bold tracking-tight text-ink">Utilisateurs de l&apos;entreprise</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">Les administrateurs ont accès à toutes les fonctionnalités. Les gestionnaires consultent le stock et enregistrent les entrées et sorties.</p>
        </div>
        <Button icon={UserPlus} size="sm" onClick={openAdd} className="shrink-0 self-start sm:self-auto">Ajouter un utilisateur</Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-electric-100 bg-electric-50/50 p-3.5">
          <p className="flex items-center gap-2 text-[12.5px] font-bold text-ink"><ShieldCheck size={15} className="text-electric-600" /> Administrateur</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600">Produits, catégories, fournisseurs, ajustements, équipe, paramètres et rapports.</p>
        </div>
        <div className="rounded-xl border border-violet-100 bg-violet-50/50 p-3.5">
          <p className="flex items-center gap-2 text-[12.5px] font-bold text-ink"><Users size={15} className="text-violet-600" /> Gestionnaire de stock</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600">Consultation, entrées et sorties de stock, historique et rapports. Paramètres limités à son profil.</p>
        </div>
      </div>

      {error ? (
        <Alert>{error}</Alert>
      ) : loading && users.length === 0 ? (
        <div className="flex justify-center py-10"><Spinner /></div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full min-w-[760px] border-collapse">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="th pl-5">Utilisateur</th>
                <th className="th">Rôle</th>
                <th className="th">Statut</th>
                <th className="th">Créé le</th>
                <th className="th pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isSelf = u.id === me?.id;
                const busy = busyId === u.id;
                return (
                  <tr key={u.id} className="table-row">
                    <td className="td pl-5">
                      <div className="flex items-center gap-3">
                        <Avatar name={u.name} size="sm" />
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 truncate font-semibold text-ink">{u.name}{isSelf ? <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">Vous</span> : null}</p>
                          <p className="truncate text-xs text-slate-500">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="td">
                      <Select
                        value={u.role}
                        disabled={isSelf || busy}
                        onChange={(e) => changeRole(u, e.target.value)}
                        className="h-9 w-[168px] text-xs"
                        aria-label={`Rôle de ${u.name}`}
                        title={isSelf ? 'Vous ne pouvez pas modifier votre propre rôle' : undefined}
                      >
                        <option value="admin">Administrateur</option>
                        <option value="manager">Gestionnaire</option>
                      </Select>
                    </td>
                    <td className="td">
                      <Badge tone={u.active ? 'green' : 'gray'} dot>{u.active ? 'Actif' : 'Désactivé'}</Badge>
                    </td>
                    <td className="td whitespace-nowrap text-[12.5px] text-slate-500">{formatDate(u.created_at)}</td>
                    <td className="td pr-5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="ghost" size="xs" icon={KeyRound} disabled={busy} onClick={() => { setResetTarget(u); setResetForm({ password: '', confirm: '' }); setResetErrors({}); }}>Mot de passe</Button>
                        {u.active ? (
                          <Button variant="danger-soft" size="xs" icon={Lock} disabled={busy || isSelf} onClick={() => setDeactivateTarget(u)}>Désactiver</Button>
                        ) : (
                          <Button variant="secondary" size="xs" icon={Check} disabled={busy} onClick={() => reactivate(u)}>Réactiver</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-[11.5px] leading-relaxed text-slate-400">
        Par sécurité, l&apos;entreprise conserve toujours au moins un administrateur actif et vous ne pouvez ni désactiver ni rétrograder votre propre compte. Les comptes désactivés perdent immédiatement l&apos;accès à l&apos;application.
      </p>

      {/* Add user modal */}
      <Modal
        open={addOpen}
        onClose={() => { if (!adding) setAddOpen(false); }}
        title="Ajouter un utilisateur"
        subtitle="Créez un accès pour un membre de votre équipe. Communiquez-lui son mot de passe temporaire de façon sécurisée."
        size="md"
        headerIcon={UserPlus}
        headerIconClass="bg-violet-50 text-violet-600"
        closeOnBackdrop={!adding}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)} disabled={adding}>Annuler</Button>
            <Button type="submit" form="add-user-form" loading={adding} icon={Plus}>Créer l&apos;utilisateur</Button>
          </>
        }
      >
        <form id="add-user-form" onSubmit={submitAdd} className="space-y-4" noValidate>
          {addServerError ? <Alert>{addServerError}</Alert> : null}
          <Field label="Nom complet" htmlFor="nu-name" required error={addErrors.name}>
            <Input id="nu-name" icon={UserRound} value={addForm.name} invalid={Boolean(addErrors.name)} onChange={(e) => { setAddForm({ ...addForm, name: e.target.value }); setAddErrors({ ...addErrors, name: undefined }); }} placeholder="Ex. Chantal Houngbédji" maxLength={100} autoFocus />
          </Field>
          <Field label="Adresse e-mail" htmlFor="nu-email" required error={addErrors.email}>
            <Input id="nu-email" type="email" icon={Mail} value={addForm.email} invalid={Boolean(addErrors.email)} onChange={(e) => { setAddForm({ ...addForm, email: e.target.value }); setAddErrors({ ...addErrors, email: undefined }); }} placeholder="prenom@entreprise.com" maxLength={190} autoComplete="off" />
          </Field>
          <Field label="Rôle" htmlFor="nu-role" required>
            <Select id="nu-role" value={addForm.role} onChange={(e) => setAddForm({ ...addForm, role: e.target.value })}>
              <option value="manager">Gestionnaire de stock — entrées, sorties, consultation</option>
              <option value="admin">Administrateur — accès complet</option>
            </Select>
          </Field>
          <Field label="Mot de passe temporaire" htmlFor="nu-password" required error={addErrors.password} hint="8 caractères minimum, avec au moins une lettre et un chiffre.">
            <Input id="nu-password" type="text" icon={KeyRound} value={addForm.password} invalid={Boolean(addErrors.password)} onChange={(e) => { setAddForm({ ...addForm, password: e.target.value }); setAddErrors({ ...addErrors, password: undefined }); }} placeholder="Ex. Equipe2026!" maxLength={200} autoComplete="off" className="font-mono" />
          </Field>
        </form>
      </Modal>

      {/* Reset password modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => { if (!resetting) setResetTarget(null); }}
        title="Réinitialiser le mot de passe"
        subtitle={resetTarget ? `Définissez un nouveau mot de passe pour ${resetTarget.name} (${resetTarget.email}).` : ''}
        size="sm"
        headerIcon={KeyRound}
        closeOnBackdrop={!resetting}
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetTarget(null)} disabled={resetting}>Annuler</Button>
            <Button type="submit" form="reset-user-form" loading={resetting} icon={KeyRound}>Réinitialiser</Button>
          </>
        }
      >
        <form id="reset-user-form" onSubmit={submitReset} className="space-y-4" noValidate>
          <Field label="Nouveau mot de passe" htmlFor="ru-password" required error={resetErrors.password} hint="8 caractères minimum, avec au moins une lettre et un chiffre.">
            <Input id="ru-password" type="text" icon={Lock} value={resetForm.password} invalid={Boolean(resetErrors.password)} onChange={(e) => { setResetForm({ ...resetForm, password: e.target.value }); setResetErrors({ ...resetErrors, password: undefined }); }} placeholder="Nouveau mot de passe" maxLength={200} autoComplete="off" className="font-mono" autoFocus />
          </Field>
          <Field label="Confirmer le mot de passe" htmlFor="ru-confirm" required error={resetErrors.confirm}>
            <Input id="ru-confirm" type="text" icon={Lock} value={resetForm.confirm} invalid={Boolean(resetErrors.confirm)} onChange={(e) => { setResetForm({ ...resetForm, confirm: e.target.value }); setResetErrors({ ...resetErrors, confirm: undefined }); }} placeholder="Confirmer" maxLength={200} autoComplete="off" className="font-mono" />
          </Field>
          {resetTarget && resetTarget.id !== me?.id ? (
            <p className="rounded-xl bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-800">Les sessions ouvertes de cet utilisateur seront immédiatement fermées.</p>
          ) : (
            <p className="rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-500">Vous modifiez votre propre mot de passe : vos autres sessions seront fermées, la session actuelle reste active.</p>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        onClose={() => { if (!deactivating) setDeactivateTarget(null); }}
        onConfirm={confirmDeactivate}
        loading={deactivating}
        title="Désactiver cet utilisateur ?"
        confirmLabel="Désactiver le compte"
        message={
          <div className="space-y-2">
            <p><span className="font-semibold text-ink">{deactivateTarget?.name}</span> ({deactivateTarget?.email}) ne pourra plus se connecter et toutes ses sessions seront fermées.</p>
            <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[12.5px] text-slate-500">Vous pourrez réactiver ce compte à tout moment. Ses mouvements de stock passés restent inchangés et tracés à son nom.</p>
          </div>
        }
      />
    </div>
  );
}

/* ---------------------------------- Page ----------------------------------- */
export default function SettingsPage() {
  const { user, company, isAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabs = ALL_TABS.filter((t) => !t.adminOnly || isAdmin);
  const requested = searchParams.get('tab');
  const activeTab = tabs.some((t) => t.key === requested) ? requested : tabs[0].key;
  const current = tabs.find((t) => t.key === activeTab) || tabs[0];

  const selectTab = (key) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', key);
    setSearchParams(next, { replace: true });
  };

  const section = {
    entreprise: <CompanySection />,
    profil: <ProfileSection />,
    securite: <SecuritySection />,
    notifications: <NotificationsSection />,
    equipe: <TeamSection />,
  }[activeTab];

  return (
    <div className="page-enter space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-[28px]">Paramètres</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          {isAdmin ? 'Configurez votre entreprise, votre compte et les accès de votre équipe.' : 'Gérez votre profil, votre mot de passe et vos préférences de notification.'}
        </p>
      </div>

      {!isAdmin ? (
        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-[12.5px] leading-relaxed text-slate-500 shadow-card">
          <Lock size={16} className="mt-0.5 shrink-0 text-slate-400" />
          <span>En tant que <span className="font-semibold text-slate-700">gestionnaire de stock</span>, vous pouvez modifier votre profil, votre mot de passe et vos notifications. Les paramètres de l&apos;entreprise et la gestion de l&apos;équipe sont réservés à l&apos;administrateur.</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <aside className="lg:col-span-4 xl:col-span-3">
          <div className="card overflow-hidden p-2 lg:sticky lg:top-24">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = t.key === activeTab;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => selectTab(t.key)}
                  className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition', active ? 'bg-electric-50 ring-1 ring-inset ring-electric-200' : 'hover:bg-slate-50')}
                >
                  <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', active ? 'bg-electric-500 text-white' : 'bg-slate-100 text-slate-500')}><Icon size={17} /></span>
                  <span className="min-w-0">
                    <span className={cx('block text-[13px] font-bold', active ? 'text-electric-800' : 'text-slate-700')}>{t.label}</span>
                    <span className="mt-0.5 block truncate text-[11px] text-slate-500">{t.desc}</span>
                  </span>
                </button>
              );
            })}
            <div className="mt-1 border-t border-slate-100 px-3 py-3">
              <p className="text-[10.5px] font-medium uppercase tracking-wider text-slate-400">Session actuelle</p>
              <p className="mt-1.5 truncate text-xs font-semibold text-slate-700">{user?.name}</p>
              <p className="truncate text-[11px] text-slate-400">{user?.email}</p>
              <p className="mt-1 truncate text-[11px] text-slate-400">{company?.name}</p>
            </div>
          </div>
        </aside>

        <section className="min-w-0 lg:col-span-8 xl:col-span-9">
          <div className="card p-5 sm:p-6">
            <div className="mb-5 flex items-start gap-3.5 border-b border-slate-100 pb-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-white"><current.icon size={19} /></span>
              <div>
                <h2 className="text-[17px] font-bold tracking-tight text-ink">{current.label}</h2>
                <p className="mt-0.5 text-[13px] text-slate-500">{current.desc}</p>
              </div>
            </div>
            {section}
          </div>
        </section>
      </div>
    </div>
  );
}
