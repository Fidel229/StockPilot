import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  CalendarDays,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  LineChart as LineChartIcon,
  PackageCheck,
  PackageX,
  RefreshCw,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { get, qs } from '../lib/api.js';
import { exportCSV, exportExcel, exportPDF } from '../lib/export.js';
import { STOCK_STATUS, daysAgoInputValue, formatDate, formatMoney, formatNumber, todayInputValue } from '../lib/format.js';
import { Badge, Button, EmptyState, PageLoader, Spinner, cx } from '../components/ui.jsx';

const REPORT_TYPES = [
  { key: 'overview', label: 'État général du stock', desc: 'Vue d’ensemble de tous les produits actifs', icon: ClipboardList },
  { key: 'valuation', label: 'Valeur totale du stock', desc: 'Valorisation au prix d’achat et répartition', icon: Wallet },
  { key: 'low_stock', label: 'Produits en stock faible', desc: 'Produits au seuil d’alerte à réapprovisionner', icon: AlertTriangle },
  { key: 'out_of_stock', label: 'Produits en rupture', desc: 'Produits à quantité nulle et coût de réassort', icon: PackageX },
  { key: 'entries', label: 'Historique des entrées', desc: 'Toutes les réceptions sur la période', icon: ArrowDownToLine },
  { key: 'exits', label: 'Historique des sorties', desc: 'Toutes les sorties sur la période', icon: ArrowUpFromLine },
  { key: 'top_movements', label: 'Produits les plus mouvementés', desc: 'Classement par volume de mouvements', icon: TrendingUp },
  { key: 'evolution', label: 'Évolution des mouvements', desc: 'Entrées, sorties et valeur du stock dans le temps', icon: LineChartIcon },
];

const stockLabel = (p) => {
  const status = p.status === 'archived' ? 'archived' : p.quantity <= 0 ? 'out' : p.quantity <= p.alert_threshold ? 'low' : 'ok';
  return STOCK_STATUS[status]?.label || 'En stock';
};

function currentMonthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function currentYearStart() {
  return `${new Date().getFullYear()}-01-01`;
}

const PRESETS = [
  { key: '7d', label: '7 derniers jours', range: () => ({ from: daysAgoInputValue(6), to: todayInputValue() }) },
  { key: '30d', label: '30 derniers jours', range: () => ({ from: daysAgoInputValue(29), to: todayInputValue() }) },
  { key: 'month', label: 'Ce mois-ci', range: () => ({ from: currentMonthStart(), to: todayInputValue() }) },
  { key: 'year', label: 'Cette année', range: () => ({ from: currentYearStart(), to: todayInputValue() }) },
];

/* --------------------------- Export/table config --------------------------- */
function buildReportView(type, data, currency) {
  const m = (v) => formatMoney(v, currency);
  const n = (v) => formatNumber(v);

  if (type === 'overview') {
    return {
      sheetName: 'État du stock',
      rows: data.products,
      columns: [
        { header: 'Produit', key: 'name', width: 28 },
        { header: 'SKU', key: 'sku', width: 15 },
        { header: 'Catégorie', key: 'category_name', width: 16, value: (r) => r.category_name || '—' },
        { header: 'Quantité', align: 'right', width: 9, value: (r) => r.quantity },
        { header: 'Seuil', align: 'right', width: 8, value: (r) => r.alert_threshold },
        { header: 'État', width: 13, value: (r) => stockLabel(r) },
        { header: "Prix d'achat", align: 'right', width: 14, value: (r) => m(r.purchase_price) },
        { header: 'Valeur du stock', align: 'right', width: 16, value: (r) => m(r.stock_value) },
        { header: 'Fournisseur', width: 22, value: (r) => r.supplier_company || r.supplier_name || '—' },
      ],
      summary: [
        { label: 'Produits actifs', value: n(data.summary.total_products), icon: PackageCheck, cls: 'bg-electric-50 text-electric-600' },
        { label: 'Unités en stock', value: n(data.summary.total_units), icon: Layers, cls: 'bg-violet-50 text-violet-600' },
        { label: 'Valeur totale du stock', value: m(data.summary.total_value), icon: Wallet, cls: 'bg-emerald-50 text-emerald-600' },
        { label: 'Valeur de vente potentielle', value: m(data.summary.potential_sale_value), icon: TrendingUp, cls: 'bg-blue-50 text-blue-600' },
        { label: 'Alertes (faible + rupture)', value: `${data.summary.low_stock} + ${data.summary.out_of_stock}`, icon: AlertTriangle, cls: 'bg-amber-50 text-amber-600' },
      ],
    };
  }

  if (type === 'valuation') {
    return {
      sheetName: 'Valorisation',
      rows: data.products,
      columns: [
        { header: 'Produit', key: 'name', width: 30 },
        { header: 'SKU', key: 'sku', width: 15 },
        { header: 'Catégorie', key: 'category_name', width: 16, value: (r) => r.category_name || '—' },
        { header: 'Statut', width: 11, value: (r) => (r.status === 'archived' ? 'Archivé' : 'Actif') },
        { header: 'Quantité', align: 'right', width: 9, value: (r) => r.quantity },
        { header: "Prix d'achat", align: 'right', width: 14, value: (r) => m(r.purchase_price) },
        { header: 'Valeur du stock', align: 'right', width: 16, value: (r) => m(r.stock_value) },
        { header: 'Part', align: 'right', width: 9, value: (r) => `${data.summary.total_value > 0 ? Math.round((r.stock_value / data.summary.total_value) * 1000) / 10 : 0} %` },
      ],
      summary: [
        { label: 'Valeur totale du stock', value: m(data.summary.total_value), icon: Wallet, cls: 'bg-emerald-50 text-emerald-600' },
        { label: 'Dont produits actifs', value: m(data.summary.active_value), icon: PackageCheck, cls: 'bg-electric-50 text-electric-600' },
        { label: 'Dont produits archivés', value: m(data.summary.archived_value), icon: Layers, cls: 'bg-slate-100 text-slate-600' },
        { label: 'Marge potentielle', value: m(data.summary.potential_margin), icon: TrendingUp, cls: 'bg-violet-50 text-violet-600' },
        { label: 'Unités valorisées', value: n(data.summary.total_units), icon: BarChart3, cls: 'bg-blue-50 text-blue-600' },
      ],
    };
  }

  if (type === 'low_stock' || type === 'out_of_stock') {
    return {
      sheetName: type === 'low_stock' ? 'Stock faible' : 'Ruptures',
      rows: data.products,
      columns: [
        { header: 'Produit', key: 'name', width: 30 },
        { header: 'SKU', key: 'sku', width: 15 },
        { header: 'Catégorie', key: 'category_name', width: 16, value: (r) => r.category_name || '—' },
        { header: 'Quantité', align: 'right', width: 9, value: (r) => r.quantity },
        { header: "Seuil d'alerte", align: 'right', width: 11, value: (r) => r.alert_threshold },
        { header: 'Niveau cible', align: 'right', width: 11, value: (r) => r.target_level },
        { header: 'Unités manquantes', align: 'right', width: 12, value: (r) => r.missing_quantity },
        { header: 'Coût de réappro.', align: 'right', width: 16, value: (r) => m(r.restock_cost) },
        { header: 'Fournisseur', width: 22, value: (r) => r.supplier_company || r.supplier_name || '—' },
      ],
      summary: [
        { label: type === 'low_stock' ? 'Produits en stock faible' : 'Produits en rupture', value: n(data.summary.count), icon: type === 'low_stock' ? AlertTriangle : PackageX, cls: type === 'low_stock' ? 'bg-amber-50 text-amber-600' : 'bg-red-50 text-red-600' },
        { label: 'Unités manquantes', value: n(data.summary.missing_quantity), icon: Layers, cls: 'bg-violet-50 text-violet-600' },
        { label: 'Coût estimé de réapprovisionnement', value: m(data.summary.restock_cost), icon: Wallet, cls: 'bg-emerald-50 text-emerald-600' },
      ],
    };
  }

  if (type === 'entries') {
    return {
      sheetName: 'Entrées',
      rows: data.items,
      columns: [
        { header: 'Date de réception', width: 14, value: (r) => formatDate(r.operation_date || r.created_at) },
        { header: 'Produit', key: 'product_name', width: 28 },
        { header: 'SKU', key: 'product_sku', width: 15 },
        { header: 'Quantité', align: 'right', width: 9, value: (r) => r.quantity, },
        { header: 'Prix unitaire', align: 'right', width: 14, value: (r) => m(r.unit_price) },
        { header: 'Valeur totale', align: 'right', width: 15, value: (r) => m(r.total_value) },
        { header: 'Fournisseur', width: 22, value: (r) => r.supplier_company || r.supplier_name || '—' },
        { header: 'Référence', key: 'reference', width: 15 },
        { header: 'Utilisateur', key: 'user_name', width: 18 },
      ],
      summary: [
        { label: 'Entrées enregistrées', value: n(data.summary.count), icon: ArrowDownToLine, cls: 'bg-emerald-50 text-emerald-600' },
        { label: 'Unités reçues', value: n(data.summary.total_units), icon: Layers, cls: 'bg-electric-50 text-electric-600' },
        { label: 'Valeur totale des entrées', value: m(data.summary.total_value), icon: Wallet, cls: 'bg-violet-50 text-violet-600' },
      ],
    };
  }

  if (type === 'exits') {
    return {
      sheetName: 'Sorties',
      rows: data.items,
      columns: [
        { header: 'Date', width: 14, value: (r) => formatDate(r.operation_date || r.created_at) },
        { header: 'Produit', key: 'product_name', width: 28 },
        { header: 'SKU', key: 'product_sku', width: 15 },
        { header: 'Quantité', align: 'right', width: 9, value: (r) => r.quantity },
        { header: 'Coût de sortie', align: 'right', width: 15, value: (r) => m(r.total_value) },
        { header: 'Motif', key: 'reason', width: 18 },
        { header: 'Destinataire / client', key: 'counterparty', width: 20, value: (r) => r.counterparty || '—' },
        { header: 'Utilisateur', key: 'user_name', width: 18 },
      ],
      summary: [
        { label: 'Sorties enregistrées', value: n(data.summary.count), icon: ArrowUpFromLine, cls: 'bg-red-50 text-red-600' },
        { label: 'Unités sorties', value: n(data.summary.total_units), icon: Layers, cls: 'bg-amber-50 text-amber-600' },
        { label: 'Coût d’achat des unités sorties', value: m(data.summary.total_cost_value), icon: Wallet, cls: 'bg-violet-50 text-violet-600' },
      ],
    };
  }

  if (type === 'top_movements') {
    return {
      sheetName: 'Top mouvements',
      rows: data.items,
      columns: [
        { header: 'Rang', align: 'right', width: 7, value: (r) => data.items.indexOf(r) + 1 },
        { header: 'Produit', key: 'name', width: 30 },
        { header: 'SKU', key: 'sku', width: 15 },
        { header: 'Catégorie', key: 'category_name', width: 16, value: (r) => r.category_name || '—' },
        { header: 'Opérations', align: 'right', width: 11, value: (r) => r.operation_count },
        { header: 'Entrées', align: 'right', width: 10, value: (r) => r.entries },
        { header: 'Sorties', align: 'right', width: 10, value: (r) => r.exits },
        { header: 'Ajustements', align: 'right', width: 12, value: (r) => r.adjustments },
        { header: 'Quantité totale mouvementée', align: 'right', width: 16, value: (r) => r.total_quantity },
      ],
      summary: [
        { label: 'Produits mouvementés', value: n(data.summary.count), icon: PackageCheck, cls: 'bg-electric-50 text-electric-600' },
        { label: 'Opérations enregistrées', value: n(data.summary.operations), icon: ClipboardList, cls: 'bg-violet-50 text-violet-600' },
        { label: 'Quantité totale mouvementée', value: n(data.summary.total_quantity), icon: Layers, cls: 'bg-emerald-50 text-emerald-600' },
      ],
    };
  }

  // evolution
  return {
    sheetName: 'Évolution',
    rows: data.series,
    columns: [
      { header: 'Période', key: 'label', width: 14 },
      { header: 'Entrées (unités)', align: 'right', width: 14, value: (r) => r.entries },
      { header: 'Sorties (unités)', align: 'right', width: 14, value: (r) => r.exits },
      { header: 'Solde (unités)', align: 'right', width: 14, value: (r) => r.entries - r.exits },
      { header: 'Valeur du stock', align: 'right', width: 18, value: (r) => m(r.value) },
    ],
    summary: [
      { label: 'Valeur en début de période', value: m(data.summary.start_value), icon: Wallet, cls: 'bg-slate-100 text-slate-600' },
      { label: 'Valeur en fin de période', value: m(data.summary.end_value), icon: Wallet, cls: 'bg-emerald-50 text-emerald-600' },
      { label: 'Variation de la valeur', value: `${data.summary.net_change > 0 ? '+' : ''}${m(data.summary.net_change)}`, icon: TrendingUp, cls: 'bg-electric-50 text-electric-600' },
      { label: 'Entrées (unités)', value: n(data.summary.total_entries), icon: ArrowDownToLine, cls: 'bg-emerald-50 text-emerald-600' },
      { label: 'Sorties (unités)', value: n(data.summary.total_exits), icon: ArrowUpFromLine, cls: 'bg-red-50 text-red-600' },
    ],
  };
}

function ChartTooltip({ active, payload, label, currency }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[170px] rounded-xl border border-slate-200/80 bg-white p-3 shadow-pop">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-4 py-0.5 text-xs">
          <span className="flex items-center gap-1.5 text-slate-500">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} /> {p.name}
          </span>
          <span className="font-bold text-ink">{p.dataKey === 'value' ? formatMoney(p.value, currency) : formatNumber(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

function SummaryCards({ items }) {
  return (
    <div className={cx('grid grid-cols-1 gap-3 sm:grid-cols-2', items.length >= 5 ? 'xl:grid-cols-5' : items.length === 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3')}>
      {items.map((s, i) => {
        const Icon = s.icon || BarChart3;
        return (
          <div key={s.label} className="card p-4 animate-fade-up" style={{ animationDelay: `${i * 40}ms` }}>
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11.5px] font-semibold leading-snug text-slate-500">{s.label}</p>
              <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', s.cls || 'bg-slate-100 text-slate-500')}><Icon size={15} /></span>
            </div>
            <p className="mt-2 text-[19px] font-bold leading-tight tracking-tight text-ink">{s.value}</p>
          </div>
        );
      })}
    </div>
  );
}

export default function ReportsPage() {
  const { company } = useAuth();
  const toast = useToast();
  const currency = company?.currency || 'FCFA';

  const [type, setType] = useState('overview');
  const [from, setFrom] = useState(() => daysAgoInputValue(29));
  const [to, setTo] = useState(() => todayInputValue());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const rangeInvalid = Boolean(from && to && from > to);

  const load = useCallback(
    async (isRefresh = false) => {
      if (rangeInvalid) {
        setError('La date de début doit être antérieure ou égale à la date de fin.');
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const res = await get(`/reports/${type}${qs({ from, to })}`);
        setData(res);
      } catch (err) {
        setError(err.message || 'Impossible de générer le rapport.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [type, from, to, rangeInvalid],
  );

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  // Reload when stock data changes elsewhere (e.g. a movement recorded in another tab)
  useEffect(() => {
    const handler = () => load(true);
    window.addEventListener('sp:data-changed', handler);
    return () => window.removeEventListener('sp:data-changed', handler);
  }, [load]);

  const activeType = REPORT_TYPES.find((r) => r.key === type) || REPORT_TYPES[0];
  const view = useMemo(() => (data && data.type === type ? buildReportView(type, data, currency) : null), [data, type, currency]);

  const applyPreset = (preset) => {
    const range = preset.range();
    setFrom(range.from);
    setTo(range.to);
  };

  const handleExport = async (format) => {
    if (!data || !view) return;
    if (view.rows.length === 0) {
      toast.info('Aucune donnée à exporter', 'Ce rapport ne contient aucune ligne pour la période sélectionnée.');
      return;
    }
    setExporting(format);
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `stockpilot-${type}-${stamp}`;
      const subtitle = `Période du ${formatDate(data.period.from)} au ${formatDate(data.period.to)}`;
      if (format === 'csv') {
        exportCSV(filename, view.columns, view.rows);
      } else if (format === 'excel') {
        await exportExcel(filename, view.sheetName, view.columns, view.rows);
      } else {
        const pdfColumns = view.columns.map((c) => ({ ...c, pdfWidth: undefined }));
        await exportPDF({
          filename,
          title: data.title,
          subtitle,
          company,
          summary: view.summary.map((s) => ({ label: s.label, value: s.value })),
          columns: pdfColumns,
          rows: view.rows,
          orientation: view.columns.length > 6 ? 'landscape' : 'portrait',
        });
      }
      toast.success('Export généré', `Le rapport « ${data.title} » a été téléchargé au format ${format === 'excel' ? 'Excel' : format.toUpperCase()}.`);
    } catch (err) {
      toast.error('Export impossible', err.message || 'Une erreur est survenue pendant la génération du fichier.');
    } finally {
      setExporting('');
    }
  };

  const isPeriodReport = ['entries', 'exits', 'top_movements', 'evolution'].includes(type);

  return (
    <div className="page-enter space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-[28px]">Rapports</h1>
        <p className="mt-1.5 text-sm text-slate-500">Analysez votre stock et exportez vos rapports en PDF, Excel ou CSV.</p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Sidebar */}
        <aside className="space-y-4 lg:col-span-4 xl:col-span-3">
          <div className="card overflow-hidden">
            <p className="border-b border-slate-100 px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">Types de rapports</p>
            <div className="p-2">
              {REPORT_TYPES.map((r) => {
                const Icon = r.icon;
                const active = r.key === type;
                return (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setType(r.key)}
                    className={cx(
                      'flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition',
                      active ? 'bg-electric-50 ring-1 ring-inset ring-electric-200' : 'hover:bg-slate-50',
                    )}
                  >
                    <span className={cx('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', active ? 'bg-electric-500 text-white' : 'bg-slate-100 text-slate-500')}><Icon size={16} /></span>
                    <span className="min-w-0">
                      <span className={cx('block text-[13px] font-bold leading-snug', active ? 'text-electric-800' : 'text-slate-700')}>{r.label}</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{r.desc}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="card p-4">
            <p className="flex items-center gap-2 text-[13px] font-bold text-ink"><CalendarDays size={15} className="text-electric-500" /> Période d&apos;analyse</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {PRESETS.map((p) => {
                const range = p.range();
                const active = from === range.from && to === range.to;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className={cx('rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition', active ? 'border-electric-300 bg-electric-50 text-electric-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50')}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="rep-from" className="mb-1 block text-[11px] font-semibold text-slate-500">Du</label>
                <input id="rep-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-ink outline-none transition focus:border-electric-500 focus:ring-4 focus:ring-electric-500/10" />
              </div>
              <div>
                <label htmlFor="rep-to" className="mb-1 block text-[11px] font-semibold text-slate-500">Au</label>
                <input id="rep-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-ink outline-none transition focus:border-electric-500 focus:ring-4 focus:ring-electric-500/10" />
              </div>
            </div>
            {rangeInvalid ? <p className="mt-2 text-[11.5px] font-medium text-red-600">La date de début doit précéder la date de fin.</p> : null}
            <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
              {isPeriodReport
                ? 'Ce rapport analyse les mouvements dont la date d’opération est comprise dans la période.'
                : 'Ce rapport reflète la situation actuelle du stock ; la période est indiquée à titre de contexte.'}
            </p>
          </div>
        </aside>

        {/* Report */}
        <section className="min-w-0 space-y-4 lg:col-span-8 xl:col-span-9">
          <div className="card flex flex-col gap-4 p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-white"><activeType.icon size={20} /></span>
              <div>
                <h2 className="text-[18px] font-bold tracking-tight text-ink">{data?.title || activeType.label}</h2>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                  <span>Période : du <span className="font-semibold text-slate-700">{formatDate(from)}</span> au <span className="font-semibold text-slate-700">{formatDate(to)}</span></span>
                  {data?.generatedAt ? <span className="text-slate-400">· Généré le {new Date(data.generatedAt).toLocaleString('fr-FR')}</span> : null}
                  {refreshing ? <Spinner size={13} /> : null}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" icon={FileText} loading={exporting === 'pdf'} disabled={Boolean(exporting) || !view} onClick={() => handleExport('pdf')}>PDF</Button>
              <Button variant="secondary" size="sm" icon={FileSpreadsheet} loading={exporting === 'excel'} disabled={Boolean(exporting) || !view} onClick={() => handleExport('excel')}>Excel</Button>
              <Button variant="secondary" size="sm" icon={Download} loading={exporting === 'csv'} disabled={Boolean(exporting) || !view} onClick={() => handleExport('csv')}>CSV</Button>
              <Button variant="ghost" size="icon" onClick={() => { setReloadKey((k) => k + 1); }} disabled={loading || rangeInvalid} title="Actualiser le rapport" aria-label="Actualiser le rapport"><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /></Button>
            </div>
          </div>

          {rangeInvalid ? (
            <div className="card"><EmptyState icon={CalendarDays} title="Période invalide" description="La date de début doit être antérieure ou égale à la date de fin. Corrigez les dates ou choisissez une période prédéfinie." /></div>
          ) : loading && !data ? (
            <PageLoader label="Génération du rapport…" />
          ) : error ? (
            <div className="card">
              <EmptyState icon={AlertTriangle} title="Rapport indisponible" description={error} action={<Button variant="secondary" icon={RefreshCw} onClick={() => setReloadKey((k) => k + 1)}>Réessayer</Button>} />
            </div>
          ) : data && view ? (
            <div className={cx('space-y-4 transition-opacity', loading && 'opacity-60')}>
              <SummaryCards items={view.summary} />

              {/* Chart for evolution */}
              {type === 'evolution' ? (
                <div className="card p-4 sm:p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-[15px] font-bold tracking-tight text-ink">Évolution des entrées, sorties et de la valeur</h3>
                      <p className="mt-0.5 text-xs text-slate-500">Valeur du stock au prix d&apos;achat en fin de période</p>
                    </div>
                  </div>
                  {data.series.length === 0 ? (
                    <EmptyState icon={BarChart3} title="Aucune donnée sur la période" className="py-10" />
                  ) : (
                    <div className="h-[300px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={data.series} margin={{ top: 8, right: 4, left: -10, bottom: 0 }}>
                          <defs>
                            <linearGradient id="repValueFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#2F6BFF" stopOpacity={0.2} />
                              <stop offset="100%" stopColor="#2F6BFF" stopOpacity={0.01} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid vertical={false} stroke="#E8EDF5" strokeDasharray="4 4" />
                          <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} interval="preserveStartEnd" minTickGap={14} dy={8} />
                          <YAxis yAxisId="qty" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} allowDecimals={false} width={46} />
                          <YAxis yAxisId="value" orientation="right" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} width={58} tickFormatter={(v) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                          <Tooltip content={<ChartTooltip currency={currency} />} cursor={{ fill: 'rgba(47,107,255,0.04)' }} />
                          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="circle" iconSize={9} />
                          <Bar yAxisId="qty" dataKey="entries" name="Entrées" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={22} />
                          <Bar yAxisId="qty" dataKey="exits" name="Sorties" fill="#F97316" radius={[4, 4, 0, 0]} maxBarSize={22} />
                          <Line yAxisId="value" type="monotone" dataKey="value" name="Valeur du stock" stroke="#2F6BFF" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              ) : null}

              {/* Valuation by category */}
              {type === 'valuation' && data.by_category.length > 0 ? (
                <div className="card p-4 sm:p-5">
                  <h3 className="text-[15px] font-bold tracking-tight text-ink">Répartition de la valeur par catégorie</h3>
                  <p className="mt-0.5 text-xs text-slate-500">Part de chaque catégorie dans la valeur totale du stock</p>
                  <div className="mt-4 space-y-3.5">
                    {data.by_category.map((c, i) => (
                      <div key={c.name}>
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="truncate font-semibold text-slate-700">{c.name}</span>
                          <span className="shrink-0 tabular-nums text-slate-500"><span className="font-bold text-ink">{formatMoney(c.value, currency)}</span> · {c.share}% · {c.units} u.</span>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-gradient-to-r from-electric-500 to-electric-300 transition-all" style={{ width: `${Math.max(c.share, 1)}%`, animationDelay: `${i * 60}ms` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Top movements bars */}
              {type === 'top_movements' && data.items.length > 0 ? (
                <div className="card p-4 sm:p-5">
                  <h3 className="text-[15px] font-bold tracking-tight text-ink">Top 8 des produits les plus mouvementés</h3>
                  <p className="mt-0.5 text-xs text-slate-500">Quantités entrées et sorties cumulées sur la période</p>
                  <div className="mt-4 space-y-3">
                    {data.items.slice(0, 8).map((p) => {
                      const max = Math.max(...data.items.slice(0, 8).map((x) => x.total_quantity), 1);
                      return (
                        <div key={p.id}>
                          <div className="flex items-center justify-between gap-3 text-xs">
                            <span className="truncate font-semibold text-slate-700">{p.name}</span>
                            <span className="shrink-0 tabular-nums text-slate-500">{p.operation_count} op. · {p.total_quantity} u.</span>
                          </div>
                          <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full bg-emerald-500" style={{ width: `${(p.entries / max) * 100}%` }} title={`Entrées : ${p.entries}`} />
                            <div className="h-full bg-orange-500" style={{ width: `${(p.exits / max) * 100}%` }} title={`Sorties : ${p.exits}`} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-4 flex items-center gap-4 text-[11.5px] font-medium text-slate-500">
                    <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Entrées</span>
                    <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-orange-500" /> Sorties</span>
                  </div>
                </div>
              ) : null}

              {/* Data table */}
              <div className="card overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                  <div>
                    <h3 className="text-[15px] font-bold tracking-tight text-ink">Détail du rapport</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{formatNumber(view.rows.length)} ligne{view.rows.length > 1 ? 's' : ''} · {activeType.label}</p>
                  </div>
                  <Badge tone="gray">{formatDate(data.period.from)} → {formatDate(data.period.to)}</Badge>
                </div>
                {view.rows.length === 0 ? (
                  <EmptyState
                    icon={activeType.icon}
                    title="Aucune donnée pour cette période"
                    description={type === 'low_stock' ? 'Aucun produit actif n’est actuellement en stock faible : tous vos produits sont au-dessus de leur seuil d’alerte.' : type === 'out_of_stock' ? 'Aucun produit actif n’est en rupture de stock.' : isPeriodReport ? 'Aucun mouvement ne correspond à la période sélectionnée. Élargissez la période pour afficher plus de données.' : 'Ajoutez des produits pour alimenter ce rapport.'}
                    className="py-12"
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-sm" style={{ minWidth: `${Math.max(640, view.columns.length * 112)}px` }}>
                      <thead className="bg-slate-50/80">
                        <tr>
                          {view.columns.map((c, i) => (
                            <th key={c.header} className={cx('th', c.align === 'right' && 'text-right', i === 0 && 'pl-5', i === view.columns.length - 1 && 'pr-5')}>{c.header}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {view.rows.map((row, rIdx) => (
                          <tr key={row.id ?? row.name ?? row.label ?? rIdx} className="table-row">
                            {view.columns.map((c, i) => {
                              const text = typeof c.value === 'function' ? c.value(row) : row[c.key];
                              let content = text === null || text === undefined || text === '' ? '—' : text;
                              if (c.header === 'État') {
                                const tone = text === 'En stock' ? 'green' : text === 'Stock faible' ? 'amber' : text === 'Rupture' ? 'red' : 'gray';
                                content = <Badge tone={tone} dot>{text}</Badge>;
                              } else if (c.header === 'Produit' && type === 'overview') {
                                content = (
                                  <span>
                                    <span className="block font-semibold text-ink">{row.name}</span>
                                    {row.location ? <span className="mt-0.5 block text-[11px] text-slate-400">{row.location}</span> : null}
                                  </span>
                                );
                              } else if (i === 0 && type !== 'entries' && type !== 'exits') {
                                content = <span className="font-semibold text-ink">{content}</span>;
                              }
                              return (
                                <td key={c.header} className={cx('td whitespace-nowrap', c.align === 'right' && 'text-right tabular-nums', i === 0 && 'pl-5', i === view.columns.length - 1 && 'pr-5')}>
                                  {content}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
