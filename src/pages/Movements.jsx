import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  CalendarDays,
  CheckCircle2,
  Hash,
  History,
  Info,
  Lock,
  MessageSquare,
  Package,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { get, post } from '../lib/api.js';
import { MOVEMENT_TYPES, formatMoney, formatNumber, relativeTime, signedQuantity, todayInputValue } from '../lib/format.js';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Select,
  Spinner,
  Textarea,
  cx,
} from '../components/ui.jsx';

const EXIT_REASONS = ['Vente', 'Utilisation interne', 'Produit endommagé', 'Perte', 'Autre'];

const TABS = [
  { key: 'entry', label: 'Entrée de stock', icon: ArrowDownToLine, desc: 'Réception de marchandises' },
  { key: 'exit', label: 'Sortie de stock', icon: ArrowUpFromLine, desc: 'Vente, perte ou usage interne' },
  { key: 'adjustment', label: 'Ajustement d’inventaire', icon: SlidersHorizontal, desc: 'Correction après comptage' },
];

const TAB_META = {
  entry: {
    icon: ArrowDownToLine,
    wrap: 'bg-emerald-50 text-emerald-600',
    title: 'Enregistrer une entrée de stock',
    subtitle: 'Vous venez de recevoir de la marchandise ? Ajoutez-la à votre stock en quelques secondes.',
    submit: 'Enregistrer l’entrée',
    guideTitle: 'Comment ça marche ?',
    steps: [
      'Sélectionnez le produit reçu et indiquez la quantité livrée.',
      'Renseignez le fournisseur, la date de réception et le prix d’achat unitaire.',
      'Le stock augmente automatiquement et le coût d’achat moyen est recalculé.',
    ],
  },
  exit: {
    icon: ArrowUpFromLine,
    wrap: 'bg-orange-50 text-orange-600',
    title: 'Enregistrer une sortie de stock',
    subtitle: 'Vente, utilisation interne, produit endommagé ou perte : chaque sortie diminue le stock disponible.',
    submit: 'Enregistrer la sortie',
    guideTitle: 'Bon à savoir',
    steps: [
      'La quantité sortie ne peut jamais dépasser le stock disponible.',
      'Choisissez le motif : vente, utilisation interne, produit endommagé, perte ou autre.',
      'Une alerte est créée automatiquement si le produit atteint son seuil ou passe à zéro.',
    ],
  },
  adjustment: {
    icon: SlidersHorizontal,
    wrap: 'bg-amber-50 text-amber-600',
    title: 'Ajuster l’inventaire',
    subtitle: 'Après un comptage physique, corrigez la quantité réelle. L’ancienne valeur, la nouvelle et l’écart sont conservés.',
    submit: 'Valider l’ajustement',
    guideTitle: 'Traçabilité de l’ajustement',
    steps: [
      'Indiquez la quantité réellement comptée en rayon ou en réserve.',
      'L’écart est calculé automatiquement : nouvelle quantité − ancienne quantité.',
      'Le motif est obligatoire. La correction reste visible dans l’historique.',
    ],
  },
};

function TodayHint({ value }) {
  if (!value) return null;
  const today = todayInputValue();
  const label = value === today ? "Aujourd'hui" : new Date(`${value}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  return <span className="text-[11px] font-medium text-slate-400">{label}</span>;
}

function LastResultBanner({ result, onDismiss }) {
  if (!result) return null;
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 animate-fade-in" role="status">
      <CheckCircle2 size={19} className="mt-0.5 shrink-0 text-emerald-600" />
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-bold text-emerald-900">Opération enregistrée avec succès</p>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-emerald-800">{result.message}</p>
        <p className="mt-1 text-[11.5px] font-medium text-emerald-700">
          {result.product?.name} · stock : {result.movement?.qty_before} → <span className="font-bold">{result.movement?.qty_after}</span> unité(s) · valeur du stock {formatMoney(result.movement?.stock_value_after || 0, result.currency)}
        </p>
      </div>
      <button type="button" onClick={onDismiss} className="rounded-lg p-1 text-emerald-600/60 hover:bg-emerald-100 hover:text-emerald-800" aria-label="Fermer"><RotateCcw size={15} /></button>
    </div>
  );
}

export default function MovementsPage() {
  const { isAdmin, company, user } = useAuth();
  const currency = company?.currency || 'FCFA';
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialType = ['entry', 'exit', 'adjustment'].includes(searchParams.get('type')) ? searchParams.get('type') : 'entry';
  const initialProduct = searchParams.get('product') || '';
  const [tab, setTab] = useState(initialType === 'adjustment' && !isAdmin ? 'entry' : initialType);

  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [recent, setRecent] = useState([]);
  const [metaLoading, setMetaLoading] = useState(true);
  const [recentLoading, setRecentLoading] = useState(true);

  // Entry form state
  const [entry, setEntry] = useState({ product_id: initialProduct, quantity: '1', supplier_id: '', unit_price: '', operation_date: todayInputValue(), reference: '', comment: '' });
  // Exit form state
  const [exit, setExit] = useState({ product_id: initialProduct, quantity: '1', reason: 'Vente', operation_date: todayInputValue(), counterparty: '', comment: '' });
  // Adjustment form state
  const [adjust, setAdjust] = useState({ product_id: initialProduct, new_quantity: '', reason: '', operation_date: todayInputValue(), comment: '' });

  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);
  const [lastResult, setLastResult] = useState(null);

  const today = todayInputValue();

  const loadMeta = useCallback(async () => {
    setRecentLoading(true);
    try {
      const [p, s] = await Promise.all([get('/products/options'), get('/suppliers')]);
      setProducts(p.products);
      setSuppliers(s.suppliers);
    } catch (err) {
      setServerError(err.message || 'Impossible de charger les produits.');
    } finally {
      setMetaLoading(false);
    }
    try {
      const m = await get('/movements?limit=6&page=1');
      setRecent(m.items);
    } catch {
      /* ignore recent errors */
    } finally {
      setRecentLoading(false);
    }
  }, []);

  useEffect(() => { loadMeta(); }, [loadMeta]);

  // Preselect the product supplier / price when products arrive or the selection changes
  useEffect(() => {
    if (!entry.product_id || products.length === 0) return;
    const p = products.find((x) => String(x.id) === String(entry.product_id));
    if (!p) return;
    setEntry((f) => {
      if (String(f.product_id) !== String(p.id)) return f;
      const next = { ...f };
      if (!next.supplier_id && p.supplier_id) next.supplier_id = String(p.supplier_id);
      if (!next.unit_price) next.unit_price = String(p.purchase_price);
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, entry.product_id]);

  useEffect(() => {
    if (!adjust.product_id || products.length === 0) return;
    const p = products.find((x) => String(x.id) === String(adjust.product_id));
    if (!p) return;
    setAdjust((f) => (String(f.product_id) === String(p.id) && f.new_quantity === '' ? { ...f, new_quantity: String(p.quantity) } : f));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, adjust.product_id]);

  const selectedEntry = useMemo(() => products.find((p) => String(p.id) === String(entry.product_id)) || null, [products, entry.product_id]);
  const selectedExit = useMemo(() => products.find((p) => String(p.id) === String(exit.product_id)) || null, [products, exit.product_id]);
  const selectedAdjust = useMemo(() => products.find((p) => String(p.id) === String(adjust.product_id)) || null, [products, adjust.product_id]);

  const switchTab = (nextTab) => {
    if (nextTab === 'adjustment' && !isAdmin) return;
    setTab(nextTab);
    setErrors({});
    setServerError('');
    const next = new URLSearchParams(searchParams);
    next.set('type', nextTab);
    setSearchParams(next, { replace: true });
  };

  const onProductChange = (formKey, value, extraReset) => {
    const setter = formKey === 'entry' ? setEntry : formKey === 'exit' ? setExit : setAdjust;
    const p = products.find((x) => String(x.id) === String(value));
    setErrors({});
    setServerError('');
    if (formKey === 'entry') {
      setter((f) => ({ ...f, product_id: value, supplier_id: p?.supplier_id ? String(p.supplier_id) : '', unit_price: p ? String(p.purchase_price) : '' }));
    } else if (formKey === 'exit') {
      setter((f) => ({ ...f, product_id: value }));
    } else {
      setter((f) => ({ ...f, product_id: value, new_quantity: p ? String(p.quantity) : '' }));
    }
    if (extraReset) extraReset();
  };

  const afterSuccess = async (res, message) => {
    setLastResult({ message, product: res.product, movement: res.movement, currency });
    toast.success('Opération enregistrée', message);
    // Refresh product options & recent operations
    try {
      const [p, m] = await Promise.all([get('/products/options'), get('/movements?limit=6&page=1')]);
      setProducts(p.products);
      setRecent(m.items);
    } catch {
      /* non-blocking */
    }
  };

  /* --------------------------------- Handlers -------------------------------- */
  const submitEntry = async (e) => {
    e.preventDefault();
    setServerError('');
    const errs = {};
    if (!entry.product_id) errs.product_id = 'Sélectionnez le produit reçu.';
    const qty = Number(entry.quantity);
    if (!entry.quantity || !Number.isInteger(qty) || qty <= 0) errs.quantity = 'La quantité doit être un entier supérieur à 0.';
    if (!entry.supplier_id) errs.supplier_id = 'Le fournisseur est obligatoire.';
    const price = Number(entry.unit_price);
    if (entry.unit_price === '' || !Number.isFinite(price) || price < 0) errs.unit_price = "Saisissez un prix d'achat unitaire valide.";
    if (!entry.operation_date) errs.operation_date = 'La date de réception est requise.';
    else if (entry.operation_date > today) errs.operation_date = 'La date ne peut pas être dans le futur.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const res = await post('/movements/entry', {
        product_id: Number(entry.product_id),
        quantity: qty,
        supplier_id: Number(entry.supplier_id),
        unit_price: price,
        operation_date: entry.operation_date,
        reference: entry.reference.trim() || null,
        comment: entry.comment.trim() || null,
      });
      await afterSuccess(res, res.message);
      setEntry((f) => ({ ...f, quantity: '1', reference: '', comment: '' }));
      setErrors({});
    } catch (err) {
      setServerError(err.message || "L'entrée n'a pas pu être enregistrée.");
    } finally {
      setSaving(false);
    }
  };

  const submitExit = async (e) => {
    e.preventDefault();
    setServerError('');
    const errs = {};
    if (!exit.product_id) errs.product_id = 'Sélectionnez le produit concerné.';
    const qty = Number(exit.quantity);
    if (!exit.quantity || !Number.isInteger(qty) || qty <= 0) errs.quantity = 'La quantité doit être un entier supérieur à 0.';
    else if (selectedExit && qty > selectedExit.quantity) errs.quantity = `Sortie impossible : stock insuffisant (${selectedExit.quantity} unité(s) disponible(s)).`;
    if (!exit.reason) errs.reason = 'Le motif de sortie est requis.';
    if (!exit.operation_date) errs.operation_date = 'La date est requise.';
    else if (exit.operation_date > today) errs.operation_date = 'La date ne peut pas être dans le futur.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const res = await post('/movements/exit', {
        product_id: Number(exit.product_id),
        quantity: qty,
        reason: exit.reason,
        operation_date: exit.operation_date,
        counterparty: exit.counterparty.trim() || null,
        comment: exit.comment.trim() || null,
      });
      await afterSuccess(res, res.message);
      setExit((f) => ({ ...f, quantity: '1', counterparty: '', comment: '' }));
      setErrors({});
    } catch (err) {
      setServerError(err.message || "La sortie n'a pas pu être enregistrée.");
      if (err.status === 409) {
        try { const p = await get('/products/options'); setProducts(p.products); } catch { /* ignore */ }
      }
    } finally {
      setSaving(false);
    }
  };

  const submitAdjustment = async (e) => {
    e.preventDefault();
    setServerError('');
    const errs = {};
    if (!adjust.product_id) errs.product_id = 'Sélectionnez le produit à ajuster.';
    const newQty = Number(adjust.new_quantity);
    if (adjust.new_quantity === '' || !Number.isInteger(newQty) || newQty < 0) errs.new_quantity = 'Saisissez une quantité entière supérieure ou égale à 0.';
    else if (selectedAdjust && newQty === selectedAdjust.quantity) errs.new_quantity = 'La nouvelle quantité est identique à la quantité actuelle : aucun ajustement nécessaire.';
    if (adjust.reason.trim().length < 3) errs.reason = 'Le motif de correction est obligatoire (3 caractères minimum).';
    if (!adjust.operation_date) errs.operation_date = 'La date est requise.';
    else if (adjust.operation_date > today) errs.operation_date = 'La date ne peut pas être dans le futur.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const res = await post('/movements/adjustment', {
        product_id: Number(adjust.product_id),
        new_quantity: newQty,
        reason: adjust.reason.trim(),
        operation_date: adjust.operation_date,
        comment: adjust.comment.trim() || null,
      });
      await afterSuccess(res, res.message);
      setAdjust((f) => ({ ...f, new_quantity: String(res.product.quantity), reason: '', comment: '' }));
      setErrors({});
    } catch (err) {
      setServerError(err.message || "L'ajustement n'a pas pu être enregistré.");
    } finally {
      setSaving(false);
    }
  };

  const meta = TAB_META[tab];
  const GuideIcon = meta.icon;
  const exitQty = Number(exit.quantity);
  const exitInsufficient = selectedExit && Number.isFinite(exitQty) && exitQty > selectedExit.quantity;
  const gap = selectedAdjust && adjust.new_quantity !== '' && Number.isInteger(Number(adjust.new_quantity)) ? Number(adjust.new_quantity) - selectedAdjust.quantity : null;
  const entryTotal = selectedEntry && Number.isFinite(Number(entry.quantity)) && Number.isFinite(Number(entry.unit_price)) ? Number(entry.quantity) * Number(entry.unit_price) : 0;

  if (!isAdmin && initialType === 'adjustment' && tab !== 'entry') {
    // safety, normally handled by initial state
    setTab('entry');
  }

  return (
    <div className="page-enter space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-[28px]">Mouvements de stock</h1>
          <p className="mt-1.5 text-sm text-slate-500">Enregistrez les entrées, les sorties et les ajustements de votre inventaire.</p>
        </div>
        <Link to="/historique" className="inline-flex items-center gap-1.5 self-start text-[12.5px] font-semibold text-electric-600 hover:text-electric-700">
          <History size={15} /> Consulter tout l&apos;historique
        </Link>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200/70 bg-white p-1.5 shadow-card sm:grid-cols-3">
        {TABS.map((t) => {
          const Icon = t.icon;
          const disabled = t.key === 'adjustment' && !isAdmin;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              disabled={disabled}
              onClick={() => switchTab(t.key)}
              className={cx(
                'flex items-center gap-3 rounded-xl px-3.5 py-3 text-left transition-all',
                active ? 'bg-navy-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50',
                disabled && 'cursor-not-allowed opacity-50 hover:bg-transparent',
              )}
              title={disabled ? "Réservé à l'administrateur" : undefined}
            >
              <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', active ? 'bg-white/10 text-white' : t.key === 'entry' ? 'bg-emerald-50 text-emerald-600' : t.key === 'exit' ? 'bg-orange-50 text-orange-600' : 'bg-amber-50 text-amber-600')}>
                <Icon size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-[13.5px] font-bold">
                  {t.label}
                  {disabled ? <Lock size={12} className="opacity-70" /> : null}
                </span>
                <span className={cx('mt-0.5 block truncate text-[11px]', active ? 'text-slate-300' : 'text-slate-400')}>{disabled ? "Réservé à l'administrateur" : t.desc}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Form column */}
        <div className="space-y-4 xl:col-span-7 2xl:col-span-8">
          <LastResultBanner result={lastResult} onDismiss={() => setLastResult(null)} />

          <div className="card overflow-hidden">
            <div className="flex items-start gap-3.5 border-b border-slate-100 px-5 py-5 sm:px-6">
              <span className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', meta.wrap)}>
                <GuideIcon size={21} />
              </span>
              <div>
                <h2 className="text-[17px] font-bold tracking-tight text-ink">{meta.title}</h2>
                <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">{meta.subtitle}</p>
              </div>
            </div>

            {metaLoading ? (
              <div className="flex items-center justify-center gap-3 py-20 text-sm text-slate-500"><Spinner /> Chargement des produits…</div>
            ) : products.length === 0 ? (
              <EmptyState
                icon={Package}
                title="Aucun produit actif"
                description={isAdmin ? 'Ajoutez d’abord un produit pour pouvoir enregistrer un mouvement de stock.' : 'Aucun produit actif n’est disponible. Contactez votre administrateur.'}
                action={isAdmin ? <Link to="/produits"><Button icon={Package}>Gérer les produits</Button></Link> : null}
              />
            ) : (
              <div className="p-5 sm:p-6">
                {serverError ? (
                  <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-[13px] font-medium text-red-700" role="alert">
                    <AlertTriangle size={17} className="mt-0.5 shrink-0" /> <span className="leading-snug">{serverError}</span>
                  </div>
                ) : null}

                {/* ------------------------------ ENTRY ------------------------------ */}
                {tab === 'entry' ? (
                  <form onSubmit={submitEntry} className="space-y-5" noValidate>
                    <Field label="Produit concerné" htmlFor="entry-product" required error={errors.product_id}>
                      <Select id="entry-product" value={entry.product_id} invalid={Boolean(errors.product_id)} onChange={(e) => onProductChange('entry', e.target.value)}>
                        <option value="">Sélectionner le produit reçu…</option>
                        {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku}) — stock : {p.quantity}</option>)}
                      </Select>
                    </Field>

                    {selectedEntry ? (
                      <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white">
                          {selectedEntry.image ? <img src={selectedEntry.image} alt="" className="h-full w-full object-cover" /> : <Package size={22} className="text-slate-400" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-ink">{selectedEntry.name}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{selectedEntry.sku} · stock actuel : <span className="font-bold text-slate-700">{selectedEntry.quantity} unité(s)</span></p>
                          <p className="mt-0.5 text-[11.5px] text-slate-400">Coût d&apos;achat actuel : {formatMoney(selectedEntry.purchase_price, currency)}</p>
                        </div>
                        <div className="hidden text-right sm:block">
                          <p className="text-[10.5px] font-medium text-slate-400">Après entrée</p>
                          <p className="text-lg font-bold text-emerald-600">+{Number.isFinite(Number(entry.quantity)) ? Number(entry.quantity) : 0}</p>
                        </div>
                      </div>
                    ) : null}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field label="Quantité reçue" htmlFor="entry-qty" required error={errors.quantity}>
                        <Input id="entry-qty" type="number" inputMode="numeric" min="1" step="1" value={entry.quantity} invalid={Boolean(errors.quantity)} onChange={(e) => { setEntry({ ...entry, quantity: e.target.value }); setErrors({ ...errors, quantity: undefined }); }} placeholder="Ex. 20" />
                      </Field>
                      <Field label={`Prix d'achat unitaire (${currency})`} htmlFor="entry-price" required error={errors.unit_price} hint="Le coût moyen pondéré est recalculé automatiquement.">
                        <Input id="entry-price" type="number" inputMode="decimal" min="0" step="0.01" value={entry.unit_price} invalid={Boolean(errors.unit_price)} onChange={(e) => { setEntry({ ...entry, unit_price: e.target.value }); setErrors({ ...errors, unit_price: undefined }); }} placeholder="0" />
                      </Field>
                      <Field label="Fournisseur" htmlFor="entry-supplier" required error={errors.supplier_id}>
                        <Select id="entry-supplier" value={entry.supplier_id} invalid={Boolean(errors.supplier_id)} onChange={(e) => { setEntry({ ...entry, supplier_id: e.target.value }); setErrors({ ...errors, supplier_id: undefined }); }}>
                          <option value="">Sélectionner un fournisseur…</option>
                          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.company_name || s.name}</option>)}
                        </Select>
                      </Field>
                      <Field label="Date de réception" htmlFor="entry-date" required error={errors.operation_date}>
                        <Input id="entry-date" type="date" max={today} value={entry.operation_date} invalid={Boolean(errors.operation_date)} onChange={(e) => { setEntry({ ...entry, operation_date: e.target.value }); setErrors({ ...errors, operation_date: undefined }); }} icon={CalendarDays} />
                      </Field>
                      <Field label="N° de facture / référence" htmlFor="entry-ref" optional className="sm:col-span-2">
                        <Input id="entry-ref" icon={Hash} value={entry.reference} onChange={(e) => setEntry({ ...entry, reference: e.target.value })} placeholder="Ex. FA-2026-0042, BL-1187…" maxLength={80} />
                      </Field>
                      <Field label="Commentaire" htmlFor="entry-comment" optional className="sm:col-span-2">
                        <Textarea id="entry-comment" rows={2} value={entry.comment} onChange={(e) => setEntry({ ...entry, comment: e.target.value })} placeholder="Précision facultative sur la livraison…" maxLength={500} />
                      </Field>
                    </div>

                    {suppliers.length === 0 ? (
                      <p className="rounded-xl bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-800">
                        Aucun fournisseur enregistré. <Link to="/fournisseurs" className="font-bold underline">Ajoutez un fournisseur</Link> pour pouvoir enregistrer une entrée.
                      </p>
                    ) : null}

                    <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="text-xs text-slate-500">
                        {selectedEntry && entryTotal > 0 ? (
                          <>Valeur totale de l&apos;entrée : <span className="font-bold text-ink">{formatMoney(entryTotal, currency)}</span></>
                        ) : (
                          <>Le stock sera mis à jour automatiquement après validation.</>
                        )}
                      </div>
                      <Button type="submit" loading={saving} icon={ArrowDownToLine} disabled={suppliers.length === 0}>
                        {meta.submit}
                      </Button>
                    </div>
                  </form>
                ) : null}

                {/* ------------------------------- EXIT ------------------------------ */}
                {tab === 'exit' ? (
                  <form onSubmit={submitExit} className="space-y-5" noValidate>
                    <Field label="Produit concerné" htmlFor="exit-product" required error={errors.product_id}>
                      <Select id="exit-product" value={exit.product_id} invalid={Boolean(errors.product_id)} onChange={(e) => onProductChange('exit', e.target.value)}>
                        <option value="">Sélectionner le produit à sortir…</option>
                        {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku}) — stock : {p.quantity}</option>)}
                      </Select>
                    </Field>

                    {selectedExit ? (
                      <div className={cx('flex items-center gap-3.5 rounded-2xl border p-3.5', selectedExit.quantity <= 0 ? 'border-red-200 bg-red-50/60' : selectedExit.quantity <= selectedExit.alert_threshold ? 'border-amber-200 bg-amber-50/50' : 'border-slate-200 bg-slate-50/70')}>
                        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white">
                          {selectedExit.image ? <img src={selectedExit.image} alt="" className="h-full w-full object-cover" /> : <Package size={22} className="text-slate-400" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-ink">{selectedExit.name}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{selectedExit.sku} · seuil d&apos;alerte : {selectedExit.alert_threshold}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[10.5px] font-medium text-slate-400">Stock disponible</p>
                          <p className={cx('text-2xl font-bold leading-tight', selectedExit.quantity <= 0 ? 'text-red-600' : selectedExit.quantity <= selectedExit.alert_threshold ? 'text-amber-600' : 'text-emerald-600')}>{selectedExit.quantity}</p>
                        </div>
                      </div>
                    ) : null}

                    {selectedExit && selectedExit.quantity <= 0 ? (
                      <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-[13px] text-red-700">
                        <AlertTriangle size={17} className="mt-0.5 shrink-0" /> <span><span className="font-bold">Rupture de stock.</span> Aucune unité disponible : enregistrez d&apos;abord une entrée pour ce produit.</span>
                      </div>
                    ) : null}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field label="Quantité sortie" htmlFor="exit-qty" required error={errors.quantity}>
                        <Input id="exit-qty" type="number" inputMode="numeric" min="1" step="1" max={selectedExit?.quantity ?? undefined} value={exit.quantity} invalid={Boolean(errors.quantity) || exitInsufficient} onChange={(e) => { setExit({ ...exit, quantity: e.target.value }); setErrors({ ...errors, quantity: undefined }); }} placeholder="Ex. 5" />
                      </Field>
                      <Field label="Motif de sortie" htmlFor="exit-reason" required error={errors.reason}>
                        <Select id="exit-reason" value={exit.reason} invalid={Boolean(errors.reason)} onChange={(e) => { setExit({ ...exit, reason: e.target.value }); setErrors({ ...errors, reason: undefined }); }}>
                          {EXIT_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                        </Select>
                      </Field>
                      <Field label="Date" htmlFor="exit-date" required error={errors.operation_date}>
                        <Input id="exit-date" type="date" max={today} value={exit.operation_date} invalid={Boolean(errors.operation_date)} onChange={(e) => { setExit({ ...exit, operation_date: e.target.value }); setErrors({ ...errors, operation_date: undefined }); }} icon={CalendarDays} />
                      </Field>
                      <Field label="Destinataire ou client" htmlFor="exit-counterparty" optional>
                        <Input id="exit-counterparty" icon={UserRound} value={exit.counterparty} onChange={(e) => setExit({ ...exit, counterparty: e.target.value })} placeholder="Ex. Awa Soglo, Boutique Étoile…" maxLength={120} />
                      </Field>
                      <Field label="Commentaire" htmlFor="exit-comment" optional className="sm:col-span-2">
                        <Textarea id="exit-comment" rows={2} icon={MessageSquare} value={exit.comment} onChange={(e) => setExit({ ...exit, comment: e.target.value })} placeholder="Précision facultative…" maxLength={500} />
                      </Field>
                    </div>

                    {exitInsufficient && !errors.quantity ? (
                      <p className="rounded-xl bg-red-50 px-3.5 py-3 text-xs font-medium leading-relaxed text-red-700">
                        Quantité demandée ({exitQty}) supérieure au stock disponible ({selectedExit?.quantity}). La sortie sera refusée.
                      </p>
                    ) : null}

                    <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="text-xs text-slate-500">
                        {selectedExit && Number.isFinite(exitQty) && exitQty > 0 && !exitInsufficient ? (
                          <>Stock après sortie : <span className="font-bold text-ink">{selectedExit.quantity - exitQty} unité(s)</span></>
                        ) : (
                          <>Une sortie supérieure au stock disponible est automatiquement refusée.</>
                        )}
                      </div>
                      <Button type="submit" loading={saving} icon={ArrowUpFromLine} disabled={Boolean(selectedExit && selectedExit.quantity <= 0)} className="bg-orange-600 shadow-orange-600/20 hover:bg-orange-700 active:bg-orange-800">
                        {meta.submit}
                      </Button>
                    </div>
                  </form>
                ) : null}

                {/* ---------------------------- ADJUSTMENT --------------------------- */}
                {tab === 'adjustment' && isAdmin ? (
                  <form onSubmit={submitAdjustment} className="space-y-5" noValidate>
                    <Field label="Produit concerné" htmlFor="adj-product" required error={errors.product_id}>
                      <Select id="adj-product" value={adjust.product_id} invalid={Boolean(errors.product_id)} onChange={(e) => onProductChange('adjustment', e.target.value)}>
                        <option value="">Sélectionner le produit à ajuster…</option>
                        {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku}) — stock actuel : {p.quantity}</option>)}
                      </Select>
                    </Field>

                    {selectedAdjust ? (
                      <>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Ancienne quantité</p>
                            <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-700">{selectedAdjust.quantity}</p>
                            <p className="mt-0.5 text-[11px] text-slate-400">Valeur enregistrée</p>
                          </div>
                          <Field label="Nouvelle quantité (comptée)" htmlFor="adj-new" required error={errors.new_quantity}>
                            <Input id="adj-new" type="number" inputMode="numeric" min="0" step="1" value={adjust.new_quantity} invalid={Boolean(errors.new_quantity)} onChange={(e) => { setAdjust({ ...adjust, new_quantity: e.target.value }); setErrors({ ...errors, new_quantity: undefined }); }} className="h-[52px] text-lg font-bold" placeholder="0" />
                            <p className="text-[11px] text-slate-400">Quantité physique réellement constatée.</p>
                          </Field>
                          <div className={cx('rounded-2xl border p-4', gap === null || gap === 0 ? 'border-slate-200 bg-slate-50/70' : gap > 0 ? 'border-emerald-200 bg-emerald-50/60' : 'border-red-200 bg-red-50/60')}>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Écart constaté</p>
                            <p className={cx('mt-1.5 text-2xl font-bold tabular-nums', gap === null || gap === 0 ? 'text-slate-400' : gap > 0 ? 'text-emerald-600' : 'text-red-600')}>
                              {gap === null ? '—' : `${gap > 0 ? '+' : ''}${gap}`}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-400">Nouvelle − ancienne</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field label="Motif de correction" htmlFor="adj-reason" required error={errors.reason} className="sm:col-span-2" hint="Obligatoire — conservé dans l'historique.">
                            <Input id="adj-reason" value={adjust.reason} invalid={Boolean(errors.reason)} onChange={(e) => { setAdjust({ ...adjust, reason: e.target.value }); setErrors({ ...errors, reason: undefined }); }} placeholder="Ex. Inventaire physique du 16/12, écart de comptage, casse…" maxLength={300} />
                          </Field>
                          <Field label="Date de l'ajustement" htmlFor="adj-date" required error={errors.operation_date}>
                            <Input id="adj-date" type="date" max={today} value={adjust.operation_date} invalid={Boolean(errors.operation_date)} onChange={(e) => { setAdjust({ ...adjust, operation_date: e.target.value }); setErrors({ ...errors, operation_date: undefined }); }} icon={CalendarDays} />
                          </Field>
                          <Field label="Commentaire" htmlFor="adj-comment" optional>
                            <Input id="adj-comment" value={adjust.comment} onChange={(e) => setAdjust({ ...adjust, comment: e.target.value })} placeholder="Détail facultatif…" maxLength={500} />
                          </Field>
                        </div>

                        {gap !== null && gap !== 0 ? (
                          <div className={cx('flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[12.5px] leading-relaxed', gap > 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800')}>
                            <Info size={16} className="mt-0.5 shrink-0" />
                            <span>
                              Le stock passera de <span className="font-bold">{selectedAdjust.quantity}</span> à <span className="font-bold">{selectedAdjust.quantity + gap}</span> unité(s) ({gap > 0 ? '+' : ''}{gap}).
                              {gap < 0 ? ' Une sortie d’ajustement sera tracée dans l’historique.' : ' Une entrée d’ajustement sera tracée dans l’historique.'}
                            </span>
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center">
                        <SlidersHorizontal size={24} className="mx-auto text-slate-300" />
                        <p className="mt-2 text-[13px] text-slate-500">Sélectionnez un produit pour afficher sa quantité actuelle et calculer l&apos;écart.</p>
                      </div>
                    )}

                    <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs text-slate-500">Les corrections sont immuables et conservées dans l&apos;historique.</p>
                      <Button type="submit" loading={saving} icon={SlidersHorizontal} disabled={!selectedAdjust}>
                        {meta.submit}
                      </Button>
                    </div>
                  </form>
                ) : null}
              </div>
            )}
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-5 xl:col-span-5 2xl:col-span-4">
          {/* Guide */}
          <div className="card overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="flex items-center gap-2 text-[14px] font-bold text-ink">
                <GuideIcon size={16} className="text-electric-500" /> {meta.guideTitle}
              </h3>
            </div>
            <div className="space-y-3.5 p-5">
              {meta.steps.map((step, i) => (
                <div key={i} className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-electric-50 text-[11px] font-bold text-electric-600">{i + 1}</span>
                  <p className="text-[12.5px] leading-relaxed text-slate-600">{step}</p>
                </div>
              ))}
            </div>
            <div className="mx-5 mb-5 flex items-start gap-2.5 rounded-xl bg-slate-50 px-3.5 py-3 text-[11.5px] leading-relaxed text-slate-500">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-emerald-500" />
              <span>Les quantités ne peuvent jamais devenir négatives et chaque opération validée est définitive.</span>
            </div>
          </div>

          {/* Recent */}
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 className="flex items-center gap-2 text-[14px] font-bold text-ink"><History size={16} className="text-slate-400" /> Dernières opérations</h3>
              <Link to="/historique" className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-electric-600 hover:text-electric-700">Tout voir <ArrowRight size={12} /></Link>
            </div>
            {recentLoading ? (
              <div className="flex justify-center py-8"><Spinner /></div>
            ) : recent.length === 0 ? (
              <EmptyState icon={History} title="Aucune opération" description="Les mouvements enregistrés apparaîtront ici." className="py-8" />
            ) : (
              <div className="divide-y divide-slate-50">
                {recent.map((m) => {
                  const cfg = MOVEMENT_TYPES[m.type] || MOVEMENT_TYPES.adjustment;
                  const tone = m.type === 'entry' || m.type === 'initial' ? 'green' : m.type === 'exit' ? 'red' : m.type === 'revaluation' ? 'violet' : 'amber';
                  return (
                    <div key={m.id} className="flex items-center gap-3 px-5 py-3">
                      <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', m.type === 'entry' || m.type === 'initial' ? 'bg-emerald-50 text-emerald-600' : m.type === 'exit' ? 'bg-red-50 text-red-600' : m.type === 'revaluation' ? 'bg-violet-50 text-violet-600' : 'bg-amber-50 text-amber-600')}>
                        {m.type === 'exit' ? <ArrowUpFromLine size={15} /> : m.type === 'entry' ? <ArrowDownToLine size={15} /> : m.type === 'revaluation' ? <RotateCcw size={15} /> : <SlidersHorizontal size={15} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-semibold text-ink">{m.product_name}</p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-400">{cfg.label} · {m.user_name || 'Système'} · {relativeTime(m.created_at)}</p>
                      </div>
                      <Badge tone={tone}>{signedQuantity(m.type, m.quantity_change)}</Badge>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
