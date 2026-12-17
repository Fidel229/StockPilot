import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarDays,
  Download,
  FileSpreadsheet,
  FileText,
  FilterX,
  History as HistoryIcon,
  RotateCcw,
  SearchX,
  SlidersHorizontal,
  Lock,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { get, qs } from '../lib/api.js';
import { exportCSV, exportExcel, exportPDF } from '../lib/export.js';
import { MOVEMENT_TYPES, formatDate, formatDateTime, formatMoney, formatNumber, formatTime, signedQuantity } from '../lib/format.js';
import {
  Badge,
  Button,
  EmptyState,
  Pagination,
  SearchInput,
  Select,
  TableSkeleton,
  cx,
} from '../components/ui.jsx';

const TYPES = [
  { value: 'all', label: 'Tous les types' },
  { value: 'entry', label: 'Entrées' },
  { value: 'exit', label: 'Sorties' },
  { value: 'adjustment', label: 'Ajustements' },
  { value: 'initial', label: 'Stocks initiaux' },
  { value: 'revaluation', label: 'Réévaluations' },
];

const TYPE_ICONS = {
  initial: { icon: HistoryIcon, cls: 'bg-navy-50 text-navy-700' },
  entry: { icon: ArrowDownToLine, cls: 'bg-emerald-50 text-emerald-600' },
  exit: { icon: ArrowUpFromLine, cls: 'bg-red-50 text-red-600' },
  adjustment: { icon: SlidersHorizontal, cls: 'bg-amber-50 text-amber-600' },
  revaluation: { icon: RotateCcw, cls: 'bg-violet-50 text-violet-600' },
};

const TYPE_TONES = { initial: 'navy', entry: 'green', exit: 'red', adjustment: 'amber', revaluation: 'violet' };

const LIMIT = 12;

export default function HistoryPage() {
  const { company } = useAuth();
  const toast = useToast();
  const currency = company?.currency || 'FCFA';

  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [productId, setProductId] = useState('all');
  const [userId, setUserId] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [products, setProducts] = useState([]);
  const [users, setUsers] = useState([]);
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState('');
  const exportRef = useRef(null);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchText.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    Promise.all([get('/products?status=all&limit=100&sort=name&order=asc'), get('/users')])
      .then(([p, u]) => {
        setProducts(p.items);
        setUsers(u.users);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onDown = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) setExportOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const filterParams = useMemo(
    () => ({
      search,
      type,
      product_id: productId,
      user_id: userId,
      from,
      to,
    }),
    [search, type, productId, userId, from, to],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    get(`/movements${qs({ ...filterParams, page, limit: LIMIT })}`, { signal: controller.signal })
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setError(err.message || "Impossible de charger l'historique.");
        setLoading(false);
      });
    return () => controller.abort();
  }, [filterParams, page, reloadKey]);

  const hasFilters = Boolean(search || type !== 'all' || productId !== 'all' || userId !== 'all' || from || to);

  const resetFilters = () => {
    setSearchText('');
    setSearch('');
    setType('all');
    setProductId('all');
    setUserId('all');
    setFrom('');
    setTo('');
    setPage(1);
  };

  const setFilter = (setter, value) => {
    setter(value);
    setPage(1);
  };

  // Columns shared by exports
  const buildExport = () => {
    const columns = [
      { header: 'Date et heure', key: 'created_at', width: 20, value: (m) => formatDateTime(m.created_at) },
      { header: 'Date opération', key: 'operation_date', width: 12 },
      { header: 'Produit', key: 'product_name', width: 28 },
      { header: 'SKU', key: 'product_sku', width: 15 },
      { header: 'Type', width: 14, value: (m) => MOVEMENT_TYPES[m.type]?.label || m.type },
      { header: 'Qté avant', key: 'qty_before', align: 'right', width: 9 },
      { header: 'Mouvement', align: 'right', width: 10, value: (m) => signedQuantity(m.type, m.quantity_change) },
      { header: 'Qté après', key: 'qty_after', align: 'right', width: 9 },
      { header: 'Prix unitaire', align: 'right', width: 12, value: (m) => formatMoney(m.unit_price, currency) },
      { header: 'Motif', key: 'reason', width: 22 },
      { header: 'Référence', key: 'reference', width: 16 },
      { header: 'Destinataire', key: 'counterparty_label', width: 20 },
      { header: 'Utilisateur', key: 'user_name', width: 18 },
    ];
    return columns;
  };

  const doExport = async (format) => {
    setExportOpen(false);
    setExporting(format);
    try {
      const res = await get(`/movements${qs({ ...filterParams, page: 1, limit: 100 })}`);
      const rows = res.items.map((m) => ({
        ...m,
        counterparty_label: m.counterparty && /^\d+$/.test(String(m.counterparty)) ? `Fournisseur #${m.counterparty}` : m.counterparty || '',
      }));
      if (rows.length === 0) {
        toast.info('Aucune donnée à exporter', 'Aucun mouvement ne correspond aux filtres sélectionnés.');
        return;
      }
      const columns = buildExport();
      const stamp = new Date().toISOString().slice(0, 10);
      const periodLabel = from || to ? `du ${from ? formatDate(from) : '…'} au ${to ? formatDate(to) : '…'}` : "toutes périodes";
      if (format === 'csv') {
        exportCSV(`stockpilot-historique-${stamp}`, columns, rows);
      } else if (format === 'excel') {
        await exportExcel(`stockpilot-historique-${stamp}`, 'Historique', columns, rows);
      } else {
        await exportPDF({
          filename: `stockpilot-historique-${stamp}`,
          title: "Historique des mouvements de stock",
          subtitle: `${rows.length} mouvement(s) (${periodLabel})${res.pagination.total > rows.length ? ` — ${res.pagination.total} au total, export limité aux 100 plus récents` : ''}`,
          company,
          summary: [
            { label: 'Mouvements exportés', value: String(rows.length) },
            { label: 'Période', value: periodLabel },
          ],
          columns,
          rows,
          orientation: 'landscape',
        });
      }
      toast.success('Export généré', `Le fichier ${format === 'excel' ? 'Excel' : format.toUpperCase()} a été téléchargé${res.pagination.total > rows.length ? ' (100 mouvements max.)' : ''}.`);
    } catch (err) {
      toast.error('Export impossible', err.message);
    } finally {
      setExporting('');
    }
  };

  return (
    <div className="page-enter space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-[28px]">Historique des mouvements</h1>
          <p className="mt-1.5 text-sm text-slate-500">Consultez chaque entrée, sortie et ajustement. Les mouvements validés sont immuables.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-500 md:inline-flex">
            <Lock size={13} /> Traçabilité immuable
          </span>
          <div ref={exportRef} className="relative">
            <Button variant="secondary" icon={Download} iconRight={ChevronDown} loading={Boolean(exporting)} onClick={() => setExportOpen((o) => !o)}>
              Exporter
            </Button>
            {exportOpen ? (
              <div className="absolute right-0 top-12 z-30 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-pop animate-scale-in">
                <button type="button" onClick={() => doExport('pdf')} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50"><FileText size={15} className="text-red-500" /> Exporter en PDF</button>
                <button type="button" onClick={() => doExport('excel')} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50"><FileSpreadsheet size={15} className="text-emerald-600" /> Exporter en Excel</button>
                <button type="button" onClick={() => doExport('csv')} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50"><Download size={15} className="text-electric-600" /> Exporter en CSV</button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        {/* Filters */}
        <div className="border-b border-slate-100 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
            <div className="xl:col-span-3">
              <SearchInput value={searchText} onChange={(e) => setSearchText(e.target.value)} onClear={() => setSearchText('')} placeholder="Produit, SKU, référence, motif…" />
            </div>
            <div className="xl:col-span-2">
              <Select value={type} onChange={(e) => setFilter(setType, e.target.value)} aria-label="Filtrer par type de mouvement">
                {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </Select>
            </div>
            <div className="xl:col-span-2">
              <Select value={productId} onChange={(e) => setFilter(setProductId, e.target.value)} aria-label="Filtrer par produit">
                <option value="all">Tous les produits</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}{p.status === 'archived' ? ' (archivé)' : ''}</option>)}
              </Select>
            </div>
            <div className="xl:col-span-2">
              <Select value={userId} onChange={(e) => setFilter(setUserId, e.target.value)} aria-label="Filtrer par utilisateur">
                <option value="all">Tous les utilisateurs</option>
                {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </Select>
            </div>
            <div className="xl:col-span-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="relative">
                  <CalendarDays size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input type="date" value={from} max={to || undefined} onChange={(e) => setFilter(setFrom, e.target.value)} aria-label="Date de début" className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-2 text-xs text-ink outline-none transition hover:border-slate-300 focus:border-electric-500 focus:ring-4 focus:ring-electric-500/10" />
                </div>
                <div className="relative">
                  <CalendarDays size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input type="date" value={to} min={from || undefined} onChange={(e) => setFilter(setTo, e.target.value)} aria-label="Date de fin" className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-2 text-xs text-ink outline-none transition hover:border-slate-300 focus:border-electric-500 focus:ring-4 focus:ring-electric-500/10" />
                </div>
              </div>
            </div>
          </div>
          {hasFilters ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Filtres actifs</span>
              {search ? <Badge tone="blue">Recherche « {search} »</Badge> : null}
              {type !== 'all' ? <Badge tone="blue">{MOVEMENT_TYPES[type]?.label || type}</Badge> : null}
              {productId !== 'all' ? <Badge tone="blue">{products.find((p) => String(p.id) === String(productId))?.name || 'Produit'}</Badge> : null}
              {userId !== 'all' ? <Badge tone="blue">{users.find((u) => String(u.id) === String(userId))?.name || 'Utilisateur'}</Badge> : null}
              {from ? <Badge tone="gray">Depuis le {formatDate(from)}</Badge> : null}
              {to ? <Badge tone="gray">Jusqu&apos;au {formatDate(to)}</Badge> : null}
              <button type="button" onClick={resetFilters} className="ml-auto inline-flex items-center gap-1 font-semibold text-electric-600 hover:text-electric-700"><FilterX size={13} /> Réinitialiser</button>
            </div>
          ) : null}
        </div>

        {error ? (
          <EmptyState icon={AlertTriangle} title="Impossible de charger l'historique" description={error} action={<Button variant="secondary" icon={RotateCcw} onClick={() => setReloadKey((k) => k + 1)}>Réessayer</Button>} />
        ) : loading && !data ? (
          <TableSkeleton rows={8} cols={7} />
        ) : data && data.items.length === 0 ? (
          hasFilters ? (
            <EmptyState icon={SearchX} title="Aucun mouvement ne correspond" description="Aucune opération ne correspond à vos critères de recherche. Essayez d'élargir la période ou de réinitialiser les filtres." action={<Button variant="secondary" icon={FilterX} onClick={resetFilters}>Réinitialiser les filtres</Button>} />
          ) : (
            <EmptyState icon={HistoryIcon} title="Aucun mouvement enregistré" description="Les entrées, sorties et ajustements de stock apparaîtront ici dès leur validation." action={<Link to="/mouvements"><Button icon={ArrowDownToLine}>Enregistrer un mouvement</Button></Link>} />
          )
        ) : (
          <>
            <div className={cx('overflow-x-auto transition-opacity', loading && 'pointer-events-none opacity-55')}>
              <table className="w-full min-w-[1080px] border-collapse">
                <thead className="bg-slate-50/80">
                  <tr>
                    <th className="th pl-5">Date et heure</th>
                    <th className="th">Produit</th>
                    <th className="th">Type</th>
                    <th className="th text-center">Qté avant</th>
                    <th className="th text-center">Mouvement</th>
                    <th className="th text-center">Qté après</th>
                    <th className="th text-right">Valeur du stock après</th>
                    <th className="th">Détails</th>
                    <th className="th pr-5">Utilisateur</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((m) => {
                    const cfg = TYPE_ICONS[m.type] || TYPE_ICONS.adjustment;
                    const Icon = cfg.icon;
                    const changeTone = m.quantity_change > 0 && m.type !== 'revaluation' ? 'bg-emerald-50 text-emerald-700' : m.quantity_change < 0 ? 'bg-red-50 text-red-600' : 'bg-violet-50 text-violet-700';
                    return (
                      <tr key={m.id} className="table-row">
                        <td className="td pl-5 whitespace-nowrap">
                          <p className="text-[12.5px] font-semibold text-slate-700">{formatDate(m.operation_date || m.created_at)}</p>
                          <p className="mt-0.5 text-[11px] text-slate-400">{formatTime(m.created_at)} · validé le {formatDate(m.created_at)}</p>
                        </td>
                        <td className="td max-w-[220px]">
                          <Link to={`/produits/${m.product_id}`} className="flex items-center gap-2.5 group">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-100 bg-slate-50">
                              {m.product_image ? <img src={m.product_image} alt="" className="h-full w-full object-cover" loading="lazy" /> : <HistoryIcon size={15} className="text-slate-400" />}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-ink group-hover:text-electric-600">{m.product_name}</span>
                              <span className="mt-0.5 block truncate font-mono text-[11px] text-slate-400">{m.product_sku}{m.product_status === 'archived' ? ' · archivé' : ''}</span>
                            </span>
                          </Link>
                        </td>
                        <td className="td">
                          <span className="inline-flex items-center gap-2">
                            <span className={cx('flex h-7 w-7 items-center justify-center rounded-lg', cfg.cls)}><Icon size={14} /></span>
                            <Badge tone={TYPE_TONES[m.type] || 'gray'}>{MOVEMENT_TYPES[m.type]?.label || m.type}</Badge>
                          </span>
                        </td>
                        <td className="td text-center font-semibold tabular-nums text-slate-500">{m.qty_before}</td>
                        <td className="td text-center">
                          <span className={cx('inline-flex min-w-[46px] justify-center rounded-lg px-2 py-1 text-[12.5px] font-bold tabular-nums', changeTone)}>
                            {signedQuantity(m.type, m.quantity_change)}
                          </span>
                        </td>
                        <td className="td text-center font-bold tabular-nums text-ink">{m.qty_after}</td>
                        <td className="td text-right tabular-nums text-slate-600">{formatMoney(m.stock_value_after, currency)}</td>
                        <td className="td max-w-[250px]">
                          <p className="truncate text-[12.5px] font-medium text-slate-600" title={m.reason || ''}>{m.reason || '—'}</p>
                          <p className="mt-0.5 truncate text-[11px] text-slate-400" title={[m.reference, m.counterparty, m.comment].filter(Boolean).join(' · ')}>
                            {[m.reference, m.counterparty && /^\d+$/.test(String(m.counterparty)) ? `Fournisseur #${m.counterparty}` : m.counterparty, m.comment].filter(Boolean).join(' · ') || '—'}
                          </p>
                        </td>
                        <td className="td pr-5">
                          <p className="truncate text-[12.5px] font-medium text-slate-600">{m.user_name || 'Système'}</p>
                          <p className="mt-0.5 text-[10.5px] capitalize text-slate-400">{m.user_role === 'admin' ? 'Administrateur' : m.user_role === 'manager' ? 'Gestionnaire' : ''}</p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={data.pagination.page} pages={data.pagination.pages} total={data.pagination.total} limit={data.pagination.limit} onChange={setPage} />
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-slate-400">
        <span className="inline-flex items-center gap-1.5"><Lock size={12} /> Un mouvement validé ne peut être ni modifié ni supprimé. Pour corriger un stock, utilisez un ajustement d&apos;inventaire.</span>
        <span>{data ? `${formatNumber(data.pagination.total)} mouvement(s)` : ''}</span>
      </div>
    </div>
  );
}
