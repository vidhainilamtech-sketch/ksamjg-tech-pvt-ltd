import { Component, OnInit, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MONTHS } from './fmt';

export interface DateRange {
  from: string;
  to: string;
  label: string;
}
type Mode = 'month' | 'quarter' | 'custom';

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dmy = (s: string) => s.split('-').reverse().join('/');

/** Month / Quarter / Custom date range. Emits on every change (and once on start). */
@Component({
  selector: 'app-range',
  imports: [FormsModule],
  template: ` <div class="rp">
    <div class="seg">
      @for (m of modes; track m.k) {
        <button
          type="button"
          [class.on]="mode() === m.k"
          [class.nq]="m.k === 'quarter' && noQuarterOnPhone()"
          (click)="setMode(m.k)"
        >
          {{ m.l }}
        </button>
      }
    </div>
    @switch (mode()) {
      @case ('month') {
        <input
          type="month"
          [ngModel]="month"
          (ngModelChange)="month = $event; emit()"
          aria-label="Month"
        />
      }
      @case ('quarter') {
        <select [ngModel]="q" (ngModelChange)="q = +$event; emit()" aria-label="Quarter">
          @for (x of [1, 2, 3, 4]; track x) {
            <option [ngValue]="x">Q{{ x }} ({{ qLabel(x) }})</option>
          }
        </select>
        <input
          type="number"
          [ngModel]="qYear"
          (ngModelChange)="qYear = +$event; emit()"
          style="width:6.5rem"
          aria-label="Year"
        />
      }
      @case ('custom') {
        <input
          type="date"
          [ngModel]="from"
          (ngModelChange)="from = $event; emit()"
          aria-label="From"
        />
        <span class="muted">to</span>
        <input
          type="date"
          [ngModel]="to"
          (ngModelChange)="to = $event; emit()"
          [min]="from"
          aria-label="To"
        />
      }
    }
  </div>`,
  styles: [
    `
      .rp {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        align-items: center;
      }
      .seg {
        display: inline-flex;
        background: var(--seg-bg, #eef1f6);
        border-radius: 11px;
        padding: 3px;
      }
      .seg button {
        border: 0;
        background: none;
        padding: 0.45rem 0.85rem;
        border-radius: 8px;
        font: inherit;
        font-weight: 600;
        color: var(--muted);
        cursor: pointer;
        white-space: nowrap;
      }
      .seg button.on {
        background: var(--card);
        color: var(--brand);
        box-shadow: 0 1px 4px #0f172a22;
      }
      .rp {
        flex-wrap: nowrap;
      }
      @media (max-width: 640px) {
        .seg button.nq {
          display: none;
        }
        .rp {
          gap: 0.35rem;
        }
        .seg button {
          padding: 0.3rem 0.6rem;
          font-size: 0.8rem;
        }
        .rp input,
        .rp select {
          flex: 0 0 auto;
          width: 132px;
          min-height: 36px;
          font-size: 0.82rem;
          padding: 0.3rem 0.5rem;
        }
      }
    `,
  ],
})
export class RangePicker implements OnInit {
  changed = output<DateRange>();
  /** Phones: show only Monthly + Custom. */
  noQuarterOnPhone = input(false);
  modes = [
    { k: 'month' as Mode, l: 'Monthly' },
    { k: 'quarter' as Mode, l: 'Quarterly' },
    { k: 'custom' as Mode, l: 'Custom' },
  ];
  mode = signal<Mode>('month');
  private now = new Date();
  month = iso(this.now).slice(0, 7);
  q = Math.floor(this.now.getMonth() / 3) + 1;
  qYear = this.now.getFullYear();
  from = iso(new Date(this.now.getFullYear(), this.now.getMonth(), 1));
  to = iso(this.now);

  ngOnInit() {
    this.emit();
  }
  setMode(m: Mode) {
    this.mode.set(m);
    this.emit();
  }
  qLabel(x: number) {
    return `${MONTHS[(x - 1) * 3].slice(0, 3)}–${MONTHS[(x - 1) * 3 + 2].slice(0, 3)}`;
  }

  emit() {
    let r: DateRange | null = null;
    if (this.mode() === 'month' && this.month) {
      const [y, m] = this.month.split('-').map(Number);
      r = {
        from: iso(new Date(y, m - 1, 1)),
        to: iso(new Date(y, m, 0)),
        label: `${MONTHS[m - 1]} ${y}`,
      };
    } else if (this.mode() === 'quarter' && this.qYear > 2000) {
      const m0 = (this.q - 1) * 3;
      r = {
        from: iso(new Date(this.qYear, m0, 1)),
        to: iso(new Date(this.qYear, m0 + 3, 0)),
        label: `Q${this.q} ${this.qYear} (${this.qLabel(this.q)})`,
      };
    } else if (this.mode() === 'custom' && this.from && this.to && this.to >= this.from) {
      r = { from: this.from, to: this.to, label: `${dmy(this.from)} to ${dmy(this.to)}` };
    }
    if (r) this.changed.emit(r);
  }
}
