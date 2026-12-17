import { forwardRef, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ChevronLeft, ChevronRight, Loader2, Search, X, PackageOpen } from 'lucide-react';

export function cx(...classes) {
  return classes.filter(Boolean).join(' ');
}

/* ---------------------------------- Button --------------------------------- */
const BUTTON_VARIANTS = {
  primary: 'bg-electric-500 text-white shadow-sm shadow-electric-500/25 hover:bg-electric-600 active:bg-electric-700',
  dark: 'bg-navy-900 text-white hover:bg-navy-800 active:bg-navy-950',
  secondary: 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50 active:bg-slate-100',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  soft: 'bg-electric-50 text-electric-700 hover:bg-electric-100',
  danger: 'bg-red-600 text-white shadow-sm shadow-red-600/20 hover:bg-red-700 active:bg-red-800',
  'danger-soft': 'bg-red-50 text-red-700 hover:bg-red-100',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
};

const BUTTON_SIZES = {
  xs: 'h-8 gap-1.5 rounded-lg px-2.5 text-xs',
  sm: 'h-9 gap-1.5 rounded-lg px-3 text-[13px]',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-11 gap-2 rounded-xl px-5 text-sm',
  icon: 'h-9 w-9 rounded-lg',
  'icon-sm': 'h-8 w-8 rounded-lg',
};

export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', className, children, loading = false, icon: Icon, iconRight: IconRight, disabled, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex select-none items-center justify-center whitespace-nowrap font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric-500/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55',
        BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary,
        BUTTON_SIZES[size] || BUTTON_SIZES.md,
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 size={16} className="animate-spin" /> : Icon ? <Icon size={size === 'xs' || size === 'sm' ? 15 : 17} strokeWidth={2.1} /> : null}
      {children}
      {IconRight && !loading ? <IconRight size={size === 'xs' || size === 'sm' ? 15 : 17} strokeWidth={2.1} /> : null}
    </button>
  );
});

/* ---------------------------------- Inputs --------------------------------- */
const FIELD_BASE =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-ink shadow-[0_1px_2px_rgba(16,24,40,0.04)] outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-electric-500 focus:ring-4 focus:ring-electric-500/10 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500';

export const Input = forwardRef(function Input({ className, invalid, icon: Icon, ...props }, ref) {
  return (
    <div className="relative">
      {Icon ? <Icon size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" /> : null}
      <input
        ref={ref}
        className={cx(FIELD_BASE, 'h-10', Icon && 'pl-10', invalid && 'border-red-300 focus:border-red-500 focus:ring-red-500/10', className)}
        {...props}
      />
    </div>
  );
});

const SELECT_ARROW =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";

export const Select = forwardRef(function Select({ className, invalid, children, style, ...props }, ref) {
  return (
    <select
      ref={ref}
      style={{ backgroundImage: SELECT_ARROW, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 0.8rem center', backgroundSize: '16px', ...style }}
      className={cx(
        FIELD_BASE,
        'h-10 appearance-none pr-9',
        invalid && 'border-red-300 focus:border-red-500 focus:ring-red-500/10',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
});

export const Textarea = forwardRef(function Textarea({ className, invalid, rows = 3, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cx(FIELD_BASE, 'resize-y py-2.5 leading-relaxed', invalid && 'border-red-300 focus:border-red-500 focus:ring-red-500/10', className)}
      {...props}
    />
  );
});

export function Field({ label, htmlFor, error, hint, required, children, className, optional }) {
  return (
    <div className={cx('space-y-1.5', className)}>
      {label ? (
        <label htmlFor={htmlFor} className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-700">
          {label}
          {required ? <span className="text-red-500">*</span> : optional ? <span className="text-[11px] font-normal text-slate-400">(facultatif)</span> : null}
        </label>
      ) : null}
      {children}
      {error ? <p className="text-xs font-medium text-red-600">{error}</p> : hint ? <p className="text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

/* ---------------------------------- Badge ---------------------------------- */
const BADGE_TONES = {
  gray: 'bg-slate-100 text-slate-600 ring-slate-200',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
  red: 'bg-red-50 text-red-700 ring-red-200/70',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200/70',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200/70',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200/70',
  navy: 'bg-navy-50 text-navy-700 ring-navy-200/70',
};

export function Badge({ tone = 'gray', children, dot = false, className }) {
  const dotColors = { gray: 'bg-slate-400', green: 'bg-emerald-500', red: 'bg-red-500', amber: 'bg-amber-500', blue: 'bg-blue-500', violet: 'bg-violet-500', navy: 'bg-navy-500' };
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-semibold ring-1 ring-inset', BADGE_TONES[tone] || BADGE_TONES.gray, className)}>
      {dot ? <span className={cx('h-1.5 w-1.5 rounded-full', dotColors[tone] || dotColors.gray)} /> : null}
      {children}
    </span>
  );
}

/* ---------------------------------- Avatar --------------------------------- */
export function Avatar({ name = '', src, size = 'md', className }) {
  const sizes = { xs: 'h-7 w-7 text-[10px]', sm: 'h-8 w-8 text-[11px]', md: 'h-10 w-10 text-sm', lg: 'h-14 w-14 text-lg', xl: 'h-20 w-20 text-2xl' };
  const initials = String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  return (
    <span className={cx('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-electric-500 to-navy-800 font-bold text-white', sizes[size], className)}>
      {src ? <img src={src} alt={name} className="h-full w-full object-cover" /> : initials || '?'}
    </span>
  );
}

/* ---------------------------------- Modal ---------------------------------- */
const MODAL_SIZES = { sm: 'sm:max-w-md', md: 'sm:max-w-xl', lg: 'sm:max-w-3xl', xl: 'sm:max-w-5xl', xxl: 'sm:max-w-6xl' };

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'lg', closeOnBackdrop = true, headerIcon: HeaderIcon, headerIconClass = 'bg-electric-50 text-electric-600' }) {
  const panelRef = useRef(null);
  // Garde une référence vers le dernier onClose sans relancer l'effet à chaque rendu
  // (les parents passent presque toujours une fonction fléchée recréée à chaque frappe).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Verrouille le défilement et place le focus initial uniquement à l'ouverture du modal.
  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement;
    document.body.style.overflow = 'hidden';
    const timer = setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      // Ne jamais voler le focus à un champ déjà focalisé (autoFocus ou clic de l'utilisateur).
      if (!panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    }, 30);
    return () => {
      document.body.style.overflow = previousOverflow;
      clearTimeout(timer);
      if (previousFocus && previousFocus.isConnected && typeof previousFocus.focus === 'function') {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [open]);

  // Fermeture avec Échap : écouteur posé une seule fois par ouverture, sans toucher au focus.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-navy-950/50 p-0 backdrop-blur-[3px] animate-fade-in sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : 'Fenêtre de dialogue'}
        className={cx(
          'relative flex max-h-[94vh] w-full animate-scale-in flex-col overflow-hidden rounded-t-2xl bg-white shadow-pop outline-none sm:rounded-2xl',
          MODAL_SIZES[size] || MODAL_SIZES.lg,
        )}
      >
        {title ? (
          <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
            {HeaderIcon ? (
              <span className={cx('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', headerIconClass)}>
                <HeaderIcon size={18} />
              </span>
            ) : null}
            <div className="min-w-0 flex-1">
              <h2 className="text-[17px] font-bold tracking-tight text-ink">{title}</h2>
              {subtitle ? <p className="mt-0.5 text-[13px] leading-snug text-slate-500">{subtitle}</p> : null}
            </div>
            <button type="button" onClick={onClose} className="-mr-1 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600" aria-label="Fermer">
              <X size={19} />
            </button>
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer ? <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:justify-end sm:px-6">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------ ConfirmDialog ------------------------------ */
export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirmer', cancelLabel = 'Annuler', tone = 'danger', loading = false, icon: Icon = AlertTriangle }) {
  const toneClasses = {
    danger: 'bg-red-50 text-red-600',
    warning: 'bg-amber-50 text-amber-600',
    primary: 'bg-electric-50 text-electric-600',
  };
  return (
    <Modal
      open={open}
      onClose={loading ? () => {} : onClose}
      title={title}
      size="sm"
      closeOnBackdrop={!loading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'primary' ? 'primary' : 'danger'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex gap-3.5">
        <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', toneClasses[tone] || toneClasses.danger)}>
          <Icon size={19} />
        </span>
        <div className="text-sm leading-relaxed text-slate-600">{message}</div>
      </div>
    </Modal>
  );
}

/* --------------------------------- Loading --------------------------------- */
export function Spinner({ size = 20, className }) {
  return <Loader2 size={size} className={cx('animate-spin text-electric-500', className)} />;
}

export function PageLoader({ label = 'Chargement des données…' }) {
  return (
    <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-slate-500">
      <Spinner size={28} />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function Skeleton({ className }) {
  return (
    <div className={cx('relative overflow-hidden rounded-lg bg-slate-100', className)}>
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.4s_infinite] bg-gradient-to-r from-transparent via-white/70 to-transparent" />
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 6 }) {
  return (
    <div className="divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 px-5 py-3.5">
          <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton key={c} className={cx('h-4 flex-1', c === 0 && 'max-w-[120px]')} />
          ))}
        </div>
      ))}
    </div>
  );
}

/* -------------------------------- EmptyState ------------------------------- */
export function EmptyState({ icon: Icon = PackageOpen, title, description, action, className }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <Icon size={26} />
      </span>
      <h3 className="text-base font-bold text-ink">{title}</h3>
      {description ? <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

/* -------------------------------- Pagination ------------------------------- */
function pageList(page, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, '…', pages];
  if (page >= pages - 3) return [1, '…', pages - 4, pages - 3, pages - 2, pages - 1, pages];
  return [1, '…', page - 1, page, page + 1, '…', pages];
}

export function Pagination({ page, pages, total, limit, onChange }) {
  const safePages = Math.max(1, pages || 1);
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);
  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-3.5 sm:flex-row sm:px-5">
      <p className="text-xs text-slate-500">
        Affichage de <span className="font-semibold text-slate-700">{from}</span> à <span className="font-semibold text-slate-700">{to}</span> sur{' '}
        <span className="font-semibold text-slate-700">{total}</span> résultat{total > 1 ? 's' : ''}
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Page précédente"
        >
          <ChevronLeft size={16} />
        </button>
        {pageList(page, safePages).map((p, i) =>
          p === '…' ? (
            <span key={`e${i}`} className="px-1 text-xs text-slate-400">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onChange(p)}
              className={cx(
                'h-8 min-w-8 rounded-lg px-2 text-xs font-semibold transition',
                p === page ? 'bg-navy-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100',
              )}
              aria-current={p === page ? 'page' : undefined}
            >
              {p}
            </button>
          ),
        )}
        <button
          type="button"
          onClick={() => onChange(page + 1)}
          disabled={page >= safePages}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Page suivante"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------- Toggle --------------------------------- */
export function Toggle({ checked, onChange, label, description, disabled = false, id }) {
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <label htmlFor={inputId} className={cx('flex items-start justify-between gap-4', disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer')}>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description ? <span className="mt-0.5 block text-[13px] leading-snug text-slate-500">{description}</span> : null}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input id={inputId} type="checkbox" className="peer sr-only" checked={Boolean(checked)} onChange={(e) => onChange?.(e.target.checked)} disabled={disabled} />
        <span className="h-6 w-11 rounded-full bg-slate-200 transition peer-checked:bg-electric-500 peer-focus-visible:ring-2 peer-focus-visible:ring-electric-500/40 peer-focus-visible:ring-offset-2" />
        <span className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

/* ------------------------------- Search input ------------------------------ */
export const SearchInput = forwardRef(function SearchInput({ value, onChange, placeholder = 'Rechercher…', className, onClear, ...props }, ref) {
  return (
    <div className={cx('relative', className)}>
      <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
      <input
        ref={ref}
        type="search"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={cx(FIELD_BASE, 'h-10 pl-10 pr-9 [&::-webkit-search-cancel-button]:hidden')}
        {...props}
      />
      {value ? (
        <button
          type="button"
          onClick={() => {
            if (onClear) onClear();
            else onChange?.({ target: { value: '' } });
          }}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          aria-label="Effacer la recherche"
        >
          <X size={14} />
        </button>
      ) : null}
    </div>
  );
});

/* ------------------------------ Section header ----------------------------- */
export function SectionHeading({ title, description, action, className }) {
  return (
    <div className={cx('flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between', className)}>
      <div>
        <h2 className="text-[15px] font-bold tracking-tight text-ink sm:text-base">{title}</h2>
        {description ? <p className="mt-0.5 text-[13px] text-slate-500">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function StockBadge({ status, label }) {
  const map = {
    ok: { tone: 'green', text: 'En stock' },
    low: { tone: 'amber', text: 'Stock faible' },
    out: { tone: 'red', text: 'Rupture' },
    archived: { tone: 'gray', text: 'Archivé' },
  };
  const cfg = map[status] || map.ok;
  return (
    <Badge tone={cfg.tone} dot>
      {label || cfg.text}
    </Badge>
  );
}
