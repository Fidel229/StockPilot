import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  Truck,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { del, get, patch, post } from '../lib/api.js';
import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Modal,
  SearchInput,
  Skeleton,
  Textarea,
} from '../components/ui.jsx';

const EMPTY_FORM = { name: '', company_name: '', phone: '', email: '', address: '', notes: '' };

export default function SuppliersPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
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
      const res = await get('/suppliers');
      setSuppliers(res.suppliers);
    } catch (err) {
      setError(err.message || 'Impossible de charger les fournisseurs.');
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

  const openEdit = (s) => {
    setEditing(s);
    setForm({
      name: s.name || '',
      company_name: s.company_name || '',
      phone: s.phone || '',
      email: s.email || '',
      address: s.address || '',
      notes: s.notes || '',
    });
    setFormErrors({});
    setServerError('');
    setModalOpen(true);
  };

  const setField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (formErrors[key]) setFormErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setServerError('');
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Le nom du contact est requis (2 caractères minimum).';
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = 'Adresse e-mail invalide.';
    setFormErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        company_name: form.company_name.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        notes: form.notes.trim() || null,
      };
      if (editing) await patch(`/suppliers/${editing.id}`, payload);
      else await post('/suppliers', payload);
      toast.success(editing ? 'Fournisseur modifié' : 'Fournisseur ajouté', editing ? `La fiche de « ${payload.company_name || payload.name} » a été mise à jour.` : `« ${payload.company_name || payload.name} » a été ajouté à votre répertoire.`);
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
      await del(`/suppliers/${deleteTarget.id}`);
      toast.success('Fournisseur supprimé', `« ${deleteTarget.company_name || deleteTarget.name} » a été supprimé.`);
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error('Suppression impossible', err.message);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = suppliers.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [s.name, s.company_name, s.phone, s.email, s.address].some((v) => String(v || '').toLowerCase().includes(q));
  });

  const totalProducts = suppliers.reduce((sum, s) => sum + (s.product_count || 0), 0);
  const totalEntries = suppliers.reduce((sum, s) => sum + (s.entry_count || 0), 0);

  return (
    <div className="page-enter space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-[-0.025em] text-ink sm:text-[28px]">Fournisseurs</h1>
          <p className="mt-1.5 text-sm text-slate-500">Gérez vos partenaires d&apos;approvisionnement et retrouvez leurs livraisons.</p>
        </div>
        {isAdmin ? (
          <Button icon={Plus} onClick={openAdd}>Ajouter un fournisseur</Button>
        ) : (
          <span className="inline-flex items-center gap-1.5 self-start rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-500">
            <Lock size={13} /> Consultation seule
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: 'Fournisseurs enregistrés', value: suppliers.length, icon: Truck, cls: 'bg-violet-50 text-violet-600' },
          { label: 'Produits approvisionnés', value: totalProducts, icon: Building2, cls: 'bg-electric-50 text-electric-600' },
          { label: 'Entrées de stock liées', value: totalEntries, icon: RefreshCw, cls: 'bg-emerald-50 text-emerald-600' },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="card flex items-center gap-3.5 px-4 py-3.5">
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${s.cls}`}><Icon size={18} /></span>
              <div>
                <p className="text-xl font-bold leading-none tracking-tight text-ink">{s.value}</p>
                <p className="mt-1.5 text-xs font-medium text-slate-500">{s.label}</p>
              </div>
            </div>
          );
        })}
      </div>

      {error ? (
        <div className="card"><EmptyState icon={AlertTriangle} title="Impossible de charger les fournisseurs" description={error} action={<Button variant="secondary" icon={RefreshCw} onClick={load}>Réessayer</Button>} /></div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="card p-5">
              <div className="flex items-center gap-3"><Skeleton className="h-11 w-11 rounded-xl" /><div className="flex-1"><Skeleton className="h-4 w-32" /><Skeleton className="mt-2 h-3 w-24" /></div></div>
              <Skeleton className="mt-4 h-3 w-full" /><Skeleton className="mt-2 h-3 w-2/3" /><Skeleton className="mt-5 h-9 w-full" />
            </div>
          ))}
        </div>
      ) : suppliers.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Truck}
            title="Aucun fournisseur enregistré"
            description={isAdmin ? 'Ajoutez vos fournisseurs pour associer vos produits et enregistrer vos entrées de stock.' : 'Aucun fournisseur n’a encore été ajouté.'}
            action={isAdmin ? <Button icon={Plus} onClick={openAdd}>Ajouter mon premier fournisseur</Button> : null}
          />
        </div>
      ) : (
        <>
          <div className="max-w-md">
            <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} onClear={() => setSearch('')} placeholder="Rechercher un fournisseur, un téléphone…" />
          </div>
          {filtered.length === 0 ? (
            <div className="card"><EmptyState icon={Truck} title="Aucun fournisseur ne correspond" description="Essayez un autre nom, une ville ou un numéro de téléphone." /></div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((s, i) => (
                <div key={s.id} className="card card-hover flex flex-col p-5 animate-fade-up" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
                  <div className="flex items-start gap-3.5">
                    <Avatar name={s.company_name || s.name} size="lg" className="!rounded-xl !text-base" />
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-[15px] font-bold tracking-tight text-ink">{s.company_name || s.name}</h2>
                      <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-500"><UserRound size={12} className="shrink-0" /> {s.name}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Badge tone={s.product_count > 0 ? 'blue' : 'gray'}>{s.product_count} produit{s.product_count > 1 ? 's' : ''}</Badge>
                        <Badge tone={s.entry_count > 0 ? 'green' : 'gray'}>{s.entry_count} entrée{s.entry_count > 1 ? 's' : ''}</Badge>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5 text-[12.5px] text-slate-600">
                    <p className="flex items-center gap-2"><Phone size={13} className="shrink-0 text-slate-400" /> {s.phone || <span className="text-slate-400">Téléphone non renseigné</span>}</p>
                    <p className="flex items-center gap-2"><Mail size={13} className="shrink-0 text-slate-400" /> <span className="truncate">{s.email || <span className="text-slate-400">E-mail non renseigné</span>}</span></p>
                    <p className="flex items-start gap-2"><MapPin size={13} className="mt-0.5 shrink-0 text-slate-400" /> <span className="line-clamp-2">{s.address || <span className="text-slate-400">Adresse non renseignée</span>}</span></p>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={() => navigate(`/fournisseurs/${s.id}`)}
                      className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-electric-600 transition hover:text-electric-700"
                    >
                      Voir la fiche <ArrowRight size={13} />
                    </button>
                    {isAdmin ? (
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => openEdit(s)} className="rounded-lg p-2 text-slate-400 transition hover:bg-electric-50 hover:text-electric-600" title="Modifier" aria-label={`Modifier ${s.name}`}><Pencil size={15} /></button>
                        <button type="button" onClick={() => setDeleteTarget(s)} className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600" title="Supprimer" aria-label={`Supprimer ${s.name}`}><Trash2 size={15} /></button>
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => { if (!saving) setModalOpen(false); }}
        title={editing ? 'Modifier le fournisseur' : 'Ajouter un fournisseur'}
        subtitle="Le nom du contact est obligatoire ; les coordonnées sont facultatives."
        size="lg"
        headerIcon={Truck}
        headerIconClass="bg-violet-50 text-violet-600"
        closeOnBackdrop={!saving}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>Annuler</Button>
            <Button type="submit" form="supplier-form" loading={saving}>{editing ? 'Enregistrer les modifications' : 'Ajouter le fournisseur'}</Button>
          </>
        }
      >
        <form id="supplier-form" onSubmit={submit} className="space-y-4" noValidate>
          {serverError ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-[13px] font-medium text-red-700" role="alert"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {serverError}</div>
          ) : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Entreprise / Raison sociale" htmlFor="sup-company" optional>
              <Input id="sup-company" icon={Building2} value={form.company_name} onChange={(e) => setField('company_name', e.target.value)} placeholder="Ex. Global Import Bénin" maxLength={120} autoFocus />
            </Field>
            <Field label="Nom du contact" htmlFor="sup-name" required error={formErrors.name}>
              <Input id="sup-name" icon={UserRound} value={form.name} invalid={Boolean(formErrors.name)} onChange={(e) => setField('name', e.target.value)} placeholder="Ex. M. Koffi Adjovi" maxLength={100} />
            </Field>
            <Field label="Téléphone" htmlFor="sup-phone" optional>
              <Input id="sup-phone" icon={Phone} value={form.phone} onChange={(e) => setField('phone', e.target.value)} placeholder="Ex. +229 01 97 12 34 56" maxLength={40} />
            </Field>
            <Field label="Adresse e-mail" htmlFor="sup-email" optional error={formErrors.email}>
              <Input id="sup-email" type="email" icon={Mail} value={form.email} invalid={Boolean(formErrors.email)} onChange={(e) => setField('email', e.target.value)} placeholder="contact@fournisseur.com" maxLength={190} />
            </Field>
            <Field label="Adresse" htmlFor="sup-address" optional className="sm:col-span-2">
              <Input id="sup-address" icon={MapPin} value={form.address} onChange={(e) => setField('address', e.target.value)} placeholder="Ex. Quartier Ganhi, Cotonou, Bénin" maxLength={250} />
            </Field>
            <Field label="Notes internes" htmlFor="sup-notes" optional className="sm:col-span-2">
              <Textarea id="sup-notes" rows={3} value={form.notes} onChange={(e) => setField('notes', e.target.value)} placeholder="Délais de livraison, conditions de paiement, remises…" maxLength={1000} />
            </Field>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => { if (!deleting) setDeleteTarget(null); }}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Supprimer ce fournisseur ?"
        confirmLabel="Supprimer le fournisseur"
        message={
          <div className="space-y-2">
            <p>Le fournisseur <span className="font-semibold text-ink">« {deleteTarget?.company_name || deleteTarget?.name} »</span> sera supprimé définitivement.</p>
            <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[12.5px] text-slate-500">
              La suppression est refusée si des produits ou des entrées de stock y sont encore associés, afin de préserver votre historique.
            </p>
          </div>
        }
      />
    </div>
  );
}
