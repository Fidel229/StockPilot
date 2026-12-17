export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function round4(n) {
  return Math.round((Number(n) + Number.EPSILON) * 10000) / 10000;
}

/** Convert a zod error into a readable French message. */
export function zodMessage(error) {
  const issue = error?.issues?.[0];
  if (!issue) return 'Données invalides.';
  const path = issue.path?.length ? `${issue.path.join('.')} : ` : '';
  return `${path}${issue.message}`;
}

export function parseId(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'Identifiant invalide.');
  return n;
}

export function parsePagination(query, defaultLimit = 10, maxLimit = 100) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

export function parseLocalDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return { y, m, d, date: dt };
}

export function startOfDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function endOfDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

export function formatDateKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function periodRange(period) {
  const now = new Date();
  const start = startOfDay(now);
  if (period === 'week') {
    const day = (start.getDay() + 6) % 7; // Monday = 0
    start.setDate(start.getDate() - day);
  } else if (period === 'month') {
    start.setDate(1);
  } else if (period === 'year') {
    start.setMonth(0, 1);
  }
  return { start, end: now };
}

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const WEEKDAYS_SHORT = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

/** Build chronological buckets for charts for the selected period. */
export function buildBuckets(period) {
  const now = new Date();
  const today = startOfDay(now);
  const buckets = [];

  if (period === 'year') {
    const year = today.getFullYear();
    for (let m = 0; m <= today.getMonth(); m += 1) {
      const start = new Date(year, m, 1, 0, 0, 0, 0);
      const end = new Date(year, m + 1, 1, 0, 0, 0, 0);
      buckets.push({ key: `${year}-${String(m + 1).padStart(2, '0')}`, label: MONTHS_SHORT[m], start, end });
    }
    return buckets;
  }

  if (period === 'month') {
    const year = today.getFullYear();
    const month = today.getMonth();
    const lastDay = today.getDate();
    for (let d = 1; d <= lastDay; d += 1) {
      const start = new Date(year, month, d, 0, 0, 0, 0);
      const end = new Date(year, month, d + 1, 0, 0, 0, 0);
      buckets.push({ key: formatDateKey(start), label: String(d), start, end });
    }
    return buckets;
  }

  if (period === 'week') {
    const monday = startOfDay(now);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    for (let i = 0; i < 7; i += 1) {
      const start = new Date(monday);
      start.setDate(monday.getDate() + i);
      const end = new Date(start);
      end.setDate(start.getDate() + 1);
      buckets.push({
        key: formatDateKey(start),
        label: `${WEEKDAYS_SHORT[start.getDay()]} ${start.getDate()}`,
        shortLabel: WEEKDAYS_SHORT[start.getDay()],
        start,
        end,
      });
    }
    return buckets;
  }

  // today: six 4-hour slices
  for (let i = 0; i < 6; i += 1) {
    const start = new Date(today);
    start.setHours(i * 4, 0, 0, 0);
    const end = new Date(today);
    end.setHours((i + 1) * 4, 0, 0, 0);
    if (i === 5) end.setHours(23, 59, 59, 999);
    buckets.push({ key: `h${i}`, label: `${String(i * 4).padStart(2, '0')}h`, start, end });
  }
  return buckets;
}

export function isoOrNull(value) {
  if (!value) return null;
  return new Date(value).toISOString();
}
