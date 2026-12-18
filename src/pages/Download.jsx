import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Globe,
  Monitor,
  MoreVertical,
  RefreshCw,
  Share,
  ShieldCheck,
  Smartphone,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { BrandMark } from '../components/Layout.jsx';
import { Button } from '../components/ui.jsx';
import { detectPlatform, usePwaInstall } from '../lib/pwa.js';

const STEPS = {
  windows: [
    'Ouvrez StockPilot dans Chrome ou Edge sur votre ordinateur (Windows 10 ou 11).',
    'Cliquez sur « Installer StockPilot » en haut de cette page. Sinon, ouvrez le menu du navigateur (⋮ ou …) puis « Installer StockPilot » (ou Applications → Installer ce site en tant qu’application).',
    'Confirmez : l’icône StockPilot apparaît sur le bureau et dans le menu Démarrer. L’application s’ouvre dans sa propre fenêtre, sans barre d’adresse.',
  ],
  android: [
    'Ouvrez StockPilot dans Chrome sur votre téléphone ou tablette Android.',
    'Appuyez sur « Installer StockPilot » en haut de cette page. Sinon, ouvrez le menu ⋮ puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».',
    'Confirmez : l’icône StockPilot apparaît sur l’écran d’accueil et dans la liste des applications. Elle s’ouvre en plein écran.',
  ],
};

const PLATFORM_LABEL = {
  windows: 'Windows',
  android: 'Android',
  ios: 'iPhone / iPad',
  mac: 'macOS',
  other: 'votre appareil',
};

function StepList({ steps }) {
  return (
    <ol className="mt-5 space-y-3.5">
      {steps.map((step, index) => (
        <li key={step} className="flex items-start gap-3">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-electric-50 text-[11px] font-bold text-electric-700">
            {index + 1}
          </span>
          <p className="text-[13px] leading-relaxed text-slate-600">{step}</p>
        </li>
      ))}
    </ol>
  );
}

export default function DownloadPage() {
  const { user, loading } = useAuth();
  const { canInstall, installed, install } = usePwaInstall();
  const toast = useToast();
  const navigate = useNavigate();
  const [installing, setInstalling] = useState(false);
  const platform = useMemo(() => detectPlatform(), []);

  const handleInstall = async () => {
    if (installing) return;
    setInstalling(true);
    try {
      const outcome = await install();
      if (outcome === 'accepted') {
        toast.success('StockPilot est en cours d’installation sur votre appareil.');
      } else if (outcome === 'dismissed') {
        toast.info('Installation annulée. Vous pouvez réessayer à tout moment.');
      } else {
        toast.info('Utilisez le menu de votre navigateur pour installer StockPilot (étapes ci-dessous).');
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-3" aria-label="StockPilot — accueil">
            <BrandMark size={36} />
            <span className="leading-tight">
              <span className="block text-[15px] font-bold tracking-tight text-ink">
                Stock<span className="text-electric-500">Pilot</span>
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Gestion de stock</span>
            </span>
          </Link>

          <div className="ml-auto flex items-center gap-2">
            {loading ? null : user ? (
              <Button variant="secondary" size="sm" icon={ArrowLeft} onClick={() => navigate('/')}>
                Ouvrir StockPilot
              </Button>
            ) : (
              <Button variant="secondary" size="sm" iconRight={ArrowRight} onClick={() => navigate('/login')}>
                Se connecter
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        {/* Hero */}
        <section className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-electric-200 bg-electric-50 px-3 py-1.5 text-[11.5px] font-semibold text-electric-700">
            <Sparkles size={13} /> Application installable · Windows &amp; Android
          </span>
          <h1 className="mx-auto mt-5 max-w-2xl text-3xl font-bold leading-tight tracking-[-0.03em] text-ink sm:text-4xl">
            Emportez StockPilot <span className="text-electric-600">partout avec vous.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-[15px] leading-relaxed text-slate-500">
            Installez StockPilot directement depuis votre navigateur sur votre ordinateur Windows ou votre téléphone Android : une
            icône comme une vraie application, en plein écran, avec le même compte et les mêmes données synchronisées.
          </p>
        </section>

        {/* Statut / bouton d'installation */}
        <section className="mx-auto mt-8 max-w-2xl">
          {installed ? (
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-4 text-left sm:items-center">
              <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-600 sm:mt-0" />
              <div>
                <p className="text-sm font-semibold text-emerald-900">StockPilot est installé sur cet appareil.</p>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-emerald-800/80">
                  Ouvrez-la depuis votre menu Démarrer (Windows) ou votre écran d’accueil (Android). Vous pouvez fermer cet onglet.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card sm:flex sm:items-center sm:justify-between sm:gap-4 sm:p-5">
              <div className="min-w-0 text-left">
                {canInstall ? (
                  <>
                    <p className="text-sm font-semibold text-ink">Installation en un clic disponible</p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-slate-500">
                      Votre navigateur ({PLATFORM_LABEL[platform] || 'compatible'}) peut installer StockPilot maintenant.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-ink">Installer depuis le menu du navigateur</p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-slate-500">
                      Le bouton automatique n’est pas disponible sur ce navigateur ou cet appareil. Suivez les étapes ci-dessous
                      (Chrome ou Edge recommandé).
                    </p>
                  </>
                )}
              </div>
              {canInstall ? (
                <Button
                  size="lg"
                  icon={Download}
                  loading={installing}
                  onClick={handleInstall}
                  className="mt-4 w-full shrink-0 sm:mt-0 sm:w-auto"
                >
                  Installer StockPilot
                </Button>
              ) : null}
            </div>
          )}
        </section>

        {/* Plateformes */}
        <section className="mt-8 grid gap-5 md:grid-cols-2">
          <article className="card flex flex-col p-6">
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-electric-50 text-electric-600">
                <Monitor size={23} />
              </span>
              {platform === 'windows' ? (
                <span className="rounded-full bg-electric-50 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wide text-electric-700">
                  Votre appareil
                </span>
              ) : null}
            </div>
            <h2 className="mt-4 text-lg font-bold tracking-tight text-ink">Sur Windows</h2>
            <p className="mt-1 text-[13px] text-slate-500">Ordinateur portable ou fixe · Windows 10 / 11 · Chrome ou Edge</p>
            <StepList steps={STEPS.windows} />
            <p className="mt-5 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] leading-relaxed text-slate-500">
              <RefreshCw size={14} className="mt-0.5 shrink-0 text-slate-400" />
              Aucun fichier .exe à télécharger : l’application se met à jour automatiquement à chaque nouvelle version.
            </p>
          </article>

          <article className="card flex flex-col p-6">
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <Smartphone size={23} />
              </span>
              {platform === 'android' ? (
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wide text-emerald-700">
                  Votre appareil
                </span>
              ) : null}
            </div>
            <h2 className="mt-4 text-lg font-bold tracking-tight text-ink">Sur Android</h2>
            <p className="mt-1 text-[13px] text-slate-500">Téléphone ou tablette · Chrome</p>
            <StepList steps={STEPS.android} />
            <p className="mt-5 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] leading-relaxed text-slate-500">
              <RefreshCw size={14} className="mt-0.5 shrink-0 text-slate-400" />
              Aucun fichier .apk à télécharger ni de magasin d’applications : tout se passe depuis le navigateur.
            </p>
          </article>
        </section>

        {/* iPhone / iPad */}
        <section className="mt-5 flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-card">
          <Share size={18} className="mt-0.5 shrink-0 text-slate-400" />
          <p className="text-[12.5px] leading-relaxed text-slate-600">
            <span className="font-semibold text-ink">Sur iPhone / iPad (Safari) :</span> ouvrez StockPilot, appuyez sur le bouton
            Partager <Share size={12} className="inline align-[-1px] text-slate-500" /> puis sur « Sur l’écran d’accueil ».
          </p>
        </section>

        {/* Informations */}
        <section className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <WifiOff size={19} />
            </span>
            <h3 className="mt-3 text-sm font-bold text-ink">Connexion Internet requise</h3>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-500">
              StockPilot est une application en ligne : la connexion et les opérations de stock ont besoin d’Internet. Hors
              connexion, un écran d’attente s’affiche et rien n’est enregistré.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-electric-50 text-electric-600">
              <Globe size={19} />
            </span>
            <h3 className="mt-3 text-sm font-bold text-ink">Mêmes données partout</h3>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-500">
              Votre ordinateur et votre téléphone partagent le même stock en temps réel. Une entrée ou une sortie faite sur l’un
              est aussitôt visible sur l’autre.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ShieldCheck size={19} />
            </span>
            <h3 className="mt-3 text-sm font-bold text-ink">Toujours à jour et sécurisé</h3>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-500">
              Chaque nouvelle version est déployée automatiquement. Pensez à vous déconnecter si vous utilisez un appareil
              partagé.
            </p>
          </div>
        </section>

        <p className="mt-8 text-center text-[12px] leading-relaxed text-slate-400">
          Un souci pour installer ? Utilisez le menu <MoreVertical size={12} className="inline align-[-2px]" /> de Chrome ou Edge,
          puis « Installer StockPilot » / « Ajouter à l’écran d’accueil ».
        </p>
      </main>

      <footer className="border-t border-slate-200/60 px-6 py-4 text-center text-[11px] text-slate-400">
        StockPilot — Gardez le contrôle sur votre stock.
        <span className="mx-1.5 text-slate-300">·</span>
        <Link
          to={user ? '/' : '/login'}
          className="font-semibold text-slate-500 underline-offset-2 transition hover:text-electric-600 hover:underline"
        >
          {user ? 'Ouvrir StockPilot' : 'Se connecter'}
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
      </footer>
    </div>
  );
}
