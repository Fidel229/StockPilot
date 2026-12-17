export function formatMoney(value, currency = 'FCFA', { compact = false } = {}) {
  const n = Number(value) || 0;
  if (compact && Math.abs(n) >= 1_000_000) {
    const formatted = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 0 }).format(n / 1_000_000);
    return `${formatted} M ${currency}`;
  }
  if (compact && Math.abs(n) >= 10_000) {
    const formatted = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n / 1000);
    return `${formatted} k ${currency}`;
  }
  const hasDecimals = Math.abs(n - Math.round(n)) > 0.004;
  const formatted = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(n);
  return `${formatted} ${currency}`;
}

export function formatNumber(value) {
  return new Intl.NumberFormat('fr-FR').format(Number(value) || 0);
}

export function formatDate(value, options = {}) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', ...options }).format(d);
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDateOnly(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

export function formatTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(d);
}

export function relativeTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return "à l'instant";
  if (diff < 3_600_000) return `il y a ${Math.floor(diff / 60_000)} min`;
  if (diff < 86_400_000) return `il y a ${Math.floor(diff / 3_600_000)} h`;
  if (diff < 172_800_000) return `hier à ${formatTime(d)}`;
  return formatDate(d);
}

export function todayInputValue(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysAgoInputValue(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return todayInputValue(d);
}

export function initials(name = '') {
  return String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export const MOVEMENT_TYPES = {
  initial: { label: 'Stock initial', tone: 'navy', sign: 'none' },
  entry: { label: 'Entrée', tone: 'green', sign: 'plus' },
  exit: { label: 'Sortie', tone: 'red', sign: 'minus' },
  adjustment: { label: 'Ajustement', tone: 'amber', sign: 'delta' },
  revaluation: { label: 'Réévaluation', tone: 'violet', sign: 'zero' },
};

export const ACTIVITY_TYPES = {
  product_added: { label: 'Produit ajouté', tone: 'green' },
  product_updated: { label: 'Produit modifié', tone: 'blue' },
  product_deleted: { label: 'Produit supprimé', tone: 'red' },
  product_archived: { label: 'Produit archivé', tone: 'gray' },
  product_restored: { label: 'Produit restauré', tone: 'green' },
  entry: { label: 'Entrée de stock', tone: 'green' },
  exit: { label: 'Sortie de stock', tone: 'red' },
  adjustment: { label: 'Ajustement', tone: 'amber' },
};

export const STOCK_STATUS = {
  ok: { label: 'En stock', tone: 'green' },
  low: { label: 'Stock faible', tone: 'amber' },
  out: { label: 'Rupture', tone: 'red' },
  archived: { label: 'Archivé', tone: 'gray' },
};

export const NOTIFICATION_ICONS = {
  low_stock: 'amber',
  out_of_stock: 'red',
  entry: 'green',
  exit: 'blue',
};

export function signedQuantity(type, quantityChange) {
  if (type === 'entry' || type === 'initial') return `+${quantityChange}`;
  if (type === 'exit') return `${quantityChange}`;
  if (type === 'revaluation') return '0';
  return quantityChange > 0 ? `+${quantityChange}` : `${quantityChange}`;
}

export function percent(part, total) {
  if (!total) return 0;
  return Math.round((part / total) * 1000) / 10;
}

export const CHART_COLORS = ['#2F6BFF', '#7C3AED', '#0891B2', '#F59E0B', '#DB2777', '#64748B', '#16A34A', '#DC2626'];
