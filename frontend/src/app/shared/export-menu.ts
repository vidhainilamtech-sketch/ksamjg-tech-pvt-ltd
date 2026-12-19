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
        @if (sheet()) {
          <small class="xm-h">📋 Report</small>
        }
        <button type="button" role="menuitem" (click)="pick('excel')">📊 Excel</button>
        <button type="button" role="menuitem" (click)="pick('pdf')">📄 PDF</button>
        <button type="button" role="menuitem" (click)="pick('word')">📝 Word</button>
        @if (sheet()) {
          <small class="xm-h day">📅 Day-wise sheet</small>
          <button type="button" role="menuitem" (click)="pickSheet('excel')">📊 Excel</button>
          <button type="button" role="menuitem" (click)="pickSheet('pdf')">📄 PDF</button>
          <button type="button" role="menuitem" (click)="pickSheet('word')">📝 Word</button>
        }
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
      .xm-h {
        display: block;
        margin: 0.15rem 0 0.15rem;
        border-radius: 7px;
        background: linear-gradient(90deg, #eef2ff, #f5f3ff);
        color: #4f46e5 !important;
        padding: 0.4rem 0.7rem;
        font-size: 0.68rem;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--muted);
      }
      .xm-h.day {
        background: linear-gradient(90deg, #ecfdf5, #f0fdfa);
        color: #047857 !important;
      }
      .xm-h + button {
        margin-top: 0;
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
  /** Also offer the day-wise sheet (Excel / PDF / Word) in the same menu. */
  sheet = input(false);
  sheetChosen = output<ExportFormat>();
  open = signal(false);
  pick(f: ExportFormat) {
    this.open.set(false);
    this.chosen.emit(f);
  }
  pickSheet(f: ExportFormat) {
    this.open.set(false);
    this.sheetChosen.emit(f);
  }
  onBlur(e: FocusEvent) {
    if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) this.open.set(false);
  }
}
