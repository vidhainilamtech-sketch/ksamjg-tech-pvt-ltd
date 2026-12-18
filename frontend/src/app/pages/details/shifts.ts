import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, Page, Shift } from '../../core/api';
import { Auth, errMsg } from '../../core/auth';
import { Column, DataTable } from '../../shared/data-table';
import { ListState } from '../../shared/list-state';
import { hhmm } from '../../shared/fmt';

@Component({
  selector: 'app-shifts',
  imports: [DataTable, FormsModule],
  template: ` <div class="head">
      <input
        class="search"
        placeholder="Search shift…"
        [ngModel]="q"
        (ngModelChange)="search($event)"
      />
      <button class="btn i-add primary" (click)="open()">Add Shift</button>
    </div>
    <app-data-table
      [columns]="cols"
      [rows]="list.rows()"
      [total]="list.total()"
      [loading]="list.loading()"
      [page]="list.query().page"
      [pageSize]="list.query().page_size"
      [sort]="list.query().sort"
      [order]="list.query().order"
      (pageChange)="list.setPage($event)"
      (pageSizeChange)="list.setPageSize($event)"
      (sortChange)="list.setSort($event)"
    >
      <ng-template #actions let-r>
        <button class="btn ico i-edit sm" (click)="open(r)" title="Edit" aria-label="Edit"></button>
        @if (auth.isSuper()) {
          <button
            class="btn ico i-del sm danger"
            (click)="remove(r)"
            title="Delete"
            aria-label="Delete"
          ></button>
        } @else {
          <button
            class="btn ico sm"
            [class.i-hide]="r.is_active === true"
            [class.i-show]="r.is_active !== true"
            (click)="toggle(r)"
            [title]="r.is_active === true ? 'Hide' : 'Show'"
            [attr.aria-label]="r.is_active === true ? 'Hide' : 'Show'"
          ></button>
        }
      </ng-template>
    </app-data-table>

    @if (form(); as f) {
      <div class="modal-bg" (click)="form.set(null)">
        <form
          class="card modal sm"
          (click)="$event.stopPropagation()"
          (ngSubmit)="save()"
          #fm="ngForm"
        >
          <button
            type="button"
            class="m-x"
            (click)="form.set(null)"
            aria-label="Close"
            title="Close"
          >
            ✕
          </button>
          <h3>{{ f.id ? 'Edit' : 'Add' }} Shift</h3>
          <label
            >Shift Type *<input
              name="t"
              [(ngModel)]="f.shift_type"
              required
              maxlength="10"
              placeholder="A, B, C, G, DS"
              style="text-transform:uppercase"
          /></label>
          <label
            >Shift Details *<input
              name="d"
              [(ngModel)]="f.details"
              required
              maxlength="120"
              placeholder="e.g. Morning"
          /></label>
          <div class="row">
            <label class="grow"
              >Start time<input name="s" type="time" [(ngModel)]="f.start_time"
            /></label>
            <label class="grow"
              >End time<input name="e" type="time" [(ngModel)]="f.end_time"
            /></label>
          </div>
          <small class="muted"
            >Day's pay = per-day salary + the extra amount typed in. Example: 1000 + 500 =
            1500.</small
          >
          <label class="chk"
            ><input name="act" type="checkbox" [(ngModel)]="f.is_active" /> Active</label
          >
          @if (err()) {
            <div class="alert err">{{ err() }}</div>
          }
          <div class="row end">
            <button type="button" class="btn" (click)="form.set(null)">Cancel</button>
            <button class="btn primary" [disabled]="fm.invalid">Save</button>
          </div>
        </form>
      </div>
    }`,
})
export class Shifts {
  private api = inject(Api);
  auth = inject(Auth);
  q = '';
  form = signal<any>(null);
  err = signal('');
  private timer: any;

  list = new ListState<Shift>((q) => this.api.get<Page<Shift>>('/shifts', q), {
    sort: 'shift_type',
    order: 'asc',
  });
  cols: Column[] = [
    { key: 'shift_type', label: 'Shift Type', sortable: true, cls: () => 'badge b-leave' },
    { key: 'details', label: 'Shift Details', sortable: true },
    {
      key: 'start_time',
      label: 'Timing',
      sortable: true,
      format: (r) => (r.start_time ? `${hhmm(r.start_time)} – ${hhmm(r.end_time)}` : '—'),
    },
    {
      key: 'is_active',
      label: 'Status',
      sortable: true,
      format: (r) => (r.is_active ? 'Active' : 'Inactive'),
      cls: (r) => `badge b-${r.is_active ? 'present' : 'absent'}`,
    },
  ];

  constructor() {
    this.list.load();
  }
  search(v: string) {
    this.q = v;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.list.setFilter({ q: v }), 300);
  }

  open(s?: Shift) {
    this.err.set('');
    this.form.set(
      s
        ? { ...s, start_time: hhmm(s.start_time, ''), end_time: hhmm(s.end_time, '') }
        : {
            shift_type: '',
            details: '',
            start_time: '',
            end_time: '',
            extra_pay: true,
            is_active: true,
          },
    );
  }

  private body(f: any) {
    return {
      shift_type: f.shift_type.trim().toUpperCase(),
      details: f.details.trim(),
      start_time: f.start_time || null,
      end_time: f.end_time || null,
      extra_pay: true,
      is_active: f.is_active,
    };
  }

  /** Non-super users hide/show instead of deleting (history is kept). */
  toggle(r: any) {
    const hidden = r.is_active !== true;
    if (
      !hidden &&
      !confirm(
        `Hide ${r.shift_type + ' – ' + r.details}? It will no longer appear in choices. You can show it again any time.`,
      )
    )
      return;
    this.api
      .put(`/shifts/${r.id}`, this.body({ ...r, is_active: hidden ? true : false }))
      .subscribe({
        next: () => this.list.load(),
        error: () => {},
      });
  }

  save() {
    const f = this.form();
    const body = this.body(f);
    (f.id ? this.api.put(`/shifts/${f.id}`, body) : this.api.post('/shifts', body)).subscribe({
      next: () => {
        this.form.set(null);
        this.list.load();
      },
      error: (e) => this.err.set(errMsg(e)),
    });
  }

  remove(s: Shift) {
    if (!confirm(`Delete shift ${s.shift_type} – ${s.details}?`)) return;
    this.api.delete(`/shifts/${s.id}`).subscribe({ next: () => this.list.load(), error: () => {} });
  }
}
