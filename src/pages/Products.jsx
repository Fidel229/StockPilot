import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Eye,
  FilterX,
  Lock,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  RefreshCw,
  SearchX,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { del, get, post, qs } from '../lib/api.js';
import { formatMoney } from '../lib/format.js';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Pagination,
  SearchInput,
  Select,
  StockBadge,
  TableSkeleton,
  cx,
} from '../components/ui.jsx';
import ProductFormModal from '../components/ProductFormModal.jsx';

const SORT_OPTIONS = [
  { value: 'name:asc', label: 'Nom (A → Z)' },
  { value: 'name:desc', label: 'Nom (Z → A)' },
  { value: 'purchase_price:asc', label: "Prix d'achat croissant" },
  { value: 'purchase_price:desc', label: "Prix d'achat décroissant" },
  { value: 'sale_price:asc', label: 'Prix de vente croissant' },
  { value: 'sale_price:desc', label: 'Prix de vente décroissant' },
  { value: 'quantity:asc', label: 'Quantité croissante' },
  { value: 'quantity:desc', label: 'Quantité décroissante' },
  { value: 'stock_value:desc', label: 'Valeur du stock (décroissante)' },
];

export default function ProductsPage() {
  const { isAdmin, company } = useAuth();
  const currency = company?.currency || 'FCFA';
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const category = searchParams.get('category') || 'all';
  const stock = searchParams.get('stock') || 'all';
  const status = searchParams.get('status') || 'active';
  const sortValue = `${searchParams.get('sort') || 'name'}:${searchParams.get('order') || 'asc'}`;
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const urlSearch = searchParams.get('search') || '';

  const [searchText, setSearchText] = useState(urlSearch);
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const updateParams = useCallback(
    (patch) => {
      const next = new URLSearchParams(searchParams);
      Object.entries(patch).forEach(([key, value]) => {
        if (value === null || value === undefined || value === '' || value === 'all') next.delete(key);
        else next.set(key, String(value));
      });
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  // Keep the input in sync when the URL changes from outside (topbar search, alerts…)
  useEffect(() => {
    setSearchText(urlSearch);
  }, [urlSearch]);

  // Debounced search → URL
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchText.trim();
      if (trimmed !== urlSearch) updateParams({ search: trimmed || null, page: null });
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  useEffect(() => {
    let active = true;
    Promise.all([get('/categories'), get('/suppliers')])
      .then(([c, s]) => {
        if (!active) return;
        setCategories(c.categories);
        setSuppliers(s.suppliers);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const [sort, order] = sortValue.split(':');
    get(
      `/products${qs({ search: urlSearch, category, stock, status, sort, order, page, limit: 8 })}`,
      { signal: controller.signal },
    )
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setError(err.message || 'Impossible de charger les produits.');
        setLoading(false);
      });
    return () => controller.abort();
  }, [urlSearch, category, stock, status, sortValue, page, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);
  const totalProducts = data ? data.counts.active + data.counts.archived : 0;
  const hasFilters = Boolean(urlSearch || category !== 'all' || stock !== 'all' || status !== 'active');

  const resetFilters = () => {
    setSearchText('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (product) => {
    setEditing(product);
    setFormOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await del(`/products/${deleteTarget.id}`);
      toast.success(res.action === 'archived' ? 'Produit archivé' : 'Produit supprimé', res.message);
      setDeleteTarget(null);
      if (data && data.items.length === 1 && page > 1) updateParams({ page: page - 1 });
      else reload();
    } catch (err) {
      toast.error('Suppression impossible', err.message);
    } finally {
      setDeleting(false);
    }
  };

  const restoreProduct = async (product) => {
    try {
      const res = await post(`/products/${product.id}/restore`);
      toast.success('Produit restauré', res.message);
      reload();
    } catch (err) {
      toast.error('Restauration impossible', err.message);
    }
  };

  const categoryOption = useMemo(() => categories.map((c) => ({ value: String(c.id), label: `${c.name} (${c.product_count})` })), [categories]);

  return (
    <div className="page-enter space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-[28px]">Produits</h1>
          <p className="mt-1.5 text-sm text-slate-500">Gérez votre catalogue, vos prix et vos niveaux de stock.</p>
        </div>
        {isAdmin ? (
          <Button icon={Plus} onClick={openAdd}>
            Ajouter un produit
          </Button>
        ) : (
          <span className="inline-flex items-center gap-1.5 self-start rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-500">
            <Lock size={13} /> Consultation seule — les modifications sont réservées à l&apos;administrateur
          </span>
        )}
      </div>

      {/* Counters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: 'Produits actifs', value: data?.counts.active ?? '—', icon: Package, cls: 'bg-electric-50 text-electric-600' },
          { label: 'En stock faible', value: data?.counts.low ?? '—', icon: AlertTriangle, cls: 'bg-amber-50 text-amber-600' },
          { label: 'En rupture de stock', value: data?.counts.out ?? '—', icon: Archive, cls: 'bg-red-50 text-red-600' },
        ].map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="card flex items-center gap-3.5 px-4 py-3.5">
              <span className={cx('flex h-10 w-10 items-center justify-center rounded-xl', c.cls)}><Icon size={18} /></span>
              <div>
                <p className="text-xl font-bold leading-none tracking-tight text-ink">{c.value}</p>
                <p className="mt-1.5 text-xs font-medium text-slate-500">{c.label}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters + table */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_1fr_1.2fr]">
            <SearchInput value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Rechercher par nom, SKU, emplacement…" />
            <Select value={category} onChange={(e) => updateParams({ category: e.target.value, page: null })} aria-label="Filtrer par catégorie">
              <option value="all">Toutes les catégories</option>
              {categoryOption.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </Select>
            <Select value={stock} onChange={(e) => updateParams({ stock: e.target.value, page: null })} aria-label="Filtrer par niveau de stock">
              <option value="all">Tous les niveaux de stock</option>
              <option value="ok">En stock</option>
              <option value="low">Stock faible</option>
              <option value="out">Rupture de stock</option>
            </Select>
            <Select value={status} onChange={(e) => updateParams({ status: e.target.value, page: null })} aria-label="Filtrer par statut">
              <option value="active">Produits actifs</option>
              <option value="archived">Produits archivés</option>
              <option value="all">Actifs et archivés</option>
            </Select>
            <Select value={SORT_OPTIONS.some((o) => o.value === sortValue) ? sortValue : 'name:asc'} onChange={(e) => { const [s, o] = e.target.value.split(':'); updateParams({ sort: s === 'name' && o === 'asc' ? null : s, order: s === 'name' && o === 'asc' ? null : o, page: null }); }} aria-label="Trier les produits">
              {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </div>
          {hasFilters ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Filtres actifs :</span>
              {urlSearch ? <Badge tone="blue">Recherche « {urlSearch} »</Badge> : null}
              {category !== 'all' ? <Badge tone="blue">Catégorie : {categories.find((c) => String(c.id) === category)?.name || '—'}</Badge> : null}
              {stock !== 'all' ? <Badge tone={stock === 'out' ? 'red' : stock === 'low' ? 'amber' : 'green'}>{stock === 'out' ? 'Rupture' : stock === 'low' ? 'Stock faible' : 'En stock'}</Badge> : null}
              {status !== 'active' ? <Badge tone="gray">{status === 'archived' ? 'Archivés' : 'Actifs et archivés'}</Badge> : null}
              <button type="button" onClick={resetFilters} className="ml-auto inline-flex items-center gap-1 font-semibold text-electric-600 hover:text-electric-700">
                <FilterX size={13} /> Réinitialiser
              </button>
            </div>
          ) : null}
        </div>

        {error ? (
          <EmptyState icon={AlertTriangle} title="Impossible de charger les produits" description={error} action={<Button variant="secondary" icon={RefreshCw} onClick={reload}>Réessayer</Button>} />
        ) : loading && !data ? (
          <TableSkeleton rows={7} cols={7} />
        ) : data && data.items.length === 0 ? (
          totalProducts === 0 && !hasFilters ? (
            <EmptyState
              icon={PackagePlus}
              title="Aucun produit pour l’instant"
              description={isAdmin ? 'Ajoutez votre premier produit pour commencer à suivre votre stock, vos prix et vos mouvements.' : 'Aucun produit n’a encore été ajouté par votre administrateur.'}
              action={isAdmin ? <Button icon={Plus} onClick={openAdd}>Ajouter mon premier produit</Button> : null}
            />
          ) : (
            <EmptyState
              icon={SearchX}
              title="Aucun produit ne correspond"
              description="Essayez de modifier votre recherche ou de réinitialiser les filtres pour afficher plus de produits."
              action={<Button variant="secondary" icon={FilterX} onClick={resetFilters}>Réinitialiser les filtres</Button>}
            />
          )
        ) : (
          <>
            <div className={cx('overflow-x-auto transition-opacity', loading && 'pointer-events-none opacity-55')}>
              <table className="w-full min-w-[1040px] border-collapse">
                <thead className="bg-slate-50/80">
                  <tr>
                    <th className="th pl-5">Image</th>
                    <th className="th">Produit</th>
                    <th className="th">SKU</th>
                    <th className="th">Catégorie</th>
                    <th className="th text-right">Prix d&apos;achat</th>
                    <th className="th text-right">Prix de vente</th>
                    <th className="th text-center">Quantité</th>
                    <th className="th text-center">Seuil</th>
                    <th className="th">Statut</th>
                    <th className="th pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((p) => (
                    <tr key={p.id} className="table-row cursor-pointer" onClick={() => navigate(`/produits/${p.id}`)}>
                      <td className="td pl-5">
                        <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-slate-50">
                          {p.image ? <img src={p.image} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Package size={18} className="text-slate-400" />}
                        </span>
                      </td>
                      <td className="td max-w-[230px]">
                        <p className="truncate font-semibold text-ink">{p.name}</p>
                        <p className="mt-0.5 truncate text-[11.5px] text-slate-400">{p.location || 'Emplacement non défini'}</p>
                      </td>
                      <td className="td"><span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11.5px] font-medium text-slate-600">{p.sku}</span></td>
                      <td className="td">
                        <span className="inline-flex items-center gap-1.5 text-[13px]">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.category_color || '#94A3B8' }} />
                          {p.category_name || 'Sans catégorie'}
                        </span>
                      </td>
                      <td className="td text-right font-medium tabular-nums text-slate-700">{formatMoney(p.purchase_price, currency)}</td>
                      <td className="td text-right font-medium tabular-nums text-slate-700">{formatMoney(p.sale_price, currency)}</td>
                      <td className="td text-center">
                        <span className={cx('inline-flex min-w-[38px] justify-center rounded-lg px-2 py-1 text-[13px] font-bold tabular-nums', p.quantity <= 0 ? 'bg-red-50 text-red-600' : p.quantity <= p.alert_threshold ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-700')}>
                          {p.quantity}
                        </span>
                      </td>
                      <td className="td text-center tabular-nums text-slate-500">{p.alert_threshold}</td>
                      <td className="td"><StockBadge status={p.stock_status} /></td>
                      <td className="td pr-5" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => navigate(`/produits/${p.id}`)} className="rounded-lg p-2 text-slate-400 transition hover:bg-electric-50 hover:text-electric-600" title="Consulter la fiche" aria-label={`Consulter ${p.name}`}>
                            <Eye size={16} />
                          </button>
                          {isAdmin && p.status === 'active' ? (
                            <>
                              <button type="button" onClick={() => openEdit(p)} className="rounded-lg p-2 text-slate-400 transition hover:bg-electric-50 hover:text-electric-600" title="Modifier" aria-label={`Modifier ${p.name}`}>
                                <Pencil size={16} />
                              </button>
                              <button type="button" onClick={() => setDeleteTarget(p)} className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600" title="Supprimer ou archiver" aria-label={`Supprimer ${p.name}`}>
                                <Trash2 size={16} />
                              </button>
                            </>
                          ) : null}
                          {isAdmin && p.status === 'archived' ? (
                            <button type="button" onClick={() => restoreProduct(p)} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-emerald-600 transition hover:bg-emerald-50" title="Restaurer le produit">
                              <ArchiveRestore size={15} /> Restaurer
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.pagination.page} pages={data.pagination.pages} total={data.pagination.total} limit={data.pagination.limit} onChange={(p) => updateParams({ page: p > 1 ? p : null })} />
          </>
        )}
      </div>

      <ProductFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        product={editing}
        categories={categories}
        suppliers={suppliers}
        currency={currency}
        onSaved={(saved) => {
          reload();
          if (!editing && saved?.id) {
            // stay on list so the user sees the new row; details remain one click away
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => { if (!deleting) setDeleteTarget(null); }}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Supprimer ce produit ?"
        confirmLabel="Supprimer / archiver"
        message={
          <div className="space-y-2.5">
            <p>
              Vous êtes sur le point de supprimer <span className="font-semibold text-ink">« {deleteTarget?.name} »</span> ({deleteTarget?.sku}).
            </p>
            <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[12.5px] leading-relaxed text-amber-800">
              <span className="font-semibold">Conservation des données :</span> si ce produit possède déjà un historique de mouvements, il sera <span className="font-semibold">archivé</span> au lieu d&apos;être supprimé et restera consultable dans l&apos;historique. Sinon, la suppression sera définitive.
            </p>
            {(deleteTarget?.quantity || 0) > 0 ? (
              <p className="text-[12.5px] text-slate-500">Stock actuel : <span className="font-semibold text-slate-700">{deleteTarget.quantity} unité(s)</span>. Un produit archivé n&apos;apparaît plus dans les alertes ni dans les mouvements possibles.</p>
            ) : null}
          </div>
        }
      />
    </div>
  );
}
