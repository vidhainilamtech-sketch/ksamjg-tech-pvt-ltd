import { describe, expect, it } from 'vitest';
import { MASK, dmy, hhmm, inr } from './fmt';

describe('fmt helpers', () => {
  it('formats rupees the Indian way', () => {
    expect(inr(1000)).toBe('₹1,000');
    expect(inr(150000)).toBe('₹1,50,000');
    expect(inr(3500.5)).toBe('₹3,500.5');
  });
  it('masks salary in lists', () => expect(MASK).toBe('₹ ***00'));
  it('shows dates as DD Mon YYYY', () => {
    expect(dmy('2026-12-01')).toBe('01 Dec 2026');
    expect(dmy(null)).toBe('—');
  });
  it('trims times to HH:MM', () => {
    expect(hhmm('14:05:00')).toBe('14:05');
    expect(hhmm(null)).toBe('—');
    expect(hhmm(undefined, '')).toBe('');
  });
});
