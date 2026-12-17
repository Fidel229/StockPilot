import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Boxes, Lock, Pencil, Plus, RefreshCw, Tags, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { del, get, patch, post } from '../lib/api.js';
import { formatMoney } from '../lib/format.js';
import { Badge, Button, ConfirmDialog, EmptyState, Field, Input, Modal, Skeleton, Textarea, cx } from '../components/ui.jsx';

const COLORS = ['#2F6BFF', '#7C3AED', '#0891B2', '#D97706', '#DB2777', '#16A34A', '#DC2626', '#64748B'];
const EMPTY_FORM = { name: '', description: '', color: '#2F6BFF' };

export default function CategoriesPage() {
  const { isAdmin, company } = useAuth();
  const currency = company?.currency || 'FCFA';
  const toast = useToast();
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await get('/categories');
      setCategories(res.categories);
    } catch (err) {
      setError(err.message || 'Impossible de charger les catégories.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setServerError('');
    setModalOpen(true);
  };
  const openEdit = (cat) => {
    setEditing(cat);
    setForm({ name: cat.name, description: cat.description || '', color: cat.color || '#2F6BFF' });
    setFormErrors({});
    setServerError('');
    setModalOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setServerError('');
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Le nom de la catégorie est requis (2 caractères minimum).';
    setFormErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const payload = { name: form.name.trim(), description: form.description.trim() || null, color: form.color };
      if (editing) await patch(`/categories/${editing.id}`, payload);
      else await post('/categories', payload);
      toast.success(editing ? 'Catégorie modifiée' : 'Catégorie ajoutée', editing ? `La catégorie « ${payload.name} » a été mise à jour.` : `La catégorie « ${payload.name} » est prête à classer vos produits.`);
      setModalOpen(false);
      load();
    } catch (err) {
      setServerError(err.message || 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await del(`/categories/${deleteTarget.id}`);
      toast.success('Catégorie supprimée', `La catégorie « ${deleteTarget.name} » a été supprimée.`);
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error('Suppression impossible', err.message);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const totalUsed = categories.filter((c) => c.product_count > 0).length;
  const totalActive = categories.reduce((s, c) => s + c.product_count, 0);

  return (
    <div className="page-enter space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-[28px]">Catégories</h1>
          <p className="mt-1.5 text-sm text-slate-500">Classez vos produits pour mieux les retrouver et analyser votre stock.</p>
        </div>
        {isAdmin ? (
          <Button icon={Plus} onClick={openAdd}>Ajouter une catégorie</Button>
        ) : (
          <span className="inline-flex items-center gap-1.5 self-start rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-500">
            <Lock size={13} /> Consultation seule
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: 'Catégories créées', value: categories.length, icon: Tags, cls: 'bg-violet-50 text-violet-600' },
          { label: 'Catégories utilisées', value: totalUsed, icon: Boxes, cls: 'bg-electric-50 text-electric-600' },
          { label: 'Produits classés', value: totalActive, icon: Boxes, cls: 'bg-emerald-50 text-emerald-600' },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="card flex items-center gap-3.5 px-4 py-3.5">
              <span className={cx('flex h-10 w-10 items-center justify-center rounded-xl', s.cls)}><Icon size={18} /></span>
              <div>
                <p className="text-xl font-bold leading-none tracking-tight text-ink">{s.value}</p>
                <p className="mt-1.5 text-xs font-medium text-slate-500">{s.label}</p>
              </div>
            </div>
          );
        })}
      </div>

      {error ? (
        <div className="card"><EmptyState icon={AlertTriangle} title="Impossible de charger les catégories" description={error} action={<Button variant="secondary" icon={RefreshCw} onClick={load}>Réessayer</Button>} /></div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="card p-5"><Skeleton className="h-10 w-10 rounded-xl" /><Skeleton className="mt-4 h-5 w-32" /><Skeleton className="mt-2 h-4 w-full" /><Skeleton className="mt-5 h-9 w-full" /></div>
          ))}
        </div>
      ) : categories.length === 0 ? (
        <div className="card">
          <EmptyState icon={Tags} title="Aucune catégorie" description="Créez des catégories pour organiser vos produits (Téléphones, Accessoires, etc.)." action={isAdmin ? <Button icon={Plus} onClick={openAdd}>Ajouter une catégorie</Button> : null} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map((c, i) => (
            <div key={c.id} className="card card-hover group relative flex flex-col overflow-hidden p-5 animate-fade-up" style={{ animationDelay: `${i * 40}ms` }}>
              <div className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: c.color || '#2F6BFF' }} />
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: `${c.color || '#2F6BFF'}18`, color: c.color || '#2F6BFF' }}>
                  <Tags size={20} />
                </span>
                <div className="flex items-center gap-1">
                  <Badge tone={c.product_count > 0 ? 'blue' : 'gray'}>{c.product_count} produit{c.product_count > 1 ? 's' : ''}</Badge>
                  {isAdmin ? (
                    <>
                      <button type="button" onClick={() => openEdit(c)} className="rounded-lg p-2 text-slate-400 transition hover:bg-electric-50 hover:text-electric-600" title="Modifier la catégorie" aria-label={`Modifier ${c.name}`}><Pencil size={15} /></button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        disabled={c.total_count > 0}
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-slate-400"
                        title={c.total_count > 0 ? `Suppression impossible : ${c.total_count} produit(s) dans cette catégorie` : 'Supprimer la catégorie'}
                        aria-label={`Supprimer ${c.name}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  ) : null}
                </div>
              </div>

              <h2 className="mt-4 text-[16px] font-bold tracking-tight text-ink">{c.name}</h2>
              <p className="mt-1 line-clamp-2 min-h-[36px] text-[13px] leading-relaxed text-slate-500">{c.description || 'Aucune description.'}</p>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                  <p className="text-[10.5px] font-medium text-slate-400">Unités en stock</p>
                  <p className="mt-0.5 text-sm font-bold text-ink">{c.total_quantity}</p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                  <p className="text-[10.5px] font-medium text-slate-400">Valeur du stock</p>
                  <p className="mt-0.5 truncate text-sm font-bold text-ink">{formatMoney(c.stock_value, currency, { compact: true })}</p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5">
                <button type="button" onClick={() => navigate(`/produits?category=${c.id}`)} className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-electric-600 transition hover:text-electric-700">
                  Voir les produits <ArrowRight size={13} />
                </button>
                {c.total_count > c.product_count ? <span className="text-[11px] text-slate-400">+ {c.total_count - c.product_count} archivé(s)</span> : c.total_count > 0 && !isAdmin ? <span className="text-[11px] text-slate-400">Suppression bloquée</span> : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => { if (!saving) setModalOpen(false); }}
        title={editing ? 'Modifier la catégorie' : 'Ajouter une catégorie'}
        subtitle="Donnez un nom clair et une couleur pour reconnaître la catégorie en un coup d'œil."
        size="md"
        headerIcon={Tags}
        closeOnBackdrop={!saving}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>Annuler</Button>
            <Button type="submit" form="category-form" loading={saving}>{editing ? 'Enregistrer les modifications' : 'Ajouter la catégorie'}</Button>
          </>
        }
      >
        <form id="category-form" onSubmit={submit} className="space-y-4" noValidate>
          {serverError ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-[13px] font-medium text-red-700" role="alert"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {serverError}</div>
          ) : null}
          <Field label="Nom de la catégorie" htmlFor="cat-name" required error={formErrors.name}>
            <Input id="cat-name" value={form.name} invalid={Boolean(formErrors.name)} onChange={(e) => { setForm({ ...form, name: e.target.value }); setFormErrors({ ...formErrors, name: undefined }); }} placeholder="Ex. Téléphones" maxLength={60} autoFocus />
          </Field>
          <Field label="Description" htmlFor="cat-desc" optional>
            <Textarea id="cat-desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="À quoi sert cette catégorie ?" maxLength={240} />
          </Field>
          <Field label="Couleur d'identification">
            <div className="flex flex-wrap items-center gap-2">
              {COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setForm({ ...form, color })}
                  className={cx('flex h-9 w-9 items-center justify-center rounded-xl transition', form.color === color ? 'ring-2 ring-offset-2 ring-navy-900' : 'hover:scale-105')}
                  style={{ backgroundColor: color }}
                  aria-label={`Choisir la couleur ${color}`}
                >
                  {form.color === color ? <span className="h-2.5 w-2.5 rounded-full bg-white" /> : null}
                </button>
              ))}
              <label className="relative flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-400 hover:border-slate-400" title="Couleur personnalisée">
                <Plus size={15} />
                <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Couleur personnalisée" />
              </label>
            </div>
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => { if (!deleting) setDeleteTarget(null); }}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Supprimer cette catégorie ?"
        confirmLabel="Supprimer la catégorie"
        message={
          <div className="space-y-2">
            <p>La catégorie <span className="font-semibold text-ink">« {deleteTarget?.name} »</span> sera supprimée définitivement.</p>
            <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[12.5px] text-slate-500">Cette action est possible uniquement car aucun produit n&apos;y est rattaché.</p>
          </div>
        }
      />
    </div>
  );
}
