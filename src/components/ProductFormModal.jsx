import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ImagePlus, Info, Package, RefreshCw, Trash2, Wand2 } from 'lucide-react';
import { post, put } from '../lib/api.js';
import { formatMoney } from '../lib/format.js';
import { useToast } from '../context/ToastContext.jsx';
import { Button, Field, Input, Modal, Select, Textarea } from './ui.jsx';

const EMPTY = {
  name: '',
  sku: '',
  category_id: '',
  description: '',
  purchase_price: '',
  sale_price: '',
  quantity: '0',
  alert_threshold: '5',
  supplier_id: '',
  location: '',
  image: '',
};

function normalize(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

export default function ProductFormModal({ open, onClose, product = null, categories = [], suppliers = [], onSaved, currency = 'FCFA' }) {
  const toast = useToast();
  const isEdit = Boolean(product?.id);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);
  const [skuTouched, setSkuTouched] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setServerError('');
    setSaving(false);
    setSkuTouched(Boolean(product?.sku));
    if (product) {
      setForm({
        name: product.name || '',
        sku: product.sku || '',
        category_id: product.category_id ? String(product.category_id) : '',
        description: product.description || '',
        purchase_price: product.purchase_price !== undefined ? String(product.purchase_price) : '',
        sale_price: product.sale_price !== undefined ? String(product.sale_price) : '',
        quantity: String(product.quantity ?? 0),
        alert_threshold: String(product.alert_threshold ?? 5),
        supplier_id: product.supplier_id ? String(product.supplier_id) : '',
        location: product.location || '',
        image: product.image || '',
      });
    } else {
      setForm({ ...EMPTY, category_id: '' });
    }
  }, [open, product]);

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const imageIsData = form.image.startsWith('data:');
  const imageIsUrl = form.image && !imageIsData && !form.image.startsWith('/');

  const handleFile = (file) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|svg\+xml)$/i.test(file.type)) {
      setErrors((e) => ({ ...e, image: 'Format non supporté. Utilisez PNG, JPG, WebP ou SVG.' }));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrors((e) => ({ ...e, image: 'Image trop volumineuse : 2 Mo maximum.' }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      set('image', String(reader.result));
      setErrors((e) => ({ ...e, image: undefined }));
    };
    reader.onerror = () => setErrors((e) => ({ ...e, image: 'Impossible de lire ce fichier.' }));
    reader.readAsDataURL(file);
  };

  const generateSku = () => {
    const cat = categories.find((c) => String(c.id) === String(form.category_id));
    const catPrefix = normalize(cat?.name || 'PRD').replace(/[^A-Z]/g, '').slice(0, 3).padEnd(3, 'X');
    const words = normalize(form.name)
      .replace(/[^A-Z0-9 ]/g, '')
      .split(/\s+/)
      .filter(Boolean);
    const namePart = (words[0]?.slice(0, 3) || 'ART').padEnd(3, 'X');
    const random = String(Math.floor(100 + Math.random() * 900));
    set('sku', `${catPrefix}-${namePart}-${random}`);
    setSkuTouched(true);
  };

  // Auto-suggest a SKU while creating, as long as the user has not typed one
  useEffect(() => {
    if (!open || isEdit || skuTouched) return;
    if (!form.name.trim() || form.name.trim().length < 3) return;
    const cat = categories.find((c) => String(c.id) === String(form.category_id));
    const catPrefix = normalize(cat?.name || 'PRD').replace(/[^A-Z]/g, '').slice(0, 3).padEnd(3, 'X');
    const words = normalize(form.name)
      .replace(/[^A-Z0-9 ]/g, '')
      .split(/\s+/)
      .filter(Boolean);
    const namePart = (words[0]?.slice(0, 3) || 'ART').padEnd(3, 'X');
    const suggestion = `${catPrefix}-${namePart}`;
    setForm((f) => ({ ...f, sku: suggestion }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.name, form.category_id, open, isEdit]);

  const previewMargin = useMemo(() => {
    const p = Number(form.purchase_price);
    const s = Number(form.sale_price);
    if (!Number.isFinite(p) || !Number.isFinite(s) || form.purchase_price === '' || form.sale_price === '') return null;
    return s - p;
  }, [form.purchase_price, form.sale_price]);

  const validate = () => {
    const e = {};
    if (form.name.trim().length < 2) e.name = 'Le nom du produit est requis (2 caractères minimum).';
    const sku = form.sku.trim();
    if (!sku) e.sku = 'La référence SKU est requise.';
    else if (!/^[A-Za-z0-9._\-/]+$/.test(sku)) e.sku = 'Lettres, chiffres, tirets, points et slashs uniquement.';
    else if (sku.length < 2) e.sku = 'Le SKU doit contenir au moins 2 caractères.';
    if (!form.category_id) e.category_id = 'Sélectionnez une catégorie.';
    const purchase = Number(form.purchase_price);
    if (form.purchase_price === '' || !Number.isFinite(purchase) || purchase < 0) e.purchase_price = "Saisissez un prix d'achat valide (≥ 0).";
    const sale = Number(form.sale_price);
    if (form.sale_price === '' || !Number.isFinite(sale) || sale < 0) e.sale_price = 'Saisissez un prix de vente valide (≥ 0).';
    const threshold = Number(form.alert_threshold);
    if (form.alert_threshold === '' || !Number.isInteger(threshold) || threshold < 0) e.alert_threshold = "Le seuil d'alerte doit être un entier ≥ 0.";
    if (!isEdit) {
      const qty = Number(form.quantity);
      if (form.quantity === '' || !Number.isInteger(qty) || qty < 0) e.quantity = 'La quantité initiale doit être un entier ≥ 0.';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!validate()) return;
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      sku: form.sku.trim().toUpperCase(),
      category_id: Number(form.category_id),
      description: form.description.trim() || null,
      purchase_price: Number(form.purchase_price),
      sale_price: Number(form.sale_price),
      alert_threshold: Number(form.alert_threshold),
      supplier_id: form.supplier_id ? Number(form.supplier_id) : null,
      location: form.location.trim() || null,
      image: form.image || null,
    };
    if (!isEdit) payload.quantity = Number(form.quantity);
    try {
      const data = isEdit ? await put(`/products/${product.id}`, payload) : await post('/products', payload);
      toast.success(isEdit ? 'Produit modifié' : 'Produit ajouté', isEdit ? `Les informations de « ${data.product.name} » ont été mises à jour.` : `« ${data.product.name} » a été ajouté à votre stock.`);
      onSaved?.(data.product);
      onClose?.();
    } catch (error) {
      setServerError(error.message || "L'enregistrement a échoué.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => { if (!saving) onClose?.(); }}
      title={isEdit ? 'Modifier le produit' : 'Ajouter un produit'}
      subtitle={isEdit ? 'Mettez à jour les informations du produit. Les quantités passent par les mouvements de stock.' : 'Renseignez les informations de votre marchandise. Les champs marqués d’un astérisque sont obligatoires.'}
      size="xl"
      headerIcon={Package}
      closeOnBackdrop={!saving}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Annuler</Button>
          <Button type="submit" form="product-form" loading={saving} icon={isEdit ? RefreshCw : Package}>
            {isEdit ? 'Enregistrer les modifications' : 'Ajouter le produit'}
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} className="space-y-6" noValidate>
        {serverError ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-[13px] font-medium text-red-700" role="alert">
            <AlertCircle size={17} className="mt-0.5 shrink-0" />
            <span>{serverError}</span>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_270px]">
          <div className="space-y-6">
            {/* General info */}
            <section>
              <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wider text-slate-400">Informations générales</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Nom du produit" htmlFor="pf-name" required error={errors.name} className="sm:col-span-2">
                  <Input id="pf-name" value={form.name} invalid={Boolean(errors.name)} onChange={(e) => set('name', e.target.value)} placeholder="Ex. Samsung Galaxy A15 128 Go" maxLength={120} autoFocus />
                </Field>
                <Field label="Référence SKU" htmlFor="pf-sku" required error={errors.sku} hint="Unique dans votre entreprise. Suggérée automatiquement.">
                  <div className="flex gap-2">
                    <Input
                      id="pf-sku"
                      value={form.sku}
                      invalid={Boolean(errors.sku)}
                      onChange={(e) => { setSkuTouched(true); set('sku', e.target.value.toUpperCase()); }}
                      placeholder="TEL-SAM-A15"
                      maxLength={50}
                      className="uppercase"
                    />
                    <Button variant="secondary" size="icon" onClick={generateSku} title="Générer un SKU" aria-label="Générer un SKU">
                      <Wand2 size={16} />
                    </Button>
                  </div>
                </Field>
                <Field label="Catégorie" htmlFor="pf-category" required error={errors.category_id}>
                  <Select id="pf-category" value={form.category_id} invalid={Boolean(errors.category_id)} onChange={(e) => set('category_id', e.target.value)}>
                    <option value="">Sélectionner une catégorie</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </Field>
                <Field label="Fournisseur" htmlFor="pf-supplier" optional error={errors.supplier_id}>
                  <Select id="pf-supplier" value={form.supplier_id} onChange={(e) => set('supplier_id', e.target.value)}>
                    <option value="">Aucun fournisseur</option>
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.company_name || s.name}</option>)}
                  </Select>
                </Field>
                <Field label="Emplacement de stockage" htmlFor="pf-location" optional className="sm:col-span-2">
                  <Input id="pf-location" value={form.location} onChange={(e) => set('location', e.target.value)} placeholder="Ex. Rayon A1 — Vitrine 1" maxLength={120} />
                </Field>
                <Field label="Description" htmlFor="pf-description" optional className="sm:col-span-2">
                  <Textarea id="pf-description" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="Caractéristiques, variantes, garantie…" maxLength={2000} />
                </Field>
              </div>
            </section>

            {/* Pricing & stock */}
            <section>
              <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wider text-slate-400">Prix et stock</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label={`Prix d'achat (${currency})`} htmlFor="pf-purchase" required error={errors.purchase_price}>
                  <Input id="pf-purchase" type="number" inputMode="decimal" min="0" step="0.01" value={form.purchase_price} invalid={Boolean(errors.purchase_price)} onChange={(e) => set('purchase_price', e.target.value)} placeholder="0" />
                </Field>
                <Field label={`Prix de vente (${currency})`} htmlFor="pf-sale" required error={errors.sale_price}>
                  <Input id="pf-sale" type="number" inputMode="decimal" min="0" step="0.01" value={form.sale_price} invalid={Boolean(errors.sale_price)} onChange={(e) => set('sale_price', e.target.value)} placeholder="0" />
                </Field>
                {isEdit ? (
                  <Field label="Quantité actuelle" hint="Modifiable via les mouvements de stock uniquement.">
                    <div className="flex h-10 items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-bold text-slate-600">
                      {product?.quantity} unité(s)
                    </div>
                  </Field>
                ) : (
                  <Field label="Quantité initiale" htmlFor="pf-quantity" required error={errors.quantity}>
                    <Input id="pf-quantity" type="number" inputMode="numeric" min="0" step="1" value={form.quantity} invalid={Boolean(errors.quantity)} onChange={(e) => set('quantity', e.target.value)} placeholder="0" />
                  </Field>
                )}
                <Field label="Seuil d'alerte" htmlFor="pf-threshold" required error={errors.alert_threshold} hint="Alerte quand le stock atteint ce niveau.">
                  <Input id="pf-threshold" type="number" inputMode="numeric" min="0" step="1" value={form.alert_threshold} invalid={Boolean(errors.alert_threshold)} onChange={(e) => set('alert_threshold', e.target.value)} placeholder="5" />
                </Field>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                {previewMargin !== null ? (
                  <span>
                    Marge unitaire :{' '}
                    <span className={previewMargin < 0 ? 'font-bold text-red-600' : 'font-bold text-emerald-600'}>
                      {previewMargin > 0 ? '+' : ''}{formatMoney(previewMargin, currency)}
                    </span>
                    {previewMargin < 0 ? ' — le prix de vente est inférieur au prix d’achat.' : ''}
                  </span>
                ) : (
                  <span>La marge unitaire s’affiche automatiquement selon vos prix.</span>
                )}
                {isEdit ? <span className="flex items-center gap-1"><Info size={13} /> Une modification du prix d&apos;achat est tracée dans l&apos;historique.</span> : <span className="flex items-center gap-1"><Info size={13} /> La quantité initiale crée un mouvement « Stock initial ».</span>}
              </div>
            </section>
          </div>

          {/* Image */}
          <div>
            <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wider text-slate-400">Image du produit</h3>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-white">
                {form.image ? (
                  <img src={form.image} alt="Aperçu du produit" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex flex-col items-center px-4 text-center text-slate-400">
                    <ImagePlus size={30} strokeWidth={1.6} />
                    <p className="mt-2 text-xs font-medium">Aucune image</p>
                    <p className="mt-0.5 text-[11px]">PNG, JPG, WebP ou SVG · 2 Mo max.</p>
                  </div>
                )}
              </div>
              {errors.image ? <p className="mt-2 text-xs font-medium text-red-600">{errors.image}</p> : null}
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ''; }}
              />
              <div className="mt-3 flex gap-2">
                <Button variant="secondary" size="sm" icon={ImagePlus} className="flex-1" onClick={() => fileRef.current?.click()}>
                  {form.image ? 'Changer' : 'Choisir un fichier'}
                </Button>
                {form.image ? (
                  <Button variant="ghost" size="icon-sm" onClick={() => set('image', '')} title="Retirer l'image" aria-label="Retirer l'image">
                    <Trash2 size={15} className="text-slate-400" />
                  </Button>
                ) : null}
              </div>
              <div className="mt-3">
                <label htmlFor="pf-image-url" className="text-[11px] font-semibold text-slate-500">Ou URL de l&apos;image</label>
                <Input
                  id="pf-image-url"
                  className="mt-1 h-9 text-xs"
                  placeholder="https://…"
                  value={imageIsUrl ? form.image : ''}
                  onChange={(e) => set('image', e.target.value.trim())}
                />
                {imageIsData ? <p className="mt-1.5 text-[11px] text-slate-400">Image importée depuis votre appareil.</p> : null}
              </div>
            </div>
          </div>
        </div>
      </form>
    </Modal>
  );
}
