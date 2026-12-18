import { Component, Injectable, inject, signal } from '@angular/core';

export interface ToastMsg {
  id: number;
  icon: string;
  title: string;
  text: string;
  kind: 'ok' | 'info' | 'warn' | 'err';
}

/**
 * App-wide pop-up messages.
 *  ok   → green  "Updated successfully"
 *  info → blue   (hidden / shown)
 *  warn → amber  (deleted, session expired, no permission)
 *  err  → red    "Something went wrong"
 */
@Injectable({ providedIn: 'root' })
export class Toast {
  readonly current = signal<ToastMsg | null>(null);
  private n = 0;
  private timer: any;
  show(title: string, text = '', kind: ToastMsg['kind'] = 'ok', ms = 2800) {
    clearTimeout(this.timer);
    const icon = { ok: '✓', info: 'i', warn: '!', err: '✕' }[kind];
    this.current.set({ id: ++this.n, icon, title, text, kind });
    this.timer = setTimeout(() => this.current.set(null), ms);
  }
  saved(what: 'Saved' | 'Updated' = 'Saved') {
    this.show(`${what} successfully`, 'Your changes are stored.', 'ok');
  }
  hidden(name = '') {
    this.show(
      'Hidden',
      `${name ? name + ' is ' : ''}hidden from lists. You can show it again any time.`,
      'info',
    );
  }
  shown(name = '') {
    this.show('Visible again', name, 'info');
  }
  deleted() {
    this.show('Deleted', 'The record was removed.', 'warn');
  }
  warn(title: string, text = '') {
    this.show(title, text, 'warn', 4000);
  }
  error(text: string) {
    this.show('Something went wrong', text, 'err', 5000);
  }
}

@Component({
  selector: 'app-toast',
  template: ` @if (t.current(); as m) {
    <div
      [class]="'toast ' + m.kind"
      [attr.role]="m.kind === 'err' ? 'alert' : 'status'"
      aria-live="polite"
    >
      <span class="ic">{{ m.icon }}</span>
      <span class="tx"
        ><b>{{ m.title }}</b>
        @if (m.text) {
          <small>{{ m.text }}</small>
        }
      </span>
      <button type="button" class="x" (click)="t.current.set(null)" aria-label="Dismiss">✕</button>
      <span class="bar"></span>
    </div>
  }`,
  styles: [
    `
      .toast {
        position: fixed;
        left: 50%;
        top: 1rem;
        transform: translateX(-50%);
        z-index: 300;
        display: flex;
        align-items: center;
        gap: 0.75rem;
        min-width: min(340px, calc(100vw - 1.5rem));
        max-width: calc(100vw - 1.5rem);
        padding: 0.75rem 0.8rem 0.85rem 0.85rem;
        border-radius: 14px;
        color: #fff;
        overflow: hidden;
        box-shadow: 0 18px 40px -14px var(--sh);
        animation: tin 0.4s cubic-bezier(0.2, 1.3, 0.4, 1);
      }
      .ok {
        background: linear-gradient(135deg, #059669, #10b981 60%, #34d399);
        --sh: #059669;
      }
      .info {
        background: linear-gradient(135deg, #4f46e5, #6366f1 60%, #818cf8);
        --sh: #4f46e5;
      }
      .warn {
        background: linear-gradient(135deg, #fffbeb, #fef3c7);
        color: #78350f;
        border: 1px solid #fcd34d;
        --sh: #d97706;
      }
      .err {
        background: linear-gradient(135deg, #b91c1c, #dc2626 60%, #ef4444);
        --sh: #b91c1c;
      }
      .ic {
        width: 30px;
        height: 30px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        font-weight: 800;
        flex-shrink: 0;
        background: #ffffff33;
        animation: pop 0.5s cubic-bezier(0.2, 1.6, 0.4, 1) 0.1s both;
      }
      .warn .ic {
        background: #f59e0b;
        color: #fff;
      }
      .tx {
        flex: 1;
        min-width: 0;
      }
      .tx b {
        display: block;
        font-size: 0.92rem;
      }
      .tx small {
        display: block;
        font-size: 0.78rem;
        opacity: 0.9;
        margin-top: 0.1rem;
      }
      .x {
        border: 0;
        background: transparent;
        color: inherit;
        opacity: 0.75;
        cursor: pointer;
        font-size: 0.85rem;
        padding: 0.25rem;
        border-radius: 6px;
      }
      .x:hover {
        opacity: 1;
        background: #ffffff26;
      }
      .bar {
        position: absolute;
        left: 0;
        bottom: 0;
        height: 3px;
        width: 100%;
        background: currentColor;
        opacity: 0.35;
        transform-origin: left;
        animation: shrink 2.8s linear forwards;
      }
      .err .bar,
      .warn .bar {
        animation-duration: 4.5s;
      }
      @keyframes tin {
        from {
          opacity: 0;
          transform: translate(-50%, -24px) scale(0.92);
        }
      }
      @keyframes pop {
        from {
          transform: scale(0);
        }
      }
      @keyframes shrink {
        to {
          transform: scaleX(0);
        }
      }
    `,
  ],
})
export class ToastHost {
  t = inject(Toast);
}
