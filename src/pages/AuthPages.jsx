import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  BellRing,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserRound,
  Building2,
  Boxes,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { post } from '../lib/api.js';
import { Button, Field, Input, Spinner, cx } from '../components/ui.jsx';
import { BrandMark } from '../components/Layout.jsx';

/* ------------------------------- Shared shell ------------------------------ */
function AuthShell({ children, wide = false }) {
  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <aside className="relative hidden min-h-screen overflow-hidden bg-navy-950 lg:flex lg:flex-col">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-32 -top-32 h-[440px] w-[440px] rounded-full bg-electric-600/30 blur-[110px]" />
          <div className="absolute -bottom-40 right-[-100px] h-[480px] w-[480px] rounded-full bg-electric-500/20 blur-[120px]" />
          <div
            className="absolute inset-0 opacity-[0.07]"
            style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)', backgroundSize: '46px 46px' }}
          />
          <div className="absolute right-16 top-24 h-40 w-40 rounded-full border border-white/10" />
          <div className="absolute right-28 top-36 h-64 w-64 rounded-full border border-white/[0.06]" />
        </div>

        <div className="relative z-10 flex min-h-screen flex-col px-10 py-9 xl:px-16 xl:py-11">
          <Link to="/" className="flex items-center gap-3 self-start">
            <BrandMark size={40} />
            <div className="leading-tight">
              <p className="text-lg font-bold tracking-tight text-white">
                Stock<span className="text-electric-300">Pilot</span>
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Gestion de stock</p>
            </div>
          </Link>

          <div className="my-auto max-w-[540px] py-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-electric-400/25 bg-electric-500/10 px-3 py-1.5 text-[11.5px] font-semibold text-electric-200">
              <Sparkles size={13} /> Conçu pour les commerces et PME
            </div>
            <h1 className="mt-6 text-[42px] font-bold leading-[1.08] tracking-[-0.03em] text-white xl:text-[52px]">
              Gardez le contrôle sur <span className="bg-gradient-to-r from-electric-300 to-electric-500 bg-clip-text text-transparent">votre stock.</span>
            </h1>
            <p className="mt-5 max-w-[480px] text-[15px] leading-relaxed text-slate-300">
              Suivez vos marchandises, maîtrisez vos entrées et sorties et prenez de meilleures décisions, depuis une interface simple et fiable.
            </p>

            <div className="mt-8 space-y-3.5">
              {[
                { icon: Boxes, title: 'Stock toujours à jour', text: 'Chaque entrée ou sortie met à jour vos quantités automatiquement.' },
                { icon: BellRing, title: 'Alertes intelligentes', text: 'Soyez prévenu dès qu’un produit atteint son seuil ou tombe en rupture.' },
                { icon: BarChart3, title: 'Rapports clairs', text: 'Visualisez vos performances et exportez vos rapports en PDF ou Excel.' },
              ].map((f) => {
                const Icon = f.icon;
                return (
                  <div key={f.title} className="flex items-start gap-3.5">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-electric-300">
                      <Icon size={17} />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">{f.title}</p>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-slate-400">{f.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Floating preview */}
          <div className="relative z-10 grid max-w-[540px] grid-cols-[1.35fr_1fr] gap-3.5">
            <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-md">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-300">Valeur du stock</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  <TrendingUp size={11} /> +12,4 %
                </span>
              </div>
              <p className="mt-1.5 text-xl font-bold tracking-tight text-white">2 773 000 FCFA</p>
              <svg viewBox="0 0 260 62" className="mt-3 h-14 w-full" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="authSpark" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#5B88FF" stopOpacity="0.45" />
                    <stop offset="1" stopColor="#5B88FF" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d="M0 48 C20 44 30 52 48 40 S78 30 98 36 128 44 148 26 178 22 198 16 232 10 260 4 V62 H0 Z" fill="url(#authSpark)" />
                <path d="M0 48 C20 44 30 52 48 40 S78 30 98 36 128 44 148 26 178 22 198 16 232 10 260 4" fill="none" stroke="#8FB0FF" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300"><BellRing size={14} /></span>
                <span className="text-[11px] font-semibold text-white">Alertes stock</span>
              </div>
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between rounded-lg bg-white/[0.06] px-2.5 py-1.5">
                  <span className="truncate text-[10.5px] text-slate-300">Galaxy A15</span>
                  <span className="text-[10px] font-bold text-amber-300">3 restants</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-white/[0.06] px-2.5 py-1.5">
                  <span className="truncate text-[10.5px] text-slate-300">Redmi Note 13</span>
                  <span className="text-[10px] font-bold text-red-300">Rupture</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-white/[0.06] px-2.5 py-1.5">
                  <span className="truncate text-[10.5px] text-slate-300">Écouteurs Pro</span>
                  <span className="text-[10px] font-bold text-amber-300">7 restants</span>
                </div>
              </div>
            </div>
          </div>

          <p className="relative z-10 mt-7 flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck size={13} /> Données isolées par entreprise · Démonstration avec données fictives
          </p>
        </div>
      </aside>

      {/* Form panel */}
      <main className="flex min-h-screen flex-col items-center justify-center px-5 py-8 sm:px-10">
        <div className={cx('w-full', wide ? 'max-w-[520px]' : 'max-w-[430px]')}>
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <BrandMark size={38} />
            <div className="leading-tight">
              <p className="text-lg font-bold tracking-tight text-ink">Stock<span className="text-electric-500">Pilot</span></p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Gestion de stock</p>
            </div>
          </div>
          {children}
          <p className="mt-6 text-center text-[11px] text-slate-400">
            <Link
              to="/telecharger"
              className="font-semibold text-slate-500 underline-offset-2 transition hover:text-electric-600 hover:underline"
            >
              Télécharger l&apos;application
            </Link>
            <span className="mx-1.5 text-slate-300">·</span>
            <a
              href="https://dameo.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-slate-500 underline-offset-2 transition hover:text-electric-600 hover:underline"
            >
              Réalisé par DAMEO
            </a>
          </p>
        </div>
      </main>
    </div>
  );
}

function PasswordInput({ value, onChange, placeholder = '••••••••', id, invalid, autoComplete = 'current-password', name, disabled }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
      <input
        id={id}
        name={name}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        disabled={disabled}
        className={cx(
          'h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-11 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-electric-500 focus:ring-4 focus:ring-electric-500/10 disabled:bg-slate-50',
          invalid && 'border-red-300 focus:border-red-500 focus:ring-red-500/10',
        )}
      />
      <button type="button" onClick={() => setVisible((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600" aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

function ErrorBanner({ message }) {
  if (!message) return null;
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-red-200/80 bg-red-50 px-3.5 py-3 text-[13px] font-medium text-red-700 animate-fade-in" role="alert">
      <AlertCircle size={17} className="mt-0.5 shrink-0" />
      <span className="leading-snug">{message}</span>
    </div>
  );
}

function SuccessBanner({ children }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50 px-3.5 py-3 text-[13px] font-medium text-emerald-800 animate-fade-in" role="status">
      <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
      <div className="leading-relaxed">{children}</div>
    </div>
  );
}

/* ---------------------------------- Login ---------------------------------- */
export function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState('');

  const from = location.state?.from || '/';

  const doLogin = async (email, password, demoKey) => {
    setServerError('');
    setErrors({});
    if (!email.trim() || !password) {
      setErrors({ email: !email.trim() ? 'L’adresse e-mail est requise.' : '', password: !password ? 'Le mot de passe est requis.' : '' });
      return;
    }
    if (demoKey) setDemoLoading(demoKey);
    else setLoading(true);
    try {
      const data = await login(email.trim(), password);
      toast.success(`Bienvenue, ${data.user.name.split(' ')[0]} !`, 'Vous êtes connecté à StockPilot.');
      navigate(from, { replace: true });
    } catch (error) {
      setServerError(error.message || 'Connexion impossible.');
    } finally {
      setLoading(false);
      setDemoLoading('');
    }
  };

  const submit = (e) => {
    e.preventDefault();
    doLogin(form.email, form.password);
  };

  return (
    <AuthShell>
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-electric-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-electric-700">
          Espace sécurisé
        </span>
        <h2 className="mt-4 text-[30px] font-bold leading-tight tracking-[-0.025em] text-ink">Bon retour !</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">Connectez-vous pour retrouver votre stock, vos produits et vos rapports.</p>

        <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
          <ErrorBanner message={serverError} />
          <Field label="Adresse e-mail" htmlFor="login-email" error={errors.email}>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="vous@entreprise.com"
              icon={Mail}
              className="h-11"
              value={form.email}
              invalid={Boolean(errors.email)}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </Field>
          <Field label="Mot de passe" htmlFor="login-password" error={errors.password}>
            <PasswordInput
              id="login-password"
              value={form.password}
              invalid={Boolean(errors.password)}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </Field>
          <div className="flex justify-end">
            <Link to="/mot-de-passe-oublie" className="text-[12.5px] font-semibold text-electric-600 transition hover:text-electric-700">
              Mot de passe oublié ?
            </Link>
          </div>
          <Button type="submit" size="lg" loading={loading} disabled={Boolean(demoLoading)} iconRight={ArrowRight} className="w-full">
            Se connecter
          </Button>
        </form>

        <div className="my-6 flex items-center gap-3">
          <span className="h-px flex-1 bg-slate-200" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Ou essayer la démo</span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
          <div className="mb-3 flex items-start gap-2.5">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-white"><Sparkles size={14} /></span>
            <p className="text-xs leading-relaxed text-slate-500">
              Découvrez StockPilot avec l&apos;entreprise fictive <span className="font-semibold text-slate-700">TechZone Bénin</span> et ses données de démonstration.
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={Boolean(demoLoading) || loading}
              onClick={() => doLogin('admin@stockpilot.demo', 'Admin123!', 'admin')}
              className="group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left transition hover:border-electric-300 hover:shadow-sm disabled:opacity-60"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-electric-50 text-electric-600"><ShieldCheck size={16} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-bold text-ink">Administrateur</span>
                <span className="block truncate text-[10.5px] text-slate-500">Accès complet</span>
              </span>
              {demoLoading === 'admin' ? <Spinner size={15} /> : <ArrowRight size={15} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-electric-500" />}
            </button>
            <button
              type="button"
              disabled={Boolean(demoLoading) || loading}
              onClick={() => doLogin('gestion@stockpilot.demo', 'Gestion123!', 'manager')}
              className="group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left transition hover:border-electric-300 hover:shadow-sm disabled:opacity-60"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600"><Boxes size={16} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-bold text-ink">Gestionnaire</span>
                <span className="block truncate text-[10.5px] text-slate-500">Entrées & sorties</span>
              </span>
              {demoLoading === 'manager' ? <Spinner size={15} /> : <ArrowRight size={15} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-electric-500" />}
            </button>
          </div>
          <p className="mt-3 text-center text-[10.5px] leading-relaxed text-slate-400">
            Identifiants : admin@stockpilot.demo / Admin123! · gestion@stockpilot.demo / Gestion123!
          </p>
        </div>

        <p className="mt-7 text-center text-[13px] text-slate-500">
          Pas encore de compte ?{' '}
          <Link to="/inscription" className="font-semibold text-electric-600 transition hover:text-electric-700">
            Créer mon espace entreprise
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}

/* --------------------------------- Register -------------------------------- */
export function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ companyName: '', name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const e = {};
    if (form.companyName.trim().length < 2) e.companyName = "Le nom de l'entreprise est requis.";
    if (form.name.trim().length < 2) e.name = 'Votre nom complet est requis.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = 'Adresse e-mail invalide.';
    if (form.password.length < 8) e.password = 'Au moins 8 caractères.';
    else if (!/[A-Za-zÀ-ÿ]/.test(form.password) || !/\d/.test(form.password)) e.password = 'Ajoutez au moins une lettre et un chiffre.';
    if (form.confirm !== form.password) e.confirm = 'Les mots de passe ne correspondent pas.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!validate()) return;
    setLoading(true);
    try {
      const data = await register({ companyName: form.companyName, name: form.name, email: form.email, password: form.password });
      toast.success('Votre espace est prêt !', `Bienvenue ${data.user.name.split(' ')[0]}, configurez votre entreprise puis ajoutez vos produits.`);
      navigate('/', { replace: true });
    } catch (error) {
      setServerError(error.message || 'Inscription impossible.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell wide>
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
          Essai gratuit · Sans engagement
        </span>
        <h2 className="mt-4 text-[30px] font-bold leading-tight tracking-[-0.025em] text-ink">Créez votre espace entreprise</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">Quelques informations suffisent pour commencer à gérer votre stock. Vous serez administrateur de votre espace.</p>

        <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
          <ErrorBanner message={serverError} />
          <Field label="Nom de l'entreprise" htmlFor="reg-company" required error={errors.companyName}>
            <Input id="reg-company" icon={Building2} className="h-11" placeholder="Ex. Boutique Horizon" value={form.companyName} invalid={Boolean(errors.companyName)} onChange={(e) => setForm({ ...form, companyName: e.target.value })} autoComplete="organization" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nom complet" htmlFor="reg-name" required error={errors.name}>
              <Input id="reg-name" icon={UserRound} className="h-11" placeholder="Ex. Awa Soglo" value={form.name} invalid={Boolean(errors.name)} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" />
            </Field>
            <Field label="Adresse e-mail" htmlFor="reg-email" required error={errors.email}>
              <Input id="reg-email" type="email" icon={Mail} className="h-11" placeholder="vous@entreprise.com" value={form.email} invalid={Boolean(errors.email)} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Mot de passe" htmlFor="reg-password" required error={errors.password} hint="8 caractères min., avec lettre et chiffre.">
              <PasswordInput id="reg-password" value={form.password} invalid={Boolean(errors.password)} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
            </Field>
            <Field label="Confirmer le mot de passe" htmlFor="reg-confirm" required error={errors.confirm}>
              <PasswordInput id="reg-confirm" value={form.confirm} invalid={Boolean(errors.confirm)} onChange={(e) => setForm({ ...form, confirm: e.target.value })} autoComplete="new-password" />
            </Field>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-3 text-[12px] leading-relaxed text-slate-500">
            Votre espace est totalement isolé : seuls les utilisateurs de votre entreprise peuvent accéder à vos produits, mouvements et rapports.
          </div>
          <Button type="submit" size="lg" loading={loading} iconRight={ArrowRight} className="w-full">
            Créer mon espace
          </Button>
        </form>

        <p className="mt-6 text-center text-[13px] text-slate-500">
          Vous avez déjà un compte ?{' '}
          <Link to="/login" className="font-semibold text-electric-600 transition hover:text-electric-700">
            Se connecter
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}

/* ------------------------------ Forgot password ---------------------------- */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Veuillez saisir une adresse e-mail valide.');
      return;
    }
    setLoading(true);
    try {
      const data = await post('/auth/forgot-password', { email: email.trim() });
      setResult(data);
    } catch (err) {
      setError(err.message || 'Demande impossible pour le moment.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <div>
        <Link to="/login" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-500 transition hover:text-electric-600">
          ← Retour à la connexion
        </Link>
        <h2 className="mt-5 text-[28px] font-bold leading-tight tracking-[-0.025em] text-ink">Mot de passe oublié ?</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">Saisissez l&apos;adresse e-mail de votre compte. Nous générerons un lien sécurisé pour choisir un nouveau mot de passe.</p>

        {result ? (
          <div className="mt-6 space-y-4">
            <SuccessBanner>
              <p className="font-semibold">Demande prise en compte</p>
              <p className="mt-0.5 font-normal">{result.message}</p>
            </SuccessBanner>
            {result.resetToken ? (
              <div className="rounded-2xl border border-electric-200 bg-electric-50/70 p-4">
                <p className="text-xs leading-relaxed text-electric-900/80">{result.demoNotice}</p>
                <Link to={`/reinitialiser-mot-de-passe?token=${encodeURIComponent(result.resetToken)}`} className="mt-3 block">
                  <Button className="w-full" size="lg" iconRight={ArrowRight}>
                    Définir un nouveau mot de passe
                  </Button>
                </Link>
                <p className="mt-2.5 text-center text-[11px] text-electric-800/70">Ce lien est valable 30 minutes et ne peut être utilisé qu&apos;une seule fois.</p>
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-slate-500">Si vous ne recevez rien, vérifiez l&apos;adresse saisie ou contactez votre administrateur.</p>
            )}
            <button type="button" onClick={() => { setResult(null); setEmail(''); }} className="text-[12.5px] font-semibold text-electric-600 hover:text-electric-700">
              Utiliser une autre adresse
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <ErrorBanner message={error} />
            <Field label="Adresse e-mail" htmlFor="forgot-email">
              <Input id="forgot-email" type="email" icon={Mail} className="h-11" placeholder="vous@entreprise.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </Field>
            <Button type="submit" size="lg" loading={loading} iconRight={ArrowRight} className="w-full">
              Envoyer le lien de réinitialisation
            </Button>
            <p className="text-center text-[11.5px] leading-relaxed text-slate-400">Par sécurité, la réponse est identique que l&apos;adresse soit associée à un compte ou non.</p>
          </form>
        )}
      </div>
    </AuthShell>
  );
}

/* ------------------------------ Reset password ----------------------------- */
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setServerError('');
    const errs = {};
    if (form.password.length < 8) errs.password = 'Au moins 8 caractères.';
    else if (!/[A-Za-zÀ-ÿ]/.test(form.password) || !/\d/.test(form.password)) errs.password = 'Ajoutez au moins une lettre et un chiffre.';
    if (form.confirm !== form.password) errs.confirm = 'Les mots de passe ne correspondent pas.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setLoading(true);
    try {
      await post('/auth/reset-password', { token, password: form.password });
      setDone(true);
      toast.success('Mot de passe réinitialisé', 'Vous pouvez maintenant vous connecter.');
    } catch (error) {
      setServerError(error.message || 'Réinitialisation impossible.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <div>
        <Link to="/login" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-500 transition hover:text-electric-600">
          ← Retour à la connexion
        </Link>
        <h2 className="mt-5 text-[28px] font-bold leading-tight tracking-[-0.025em] text-ink">Nouveau mot de passe</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">Choisissez un mot de passe solide. Toutes vos sessions ouvertes seront déconnectées par sécurité.</p>

        {!token ? (
          <div className="mt-6 space-y-4">
            <ErrorBanner message="Lien de réinitialisation incomplet ou invalide." />
            <Link to="/mot-de-passe-oublie" className="block">
              <Button className="w-full" size="lg">Refaire une demande</Button>
            </Link>
          </div>
        ) : done ? (
          <div className="mt-6 space-y-4">
            <SuccessBanner>
              <p className="font-semibold">Mot de passe modifié avec succès</p>
              <p className="mt-0.5 font-normal">Vous pouvez dès maintenant vous connecter avec votre nouveau mot de passe.</p>
            </SuccessBanner>
            <Button size="lg" className="w-full" iconRight={ArrowRight} onClick={() => navigate('/login', { replace: true })}>
              Aller à la connexion
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <ErrorBanner message={serverError} />
            <Field label="Nouveau mot de passe" htmlFor="reset-password" required error={errors.password} hint="8 caractères minimum, avec au moins une lettre et un chiffre.">
              <PasswordInput id="reset-password" value={form.password} invalid={Boolean(errors.password)} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
            </Field>
            <Field label="Confirmer le mot de passe" htmlFor="reset-confirm" required error={errors.confirm}>
              <PasswordInput id="reset-confirm" value={form.confirm} invalid={Boolean(errors.confirm)} onChange={(e) => setForm({ ...form, confirm: e.target.value })} autoComplete="new-password" />
            </Field>
            <Button type="submit" size="lg" loading={loading} iconRight={ArrowRight} className="w-full">
              Réinitialiser mon mot de passe
            </Button>
          </form>
        )}
      </div>
    </AuthShell>
  );
}
