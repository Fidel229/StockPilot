import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArchiveRestore,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Boxes,
  CalendarDays,
  MapPin,
  Package,
  Pencil,
  Phone,
  Mail,
  ReceiptText,
  SlidersHorizontal,
  Store,
  Trash2,
  TrendingUp,
  Truck,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { del, get, post } from '../lib/api.js';
import { MOVEMENT_TYPES, formatDate, formatDateTime, formatMoney, formatNumber, signedQuantity } from '../lib/format.js';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Skeleton,
  StockBadge,
  cx,
} from '../components/ui.jsx';
import ProductFormModal from '../components/ProductFormModal.jsx';

const MOVEMENT_TONES = { initial: 'navy', entry: 'green', exit: 'red', adjustment: 'amber', revaluation: 'violet' };

function MovementTypeBadge({ type }) {
  const cfg = MOVEMENT_TYPES[type] || MOVEMENT_TYPES.adjustment;
  return <Badge tone={MOVEMENT_TONES[type] || 'gray'} dot>{cfg.label}</Badge>;
}

export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin, company } = useAuth();
  const currency = company?.currency || 'FCFA';
  const toast = useToast();
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await get(`/products/${id}`);
      setData(res);
    } catch (err) {
      setError(err.message || 'Produit introuvable.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    Promise.all([get('/categories'), get('/suppliers')])
      .then(([c, s]) => { setCategories(c.categories); setSuppliers(s.suppliers); })
      .catch(() => {});
  }, []);

  const restore = async () => {
    try {
      const res = await post(`/products/${id}/restore`);
      toast.success('Produit restauré', res.message);
      load();
    } catch (err) {
      toast.error('Restauration impossible', err.message);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      const res = await del(`/products/${id}`);
      toast.success(res.action === 'archived' ? 'Produit archivé' : 'Produit supprimé', res.message);
      setDeleteOpen(false);
      navigate('/produits');
    } catch (err) {
      toast.error('Suppression impossible', err.message);
    } finally {
      setDeleting(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="page-enter space-y-5">
        <Skeleton className="h-5 w-32" />
        <div className="card p-5 sm:p-6">
          <div className="grid gap-6 md:grid-cols-[240px_1fr]">
            <Skeleton className="aspect-square w-full rounded-2xl" />
            <div className="space-y-4">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-8 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <div className="grid grid-cols-2 gap-3 pt-4 sm:grid-cols-4">
                {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
              </div>
            </div>
          </div>
        </div>
        <div className="card p-5"><Skeleton className="h-5 w-48" /><div className="mt-4 space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-11 w-full" />)}</div></div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card">
        <EmptyState
          icon={Package}
          title="Produit introuvable"
          description={error || "Ce produit n'existe pas ou n'appartient pas à votre entreprise."}
          action={<Button icon={ArrowLeft} onClick={() => navigate('/produits')}>Retour aux produits</Button>}
        />
      </div>
    );
  }

  const { product: p, movements } = data;
  const archived = p.status === 'archived';
  const stockValue = p.stock_value;
  const marginPercent = p.purchase_price > 0 ? Math.round((p.margin / p.purchase_price) * 1000) / 10 : null;

  return (
    <div className="page-enter space-y-5">
      {/* Breadcrumb / back */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/produits" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-500 transition hover:text-electric-600">
          <ArrowLeft size={15} /> Retour aux produits
        </Link>
        <p className="text-xs text-slate-400">Fiche produit · {p.sku}</p>
      </div>

      {archived ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-100/80 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-500"><ArchiveRestore size={16} /></span>
            <div>
              <p className="text-sm font-bold text-slate-700">Ce produit est archivé</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">Il reste consultable dans l&apos;historique. Restaurez-le pour le modifier ou enregistrer des mouvements.</p>
            </div>
          </div>
          {isAdmin ? <Button variant="secondary" size="sm" icon={ArchiveRestore} onClick={restore}>Restaurer le produit</Button> : null}
        </div>
      ) : null}

      {/* Hero card */}
      <div className="card overflow-hidden">
        <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[230px_1fr] lg:gap-8">
          <div className="mx-auto w-full max-w-[230px]">
            <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-slate-100 bg-slate-50">
              {p.image ? <img src={p.image} alt={p.name} className="h-full w-full object-cover" /> : <Package size={44} className="text-slate-300" />}
            </div>
            <div className="mt-3 flex items-center justify-center gap-2">
              <StockBadge status={p.stock_status} />
              {p.category_name ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11.5px] font-semibold text-slate-600">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: p.category_color || '#94A3B8' }} /> {p.category_name}
                </span>
              ) : null}
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-navy-900 px-2 py-1 font-mono text-[11px] font-semibold text-white">{p.sku}</span>
                  {stockValue > 0 ? <Badge tone="green">Valeur : {formatMoney(stockValue, currency)}</Badge> : null}
                </div>
                <h1 className="mt-3 text-2xl font-bold leading-tight tracking-[-0.025em] text-ink sm:text-[28px]">{p.name}</h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500">{p.description || 'Aucune description renseignée pour ce produit.'}</p>
              </div>
            </div>

            {/* Action buttons */}
            <div className="mt-5 flex flex-wrap gap-2">
              {!archived ? (
                <>
                  <Button size="sm" icon={ArrowDownToLine} onClick={() => navigate(`/mouvements?type=entry&product=${p.id}`)}>Entrée de stock</Button>
                  <Button size="sm" variant="secondary" icon={ArrowUpFromLine} onClick={() => navigate(`/mouvements?type=exit&product=${p.id}`)}>Sortie de stock</Button>
                  {isAdmin ? <Button size="sm" variant="secondary" icon={SlidersHorizontal} onClick={() => navigate(`/mouvements?type=adjustment&product=${p.id}`)}>Ajuster</Button> : null}
                </>
              ) : null}
              {isAdmin && !archived ? (
                <>
                  <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditOpen(true)}>Modifier</Button>
                  <Button size="sm" variant="danger-soft" icon={Trash2} onClick={() => setDeleteOpen(true)}>Supprimer</Button>
                </>
              ) : null}
            </div>

            {/* Key metrics */}
            <div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500"><Wallet size={13} /> Prix d&apos;achat</p>
                <p className="mt-1.5 text-[17px] font-bold tracking-tight text-ink">{formatMoney(p.purchase_price, currency)}</p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500"><Store size={13} /> Prix de vente</p>
                <p className="mt-1.5 text-[17px] font-bold tracking-tight text-ink">{formatMoney(p.sale_price, currency)}</p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500"><TrendingUp size={13} /> Marge unitaire</p>
                <p className={cx('mt-1.5 text-[17px] font-bold tracking-tight', p.margin < 0 ? 'text-red-600' : 'text-emerald-600')}>
                  {p.margin > 0 ? '+' : ''}{formatMoney(p.margin, currency)}
                </p>
                {marginPercent !== null ? <p className="mt-0.5 text-[10.5px] text-slate-400">{marginPercent}% du prix d&apos;achat</p> : null}
              </div>
              <div className={cx('rounded-xl border p-3.5', p.quantity <= 0 ? 'border-red-100 bg-red-50/60' : p.quantity <= p.alert_threshold ? 'border-amber-100 bg-amber-50/60' : 'border-emerald-100 bg-emerald-50/50')}>
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500"><Boxes size={13} /> Quantité disponible</p>
                <p className={cx('mt-1.5 text-[17px] font-bold tracking-tight', p.quantity <= 0 ? 'text-red-600' : p.quantity <= p.alert_threshold ? 'text-amber-700' : 'text-emerald-700')}>
                  {formatNumber(p.quantity)} unité{p.quantity > 1 ? 's' : ''}
                </p>
                <p className="mt-0.5 text-[10.5px] text-slate-400">Seuil d&apos;alerte : {p.alert_threshold}</p>
              </div>
            </div>

            {/* Alert bar */}
            {!archived && p.quantity <= p.alert_threshold ? (
              <div className={cx('mt-4 flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[12.5px] leading-relaxed', p.quantity <= 0 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800')}>
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                {p.quantity <= 0 ? (
                  <span><span className="font-bold">Rupture de stock.</span> Ce produit est à 0 unité. Enregistrez une entrée de stock pour le réapprovisionner.</span>
                ) : (
                  <span><span className="font-bold">Stock faible.</span> Il reste {p.quantity} unité(s), soit au niveau ou en dessous du seuil d&apos;alerte de {p.alert_threshold}.</span>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* Details */}
        <div className="card p-5">
          <h2 className="text-[15px] font-bold tracking-tight text-ink">Informations générales</h2>
          <dl className="mt-4 space-y-3.5 text-sm">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><Boxes size={15} /></span>
              <div className="min-w-0"><dt className="text-[11px] font-medium text-slate-400">Catégorie</dt><dd className="font-semibold text-slate-700">{p.category_name || 'Sans catégorie'}</dd></div>
            </div>
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><MapPin size={15} /></span>
              <div className="min-w-0"><dt className="text-[11px] font-medium text-slate-400">Emplacement de stockage</dt><dd className="font-semibold text-slate-700">{p.location || 'Non défini'}</dd></div>
            </div>
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><ReceiptText size={15} /></span>
              <div className="min-w-0"><dt className="text-[11px] font-medium text-slate-400">Référence SKU</dt><dd className="font-mono text-[13px] font-semibold text-slate-700">{p.sku}</dd></div>
            </div>
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><CalendarDays size={15} /></span>
              <div className="min-w-0"><dt className="text-[11px] font-medium text-slate-400">Créé le</dt><dd className="font-semibold text-slate-700">{formatDate(p.created_at)}</dd></div>
            </div>
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><Pencil size={15} /></span>
              <div className="min-w-0"><dt className="text-[11px] font-medium text-slate-400">Dernière modification</dt><dd className="font-semibold text-slate-700">{formatDateTime(p.updated_at)}</dd></div>
            </div>
          </dl>
        </div>

        {/* Supplier */}
        <div className="card p-5">
          <h2 className="text-[15px] font-bold tracking-tight text-ink">Fournisseur associé</h2>
          {p.supplier_id ? (
            <div className="mt-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><Truck size={20} /></span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{p.supplier_company || p.supplier_contact || 'Fournisseur'}</p>
                  <p className="truncate text-xs text-slate-500">{p.supplier_contact}</p>
                </div>
              </div>
              <div className="mt-4 space-y-2.5 text-[13px]">
                {p.supplier_phone ? <p className="flex items-center gap-2 text-slate-600"><Phone size={14} className="text-slate-400" /> {p.supplier_phone}</p> : null}
                {p.supplier_email ? <p className="flex items-center gap-2 break-all text-slate-600"><Mail size={14} className="shrink-0 text-slate-400" /> {p.supplier_email}</p> : null}
              </div>
              <Link to={`/fournisseurs/${p.supplier_id}`} className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-electric-600 hover:text-electric-700">
                Consulter la fiche fournisseur →
              </Link>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-7 text-center">
              <Truck size={22} className="mx-auto text-slate-300" />
              <p className="mt-2 text-[13px] font-medium text-slate-500">Aucun fournisseur associé</p>
              {isAdmin && !archived ? <button type="button" onClick={() => setEditOpen(true)} className="mt-2 text-xs font-semibold text-electric-600 hover:text-electric-700">Associer un fournisseur</button> : null}
            </div>
          )}
        </div>

        {/* Valuation */}
        <div className="card p-5">
          <h2 className="text-[15px] font-bold tracking-tight text-ink">Valorisation du stock</h2>
          <div className="mt-4 rounded-2xl bg-gradient-to-br from-navy-900 to-navy-800 p-4 text-white">
            <p className="text-[11px] font-medium text-slate-300">Valeur au prix d&apos;achat</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight">{formatMoney(stockValue, currency)}</p>
            <p className="mt-1 text-[11px] text-slate-400">{p.quantity} × {formatMoney(p.purchase_price, currency)}</p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] font-medium text-slate-400">Valeur de vente</p>
              <p className="mt-1 text-sm font-bold text-ink">{formatMoney(p.quantity * p.sale_price, currency)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] font-medium text-slate-400">Marge potentielle</p>
              <p className={cx('mt-1 text-sm font-bold', p.margin < 0 ? 'text-red-600' : 'text-emerald-600')}>{formatMoney(p.quantity * p.margin, currency)}</p>
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-slate-400">La valeur du stock est toujours calculée sur le coût d&apos;achat, jamais sur le prix de vente.</p>
        </div>
      </div>

      {/* Movement history */}
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-bold tracking-tight text-ink">Historique des mouvements</h2>
            <p className="mt-0.5 text-xs text-slate-500">{movements.length} opération{movements.length > 1 ? 's' : ''} enregistrée{movements.length > 1 ? 's' : ''} pour ce produit</p>
          </div>
          <Badge tone="gray">Traçabilité immuable</Badge>
        </div>
        {movements.length === 0 ? (
          <EmptyState icon={Boxes} title="Aucun mouvement enregistré" description="Les entrées, sorties et ajustements de ce produit apparaîtront ici." className="py-10" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="th pl-5">Date et heure</th>
                  <th className="th">Type d&apos;opération</th>
                  <th className="th text-center">Quantité avant</th>
                  <th className="th text-center">Mouvement</th>
                  <th className="th text-center">Quantité après</th>
                  <th className="th">Motif / commentaire</th>
                  <th className="th pr-5">Utilisateur</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id} className="table-row">
                    <td className="td pl-5 whitespace-nowrap text-[12.5px] text-slate-500">{formatDateTime(m.created_at)}</td>
                    <td className="td"><MovementTypeBadge type={m.type} /></td>
                    <td className="td text-center font-semibold tabular-nums text-slate-600">{m.qty_before}</td>
                    <td className="td text-center">
                      <span className={cx('inline-flex min-w-[46px] justify-center rounded-lg px-2 py-1 text-[12.5px] font-bold tabular-nums', m.quantity_change > 0 ? 'bg-emerald-50 text-emerald-700' : m.quantity_change < 0 ? 'bg-red-50 text-red-600' : 'bg-violet-50 text-violet-700')}>
                        {signedQuantity(m.type, m.quantity_change)}
                      </span>
                    </td>
                    <td className="td text-center font-bold tabular-nums text-ink">{m.qty_after}</td>
                    <td className="td max-w-[260px]">
                      <p className="truncate text-[12.5px] font-medium text-slate-600">{m.reason || '—'}</p>
                      <p className="truncate text-[11px] text-slate-400">{[m.reference, m.counterparty ? (typeof m.counterparty === 'string' ? m.counterparty : `Fournisseur #${m.counterparty}`) : null, m.comment].filter(Boolean).join(' · ') || '—'}</p>
                    </td>
                    <td className="td pr-5 text-[12.5px] text-slate-500">{m.user_name || 'Système'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ProductFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        product={p}
        categories={categories}
        suppliers={suppliers}
        currency={currency}
        onSaved={() => load()}
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => { if (!deleting) setDeleteOpen(false); }}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Supprimer ce produit ?"
        confirmLabel="Supprimer / archiver"
        message={
          <div className="space-y-2.5">
            <p>Vous êtes sur le point de supprimer <span className="font-semibold text-ink">« {p.name} »</span> ({p.sku}).</p>
            <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[12.5px] leading-relaxed text-amber-800">
              {movements.length > 0
                ? `Ce produit possède ${movements.length} mouvement(s) : il sera archivé afin de préserver l'historique et restera consultable.`
                : "Ce produit ne possède aucun mouvement : la suppression sera définitive et irréversible."}
            </p>
          </div>
        }
      />
    </div>
  );
}
