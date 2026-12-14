import { describe, expect, it } from 'vitest';
import {
  formatCalendarDate,
  formatCompactCurrency,
  formatCurrency,
  isDateOverdue,
  isDealOverdueLocal,
  isSafeHttpUrl,
  parseLocalDate,
} from './format';

describe('format helpers', () => {
  it('formats USD amounts with $ and commas', () => {
    expect(formatCurrency(0)).toBe('$0');
    expect(formatCurrency(NaN)).toBe('$0');
    expect(formatCurrency(24500)).toBe('$24,500');
    expect(formatCurrency(164925.4)).toBe('$164,925');
    expect(formatCurrency(1250.5, true)).toBe('$1,250.50');
    expect(formatCompactCurrency(500)).toBe('$500');
    expect(formatCompactCurrency(48000)).toBe('$48k');
    expect(formatCompactCurrency(12500)).toBe('$12.5k');
    expect(formatCompactCurrency(1_250_000)).toBe('$1.3M');
  });

  it('parses YYYY-MM-DD as a local calendar date without timezone shift', () => {
    const parsed = parseLocalDate('2026-03-15');
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(2);
    expect(parsed.getDate()).toBe(15);
    expect(formatCalendarDate('2026-03-15')).toBe('Mar 15, 2026');
    expect(formatCalendarDate(null)).toBe('—');
    expect(formatCalendarDate('not-a-date')).toBe('—');
  });

  it('classifies overdue open deals and follow-ups accurately', () => {
    const refNow = new Date(2026, 5, 10, 12, 0, 0); // June 10, 2026
    expect(isDateOverdue('2026-06-09', refNow)).toBe(true);
    expect(isDateOverdue('2026-06-10', refNow)).toBe(false);
    expect(isDateOverdue('2026-06-11', refNow)).toBe(false);

    expect(isDealOverdueLocal('Proposal', '2026-06-09', refNow)).toBe(true);
    expect(isDealOverdueLocal('Won', '2026-06-09', refNow)).toBe(false);
    expect(isDealOverdueLocal('Lost', '2026-06-09', refNow)).toBe(false);
  });

  it('validates safe http/https URLs and rejects unsafe schemes', () => {
    expect(isSafeHttpUrl('https://example.com')).toBe(true);
    expect(isSafeHttpUrl('http://localhost:8000')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<h1>x</h1>')).toBe(false);
    expect(isSafeHttpUrl('example.com')).toBe(false);
    expect(isSafeHttpUrl(null)).toBe(false);
  });
});
