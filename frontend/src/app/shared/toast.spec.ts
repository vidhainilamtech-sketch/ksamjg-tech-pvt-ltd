import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Toast } from './toast';

describe('Toast', () => {
  it('shows green success, amber warning and red error messages', () => {
    const t = TestBed.inject(Toast);
    t.saved('Updated');
    expect(t.current()).toMatchObject({ kind: 'ok', title: 'Updated successfully' });
    t.warn('Not allowed', 'View-only login');
    expect(t.current()).toMatchObject({ kind: 'warn', title: 'Not allowed' });
    t.error('Server down');
    expect(t.current()).toMatchObject({
      kind: 'err',
      title: 'Something went wrong',
      text: 'Server down',
    });
  });
});
