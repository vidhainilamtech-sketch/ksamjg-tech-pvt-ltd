import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, Page, Station } from '../../core/api';
import { Auth, errMsg } from '../../core/auth';
import { Column, DataTable } from '../../shared/data-table';
import { ListState } from '../../shared/list-state';

@Component({
  selector: 'app-stations',
  imports: [DataTable, FormsModule],
  template: ` <div class="head">
      <input
        class="search"
        placeholder="Search station name or code…"
        [ngModel]="q"
        (ngModelChange)="search($event)"
      />
      <div class="row">
        <button class="btn i-bulk" (click)="openBulk()">Bulk add</button>
        <button class="btn i-add primary" (click)="open()">Add Station</button>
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
          <h3>{{ f.id ? 'Edit' : 'Add' }} Station</h3>
          <label
            >Station Name *<input
              name="name"
              [(ngModel)]="f.name"
              required
              maxlength="120"
              placeholder="e.g. Thirumangalam"
              autofocus
          /></label>
          <label
            >Station Code (optional)<input
              name="code"
              [(ngModel)]="f.code"
              maxlength="20"
              placeholder="e.g. STM – blank uses the name"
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
            <button class="btn primary" [disabled]="fm.invalid || !f.name.trim()">Save</button>
          </div>
        </form>
      </div>
    }

    @if (bulk() !== null) {
      <div class="modal-bg" (click)="bulk.set(null)">
        <div class="card modal" (click)="$event.stopPropagation()">
          <button
            type="button"
            class="m-x"
            (click)="bulk.set(null)"
            aria-label="Close"
            title="Close"
          >
            ✕
          </button>
          <h3>Bulk add stations</h3>
          <p class="muted">
            One station per line as <b>Name, Code</b> – or just <b>Name</b> if it has no code.
            Stations whose code already exists are skipped.
          </p>
          <textarea
            rows="12"
            [ngModel]="bulk()"
            (ngModelChange)="bulk.set($event)"
            placeholder="Airport, SAP&#10;Thirumangalam, STM&#10;Koyambedu, SKO&#10;Nehru Park, SNP"
          ></textarea>
          <p class="muted">
            {{ parsed().ok.length }} valid line(s){{
              parsed().bad.length ? ' · ' + parsed().bad.length + ' line(s) missing a name' : ''
            }}
          </p>
          @if (err()) {
            <div class="alert" [class.err]="!bulkDone()">{{ err() }}</div>
          }
          <div class="row end">
            <button class="btn" (click)="bulk.set(null)">Close</button>
            <button class="btn primary" [disabled]="!parsed().ok.length" (click)="saveBulk()">
              Add {{ parsed().ok.length }} stations
            </button>
          </div>
        </div>
      </div>
    }`,
})
export class Stations {
  private api = inject(Api);
  auth = inject(Auth);
  q = '';
  form = signal<any>(null);
  bulk = signal<string | null>(null);
  bulkDone = signal(false);
  err = signal('');
  private timer: any;

  list = new ListState<Station>((q) => this.api.get<Page<Station>>('/stations', q), {
    sort: 'name',
    order: 'asc',
  });
  cols: Column[] = [
    { key: 'name', label: 'Station Name', sortable: true },
    { key: 'code', label: 'Station Code', sortable: true },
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
  open(s?: Station) {
    this.err.set('');
    this.form.set(s ? { ...s } : { name: '', code: '', is_active: true });
  }

  private body(f: any) {
    return {
      name: f.name.trim(),
      code: (f.code || '').trim().toUpperCase(),
      is_active: f.is_active,
    };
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
      .put(`/stations/${r.id}`, this.body({ ...r, is_active: hidden ? true : false }))
      .subscribe({
        next: () => this.list.load(),
        error: () => {},
      });
  }

  save() {
    const f = this.form();
    const body = this.body(f);
    (f.id ? this.api.put(`/stations/${f.id}`, body) : this.api.post('/stations', body)).subscribe({
      next: () => {
        this.form.set(null);
        this.list.load();
      },
      error: (e) => this.err.set(errMsg(e)),
    });
  }

  remove(s: Station) {
    if (!confirm(`Delete station ${s.name} (${s.code})?`)) return;
    this.api
      .delete(`/stations/${s.id}`)
      .subscribe({ next: () => this.list.load(), error: () => {} });
  }

  openBulk() {
    this.err.set('');
    this.bulkDone.set(false);
    this.bulk.set('');
  }
  parsed() {
    const ok: { name: string; code: string }[] = [],
      bad: string[] = [];
    for (const line of (this.bulk() ?? '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)) {
      const i = line.lastIndexOf(',');
      const name = (i > 0 ? line.slice(0, i) : i < 0 ? line : '').trim(),
        code =
          i > 0
            ? line
                .slice(i + 1)
                .trim()
                .toUpperCase()
            : '';
      name ? ok.push({ name, code }) : bad.push(line);
    }
    return { ok, bad };
  }
  saveBulk() {
    this.api
      .post<{ added: number; skipped: string[] }>('/stations/bulk', { stations: this.parsed().ok })
      .subscribe({
        next: (r) => {
          this.bulkDone.set(true);
          this.err.set(
            `Added ${r.added} station(s).` +
              (r.skipped.length ? ` Skipped existing codes: ${r.skipped.join(', ')}` : ''),
          );
          this.bulk.set('');
          this.list.load();
        },
        error: (e) => {
          this.bulkDone.set(false);
          this.err.set(errMsg(e));
        },
      });
  }
}
