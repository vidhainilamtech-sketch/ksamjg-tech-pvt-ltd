import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, Page, Designation } from '../../core/api';
import { Auth, errMsg } from '../../core/auth';
import { Column, DataTable } from '../../shared/data-table';
import { ListState } from '../../shared/list-state';

@Component({
  selector: 'app-designations',
  imports: [DataTable, FormsModule],
  template: `
    <div class="head">
      <input
        class="search"
        placeholder="Search designation…"
        [ngModel]="q"
        (ngModelChange)="search($event)"
      />
      <div class="row">
        <button class="btn i-add primary" (click)="open()">Add Designation</button>
      </div>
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
          <h3>{{ f.id ? 'Edit' : 'Add' }} Designation</h3>
          <label
            >Designation (role name) *<input
              name="name"
              [(ngModel)]="f.name"
              required
              maxlength="120"
              placeholder="e.g. Electrician"
              autofocus
          /></label>
          <label
            >Designation Code *<input
              name="code"
              [(ngModel)]="f.code"
              required
              maxlength="20"
              placeholder="e.g. ELEC"
              style="text-transform:uppercase"
          /></label>
          <label class="chk"
            ><input name="act" type="checkbox" [(ngModel)]="f.is_active" /> Active</label
          >
          @if (err()) {
            <div class="alert err">{{ err() }}</div>
          }
          <div class="row end">
            <button type="button" class="btn" (click)="form.set(null)">Cancel</button>
            <button class="btn primary" [disabled]="fm.invalid || !f.name.trim() || !f.code.trim()">
              Save
            </button>
          </div>
        </form>
      </div>
    }
  `,
})
export class Designations {
  private api = inject(Api);
  auth = inject(Auth);
  q = '';
  form = signal<any>(null);
  err = signal('');
  private timer: any;

  list = new ListState<Designation>((q) => this.api.get<Page<Designation>>('/designations', q), {
    sort: 'name',
    order: 'asc',
  });
  cols: Column[] = [
    { key: 'name', label: 'Designation', sortable: true },
    { key: 'code', label: 'Designation Code', sortable: true },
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
  open(s?: Designation) {
    this.err.set('');
    this.form.set(s ? { ...s } : { name: '', code: '', in_payroll: true, is_active: true });
  }

  private body(f: any) {
    return { name: f.name.trim(), code: f.code.trim().toUpperCase(), is_active: f.is_active };
  }

  /** Non-super users hide/show instead of deleting (history is kept). */
  toggle(r: any) {
    const hidden = r.is_active !== true;
    if (
      !hidden &&
      !confirm(
        `Hide ${r.name}? It will no longer appear in choices. You can show it again any time.`,
      )
    )
      return;
    this.api
      .put(`/designations/${r.id}`, this.body({ ...r, is_active: hidden ? true : false }))
      .subscribe({
        next: () => this.list.load(),
        error: () => {},
      });
  }

  save() {
    const f = this.form();
    const body = this.body(f);
    (f.id
      ? this.api.put(`/designations/${f.id}`, body)
      : this.api.post('/designations', body)
    ).subscribe({
      next: () => {
        this.form.set(null);
        this.list.load();
      },
      error: (e) => this.err.set(errMsg(e)),
    });
  }

  remove(s: Designation) {
    if (!confirm(`Delete designation ${s.name} (${s.code})?`)) return;
    this.api
      .delete(`/designations/${s.id}`)
      .subscribe({ next: () => this.list.load(), error: () => {} });
  }
}
