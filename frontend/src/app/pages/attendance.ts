import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, Attendance, Page, Shift, Station } from '../core/api';
import { Auth, errMsg } from '../core/auth';
import { Pick, PickOption } from '../shared/pick';
import { Column, DataTable } from '../shared/data-table';
import { ListState } from '../shared/list-state';
import { MASK, dmy, hhmm, inr } from '../shared/fmt';
import { ExportMenu } from '../shared/export-menu';
import { ExportFormat, exportDoc } from '../shared/export';
import { forkJoin, map, of } from 'rxjs';
import { DateRange, RangePicker } from '../shared/range-picker';

interface RegRow {
  id: number;
  emp_code: string;
  name: string;
  designation_name: string;
  per_day_salary: number;
  salary_type: string;
  status: string;
  present: number;
  marks: Record<string, Attendance>;
}
interface Register {
  days: string[];
  today: string;
  holidays: Record<string, string>;
  items: RegRow[];
  total: number;
  page: number;
  page_size: number;
}

const ym = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

@Component({
  selector: 'app-attendance',
  imports: [FormsModule, DataTable, ExportMenu, RangePicker, Pick],
  styleUrl: './attendance.scss',
  template: ` <div class="topline" [class.one]="tab() === 'register'">
      <div
        class="tl-scroll"
        #tl
        (scroll)="tlEnd.set(tl.scrollLeft + tl.clientWidth >= tl.scrollWidth - 4)"
      >
        <div class="head">
          <h2>Attendance</h2>
          <nav class="tabs">
            <a [class.on]="tab() === 'register'" (click)="tab.set('register')">Register</a>
            <a [class.on]="tab() === 'records'" (click)="openRecords()">Records</a>
          </nav>
        </div>
        @if (tab() === 'register') {
          <div class="filters">
            <input
              class="search"
              placeholder="Search employee name or code…"
              [ngModel]="q"
              (ngModelChange)="search($event)"
            />
            <input
              type="month"
              [ngModel]="month()"
              (ngModelChange)="setMonth($event)"
              [max]="thisMonth"
            />
            <span class="muted legend"
              ><span class="tick">✓</span> present · <span class="tick hd">½</span> half day ·
              <span class="tick ab">✗</span> absent · <span class="hday">H</span> holiday (tap a
              date) · <span class="dash">–</span> not marked</span
            >
          </div>
        }
      </div>
      @if (tab() === 'register') {
        <button
          type="button"
          class="tl-more"
          [class.gone]="tlEnd()"
          aria-label="Scroll right"
          (click)="tl.scrollBy({ left: 220, behavior: 'smooth' })"
        >
          →
        </button>
      }
    </div>

    @if (tab() === 'register') {
      <div class="reg-wrap">
        <table class="reg">
          <thead>
            <tr>
              <th class="name sortable" (click)="toggleSort('name')">
                Employee
                <span class="arrow on">{{
                  sort() === 'name' ? (order() === 'asc' ? '▲' : '▼') : ''
                }}</span>
              </th>
              <th class="tot code sortable" (click)="toggleSort('emp_code')">
                Code
                <span class="arrow on">{{
                  sort() === 'emp_code' ? (order() === 'asc' ? '▲' : '▼') : ''
                }}</span>
              </th>
              <th class="tot">Days</th>
              @for (d of days(); track d) {
                <th
                  class="day"
                  [class.today]="d === reg()?.today"
                  [class.sun]="isSun(d)"
                  [class.hol]="reg()?.holidays?.[d]"
                  [class.clk]="!auth.readOnly()"
                  (click)="openHoliday(d)"
                  [title]="reg()?.holidays?.[d] || 'Tap to set holiday'"
                >
                  <b>{{ +d.slice(8) }}</b><small>{{ reg()?.holidays?.[d] ? 'H' : wd(d) }}</small>
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (r of reg()?.items ?? []; track r.id) {
              <tr [class.inactive]="r.status !== 'active'">
                <td class="name">
                  <b>{{ r.name }}</b><small>{{ r.designation_name || 'No designation' }}</small>
                </td>
                <td class="tot code">{{ r.emp_code }}</td>
                <td class="tot">
                  <b>{{ r.present }}</b>
                </td>
                @for (d of days(); track d) {
                  @let m = r.marks[d];
                  <td
                    class="cell"
                    [class.future]="d > reg()!.today"
                    [class.today]="d === reg()!.today"
                    [class.hol]="reg()!.holidays?.[d]"
                  >
                    <button
                      type="button"
                      [disabled]="d > reg()!.today"
                      (click)="openMark(r, d)"
                      [attr.aria-label]="
                        r.name + ' ' + d + (m ? (m.absent ? ' absent' : ' present') : ' not marked')
                      "
                      [title]="
                        m?.absent
                          ? 'Absent'
                          : m
                            ? 'Present' +
                              (m.half_day ? ' (half day)' : '') +
                              (m.station_name ? ' · ' + m.station_name : '') +
                              (m.shift_type ? ' · Shift ' + m.shift_type : '') +
                              (m.check_in ? ' · ' + hhmm(m.check_in) + '–' + hhmm(m.check_out) : '')
                            : 'Mark present'
                      "
                    >
                      @if (m) {
                        <span
                          class="tick"
                          [class.ds]="m.extra_amount > 0"
                          [class.hd]="m.half_day"
                          [class.ab]="m.absent"
                          >{{ m.absent ? '✗' : m.half_day ? '½' : '✓' }}</span
                        >
                      } @else if (reg()!.holidays?.[d]) {
                        <span class="hday">H</span>
                      } @else {
                        <span class="dash">–</span>
                      }
                    </button>
                  </td>
                }
              </tr>
            } @empty {
              <tr>
                <td class="empty" [attr.colspan]="(reg()?.days?.length ?? 0) + 3">
                  @if (loading()) {
                    <span class="bf-loader sm"><i class="l"></i><i class="r"></i></span>
                  } @else {
                    No active employees. Add them in Details → Employees.
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div class="pager">
        <span class="muted">{{ from() }}–{{ to() }} of {{ reg()?.total ?? 0 }} employees</span>
        <label class="muted rows"
          >Rows
          <select
            [ngModel]="pageSize()"
            (ngModelChange)="pageSize.set(+$event); page.set(1); load()"
          >
            @for (s of [10, 25, 50, 100]; track s) {
              <option [ngValue]="s">{{ s }}</option>
            }
          </select></label
        >
        <button class="btn sm" [disabled]="page() <= 1" (click)="go(1)">«</button>
        <button class="btn sm" [disabled]="page() <= 1" (click)="go(page() - 1)">‹</button>
        <span>Page {{ page() }} / {{ pages() }}</span>
        <button class="btn sm" [disabled]="page() >= pages()" (click)="go(page() + 1)">›</button>
        <button class="btn sm" [disabled]="page() >= pages()" (click)="go(pages())">»</button>
      </div>
    } @else {
      <div class="fbar">
        <div class="fscroll">
          <input
            class="search"
            placeholder="Search employee…"
            [ngModel]="rq"
            (ngModelChange)="searchRecords($event)"
          />
          <select
            [ngModel]="rStation"
            (ngModelChange)="rStation = $event; records.setFilter({ station_id: $event })"
          >
            <option value="">All stations</option>
            @for (s of stations(); track s.id) {
              <option [value]="s.id">{{ s.name }} ({{ s.code }})</option>
            }
          </select>
          <select
            [ngModel]="rShift"
            (ngModelChange)="rShift = $event; records.setFilter({ shift_id: $event })"
          >
            <option value="">All shifts</option>
            @for (s of shifts(); track s.id) {
              <option [value]="s.id">{{ s.shift_type }} – {{ s.details }}</option>
            }
          </select>
          <app-range (changed)="setRecRange($event)" />
        </div>
        <span class="swipe-hint" aria-hidden="true">→</span>
        <div class="fend"><app-export-menu (chosen)="exportRecords($event)" /></div>
      </div>
      <app-data-table
        [columns]="recCols"
        [rows]="records.rows()"
        [total]="records.total()"
        [loading]="records.loading()"
        [page]="records.query().page"
        [pageSize]="records.query().page_size"
        [sort]="records.query().sort"
        [order]="records.query().order"
        (pageChange)="records.setPage($event)"
        (pageSizeChange)="records.setPageSize($event)"
        (sortChange)="records.setSort($event)"
      >
        <ng-template #actions let-r
          ><button
            class="btn ico i-edit sm"
            (click)="editRecord(r)"
            title="Edit"
            aria-label="Edit"
          ></button
        ></ng-template>
      </app-data-table>
    }

    @if (hol(); as h) {
      <div class="modal-bg" (click)="hol.set(null)">
        <div class="card modal sm hol-pop" (click)="$event.stopPropagation()">
          <button type="button" class="m-x" (click)="hol.set(null)" aria-label="Close">✕</button>
          <h3>🏖️ {{ dmy(h.date) }}</h3>
          @if (h.isHol) {
            <p class="muted">
              This day is a holiday: <b>{{ h.name }}</b>
            </p>
          } @else {
            <label
              >Holiday name<input [(ngModel)]="h.name" maxlength="80" placeholder="Holiday"
            /></label>
          }
          <div class="row end">
            <button type="button" class="btn" (click)="hol.set(null)">Cancel</button>
            @if (h.isHol) {
              <button type="button" class="btn danger" (click)="saveHoliday(false)">
                Remove holiday
              </button>
            } @else {
              <button type="button" class="btn primary" (click)="saveHoliday(true)">
                Set holiday
              </button>
            }
          </div>
        </div>
      </div>
    }
    @if (mark(); as f) {
      <div class="modal-bg" (click)="mark.set(null)">
        <form
          class="card modal sm"
          (click)="$event.stopPropagation()"
          (ngSubmit)="save()"
          #fm="ngForm"
        >
          <button
            type="button"
            class="m-x"
            (click)="mark.set(null)"
            aria-label="Close"
            title="Close"
          >
            ✕
          </button>
          <h3>{{ f.id ? 'Edit attendance' : 'Mark attendance' }}</h3>
          <p class="who-line">
            <b>{{ f.name }}</b> <span class="muted">· {{ f.emp_code }} · {{ dmy(f.date) }}</span>
          </p>
          <div class="seg4" role="radiogroup" aria-label="Attendance status">
            @for (o of statusOpts; track o.v) {
              <label class="s4 {{ o.v }}" [class.on]="f.status === o.v" [title]="o.hint">
                <input type="radio" name="status" [value]="o.v" [(ngModel)]="f.status" />
                <i aria-hidden="true">{{ o.icon }}</i>{{ o.label }}
              </label>
            }
          </div>
          @if (f.status === 'present' || f.status === 'half') {
            <div class="row two">
              <label class="grow"
                >Station <small class="opt">optional</small
                ><select name="st" [(ngModel)]="f.station_id">
                  <option [ngValue]="null">Choose station</option>
                  @for (o of stationOpts(); track o.value) {
                    <option [ngValue]="o.value">
                      {{ o.label }}{{ o.sub ? ' (' + o.sub + ')' : '' }}
                    </option>
                  }
                </select></label
              >
              <label class="grow"
                >Shift <small class="opt">optional</small
                ><select name="sh" [(ngModel)]="f.shift_id">
                  <option [ngValue]="null">Choose shift</option>
                  @for (o of shiftOpts(); track o.value) {
                    <option [ngValue]="o.value">{{ o.label }}</option>
                  }
                </select></label
              >
            </div>
            <div class="row two">
              <label class="grow"
                >Check in <small class="opt">optional</small
                ><input name="ci" type="time" [(ngModel)]="f.check_in"
              /></label>
              <label class="grow"
                >Check out <small class="opt">optional</small
                ><input name="co" type="time" [(ngModel)]="f.check_out"
              /></label>
            </div>
            @if (f.monthly) {
              <label
                >Salary<input
                  name="pds"
                  value="Monthly fixed salary (not per day)"
                  readonly
                  class="ro"
                  tabindex="-1"
              /></label>
            } @else {
              <label
                >Per day salary<input
                  name="pds"
                  [value]="inr(f.per_day_salary)"
                  readonly
                  class="ro"
                  tabindex="-1"
              /></label>
            }
            @if (extraShift(f)) {
              <label
                >Extra amount (₹) – optional<input
                  name="xa"
                  type="number"
                  min="0"
                  step="1"
                  [(ngModel)]="f.extra_amount"
                  placeholder="e.g. 500"
              /></label>
              <div class="total">
                Day's pay: {{ inr(f.per_day_salary * (f.status === 'half' ? 0.5 : 1)) }} +
                {{ inr(+f.extra_amount || 0) }} = <b>{{ inr(payFor(f)) }}</b>
              </div>
            }
          }
          @if (err()) {
            <div class="alert err">{{ err() }}</div>
          }
          <div class="row end">
            <span class="grow"></span>
            <button type="button" class="btn" (click)="mark.set(null)">Cancel</button>
            <button class="btn primary" [disabled]="fm.invalid || saving()">Save</button>
          </div>
        </form>
      </div>
    }`,
})
export class AttendancePage {
  private api = inject(Api);
  auth = inject(Auth);
  inr = inr;
  dmy = dmy;
  hhmm = hhmm;
  thisMonth = ym();
  tab = signal<'register' | 'records'>('register');

  // Register state
  month = signal(ym());
  q = '';
  sort = signal<'name' | 'emp_code'>('name');
  order = signal<'asc' | 'desc'>('asc');
  page = signal(1);
  pageSize = signal(25);
  reg = signal<Register | null>(null);
  loading = signal(false);
  pages = computed(() => Math.max(1, Math.ceil((this.reg()?.total ?? 0) / this.pageSize())));
  from = computed(() => ((this.reg()?.total ?? 0) ? (this.page() - 1) * this.pageSize() + 1 : 0));
  to = computed(() => Math.min(this.page() * this.pageSize(), this.reg()?.total ?? 0));

  stations = signal<Station[]>([]);
  shifts = signal<Shift[]>([]);
  mark = signal<any>(null);
  err = signal('');
  saving = signal(false);
  private timer: any;

  // Records (list view, always newest first by default)
  rq = '';
  rStation = '';
  rShift = '';
  rFrom = '';
  rTo = '';
  records = new ListState<Attendance>((q) => this.api.get<Page<Attendance>>('/attendance', q), {
    sort: 'date',
    order: 'desc',
  });
  recCols: Column[] = [
    {
      key: 'employee_name',
      label: 'Employee',
      sortable: true,
      format: (r) => r.employee_name,
      card: (r) => `${r.employee_name} · ${dmy(r.date)}`,
    },
    { key: 'date', label: 'Date', sortable: true, format: (r) => dmy(r.date) },
    { key: 'designation_name', label: 'Designation', format: (r) => r.designation_name || '—' },
    {
      key: 'station_name',
      label: 'Station',
      sortable: true,
      format: (r) => (r.station_name ? `${r.station_name} (${r.station_code})` : '—'),
    },
    {
      key: 'shift_type',
      label: 'Shift',
      sortable: true,
      format: (r) =>
        r.shift_type ? `${r.shift_type} – ${r.shift_details}` : r.half_day ? 'Half day' : '—',
    },
    { key: 'check_in', label: 'In', sortable: true, format: (r) => hhmm(r.check_in) },
    { key: 'check_out', label: 'Out', sortable: true, format: (r) => hhmm(r.check_out) },
    { key: 'per_day_salary', label: 'Per Day', align: 'right', format: () => MASK },
    {
      key: 'extra_amount',
      label: 'Extra',
      align: 'right',
      format: (r) => (r.extra_amount ? inr(r.extra_amount) : '—'),
    },
    { key: 'amount', label: 'Day Pay', align: 'right', format: () => MASK },
    {
      key: 'status',
      label: 'Status',
      format: (r) => (r.absent ? 'Absent' : r.half_day ? 'Half day' : 'Present'),
      cls: (r) => 'badge ' + (r.absent ? 'b-absent' : r.half_day ? 'b-half' : 'b-present'),
    },
    {
      key: 'paid',
      label: 'Salary',
      format: (r) => (r.paid ? '✔ Paid' : 'Unpaid'),
      cls: (r) => `badge ${r.paid ? 'b-paid' : 'b-generated'}`,
    },
  ];

  constructor() {
    this.load();
    this.api.get<Station[]>('/stations/options').subscribe((s) => this.stations.set(s));
    this.api.get<Shift[]>('/shifts/options').subscribe((s) => this.shifts.set(s));
  }

  /** Day columns in calendar order: 1, 2, 3 … (server sends newest first). */
  days = computed(() => [...(this.reg()?.days ?? [])].reverse());
  /** One-line bar scrolled to its end → hide the → button. */
  tlEnd = signal(false);
  /** Open the sheet with today's column in view (earlier days to its left). */
  private scrollToToday() {
    const wrap = document.querySelector('.reg-wrap') as HTMLElement | null;
    const th = wrap?.querySelector('th.today') as HTMLElement | null;
    if (wrap && th)
      wrap.scrollLeft = Math.max(0, th.offsetLeft + th.offsetWidth - wrap.clientWidth + 24);
  }

  load() {
    this.loading.set(true);
    this.api
      .get<Register>('/attendance/register', {
        month: this.month(),
        q: this.q,
        sort: this.sort(),
        order: this.order(),
        page: this.page(),
        page_size: this.pageSize(),
      })
      .subscribe({
        next: (r) => {
          this.reg.set(r);
          this.loading.set(false);
          setTimeout(() => this.scrollToToday());
        },
        error: () => this.loading.set(false),
      });
  }
  go(p: number) {
    this.page.set(p);
    this.load();
  }
  setMonth(m: string) {
    if (m) {
      this.month.set(m);
      this.page.set(1);
      this.load();
    }
  }
  search(v: string) {
    this.q = v;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.page.set(1);
      this.load();
    }, 300);
  }
  toggleSort(k: 'name' | 'emp_code') {
    this.order.set(this.sort() === k && this.order() === 'asc' ? 'desc' : 'asc');
    this.sort.set(k);
    this.page.set(1);
    this.load();
  }
  wd(d: string) {
    return new Date(d + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short' });
  }
  isSun(d: string) {
    return new Date(d + 'T00:00').getDay() === 0;
  }

  stationOpts = computed<PickOption[]>(() =>
    this.stations().map((s) => ({ value: s.id, label: s.name, sub: s.code })),
  );
  shiftOpts = computed<PickOption[]>(() =>
    this.shifts().map((s) => ({ value: s.id, label: `${s.shift_type} – ${s.details}` })),
  );
  shiftOf(f: any) {
    return this.shifts().find((x) => x.id === f.shift_id);
  }
  extraShift(_f: any) {
    return true;
  } // extra amount allowed on any day
  /** Day's pay = per-day salary + optional extra (any shift). */
  statusOpts = [
    { v: 'present', icon: '✓', label: 'Present', hint: 'Full day' },
    { v: 'half', icon: '½', label: 'Half day', hint: '½ pay' },
    { v: 'absent', icon: '✗', label: 'Absent', hint: 'No pay' },
    { v: 'clear', icon: '–', label: 'Clear', hint: 'Not marked (default)' },
  ];
  hol = signal<{ date: string; name: string; isHol: boolean } | null>(null);
  openHoliday(d: string) {
    if (this.auth.readOnly()) return;
    const n = this.reg()?.holidays?.[d];
    this.hol.set({ date: d, name: n || 'Holiday', isHol: !!n });
  }
  saveHoliday(on: boolean) {
    const h = this.hol();
    if (!h) return;
    const req = on
      ? this.api.post('/holidays', { date: h.date, name: h.name || 'Holiday' })
      : this.api.delete(`/holidays/${h.date}`);
    req.subscribe(() => {
      this.hol.set(null);
      this.load();
    });
  }
  payFor(f: any) {
    return f.per_day_salary * (f.status === 'half' ? 0.5 : 1) + (+f.extra_amount || 0);
  }

  openMark(r: RegRow, date: string) {
    const m = r.marks[date];
    if (this.auth.readOnly()) return; // view-only login
    this.err.set('');
    this.mark.set({
      id: m?.id,
      employee_id: r.id,
      name: r.name,
      emp_code: r.emp_code,
      date,
      status: m?.absent ? 'absent' : m?.half_day ? 'half' : 'present',
      station_id: m?.station_id ?? null,
      shift_id: m?.shift_id ?? null,
      check_in: hhmm(m?.check_in, ''),
      check_out: hhmm(m?.check_out, ''),
      extra_amount: m?.extra_amount || null,
      per_day_salary: r.salary_type === 'monthly' ? 0 : (m?.per_day_salary ?? r.per_day_salary),
      monthly: r.salary_type === 'monthly',
    });
  }
  editRecord(a: Attendance) {
    this.err.set('');
    this.mark.set({
      id: a.id,
      employee_id: a.employee_id,
      name: a.employee_name,
      emp_code: a.emp_code,
      date: a.date,
      status: a.absent ? 'absent' : a.half_day ? 'half' : 'present',
      station_id: a.station_id,
      shift_id: a.shift_id,
      check_in: hhmm(a.check_in, ''),
      check_out: hhmm(a.check_out, ''),
      extra_amount: a.extra_amount || null,
      per_day_salary: a.per_day_salary,
    });
  }

  private refresh() {
    this.tab() === 'register' ? this.load() : this.records.load();
  }

  save() {
    const f = this.mark();
    if (f.status === 'clear') {
      // back to the default "–" (not marked)
      if (!f.id) return this.mark.set(null);
      return this.unmark(f, false);
    }
    this.saving.set(true);
    this.api
      .post('/attendance', {
        employee_id: f.employee_id,
        date: f.date,
        station_id: f.station_id ?? null,
        shift_id: f.shift_id ?? null,
        half_day: f.status === 'half',
        absent: f.status === 'absent',
        check_in: f.check_in || null,
        check_out: f.check_out || null,
        extra_amount: this.extraShift(f) ? +f.extra_amount || 0 : 0,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.mark.set(null);
          this.refresh();
        },
        error: (e) => {
          this.saving.set(false);
          this.err.set(errMsg(e));
        },
      });
  }
  unmark(f: any, ask = true) {
    if (ask && !confirm(`Remove ${f.name}'s attendance on ${dmy(f.date)}?`)) return;
    this.api.delete(`/attendance/${f.id}`).subscribe({
      next: () => {
        this.mark.set(null);
        this.refresh();
      },
      error: (e) => this.err.set(errMsg(e)),
    });
  }

  /** Export every record matching the current filters (all pages), newest first. Salary shown in full here. */
  exportRecords(fmt: ExportFormat) {
    const q = { ...this.records.query(), page: 1, page_size: 100 };
    this.api.get<Page<Attendance>>('/attendance', q).subscribe((first) => {
      const pages = Math.ceil(first.total / 100);
      const rest = Array.from({ length: Math.max(0, pages - 1) }, (_, i) =>
        this.api
          .get<Page<Attendance>>('/attendance', { ...q, page: i + 2 })
          .pipe(map((p) => p.items)),
      );
      (rest.length ? forkJoin(rest) : of([] as Attendance[][])).subscribe((more) => {
        const all = [first.items, ...more].flat();
        exportDoc(fmt, {
          filename: `attendance_records_${new Date().toISOString().slice(0, 10)}`,
          title: 'Attendance Records',
          subtitle: this.rLabel || 'All dates',
          headers: [
            'Date',
            'Employee',
            'Designation',
            'Station',
            'Shift',
            'In',
            'Out',
            'Per Day',
            'Extra',
            'Day Pay',
          ],
          numeric: [7, 8, 9],
          rows: all.map((a) => [
            dmy(a.date),
            a.employee_name,
            a.designation_name || '',
            a.station_name ? `${a.station_name} (${a.station_code})` : '',
            a.shift_details,
            hhmm(a.check_in, ''),
            hhmm(a.check_out, ''),
            inr(a.per_day_salary),
            a.extra_amount ? inr(a.extra_amount) : '',
            inr(a.amount),
          ]),
        });
      });
    });
  }

  openRecords() {
    this.tab.set('records');
  }
  rLabel = '';
  setRecRange(r: DateRange) {
    this.rFrom = r.from;
    this.rTo = r.to;
    this.rLabel = r.label;
    this.records.setFilter({ date_from: r.from, date_to: r.to });
  }
  searchRecords(v: string) {
    this.rq = v;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.records.setFilter({ q: v }), 300);
  }
}
