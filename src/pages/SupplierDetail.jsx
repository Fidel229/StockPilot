import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Building2,
  Mail,
  MapPin,
  Package,
  Phone,
  StickyNote,
  Truck,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { get } from '../lib/api.js';
import { formatDate, formatMoney, formatNumber } from '../lib/format.js';
import { Avatar, Badge, Button, EmptyState, Skeleton, StockBadge, cx } from '../components/ui.jsx';

export default function SupplierDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { company } = useAuth();
  const currency = company?.currency || 'FCFA';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await get(`/suppliers/${id}`);
      setData(res);
    } catch (err) {
      setError(err.message || 'Fournisseur introuvable.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (loading && !data) {
    return (
      <div className="page-enter space-y-5">
        <Skeleton className="h-5 w-40" />
        <div className="card p-6"><Skeleton className="h-6 w-56" /><Skeleton className="mt-3 h-4 w-72" /><div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}</div></div>
        <div className="card p-5"><Skeleton className="h-5 w-48" /><div className="mt-4 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-11 w-full" />)}</div></div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card">
        <EmptyState icon={Truck} title="Fournisseur introuvable" description={error || "Ce fournisseur n'existe pas ou n'appartient pas à votre entreprise."} action={<Button icon={ArrowLeft} onClick={() => navigate('/fournisseurs')}>Retour aux fournisseurs</Button>} />
      </div>
    );
  }

  const { supplier: s, products, entries } = data;
  const activeProducts = products.filter((p) => p.status === 'active');
  const totalUnits = activeProducts.reduce((sum, p) => sum + p.quantity, 0);
  const stockValue = activeProducts.reduce((sum, p) => sum + p.quantity * p.purchase_price, 0);
  const totalSupplied = entries.reduce((sum, e) => sum + Math.abs(e.quantity_change), 0);

  return (
    <div className="page-enter space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/fournisseurs" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-500 transition hover:text-electric-600">
          <ArrowLeft size={15} /> Retour aux fournisseurs
        </Link>
        <p className="text-xs text-slate-400">Fiche fournisseur</p>
      </div>

      <div className="card overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-violet-500 via-electric-500 to-electric-300" />
        <div className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <Avatar name={s.company_name || s.name} size="xl" className="!rounded-2xl !text-2xl" />
              <div className="min-w-0">
                <h1 className="text-2xl font-bold leading-tight tracking-[-0.025em] text-ink">{s.company_name || s.name}</h1>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500"><UserRound size={14} /> {s.name}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge tone={activeProducts.length > 0 ? 'blue' : 'gray'}>{activeProducts.length} produit{activeProducts.length > 1 ? 's' : ''} actif{activeProducts.length > 1 ? 's' : ''}</Badge>
                  <Badge tone={entries.length > 0 ? 'green' : 'gray'}>{entries.length} approvisionnement{entries.length > 1 ? 's' : ''}</Badge>
                </div>
              </div>
            </div>
            <Link to="/mouvements?type=entry">
              <Button size="sm" icon={ArrowDownToLine}>Enregistrer une entrée</Button>
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Phone, label: 'Téléphone', value: s.phone || 'Non renseigné' },
              { icon: Mail, label: 'Adresse e-mail', value: s.email || 'Non renseignée' },
              { icon: MapPin, label: 'Adresse', value: s.address || 'Non renseignée' },
              { icon: Building2, label: 'Fournisseur depuis', value: formatDate(s.created_at) },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500"><Icon size={13} /> {item.label}</p>
                  <p className="mt-1.5 break-words text-[13.5px] font-semibold text-ink">{item.value}</p>
                </div>
              );
            })}
          </div>

          {s.notes ? (
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-slate-100 bg-amber-50/50 p-3.5">
              <StickyNote size={16} className="mt-0.5 shrink-0 text-amber-600" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700/80">Notes internes</p>
                <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-slate-600">{s.notes}</p>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: 'Unités en stock (produits actifs)', value: formatNumber(totalUnits) },
          { label: 'Valeur du stock associé', value: formatMoney(stockValue, currency) },
          { label: 'Unités reçues (historique)', value: formatNumber(totalSupplied) },
        ].map((item) => (
          <div key={item.label} className="card px-4 py-3.5">
            <p className="text-[11.5px] font-medium text-slate-500">{item.label}</p>
            <p className="mt-1.5 text-lg font-bold tracking-tight text-ink">{item.value}</p>
          </div>
        ))}
      </div>

      {/* Products */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-[15px] font-bold tracking-tight text-ink">Produits associés</h2>
            <p className="mt-0.5 text-xs text-slate-500">{products.length} produit{products.length > 1 ? 's' : ''} référencé{products.length > 1 ? 's' : ''} chez ce fournisseur</p>
          </div>
          <Badge tone="gray"><Package size={12} /> {products.length}</Badge>
        </div>
        {products.length === 0 ? (
          <EmptyState icon={Package} title="Aucun produit associé" description="Associez ce fournisseur à un produit depuis sa fiche pour le retrouver ici." className="py-10" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="th pl-5">Produit</th>
                  <th className="th">SKU</th>
                  <th className="th">Catégorie</th>
                  <th className="th text-center">Quantité</th>
                  <th className="th text-right">Prix d&apos;achat</th>
                  <th className="th">Statut</th>
                  <th className="th pr-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id} className="table-row">
                    <td className="td pl-5">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-100 bg-slate-50">
                          {p.image ? <img src={p.image} alt="" className="h-full w-full object-cover" /> : <Package size={15} className="text-slate-400" />}
                        </span>
                        <span className="font-semibold text-ink">{p.name}</span>
                      </div>
                    </td>
                    <td className="td"><span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11.5px] text-slate-600">{p.sku}</span></td>
                    <td className="td">{p.category_name || 'Sans catégorie'}</td>
                    <td className="td text-center font-bold tabular-nums text-ink">{p.quantity}</td>
                    <td className="td text-right tabular-nums">{formatMoney(p.purchase_price, currency)}</td>
                    <td className="td"><StockBadge status={p.status === 'archived' ? 'archived' : p.quantity <= 0 ? 'out' : p.quantity <= p.alert_threshold ? 'low' : 'ok'} /></td>
                    <td className="td pr-5 text-right">
                      <Link to={`/produits/${p.id}`} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-electric-600 hover:text-electric-700">Fiche <ArrowRight size={13} /></Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Supply history */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-[15px] font-bold tracking-tight text-ink">Historique d&apos;approvisionnement</h2>
            <p className="mt-0.5 text-xs text-slate-500">Les 100 dernières entrées de stock enregistrées auprès de ce fournisseur</p>
          </div>
          <Badge tone="gray">Traçabilité immuable</Badge>
        </div>
        {entries.length === 0 ? (
          <EmptyState icon={ArrowDownToLine} title="Aucune livraison enregistrée" description="Les entrées de stock liées à ce fournisseur apparaîtront ici." className="py-10" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="th pl-5">Date de réception</th>
                  <th className="th">Produit</th>
                  <th className="th text-center">Quantité reçue</th>
                  <th className="th text-right">Prix unitaire</th>
                  <th className="th text-right">Valeur</th>
                  <th className="th">Référence</th>
                  <th className="th pr-5">Enregistré par</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id} className="table-row">
                    <td className="td pl-5 whitespace-nowrap text-[12.5px]">{formatDate(e.operation_date || e.created_at)}</td>
                    <td className="td">
                      <p className="font-semibold text-ink">{e.product_name}</p>
                      <p className="text-[11px] text-slate-400">{e.product_sku}</p>
                    </td>
                    <td className="td text-center"><span className="rounded-lg bg-emerald-50 px-2 py-1 text-[12.5px] font-bold text-emerald-700">+{Math.abs(e.quantity_change)}</span></td>
                    <td className="td text-right tabular-nums">{formatMoney(e.unit_price, currency)}</td>
                    <td className="td text-right font-semibold tabular-nums text-ink">{formatMoney(Math.abs(e.quantity_change) * (e.unit_price || 0), currency)}</td>
                    <td className="td"><span className={cx('text-[12.5px]', e.reference ? 'font-medium text-slate-600' : 'text-slate-400')}>{e.reference || '—'}</span></td>
                    <td className="td pr-5 text-[12.5px] text-slate-500">{e.user_name || 'Système'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
