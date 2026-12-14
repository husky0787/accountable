import type { ActivityType, ContactStatus, DealStage } from './api';

export const DEAL_STAGES: DealStage[] = [
  'New',
  'Qualified',
  'Proposal',
  'Negotiation',
  'Won',
  'Lost',
];

export const OPEN_STAGES: DealStage[] = [
  'New',
  'Qualified',
  'Proposal',
  'Negotiation',
];

export const STAGE_DEFAULT_PROBABILITIES: Record<DealStage, number> = {
  New: 10,
  Qualified: 25,
  Proposal: 50,
  Negotiation: 75,
  Won: 100,
  Lost: 0,
};

export const STAGE_COLORS: Record<DealStage, string> = {
  New: '#06D6A0',
  Qualified: '#FFC145',
  Proposal: '#F78C6B',
  Negotiation: '#118AB2',
  Won: '#073B4C',
  Lost: '#EF476F',
};

export const CONTACT_STATUS_LABELS: Record<ContactStatus, string> = {
  lead: 'Lead',
  qualified: 'Qualified',
  customer: 'Customer',
};

export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  note: 'Note',
  call: 'Call',
  email: 'Email',
  stage_change: 'Stage change',
};

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const usdExactFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCurrency(amount: number, showCents = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return showCents
    ? usdExactFormatter.format(safe)
    : usdFormatter.format(Math.round(safe));
}

export function formatCompactCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (Math.abs(safe) >= 1_000_000) {
    return `$${(safe / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(safe) >= 1_000) {
    const k = safe / 1_000;
    return `$${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return formatCurrency(safe);
}

/**
 * Parse a pure YYYY-MM-DD date string strictly as a local calendar Date
 * to avoid UTC timezone off-by-one shifts.
 */
export function parseLocalDate(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) {
    return new Date(isoDate);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return new Date(year, month, day);
}

export function formatCalendarDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const d = parseLocalDate(isoDate);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTimestamp(
  isoDateTime: string | null | undefined,
): string {
  if (!isoDateTime) return '—';
  const normalized = /Z|[+-]\d{2}:?\d{2}$/.test(isoDateTime)
    ? isoDateTime
    : `${isoDateTime}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getLocalTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isDateOverdue(
  isoDate: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!isoDate) return false;
  return isoDate.slice(0, 10) < getLocalTodayIso(now);
}

export function isDealOverdueLocal(
  stage: DealStage,
  closeDate: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (stage === 'Won' || stage === 'Lost') return false;
  return isDateOverdue(closeDate, now);
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
