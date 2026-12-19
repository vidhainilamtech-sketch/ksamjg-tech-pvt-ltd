import { describe, expect, it } from 'vitest';
import { SOCIAL, SOCIAL_KEYS, socialHref } from './social';

describe('social links', () => {
  it('turns a WhatsApp number into a wa.me link (digits only)', () => {
    expect(socialHref('whatsapp', '+91 98765-43210')).toBe('https://wa.me/919876543210');
  });
  it('keeps other links as they are', () => {
    expect(socialHref('facebook', 'https://facebook.com/ksamjg')).toBe(
      'https://facebook.com/ksamjg',
    );
  });
  it('has an icon and label for every social key', () => {
    for (const k of SOCIAL_KEYS) {
      expect(SOCIAL[k].path.length).toBeGreaterThan(10);
      expect(SOCIAL[k].label).toBeTruthy();
    }
  });
});
