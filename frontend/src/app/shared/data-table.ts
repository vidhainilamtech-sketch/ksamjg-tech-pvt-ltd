import {
  Component,
  ContentChild,
  TemplateRef,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

export interface Column {
  key: string;
  label: string;
  sortable?: boolean;
  format?: (row: any) => string;
  cls?: (row: any) => string;
  align?: 'right' | 'center';
  /** false → hidden in the phone card view (keep cards short). */
  mobile?: boolean;
  /** Phone card text, when it should differ from the table cell. */
  card?: (row: any) => string;
}

/** Presentational table: parent owns data + query state and reloads from the server on change. */
@Component({
  selector: 'app-data-table',
  imports: [NgTemplateOutlet],
  template: ` <div class="table-wrap" [class.cards]="cards()" [class.stick1]="stickyFirst()">
      <table>
        <thead>
          <tr>
            @for (c of columns(); track c.key) {
              <th
                [class.sortable]="c.sortable"
                [style.text-align]="c.align"
                (click)="c.sortable && toggle(c.key)"
                [attr.aria-sort]="
                  sort() === c.key ? (order() === 'asc' ? 'ascending' : 'descending') : null
                "
              >
                {{ c.label }}
                @if (c.sortable) {
                  <span class="arrow" [class.on]="sort() === c.key">{{
                    sort() === c.key && order() === 'asc' ? '▲' : '▼'
                  }}</span>
                }
              </th>
            }
            @if (actions) {
              <th class="act">Actions</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (r of rows(); track $index) {
            <tr [class.open]="opened() === $index">
              @for (c of columns(); track c.key) {
                <td
                  [style.text-align]="c.align"
                  [attr.data-label]="c.label"
                  [class.m-hide]="c.mobile === false"
                >
                  @if (c.card) {
                    <span class="dt-full">{{ c.format ? c.format(r) : r[c.key] }}</span><span
                      class="dt-card"
                      >{{ c.card(r) }}</span
                    >
                  } @else {
                    <span [class]="c.cls ? c.cls(r) : ''">{{
                      c.format ? c.format(r) : r[c.key]
                    }}</span>
                  }
                </td>
              }
              <td class="act" [class.no-acts]="!actions">
                @if (expand()) {
                  <button
                    type="button"
                    class="btn ico sm m-eye"
                    [class.i-view]="opened() !== $index"
                    [class.i-hide]="opened() === $index"
                    (click)="opened.set(opened() === $index ? -1 : $index)"
                    [attr.aria-label]="opened() === $index ? 'Hide details' : 'Show details'"
                  ></button>
                }
                @if (actions) {
                  <ng-container *ngTemplateOutlet="actions; context: { $implicit: r }" />
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td class="empty" [attr.colspan]="columns().length + (actions ? 1 : 0)">
                @if (loading()) {
                  <span class="bf-loader sm"><i class="l"></i><i class="r"></i></span>
                } @else {
                  <div class="empty-state">
                    <span class="es-emo" aria-hidden="true">🗂️</span>
                    <b>No records found</b>
                    <small>Try another date, filter or search.</small>
                  </div>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
    @if (total()) {
      <div class="pager">
        <span class="muted">{{ from() }}–{{ to() }} of {{ total() }}</span>
        <label class="muted rows"
          >Rows
          <select [value]="pageSize()" (change)="pageSizeChange.emit(+$any($event.target).value)">
            @for (s of [10, 25, 50, 100]; track s) {
              <option [value]="s" [selected]="s === pageSize()">{{ s }}</option>
            }
          </select>
        </label>
        <button class="btn sm" [disabled]="page() <= 1" (click)="pageChange.emit(1)">«</button>
        <button class="btn sm" [disabled]="page() <= 1" (click)="pageChange.emit(page() - 1)">
          ‹
        </button>
        <span>Page {{ page() }} / {{ pages() }}</span>
        <button class="btn sm" [disabled]="page() >= pages()" (click)="pageChange.emit(page() + 1)">
          ›
        </button>
        <button class="btn sm" [disabled]="page() >= pages()" (click)="pageChange.emit(pages())">
          »
        </button>
      </div>
    }`,
})
export class DataTable {
  columns = input.required<Column[]>();
  rows = input<any[]>([]);
  total = input(0);
  page = input(1);
  pageSize = input(10);
  sort = input('');
  order = input<'asc' | 'desc'>('asc');
  loading = input(false);
  /** On phones, show each row as a card (label: value). */
  cards = input(true);
  /** Phone cards: show only the first column + icons; the eye button opens the rest. */
  expand = input(true);
  /** Desktop/tablet: first column stays put on sideways scroll, header stays on top. */
  stickyFirst = input(false);
  opened = signal(-1);

  pageChange = output<number>();
  pageSizeChange = output<number>();
  sortChange = output<{ sort: string; order: 'asc' | 'desc' }>();

  @ContentChild('actions') actions?: TemplateRef<any>;

  pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  from = computed(() => (this.total() ? (this.page() - 1) * this.pageSize() + 1 : 0));
  to = computed(() => Math.min(this.page() * this.pageSize(), this.total()));

  toggle(key: string) {
    const order =
      this.sort() === key && this.order() === 'desc' ? 'asc' : this.sort() === key ? 'desc' : 'asc';
    this.sortChange.emit({ sort: key, order });
  }
}
