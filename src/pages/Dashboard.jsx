import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  Boxes,
  CircleDollarSign,
  ClipboardList,
  Package,
  PackageCheck,
  PackagePlus,
  PackageX,
  PencilLine,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { get } from '../lib/api.js';
import { ACTIVITY_TYPES, CHART_COLORS, formatMoney, formatNumber, relativeTime } from '../lib/format.js';
import { Badge, Button, EmptyState, PageLoader, SectionHeading, Skeleton, StockBadge, cx } from '../components/ui.jsx';

const PERIODS = [
  { key: 'today', label: "Aujourd'hui" },
  { key: 'week', label: 'Cette semaine' },
  { key: 'month', label: 'Ce mois' },
  { key: 'year', label: 'Cette année' },
];

const PERIOD_WORD = { today: "aujourd'hui", week: 'cette semaine', month: 'ce mois', year: 'cette année' };

const ACTIVITY_ICONS = {
  product_added: { icon: PackagePlus, wrap: 'bg-emerald-50 text-emerald-600' },
  product_updated: { icon: PencilLine, wrap: 'bg-blue-50 text-blue-600' },
  product_deleted: { icon: Trash2, wrap: 'bg-red-50 text-red-600' },
  product_archived: { icon: Trash2, wrap: 'bg-slate-100 text-slate-500' },
  product_restored: { icon: RefreshCw, wrap: 'bg-emerald-50 text-emerald-600' },
  entry: { icon: ArrowDownToLine, wrap: 'bg-emerald-50 text-emerald-600' },
  exit: { icon: ArrowUpFromLine, wrap: 'bg-orange-50 text-orange-600' },
  adjustment: { icon: SlidersHorizontal, wrap: 'bg-amber-50 text-amber-600' },
};

function StatCard({ label, value, sub, icon: Icon, iconClass, accent, delay = 0 }) {
  return (
    <div className="card card-hover relative overflow-hidden p-4 animate-fade-up sm:p-5" style={{ animationDelay: `${delay}ms` }}>
      <div className={cx('absolute inset-x-0 top-0 h-1 opacity-80', accent)} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-slate-500">{label}</p>
          <p className="mt-2 truncate text-[21px] font-bold tracking-tight text-ink sm:text-[22px]" title={String(value)}>
            {value}
          </p>
        </div>
        <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', iconClass)}>
          <Icon size={19} strokeWidth={2.1} />
        </span>
      </div>
      <p className="mt-2.5 truncate text-[11.5px] text-slate-500">{sub}</p>
    </div>
  );
}

function FlowTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[150px] rounded-xl border border-slate-200/80 bg-white p-3 shadow-pop">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-4 py-0.5 text-xs">
          <span className="flex items-center gap-1.5 text-slate-500">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
            {p.name}
          </span>
          <span className="font-bold text-ink">{formatNumber(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

function ValueTooltip({ active, payload, label, currency }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-pop">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-sm font-bold text-ink">{formatMoney(payload[0].value, currency)}</p>
      <p className="mt-0.5 text-[11px] text-slate-500">Valeur du stock (coût d&apos;achat)</p>
    </div>
  );
}

function ChartCard({ title, description, action, children, className, delay = 0 }) {
  return (
    <div className={cx('card min-w-0 p-4 animate-fade-up sm:p-5', className)} style={{ animationDelay: `${delay}ms` }}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold tracking-tight text-ink">{title}</h3>
          {description ? <p className="mt-0.5 text-xs text-slate-500">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="card p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-4 h-7 w-32" />
            <Skeleton className="mt-3 h-3 w-28" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="card p-5 lg:col-span-8"><Skeleton className="h-4 w-48" /><Skeleton className="mt-5 h-[250px] w-full" /></div>
        <div className="card p-5 lg:col-span-4"><Skeleton className="h-4 w-40" /><Skeleton className="mx-auto mt-8 h-44 w-44 rounded-full" /><Skeleton className="mt-8 h-20 w-full" /></div>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="card p-5 lg:col-span-7"><Skeleton className="h-4 w-48" /><Skeleton className="mt-5 h-[220px] w-full" /></div>
        <div className="card p-5 lg:col-span-5"><Skeleton className="h-4 w-36" /><div className="mt-5 space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div></div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user, company } = useAuth();
  const navigate = useNavigate();
  const currency = company?.currency || 'FCFA';
  const [period, setPeriod] = useState('month');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(
    async (selectedPeriod, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const result = await get(`/dashboard?period=${selectedPeriod}`);
        setData(result);
      } catch (err) {
        setError(err.message || 'Impossible de charger le tableau de bord.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    load(period);
  }, [period, load]);

  // Refresh silently when data changes elsewhere (mutations dispatch sp:data-changed)
  useEffect(() => {
    const handler = () => load(period, true);
    window.addEventListener('sp:data-changed', handler);
    return () => window.removeEventListener('sp:data-changed', handler);
  }, [period, load]);

  if (loading && !data) {
    return (
      <div className="page-enter space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Skeleton className="h-7 w-56" />
            <Skeleton className="mt-2 h-4 w-72" />
          </div>
          <Skeleton className="h-10 w-80 max-w-full rounded-xl" />
        </div>
        <DashboardSkeleton />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="card">
        <EmptyState icon={AlertTriangle} title="Tableau de bord indisponible" description={error} action={<Button onClick={() => load(period)} icon={RefreshCw}>Réessayer</Button>} />
      </div>
    );
  }

  if (!data) return <PageLoader />;

  const { stats, charts, alerts, recentActivities } = data;
  const totalCategories = charts.categoryDistribution.reduce((s, c) => s + c.count, 0);
  const totalEntries = charts.entriesExits.reduce((s, b) => s + b.entries, 0);
  const totalExits = charts.entriesExits.reduce((s, b) => s + b.exits, 0);
  const todayLabel = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  const firstName = user?.name?.split(' ')[0] || '';
  const stockValueDelta = charts.stockValue.length > 1 ? charts.stockValue[charts.stockValue.length - 1].value - charts.stockValue[0].value : 0;

  return (
    <div className="page-enter space-y-5">
      {/* Heading */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-xs font-medium capitalize text-slate-500">{todayLabel}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.025em] text-ink sm:text-[28px]">Bonjour, {firstName} 👋</h1>
          <p className="mt-1.5 text-sm text-slate-500">Voici la situation de votre stock {PERIOD_WORD[period]}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm" role="tablist" aria-label="Filtre temporel">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                type="button"
                role="tab"
                aria-selected={period === p.key}
                onClick={() => setPeriod(p.key)}
                className={cx(
                  'rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-all',
                  period === p.key ? 'bg-navy-900 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50 hover:text-ink',
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <Button variant="secondary" size="sm" icon={ArrowDownToLine} onClick={() => navigate('/mouvements?type=entry')} className="hidden sm:inline-flex">
            Entrée
          </Button>
          <Button size="sm" icon={ArrowUpFromLine} onClick={() => navigate('/mouvements?type=exit')}>
            Sortie de stock
          </Button>
        </div>
      </div>

      {refreshing ? (
        <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
          <RefreshCw size={13} className="animate-spin" /> Actualisation des données…
        </div>
      ) : null}

      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Produits"
          value={formatNumber(stats.total_products)}
          sub={`${formatNumber(stats.active_units)} unité(s) en stock actif`}
          icon={Package}
          iconClass="bg-electric-50 text-electric-600"
          accent="bg-gradient-to-r from-electric-500 to-electric-300"
          delay={0}
        />
        <StatCard
          label="Valeur totale du stock"
          value={formatMoney(stats.total_value, currency)}
          sub={`Prix d'achat · valeur de vente ${formatMoney(stats.potential_sale_value, currency, { compact: true })}`}
          icon={Wallet}
          iconClass="bg-emerald-50 text-emerald-600"
          accent="bg-gradient-to-r from-emerald-500 to-emerald-300"
          delay={50}
        />
        <StatCard
          label="Produits en stock faible"
          value={formatNumber(stats.low_stock)}
          sub="À réapprovisionner rapidement"
          icon={AlertTriangle}
          iconClass="bg-amber-50 text-amber-600"
          accent="bg-gradient-to-r from-amber-500 to-amber-300"
          delay={100}
        />
        <StatCard
          label="Produits en rupture"
          value={formatNumber(stats.out_of_stock)}
          sub="Quantité disponible à zéro"
          icon={PackageX}
          iconClass="bg-red-50 text-red-600"
          accent="bg-gradient-to-r from-red-500 to-red-300"
          delay={150}
        />
        <StatCard
          label="Mouvements effectués"
          value={formatNumber(stats.movements_period)}
          sub={`${PERIOD_WORD[period]} · ${formatNumber(stats.movements_total)} au total`}
          icon={ClipboardList}
          iconClass="bg-violet-50 text-violet-600"
          accent="bg-gradient-to-r from-violet-500 to-violet-300"
          delay={200}
        />
      </div>

      {/* Row 1: flows + categories */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <ChartCard
          title="Entrées et sorties de stock"
          description={`Quantités enregistrées ${PERIOD_WORD[period]}`}
          className="lg:col-span-8"
          delay={80}
          action={
            <div className="flex items-center gap-4 text-[11.5px] font-semibold text-slate-500">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Entrées <span className="text-ink">{formatNumber(totalEntries)}</span></span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-orange-500" /> Sorties <span className="text-ink">{formatNumber(totalExits)}</span></span>
            </div>
          }
        >
          <div className="h-[264px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.entriesExits} margin={{ top: 4, right: 4, left: -18, bottom: 0 }} barGap={3}>
                <CartesianGrid vertical={false} stroke="#E8EDF5" strokeDasharray="4 4" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} interval="preserveStartEnd" minTickGap={12} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} allowDecimals={false} width={48} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                <Tooltip content={<FlowTooltip />} cursor={{ fill: 'rgba(47,107,255,0.045)' }} />
                <Bar dataKey="entries" name="Entrées" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={20} />
                <Bar dataKey="exits" name="Sorties" fill="#F97316" radius={[5, 5, 0, 0]} maxBarSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Répartition des produits" description="Produits actifs par catégorie" className="lg:col-span-4" delay={140}>
          {charts.categoryDistribution.length === 0 ? (
            <EmptyState icon={Boxes} title="Aucun produit actif" description="Ajoutez des produits pour visualiser leur répartition." className="py-10" />
          ) : (
            <>
              <div className="relative mx-auto h-[190px] w-full max-w-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={charts.categoryDistribution} dataKey="count" nameKey="name" innerRadius={58} outerRadius={84} paddingAngle={3} strokeWidth={0} startAngle={90} endAngle={-270}>
                      {charts.categoryDistribution.map((entry, index) => (
                        <Cell key={entry.name} fill={entry.color || CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [`${value} produit(s)`, name]}
                      contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', boxShadow: '0 12px 28px -10px rgba(16,24,40,0.2)', fontSize: 12 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold tracking-tight text-ink">{totalCategories}</span>
                  <span className="text-[10.5px] font-medium text-slate-400">produit(s) actif(s)</span>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                {charts.categoryDistribution.map((c, i) => (
                  <div key={c.name} className="flex items-center gap-2.5 text-xs">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c.color || CHART_COLORS[i % CHART_COLORS.length] }} />
                    <span className="flex-1 truncate font-medium text-slate-600">{c.name}</span>
                    <span className="font-semibold text-slate-400">{c.percent}%</span>
                    <span className="w-6 text-right font-bold text-ink">{c.count}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </ChartCard>
      </div>

      {/* Row 2: value + alerts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <ChartCard
          title="Évolution de la valeur du stock"
          description="Valorisation au prix d'achat"
          className="lg:col-span-7"
          delay={180}
          action={
            <div className="text-right">
              <p className="text-lg font-bold tracking-tight text-ink">{formatMoney(stats.total_value, currency, { compact: true })}</p>
              <p className={cx('text-[11px] font-semibold', stockValueDelta > 0 ? 'text-emerald-600' : stockValueDelta < 0 ? 'text-red-500' : 'text-slate-400')}>
                {stockValueDelta > 0 ? '+' : ''}{formatMoney(stockValueDelta, currency, { compact: true })} sur la période
              </p>
            </div>
          }
        >
          <div className="h-[236px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.stockValue} margin={{ top: 8, right: 6, left: -6, bottom: 0 }}>
                <defs>
                  <linearGradient id="stockValueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2F6BFF" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#2F6BFF" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#E8EDF5" strokeDasharray="4 4" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} interval="preserveStartEnd" minTickGap={16} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} width={54} tickFormatter={(v) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                <Tooltip content={<ValueTooltip currency={currency} />} />
                <Area type="monotone" dataKey="value" name="Valeur du stock" stroke="#2F6BFF" strokeWidth={2.5} fill="url(#stockValueFill)" activeDot={{ r: 5, strokeWidth: 3, stroke: '#fff', fill: '#2F6BFF' }} dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        {/* Alerts */}
        <div className="card flex min-w-0 flex-col p-4 animate-fade-up sm:p-5 lg:col-span-5" style={{ animationDelay: '220ms' }}>
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-[15px] font-bold tracking-tight text-ink">
                Alertes de stock
                {alerts.length > 0 ? <Badge tone="red">{alerts.length}</Badge> : null}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">Produits au seuil d&apos;alerte ou en rupture</p>
            </div>
            <button type="button" onClick={() => navigate('/produits?stock=low')} className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-electric-600 transition hover:text-electric-700">
              Voir les produits <ArrowRight size={13} />
            </button>
          </div>
          {alerts.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"><PackageCheck size={24} /></span>
              <p className="text-sm font-bold text-ink">Aucune alerte</p>
              <p className="mt-1 max-w-[220px] text-xs leading-relaxed text-slate-500">Tous vos produits sont au-dessus de leur seuil d&apos;alerte.</p>
            </div>
          ) : (
            <div className="-mx-1 max-h-[252px] flex-1 space-y-1 overflow-y-auto px-1">
              {alerts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => navigate(`/produits/${p.id}`)}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-slate-50"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-slate-50">
                    {p.image ? <img src={p.image} alt="" className="h-full w-full object-cover" /> : <Package size={17} className="text-slate-400" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink">{p.name}</span>
                    <span className="mt-0.5 block truncate text-[11px] text-slate-500">{p.category_name || 'Sans catégorie'} · seuil {p.alert_threshold}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <StockBadge status={p.status} />
                    <span className="mt-1 block text-[11px] font-semibold text-slate-500">{p.quantity} en stock</span>
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5"><CircleDollarSign size={13} /> Valeur active : {formatMoney(stats.active_value, currency, { compact: true })}</span>
            {stats.archived_products > 0 ? <span>{stats.archived_products} archivé(s)</span> : null}
          </div>
        </div>
      </div>

      {/* Recent activities */}
      <div className="card p-4 animate-fade-up sm:p-5" style={{ animationDelay: '260ms' }}>
        <SectionHeading
          title="Activités récentes"
          description="Les dernières opérations effectuées dans StockPilot"
          action={
            <button type="button" onClick={() => navigate('/historique')} className="inline-flex items-center gap-1 text-[12px] font-semibold text-electric-600 transition hover:text-electric-700">
              Voir tout l&apos;historique <ArrowRight size={13} />
            </button>
          }
        />
        {recentActivities.length === 0 ? (
          <EmptyState icon={ClipboardList} title="Aucune activité pour le moment" description="Ajoutez un produit ou enregistrez un mouvement pour voir les opérations apparaître ici." className="py-10" />
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-x-8 md:grid-cols-2">
            {recentActivities.map((a) => {
              const cfg = ACTIVITY_ICONS[a.type] || ACTIVITY_ICONS.product_updated;
              const Icon = cfg.icon;
              const clickable = a.product_id && a.type !== 'product_deleted';
              return (
                <button
                  key={a.id}
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && navigate(`/produits/${a.product_id}`)}
                  className={cx('flex w-full items-center gap-3 border-b border-slate-100 px-1 py-3 text-left last:border-0 md:[&:nth-last-child(2)]:border-0', clickable ? 'group transition hover:bg-slate-50/70' : 'cursor-default')}
                >
                  <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', cfg.wrap)}>
                    <Icon size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="truncate text-[13px] font-semibold text-ink">{a.product_name || 'Produit'}</span>
                      <span className="text-[11px] font-medium text-slate-400">· {ACTIVITY_TYPES[a.type]?.label || 'Opération'}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-slate-500">{a.detail || '—'}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[11px] font-medium text-slate-400">{relativeTime(a.created_at)}</span>
                    <span className="mt-0.5 block max-w-[110px] truncate text-[10.5px] text-slate-400">par {a.user_name || 'Utilisateur'}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
