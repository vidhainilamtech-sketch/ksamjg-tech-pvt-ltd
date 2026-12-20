import { HeightVar } from '../shared/height-var';
import { of } from 'rxjs';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, Page, Salary } from '../core/api';
import { Auth, errMsg } from '../core/auth';
import { Pick, PickOption } from '../shared/pick';
import { Column, DataTable } from '../shared/data-table';
import { ListState } from '../shared/list-state';
import { MASK, MONTHS, STATUS_LABEL, badge, dmy, inr } from '../shared/fmt';
import { ExportMenu } from '../shared/export-menu';
import { ExportFormat, exportDoc } from '../shared/export';
import { exportMonthSheet } from '../shared/month-sheet';

const isoD = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

@Component({
  selector: 'app-salary',
  imports: [DataTable, FormsModule, ExportMenu, Pick, HeightVar],
  template: ` <div class="head"><h2>Salary</h2></div>

    <div class="card paybar fbar" heightVar="--paybar-h">
      <div class="fscroll">
        <label class="dl"
          ><span>From</span
          ><input
            type="date"
            [ngModel]="dFrom()"
            (ngModelChange)="dFrom.set($event)"
            [max]="dTo()"
            aria-label="From date"
        /></label>
        <label class="dl"
          ><span>To</span
          ><input
            type="date"
            [ngModel]="dTo()"
            (ngModelChange)="dTo.set($event)"
            [min]="dFrom()"
            aria-label="To date"
        /></label>
        <span class="days-pill">{{ rangeLabel() }}</span>
        <button
          type="button"
          class="btn primary go"
          (click)="go()"
          [disabled]="busy() || draftDays() < 1"
          title="Show salary for these dates (works it out from attendance)"
        >
          {{ busy() ? '⏳' : '🚀 Go' }}
        </button>
        <button type="button" class="btn adv-btn" (click)="openAdv()">💵 Advances</button>
      </div>
      <span class="swipe-hint" aria-hidden="true">→</span>
      <div class="fend">
        <app-export-menu [sheet]="true" (chosen)="export($event)" (sheetChosen)="sheet($event)" />
      </div>
    </div>
    @if (msg()) {
      <div class="alert" [class.err]="msgErr()">{{ msg() }}</div>
    }

    @if (!loaded()) {
      <div class="card start">
        <div class="big">📅 ➜ 🚀</div>
        <p>
          Choose <b>From</b> and <b>To</b> dates above, then tap <b>🚀 Go</b> to see the salary.
        </p>
      </div>
    } @else {
      <div class="tiles">
        <div class="tile">
          <small>Employees</small><b>{{ sum().count }}</b>
        </div>
        <div class="tile ok">
          <small>Total net pay</small><b>{{ m(sum().net) }}</b>
        </div>
        <div class="tile">
          <small>Paid</small><b>{{ sum().paid }}</b>
        </div>
        <div class="tile warn">
          <small>Pending</small><b>{{ sum().pending }}</b>
        </div>
      </div>

      <div class="filters">
        <input
          class="search"
          placeholder="Search employee…"
          [ngModel]="q"
          (ngModelChange)="search($event)"
        />
        <select
          [ngModel]="status"
          (ngModelChange)="status = $event; list.setFilter({ status: $event })"
        >
          <option value="">All status</option>
          <option value="generated">Pending</option>
          <option value="paid">Paid</option>
        </select>
        <button
          type="button"
          class="eye-tg"
          (click)="show.set(!show())"
          [attr.aria-pressed]="show()"
          [title]="show() ? 'Hide amounts' : 'Show amounts'"
        >
          {{ show() ? '🙈 Hide ₹' : '👁 Show ₹' }}
        </button>
        <span class="grow"></span>
        <details class="how">
          <summary>ⓘ How is salary calculated?</summary>
          <p>
            <b>Day salary:</b> per-day salary × days present + double-shift extras. e.g. 9 × ₹1,000
            + (₹1,000 + ₹500) = ₹10,500.
          </p>
          <p><b>Monthly fixed:</b> the fixed monthly salary + any double-shift extras.</p>
          <p>
            Then + allowances − deductions = <b>net pay</b>. Any advance is taken off too. Paid
            salaries can still be edited.
          </p>
        </details>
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
          <button
            class="btn sm i-edit"
            (click)="edit.set({ ...r, _earned: r.earned })"
            title="Edit salary, allowances, deductions"
            aria-label="Edit"
          ></button>
          @if (r.status !== 'paid') {
            <button class="btn sm pay" (click)="markPaid(r)">✔ Paid</button>
            @if (auth.isSuper()) {
              <button
                class="btn ico i-del sm danger"
                (click)="remove(r)"
                title="Remove"
                aria-label="Remove"
              ></button>
            }
          } @else {
            <span class="badge b-present">✔ Paid</span>
            <button class="btn sm unpay" (click)="markUnpaid(r)" title="Change back to unpaid">
              ↩ Unpaid
            </button>
          }
        </ng-template>
      </app-data-table>
      @if (!list.loading() && !list.total()) {
        <p class="muted hint">No salary for {{ label() }}. 🤷</p>
      }
    }

    @if (edit(); as e) {
      <div class="modal-bg" (click)="edit.set(null)">
        <form class="card modal sm" (click)="$event.stopPropagation()" (ngSubmit)="saveAdj()">
          <button
            type="button"
            class="m-x"
            (click)="edit.set(null)"
            aria-label="Close"
            title="Close"
          >
            ✕
          </button>
          <h3>
            Edit salary
            @if (e.status === 'paid') {
              <span class="badge b-present">Paid</span>
            }
          </h3>
          <p class="muted">{{ e.employee_name }} · {{ dmy(e.date_from) }} – {{ dmy(e.date_to) }}</p>
          <table class="mini">
            <tbody>
              <tr>
                <td>Days present</td>
                <td>{{ e.days_present }}</td>
              </tr>
            </tbody>
          </table>
          <label
            >Salary (₹) – edit if needed<input
              name="earned"
              type="number"
              min="0"
              [(ngModel)]="e.earned"
          /></label>
          <div class="row">
            <label class="grow"
              >Allowances (₹)<input name="a" type="number" min="0" [(ngModel)]="e.allowances"
            /></label>
            <label class="grow"
              >Deductions (₹)<input name="d" type="number" min="0" [(ngModel)]="e.deductions"
            /></label>
          </div>
          @if (e.advance) {
            <div class="advline">
              💵 Advance taken off: <b>− {{ inr(e.advance) }}</b>
            </div>
          }
          <div class="net">
            Net pay <b>{{ inr(+e.earned + +e.allowances - +e.deductions - (e.advance || 0)) }}</b>
          </div>
          <div class="row end">
            <button type="button" class="btn" (click)="edit.set(null)">Cancel</button
            ><button class="btn primary">Save</button>
          </div>
        </form>
      </div>
    }

    @if (adv(); as a) {
      <div class="modal-bg" (click)="adv.set(null)">
        <div class="card modal md" (click)="$event.stopPropagation()">
          <button
            type="button"
            class="m-x"
            (click)="adv.set(null)"
            aria-label="Close"
            title="Close"
          >
            ✕
          </button>
          <h3>💵 Advances</h3>
          <p class="muted">An advance is taken off the employee's next salary automatically.</p>
          <form class="advform" (ngSubmit)="addAdv()" #af="ngForm">
            <app-pick
              class="ae"
              name="ae"
              [(ngModel)]="a.employee_id"
              (ngModelChange)="loadAdv()"
              [options]="empOpts()"
              placeholder="Type employee name…"
            />
            <input name="ad" type="date" [(ngModel)]="a.date" required />
            <input
              name="aa"
              type="number"
              min="1"
              [(ngModel)]="a.amount"
              placeholder="Amount ₹"
              required
            />
            <input name="an" [(ngModel)]="a.note" maxlength="255" placeholder="Note (optional)" />
            <button class="btn primary" [disabled]="!a.employee_id || !(+a.amount > 0) || !a.date">
              ＋ Add
            </button>
          </form>
          <div class="advlist">
            @for (x of advList(); track x.id) {
              <div class="advrow">
                <div>
                  <b>{{ x.employee_name }}</b> · {{ dmy(x.date) }}<small>{{ x.note }}</small>
                </div>
                <div class="r">
                  <b>{{ inr(x.amount) }}</b>
                  <small [class.ok]="x.recovered_in">{{
                    x.recovered_in ? '✔ Taken off ' + x.recovered_in : '⏳ To take off next salary'
                  }}</small>
                </div>
                <button
                  class="btn ico i-del sm danger"
                  (click)="delAdv(x)"
                  title="Delete"
                  aria-label="Delete"
                ></button>
              </div>
            } @empty {
              <p class="muted center">No advances yet.</p>
            }
          </div>
          <div class="row end"><button class="btn" (click)="adv.set(null)">Close</button></div>
        </div>
      </div>
    }`,
  styles: [
    `
      .adv-btn {
        font-weight: 600;
      }
      .btn.unpay {
        color: #b45309;
        background: #fffbeb;
        border-color: #fde68a;
      }
      @media (max-width: 640px) {
        .days-pill,
        .quick,
        .showing {
          display: none !important;
        }
        .row1 {
          gap: 0.5rem;
        }
        .tools {
          width: 100%;
          justify-content: flex-end;
        }
        .tools .btn,
        .tools ::ng-deep .xm > .btn {
          padding: 0.4rem 0.7rem;
          font-size: 0.8rem;
        }
        .go {
          padding: 0.45rem 0.9rem !important;
        }
      }
      .advline {
        display: flex;
        justify-content: space-between;
        padding: 0.5rem 0.2rem;
        color: #b45309;
      }
      .advform {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.5rem;
        margin: 0.6rem 0 0.8rem;
        padding: 0.7rem;
        background: var(--soft);
        border-radius: 12px;
      }
      .advform .ae,
      .advform input[name='an'] {
        grid-column: 1 / -1;
      }
      .advform button {
        grid-column: 1 / -1;
      }
      .advlist {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        max-height: 50vh;
        overflow-y: auto;
      }
      .advrow {
        display: flex;
        align-items: center;
        gap: 0.7rem;
        padding: 0.7rem 0.8rem;
        border: 1px solid var(--line);
        border-radius: 12px;
        background: var(--card);
        box-shadow: 0 1px 3px #0000000d;
      }
      .advrow > div:first-child {
        flex: 1;
        min-width: 0;
      }
      .advrow small {
        display: block;
        color: var(--muted);
        font-size: 0.75rem;
      }
      .advrow .r {
        text-align: right;
      }
      .advrow small.ok {
        color: #047857;
      }
      .center {
        text-align: center;
      }

      .paybar {
        padding: 0.7rem 0.9rem;
        align-items: flex-end;
      }
      .paybar .fscroll {
        align-items: flex-end;
      }
      .dl {
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
        font-size: 0.78rem;
        font-weight: 600;
        color: var(--muted);
      }
      @media (max-width: 640px) {
        .paybar {
          padding: 0.5rem 0.6rem;
          margin-bottom: 0.6rem;
        }
        .dl span {
          display: none;
        }
        .dl input {
          width: 128px;
        }
      }
      .tools {
        display: flex;
        gap: 0.5rem;
        align-items: flex-end;
        margin-left: auto;
      }
      .row1 {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 0.6rem 1rem;
      }
      .dates label {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
      }
      .quick {
        padding-bottom: 4px;
      }
      .grow {
        flex: 1;
      }
      .dates {
        display: flex;
        gap: 0.6rem;
        align-items: flex-end;
        flex-wrap: wrap;
      }
      .days-pill {
        padding: 0.45rem 0.8rem;
        border-radius: 999px;
        background: var(--brand-50);
        color: var(--brand);
        font-weight: 700;
        font-size: 0.85rem;
        margin-bottom: 4px;
      }
      .quick {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
      }
      .qb {
        border: 1px solid var(--line);
        background: var(--soft);
        color: var(--text2);
        border-radius: 999px;
        padding: 0.4rem 0.75rem;
        font: inherit;
        font-size: 0.8rem;
        font-weight: 600;
        cursor: pointer;
      }
      .qb:hover {
        border-color: var(--brand);
        color: var(--brand);
      }
      .acts {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem;
        padding-top: 0.9rem;
        border-top: 1px solid var(--line);
      }
      .how {
        font-size: 0.85rem;
        color: var(--muted);
        max-width: 460px;
      }
      .how summary {
        cursor: pointer;
        font-weight: 600;
        color: var(--brand);
        list-style: none;
        padding: 0.5rem 0;
      }
      .how p {
        margin: 0.35rem 0;
      }
      .btn.pay {
        color: #047857;
        background: #ecfdf5;
        border-color: #d1fae5;
      }
      .net {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 0.8rem 1rem;
        border-radius: 12px;
        background: var(--brand-50);
      }
      .net b {
        font-size: 1.25rem;
        color: var(--brand);
      }
      .hint {
        text-align: center;
        margin-top: 1rem;
      }
      .start {
        text-align: center;
        padding: 2.2rem 1rem;
        color: var(--muted);
      }
      .start .big {
        font-size: 2.2rem;
        margin-bottom: 0.5rem;
        animation: bob 2s ease-in-out infinite;
      }
      @keyframes bob {
        50% {
          transform: translateY(-6px);
        }
      }
      .go {
        padding-inline: 1.3rem;
        font-weight: 700;
      }
      .showing {
        font-size: 0.85rem;
      }
      @media (max-width: 640px) {
        .grow {
          display: none;
        }
        .acts > * {
          flex: 1 1 auto;
        }
        .gen {
          width: 100%;
        }
        .dates {
          width: 100%;
        }
        .dates label {
          flex: 1 1 130px;
        }
        .quick {
          width: 100%;
        }
        .qb {
          flex: 1 1 auto;
        }
      }
    `,
  ],
})
export class SalaryPage {
  api = inject(Api);
  months = MONTHS;
  inr = inr;
  auth = inject(Auth);
  dmy = dmy;
  from = signal(isoD(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  to = signal(isoD(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0)));
  dayCount = computed(
    () => Math.round((Date.parse(this.to()) - Date.parse(this.from())) / 864e5) + 1,
  );
  label = computed(() => `${dmy(this.from())} – ${dmy(this.to())}`);
  show = signal(false);
  /** Amounts stay hidden (₹ ***00) until the eye is tapped. */
  m = (v: number) => (this.show() ? inr(v) : MASK);
  quick = [
    { k: 'month', l: 'This month' },
    { k: 'last', l: 'Last month' },
    { k: '45', l: 'Last 45 days' },
  ];
  q = '';
  status = '';
  msg = signal('');
  msgErr = signal(false);
  busy = signal(false);
  edit = signal<any>(null);
  sum = signal({ count: 0, net: 0, paid: 0, pending: 0 });
  private timer: any;

  list = new ListState<Salary>((q) => this.api.get<Page<Salary>>('/salary', q), {
    sort: 'employee_name',
    order: 'asc',
  });
  cols: Column[] = [
    { key: 'employee_name', label: 'Employee', sortable: true },
    {
      key: 'period',
      label: 'Period',
      sortable: true,
      format: (r) => `${dmy(r.date_from)} – ${dmy(r.date_to)}`,
    },
    {
      key: 'salary_type',
      label: 'Type',
      format: (r) => (r.salary_type === 'monthly' ? 'Fixed' : 'Daily'),
      cls: (r) => `badge ${r.salary_type === 'monthly' ? 'b-leave' : 'b-generated'}`,
    },
    { key: 'days_present', label: 'Days', sortable: true, align: 'right' },
    {
      key: 'extra_total',
      label: 'Extra (DS)',
      align: 'right',
      mobile: false,
      format: (r) => (r.extra_total ? this.m(r.extra_total) : '—'),
    },
    {
      key: 'earned',
      label: 'Salary',
      sortable: true,
      align: 'right',
      mobile: false,
      format: (r) => this.m(r.earned),
    },
    {
      key: 'allowances',
      label: '+ Allow.',
      align: 'right',
      mobile: false,
      format: (r) => (r.allowances ? this.m(r.allowances) : '—'),
    },
    {
      key: 'deductions',
      label: '− Deduct.',
      align: 'right',
      mobile: false,
      format: (r) => (r.deductions ? this.m(r.deductions) : '—'),
    },
    {
      key: 'advance',
      label: '− Advance',
      align: 'right',
      mobile: false,
      format: (r) => (r.advance ? this.m(r.advance) : '—'),
    },
    {
      key: 'net_pay',
      label: 'Net Pay',
      sortable: true,
      align: 'right',
      format: (r) => this.m(r.net_pay),
      cls: () => 'netpay',
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      format: (r) => (r.status === 'paid' ? 'Paid' : 'Pending'),
      cls: (r) => badge(r.status),
    },
  ];

  /** Dates being chosen – nothing loads until Go is tapped. */
  dFrom = signal(this.from());
  dTo = signal(this.to());
  draftDays = computed(
    () => Math.round((Date.parse(this.dTo()) - Date.parse(this.dFrom())) / 864e5) + 1,
  );
  loaded = signal(false);
  /** Opens on the current month (e.g. December 2026), showing saved salary rows – no recalculation until Go. */
  constructor() {
    this.loaded.set(true);
    this.list.setFilter({ date_from: this.from(), date_to: this.to() });
    this.loadSummary();
  }
  /** "December 2026" when the chosen dates are one whole month, else "31 days". */
  rangeLabel = computed(() => {
    const f = this.dFrom(),
      t = this.dTo();
    const d = new Date(f + 'T00:00');
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    if (f.endsWith('-01') && t === isoD(end))
      return d.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
    return `${this.draftDays()} days`;
  });
  setDates(f: string, t: string) {
    this.dFrom.set(f);
    this.dTo.set(t);
  }
  /** Go: work out salary for the chosen dates (from attendance), then show it. */
  go() {
    const f = this.dFrom(),
      t = this.dTo();
    if (!f || !t || t < f) {
      this.note('⚠ To date must be on or after From date.', true);
      return;
    }
    this.from.set(f);
    this.to.set(t);
    this.msg.set('');
    this.busy.set(true);
    // View-only logins just look at what is already calculated.
    const calc$ = this.auth.readOnly()
      ? of({ overlap: 0 })
      : this.api.post<any>('/salary/generate', { date_from: f, date_to: t });
    calc$.subscribe({
      next: (r) => {
        this.busy.set(false);
        this.loaded.set(true);
        if (r.overlap)
          this.note(
            `⚠ ${r.overlap} employee(s) skipped – they already have salary for overlapping dates.`,
            true,
          );
        this.list.setFilter({ date_from: f, date_to: t });
        this.loadSummary();
      },
      error: (e) => {
        this.busy.set(false);
        this.note(errMsg(e), true);
      },
    });
  }
  preset(k: string) {
    const n = new Date(),
      y = n.getFullYear(),
      m = n.getMonth();
    const r: Record<string, [Date, Date]> = {
      month: [new Date(y, m, 1), new Date(y, m + 1, 0)],
      last: [new Date(y, m - 1, 1), new Date(y, m, 0)],
      '45': [new Date(y, m, n.getDate() - 44), n],
    };
    this.setDates(isoD(r[k][0]), isoD(r[k][1]));
  }
  private loadSummary() {
    this.api
      .get<Page<Salary>>('/salary', { date_from: this.from(), date_to: this.to(), page_size: 100 })
      .subscribe((r) =>
        this.sum.set({
          count: r.total,
          net: r.items.reduce((s, x) => s + x.net_pay, 0),
          paid: r.items.filter((x) => x.status === 'paid').length,
          pending: r.items.filter((x) => x.status !== 'paid').length,
        }),
      );
  }
  private reload() {
    this.list.load();
    this.loadSummary();
  }
  private note(t: string, err = false) {
    this.msg.set(t);
    this.msgErr.set(err);
  }
  search(v: string) {
    this.q = v;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.list.setFilter({ q: v }), 300);
  }

  async sheet(fmt: ExportFormat) {
    try {
      if (
        !(await exportMonthSheet(
          this.api,
          { from: this.from(), to: this.to(), label: this.label() },
          fmt,
        ))
      )
        this.note('No employees for this month.', true);
    } catch (e) {
      this.note(errMsg(e), true);
    }
  }
  export(fmt: ExportFormat) {
    this.api
      .get<Page<Salary>>('/salary', {
        date_from: this.from(),
        date_to: this.to(),
        page_size: 100,
        sort: 'employee_name',
        order: 'asc',
      })
      .subscribe((r) => {
        if (!r.items.length) {
          this.note(
            `No salary calculated for ${this.label()} yet. Choose the dates and tap 🚀 Go first.`,
            true,
          );
          return;
        }
        const total = r.items.reduce((s, x) => s + x.net_pay, 0);
        exportDoc(fmt, {
          filename: `salary_${this.from()}_to_${this.to()}`,
          title: `Salary – ${this.label()}`,
          subtitle: `${r.items.length} employees · Total net pay ${inr(total)}`,
          headers: [
            'Employee',
            'Period',
            'Salary Type',
            'Days Present',
            'Extra (DS)',
            'Earned',
            'Allowances',
            'Deductions',
            'Advance',
            'Net Pay',
            'Status',
          ],
          numeric: [3, 4, 5, 6, 7, 8, 9],
          rows: r.items.map((x) => [
            x.employee_name,
            `${dmy(x.date_from)} – ${dmy(x.date_to)}`,
            x.salary_type === 'monthly' ? 'Monthly fixed' : 'Day salary',
            x.days_present,
            x.extra_total ? inr(x.extra_total) : '',
            inr(x.earned),
            inr(x.allowances),
            inr(x.deductions),
            x.advance ? inr(x.advance) : '',
            inr(x.net_pay),
            STATUS_LABEL[x.status],
          ]),
        });
      });
  }
  saveAdj() {
    const e = this.edit();
    this.api
      .put(`/salary/${e.id}`, {
        ...(+e.earned !== e._earned ? { earned: +e.earned || 0 } : {}),
        allowances: +e.allowances || 0,
        deductions: +e.deductions || 0,
      })
      .subscribe({
        next: () => {
          this.edit.set(null);
          this.reload();
        },
        error: () => {},
      });
  }
  // ---------- Advances ----------
  adv = signal<any>(null);
  advList = signal<any[]>([]);
  emps = signal<{ id: number; name: string; designation_name?: string }[]>([]);
  empOpts = computed<PickOption[]>(() =>
    this.emps().map((e) => ({ value: e.id, label: e.name, sub: e.designation_name })),
  );
  openAdv() {
    this.adv.set({ employee_id: null, date: isoD(new Date()), amount: null, note: '' });
    if (!this.emps().length)
      this.api
        .get<Page<any>>('/employees', {
          page_size: 100,
          status: 'active',
          sort: 'name',
          order: 'asc',
        })
        .subscribe((r) => this.emps.set(r.items));
    this.loadAdv();
  }
  loadAdv() {
    const id = this.adv()?.employee_id;
    this.api
      .get<any[]>('/salary/advances', id ? { employee_id: id } : {})
      .subscribe((r) => this.advList.set(r));
  }
  addAdv() {
    const a = this.adv();
    this.api
      .post('/salary/advances', {
        employee_id: a.employee_id,
        date: a.date,
        amount: +a.amount,
        note: (a.note || '').trim(),
      })
      .subscribe({
        next: () => {
          this.adv.update((x) => ({ ...x, amount: null, note: '' }));
          this.loadAdv();
          if (this.loaded()) this.reload();
        },
        error: () => {},
      });
  }
  delAdv(x: any) {
    if (!confirm(`Delete the advance of ${inr(x.amount)} for ${x.employee_name}?`)) return;
    this.api.delete(`/salary/advances/${x.id}`).subscribe({
      next: () => {
        this.loadAdv();
        if (this.loaded()) this.reload();
      },
      error: () => {},
    });
  }
  markUnpaid(r: Salary) {
    if (
      !confirm(
        `Change ${r.employee_name}'s salary for ${dmy(r.date_from)} – ${dmy(r.date_to)} back to UNPAID?`,
      )
    )
      return;
    this.api
      .put(`/salary/${r.id}`, { status: 'generated' })
      .subscribe({ next: () => this.reload(), error: () => {} });
  }
  markPaid(r: Salary) {
    if (
      !confirm(
        `Mark ${r.employee_name}'s salary for ${dmy(r.date_from)} – ${dmy(r.date_to)} as paid?`,
      )
    )
      return;
    this.api
      .put(`/salary/${r.id}`, { status: 'paid' })
      .subscribe({ next: () => this.reload(), error: () => {} });
  }
  remove(r: Salary) {
    if (
      !confirm(
        `Remove the unpaid salary of ${r.employee_name} (${dmy(r.date_from)} – ${dmy(r.date_to)})?`,
      )
    )
      return;
    this.api.delete(`/salary/${r.id}`).subscribe({ next: () => this.reload(), error: () => {} });
  }
}
