import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Pick } from './pick';

describe('Pick (searchable dropdown)', () => {
  const opts = [
    { value: 1, label: 'Hanish', sub: 'Technician' },
    { value: 2, label: 'Jagan', sub: 'Supervisor' },
    { value: 3, label: 'Siva', sub: 'Technician' },
  ];

  function make() {
    const f = TestBed.createComponent(Pick);
    f.componentRef.setInput('options', opts);
    f.detectChanges();
    return f.componentInstance;
  }

  it('filters options after the debounce', () => {
    vi.useFakeTimers();
    const p = make();
    p.openList();
    p.onType('sup');
    expect(p.shown().length).toBe(3); // not yet – debounced
    vi.advanceTimersByTime(200);
    expect(p.shown().map((o) => o.label)).toEqual(['Jagan']);
    vi.useRealTimers();
  });

  it('reports the chosen value to ngModel and shows its label', () => {
    const p = make();
    const changed = vi.fn();
    p.registerOnChange(changed);
    p.choose(3);
    expect(changed).toHaveBeenCalledWith(3);
    expect(p.selectedLabel()).toBe('Siva');
  });

  it('in add-mode empties itself after a choice', () => {
    const f = TestBed.createComponent(Pick);
    f.componentRef.setInput('options', opts);
    f.componentRef.setInput('keepValue', false);
    f.detectChanges();
    const p = f.componentInstance;
    p.choose(1);
    expect(p.value()).toBeNull();
  });
});
