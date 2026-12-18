import { Component, input, output, signal } from '@angular/core';
import { ExportFormat } from './export';

/** "Export ▾" button with CSV / PDF / Word choices. */
@Component({
  selector: 'app-export-menu',
  template: ` <div class="xm" (focusout)="onBlur($event)">
    <button type="button" class="btn" (click)="open.set(!open())" [attr.aria-expanded]="open()">
      {{ label() }}
    </button>
    @if (open()) {
      <div class="xm-list" role="menu">
        <button type="button" role="menuitem" (click)="pick('excel')">📊 Excel</button>
        <button type="button" role="menuitem" (click)="pick('pdf')">📄 PDF</button>
        <button type="button" role="menuitem" (click)="pick('word')">📝 Word</button>
      </div>
    }
  </div>`,
  styles: [
    `
      .xm {
        position: relative;
        display: inline-block;
      }
      .xm-list {
        position: absolute;
        right: 0;
        top: calc(100% + 4px);
        z-index: 30;
        background: var(--card);
        border: 1px solid var(--line);
        border-radius: 10px;
        box-shadow: 0 12px 28px -12px #0f172a55;
        padding: 0.3rem;
        min-width: 170px;
        display: grid;
      }
      .xm-list button {
        text-align: left;
        background: none;
        border: 0;
        padding: 0.55rem 0.7rem;
        border-radius: 6px;
        cursor: pointer;
        font: inherit;
      }
      .xm-list button:hover {
        background: #eef2ff;
      }
    `,
  ],
})
export class ExportMenu {
  label = input('⭳ Export ▾');
  chosen = output<ExportFormat>();
  open = signal(false);
  pick(f: ExportFormat) {
    this.open.set(false);
    this.chosen.emit(f);
  }
  onBlur(e: FocusEvent) {
    if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) this.open.set(false);
  }
}
