import {
  Component,
  ElementRef,
  HostListener,
  computed,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface PickOption {
  value: any;
  label: string;
  sub?: string;
}

/**
 * Searchable dropdown (works with ngModel).
 * Type to filter (debounced), arrow keys + Enter to choose, Esc to close.
 * On phones the list opens as a full-width sheet so long names never overflow.
 */
@Component({
  selector: 'app-pick',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Pick), multi: true }],
  template: ` <div class="pk" [class.open]="open()">
    <input
      #box
      type="text"
      autocomplete="off"
      [placeholder]="selectedLabel() || placeholder()"
      [value]="open() ? typed() : selectedLabel()"
      [class.has]="!!selectedLabel()"
      [disabled]="disabled()"
      role="combobox"
      [attr.aria-expanded]="open()"
      aria-autocomplete="list"
      (focus)="openList()"
      (click)="openList()"
      (input)="onType($any($event.target).value)"
      (keydown)="key($event)"
    />
    @if (selectedLabel() && clearable() && !disabled()) {
      <button
        type="button"
        class="clr"
        (mousedown)="$event.preventDefault()"
        (click)="choose(null)"
        aria-label="Clear"
      >
        ✕
      </button>
    } @else {
      <span class="chev">▾</span>
    }
    @if (open()) {
      <div class="pk-back" (mousedown)="close()"></div>
      <ul class="list" role="listbox">
        <li class="sheet-head">
          {{ placeholder()
          }}<button type="button" (mousedown)="$event.preventDefault(); close()" aria-label="Close">
            ✕
          </button>
        </li>
        @for (o of shown(); track o.value; let i = $index) {
          <li
            role="option"
            [class.act]="i === active()"
            [class.sel]="o.value === value()"
            [attr.aria-selected]="o.value === value()"
            (mousedown)="$event.preventDefault()"
            (click)="choose(o.value)"
            (mouseenter)="active.set(i)"
          >
            <span>{{ o.label }}</span>
            @if (o.sub) {
              <small>{{ o.sub }}</small>
            }
          </li>
        } @empty {
          <li class="none">No match for “{{ query() }}”</li>
        }
      </ul>
    }
  </div>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .pk {
        position: relative;
      }
      input {
        width: 100%;
        padding-right: 2rem;
        text-overflow: ellipsis;
      }
      input.has::placeholder {
        color: var(--text);
      }
      .chev,
      .clr {
        position: absolute;
        right: 0.55rem;
        top: 50%;
        transform: translateY(-50%);
        color: var(--muted);
        font-size: 0.75rem;
      }
      .chev {
        pointer-events: none;
      }
      .clr {
        border: 0;
        background: var(--soft);
        width: 22px;
        height: 22px;
        border-radius: 50%;
        cursor: pointer;
        display: grid;
        place-items: center;
      }
      .clr:hover {
        background: #fee2e2;
        color: #dc2626;
      }
      .pk-back {
        display: none;
      }
      .list {
        position: absolute;
        z-index: 60;
        left: 0;
        right: 0;
        top: calc(100% + 4px);
        margin: 0;
        padding: 0.3rem;
        list-style: none;
        background: var(--card);
        border: 1px solid var(--line);
        border-radius: 12px;
        box-shadow: 0 16px 32px -12px #0f172a40;
        max-height: 240px;
        overflow-y: auto;
        scrollbar-width: thin;
        animation: dd 0.12s ease-out;
      }
      .list li {
        padding: 0.5rem 0.65rem;
        border-radius: 8px;
        cursor: pointer;
        display: flex;
        justify-content: space-between;
        gap: 0.6rem;
        font-size: 0.88rem;
      }
      .list li small {
        color: var(--muted);
        font-size: 0.75rem;
        white-space: nowrap;
      }
      .list li.act {
        background: var(--brand-50);
      }
      .list li.sel {
        color: var(--brand);
        font-weight: 700;
      }
      .list li.none {
        color: var(--muted);
        cursor: default;
        justify-content: center;
      }
      .sheet-head {
        display: none !important;
      }
      @keyframes dd {
        from {
          opacity: 0;
          transform: translateY(-4px);
        }
      }
      @media (max-width: 640px) {
        .pk.open .pk-back {
          display: block;
          position: fixed;
          inset: 0;
          background: #0f172a55;
          z-index: 59;
        }
        .list {
          position: fixed;
          top: auto;
          bottom: 0;
          left: 0;
          right: 0;
          max-height: 55vh;
          border-radius: 18px 18px 0 0;
          padding: 0.4rem 0.5rem calc(0.6rem + env(safe-area-inset-bottom));
        }
        .list li {
          padding: 0.75rem 0.7rem;
          font-size: 0.95rem;
        }
        .sheet-head {
          display: flex !important;
          font-weight: 700;
          color: var(--text2);
          cursor: default !important;
          align-items: center;
        }
        .sheet-head button {
          border: 0;
          background: var(--soft);
          border-radius: 50%;
          width: 28px;
          height: 28px;
          cursor: pointer;
        }
        .pk.open input {
          position: relative;
          z-index: 61;
        }
      }
    `,
  ],
})
export class Pick implements ControlValueAccessor {
  options = input<PickOption[]>([]);
  placeholder = input('Select…');
  clearable = input(true);
  /** false = acts like an "add" box: reports the choice, then empties itself. */
  keepValue = input(true);
  private el = inject(ElementRef);

  value = signal<any>(null);
  disabled = signal(false);
  open = signal(false);
  typed = signal('');
  query = signal(''); // debounced copy of `typed`
  active = signal(0);
  private t: any;
  private onChange: (v: any) => void = () => {};
  private onTouched: () => void = () => {};

  selectedLabel = computed(() => this.options().find((o) => o.value === this.value())?.label ?? '');
  shown = computed(() => {
    const q = this.query().trim().toLowerCase();
    const list = this.options();
    return q ? list.filter((o) => (o.label + ' ' + (o.sub ?? '')).toLowerCase().includes(q)) : list;
  });

  openList() {
    if (this.disabled()) return;
    this.typed.set('');
    this.query.set('');
    this.active.set(0);
    this.open.set(true);
  }
  close() {
    this.open.set(false);
    this.onTouched();
  }
  onType(v: string) {
    this.typed.set(v);
    this.open.set(true);
    clearTimeout(this.t);
    this.t = setTimeout(() => {
      this.query.set(v);
      this.active.set(0);
    }, 180); // debounce
  }
  choose(v: any) {
    this.onChange(v);
    this.value.set(this.keepValue() ? v : null);
    this.close();
    (this.el.nativeElement.querySelector('input') as HTMLInputElement)?.blur();
  }
  key(e: KeyboardEvent) {
    const n = this.shown().length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.open.set(true);
      this.active.set(Math.min(n - 1, this.active() + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.active.set(Math.max(0, this.active() - 1));
    } else if (e.key === 'Enter' && this.open()) {
      e.preventDefault();
      const o = this.shown()[this.active()];
      if (o) this.choose(o.value);
    } else if (e.key === 'Escape' || e.key === 'Tab') this.close();
  }
  @HostListener('document:mousedown', ['$event'])
  outside(e: MouseEvent) {
    if (this.open() && !this.el.nativeElement.contains(e.target)) this.close();
  }

  writeValue(v: any) {
    this.value.set(v ?? null);
  }
  registerOnChange(fn: any) {
    this.onChange = fn;
  }
  registerOnTouched(fn: any) {
    this.onTouched = fn;
  }
  setDisabledState(d: boolean) {
    this.disabled.set(d);
  }
}
