import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, Page, WorkLog } from '../core/api';
import { Auth, errMsg } from '../core/auth';
import { Pick, PickOption } from '../shared/pick';
import { Column, DataTable } from '../shared/data-table';
import { ListState } from '../shared/list-state';
import { DateRange, RangePicker } from '../shared/range-picker';
import { dmy } from '../shared/fmt';
import { ExportMenu } from '../shared/export-menu';
import { ExportFormat } from '../shared/export';
import { exportWorkLogs } from '../shared/report-exports';

interface Opt {
  id: number;
  name: string;
  code?: string;
  emp_code?: string;
  designation?: string;
}

@Component({
  selector: 'app-work-done',
  imports: [FormsModule, DataTable, RangePicker, ExportMenu, Pick],
  template: ` <div class="head">
      <h2>Work Done</h2>
      <button class="btn i-add primary" (click)="open()">Add Work Done</button>
    </div>
    <div class="filters">
      <input
        class="search"
        placeholder="Search work or employee…"
        [ngModel]="q"
        (ngModelChange)="search($event)"
      />
      <select
        [ngModel]="station"
        (ngModelChange)="station = $event; list.setFilter({ station_id: $event })"
      >
        <option value="">All stations</option>
        @for (s of stations(); track s.id) {
          <option [value]="s.id">{{ s.name }} ({{ s.code }})</option>
        }
      </select>
      <app-range (changed)="setRange($event)" />
      <span class="grow"></span>
      <app-export-menu (chosen)="export($event)" />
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
        @if (r.can_edit) {
          <button
            class="btn ico i-edit sm"
            (click)="open(r)"
            title="Edit"
            aria-label="Edit"
          ></button>
        }
        @if (auth.isSuper()) {
          <button
            class="btn ico i-del sm danger"
            (click)="remove(r)"
            title="Delete"
            aria-label="Delete"
          ></button>
        }
      </ng-template>
    </app-data-table>

    @if (form(); as f) {
      <div class="modal-bg" (click)="form.set(null)">
        <form
          class="card modal"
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
          <h3>{{ f.id ? 'Edit' : 'Add' }} Work Done</h3>
          <div class="row two">
            <label class="grow"
              >Date *<input name="date" type="date" [(ngModel)]="f.date" [max]="today" required
            /></label>
            @if (admin()) {
              <label class="grow"
                >Employee<app-pick
                  name="emp"
                  [(ngModel)]="f.employee_id"
                  [options]="empOpts()"
                  placeholder="Me / not specific"
              /></label>
            }
          </div>
          <div class="st-pick">
            <div class="st-head">
              <b>Station(s) *</b>
              <label class="chk all"
                ><input type="checkbox" name="all" [(ngModel)]="f.all_stations" /> All
                stations</label
              >
            </div>
            @if (!f.all_stations) {
              <app-pick
                name="stadd"
                [ngModel]="null"
                (ngModelChange)="addStationId(f, $event)"
                [options]="stOpts(f)"
                [keepValue]="false"
                [clearable]="false"
                [placeholder]="
                  f.station_ids.length ? '+ Add another station' : 'Search & choose station'
                "
              />
              @if (f.station_ids.length) {
                <div class="st-list">
                  @for (id of f.station_ids; track id) {
                    <span class="st on"
                      >{{ stName(id) }}
                      <button
                        type="button"
                        class="x"
                        (click)="toggleStation(f, id)"
                        title="Remove"
                        aria-label="Remove"
                      >
                        ✕
                      </button></span
                    >
                  }
                </div>
              }
            }
          </div>
          <label
            >What was done today? *<textarea
              name="content"
              rows="3"
              [(ngModel)]="f.content"
              required
              minlength="3"
              maxlength="5000"
              placeholder="e.g. Replaced 2 CCTV cameras at platform 1, checked AFC gate 4…"
            ></textarea>
          </label>
          @if (err()) {
            <div class="alert err">{{ err() }}</div>
          }
          <div class="row end">
            <button type="button" class="btn" (click)="form.set(null)">Cancel</button>
            <button
              class="btn primary"
              [disabled]="fm.invalid || (!f.all_stations && !f.station_ids.length) || busy()"
            >
              Save
            </button>
          </div>
        </form>
      </div>
    }`,
  styles: [
    `
      .st-pick {
        margin: 0.2rem 0 0.6rem;
        padding: 0.6rem 0.7rem;
        border: 1px solid var(--line);
        border-radius: 12px;
        background: var(--soft);
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
      }
      .row.two {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.5rem;
        margin-bottom: 0.5rem;
      }
      .row.two > label {
        min-width: 0;
      }
      @media (max-width: 640px) {
        .row.two {
          grid-template-columns: 1fr;
        }
      }
      .st-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .all {
        font-weight: 600;
        color: var(--brand);
      }
      .st-list {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
        max-height: 180px;
        overflow-y: auto;
      }
      .st {
        border: 1px solid var(--line);
        background: var(--card);
        color: var(--text);
        border-radius: 999px;
        padding: 0.4rem 0.8rem;
        font: inherit;
        font-size: 0.85rem;
        cursor: pointer;
      }
      .st small {
        color: var(--muted);
      }
      .st.on {
        background: var(--brand);
        border-color: var(--brand);
        color: #fff;
      }
      .st.on small {
        color: #e0e7ff;
      }
      .st .x {
        border: 0;
        background: transparent;
        color: inherit;
        cursor: pointer;
        padding: 0 0 0 0.3rem;
        font-size: 0.8rem;
      }
      textarea {
        min-height: 110px;
      }
      :host ::ng-deep td .wrap-text {
        white-space: normal;
        display: block;
        max-width: 520px;
      }
    `,
  ],
})
export class WorkDone {
  private api = inject(Api);
  auth = inject(Auth);
  today = new Date().toISOString().slice(0, 10);
  q = '';
  station = '';
  stations = signal<Opt[]>([]);
  employees = signal<Opt[]>([]);
  admin = signal(false);
  form = signal<any>(null);
  stq = signal('');
  err = signal('');
  busy = signal(false);
  range: DateRange | null = null;
  private timer: any;

  list = new ListState<WorkLog>((q) => this.api.get<Page<WorkLog>>('/worklog', q), {
    sort: 'date',
    order: 'desc',
  });
  cols: Column[] = [
    { key: 'date', label: 'Date', sortable: true, format: (r) => dmy(r.date) },
    {
      key: 'employee_name',
      label: 'Employee',
      sortable: true,
      format: (r) => r.employee_name || '—',
    },
    { key: 'stations', label: 'Station(s)', format: (r) => r.stations.join(', ') },
    { key: 'content', label: 'Work Done', format: (r) => r.content, cls: () => 'wrap-text' },
  ];
  shownStations = computed(() => {
    const t = this.stq().toLowerCase();
    return this.stations().filter(
      (s) => !t || s.name.toLowerCase().includes(t) || (s.code ?? '').toLowerCase().includes(t),
    );
  });

  constructor() {
    this.api
      .get<{ stations: Opt[]; employees: Opt[]; admin: boolean }>('/worklog/options')
      .subscribe((o) => {
        this.stations.set(o.stations);
        this.employees.set(o.employees);
        this.admin.set(o.admin);
      });
  }
  setRange(r: DateRange) {
    this.range = r;
    this.list.setFilter({ date_from: r.from, date_to: r.to });
  }
  search(v: string) {
    this.q = v;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.list.setFilter({ q: v }), 300);
  }
  open(w?: WorkLog) {
    this.err.set('');
    this.stq.set('');
    this.form.set(
      w
        ? { ...w, station_ids: [...w.station_ids] }
        : {
            date: this.today,
            employee_id: null,
            content: '',
            station_ids: [],
            all_stations: false,
          },
    );
  }
  empOpts = computed<PickOption[]>(() =>
    this.employees().map((e) => ({ value: e.id, label: e.name, sub: e.designation || e.emp_code })),
  );
  stOpts(f: any): PickOption[] {
    return this.stations()
      .filter((s) => !f.station_ids.includes(s.id))
      .map((s) => ({ value: s.id, label: s.name, sub: s.code }));
  }
  addStationId(f: any, id: number | null) {
    if (id && !f.station_ids.includes(id)) f.station_ids = [...f.station_ids, id];
  }
  addStation(f: any, el: HTMLSelectElement) {
    const id = +el.value;
    el.value = '';
    if (id && !f.station_ids.includes(id)) f.station_ids = [...f.station_ids, id];
  }
  stName(id: number) {
    const s = this.stations().find((x) => x.id === id);
    return s ? s.name : '#' + id;
  }
  toggleStation(f: any, id: number) {
    f.station_ids = f.station_ids.includes(id)
      ? f.station_ids.filter((x: number) => x !== id)
      : [...f.station_ids, id];
  }
  save() {
    const f = this.form();
    this.busy.set(true);
    const body = {
      date: f.date,
      employee_id: f.employee_id ?? null,
      content: f.content.trim(),
      station_ids: f.all_stations ? [] : f.station_ids,
      all_stations: !!f.all_stations,
    };
    (f.id ? this.api.put(`/worklog/${f.id}`, body) : this.api.post('/worklog', body)).subscribe({
      next: () => {
        this.busy.set(false);
        this.form.set(null);
        this.list.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.err.set(errMsg(e));
      },
    });
  }
  remove(w: WorkLog) {
    if (!confirm(`Delete the work report of ${dmy(w.date)}?`)) return;
    this.api
      .delete(`/worklog/${w.id}`)
      .subscribe({ next: () => this.list.load(), error: () => {} });
  }
  export(fmt: ExportFormat) {
    exportWorkLogs(this.api, { ...this.list.query() }, this.range?.label ?? 'All dates', fmt);
  }
}
