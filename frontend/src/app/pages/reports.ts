import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, Page, WorkLog } from '../core/api';
import { Auth, errMsg } from '../core/auth';
import { Column, DataTable } from '../shared/data-table';
import { ExportMenu } from '../shared/export-menu';
import { ExportFormat, exportDoc } from '../shared/export';
import { MASK, dmy, hhmm, inr } from '../shared/fmt';
import { exportMonthSheet } from '../shared/month-sheet';
import { DateRange, RangePicker } from '../shared/range-picker';
import { exportEmployeeReport, exportWorkLogs } from '../shared/report-exports';

interface Row {
  emp_code: string;
  name: string;
  designation: string;
  salary_type: string;
  monthly_salary: number;
  per_day_salary: number;
  days: number;
  extra: number;
  earned: number;
  allowances: number;
  deductions: number;
  advance: number;
  net_pay: number;
}
type Tab = 'summary' | 'work' | 'employee';

@Component({
  selector: 'app-reports',
  imports: [DataTable, FormsModule, ExportMenu, RangePicker],
  template: ` <div class="head"><h2>Reports</h2></div>
    <nav class="rtabs" aria-label="Report type">
      @for (t of tabs(); track t.k) {
        <button
          type="button"
          [class.on]="tab() === t.k"
          (click)="setTab(t.k)"
          [style.--c1]="t.c1"
          [style.--c2]="t.c2"
        >
          <span class="ri">{{ t.icon }}</span><span class="rl"
            >{{ t.l }}<small>{{ t.d }}</small></span
          >
        </button>
      }
    </nav>
    <div class="fbar">
      <div class="fscroll">
        <app-range (changed)="range.set($event); load()" />
        @if (tab() === 'employee') {
          <select
            [ngModel]="empId()"
            (ngModelChange)="empId.set($event); load()"
            aria-label="Employee"
          >
            <option value="">All employees</option>
            @for (e of employees(); track e.id) {
              <option [value]="e.id">{{ e.name }}</option>
            }
          </select>
        }
        @if (tab() === 'summary') {
          <button
            type="button"
            class="eye-tg"
            (click)="show.set(!show())"
            [attr.aria-pressed]="show()"
            [title]="show() ? 'Hide amounts' : 'Show amounts'"
          >
            {{ show() ? '🙈' : '👁' }} ₹
          </button>
        }
      </div>
      <span class="swipe-hint" aria-hidden="true">→</span>
      <div class="fend">
        <app-export-menu
          [sheet]="tab() === 'summary'"
          (chosen)="export($event)"
          (sheetChosen)="sheet($event)"
        />
      </div>
    </div>
    @if (note()) {
      <div class="alert err">{{ note() }}</div>
    }

    @switch (tab()) {
      @case ('summary') {
        <div class="tiles">
          <div class="tile">
            <small>Employees</small><b>{{ rows().length }}</b>
          </div>
          <div class="tile ok">
            <small>Days worked</small><b>{{ sum('days') }}</b>
          </div>
          <div class="tile warn">
            <small>Total net pay · {{ range()?.label }}</small
            ><b>{{ m(sum('net_pay')) }}</b>
          </div>
        </div>
        <app-data-table
          [columns]="cols"
          [rows]="view()"
          [total]="rows().length"
          [page]="page()"
          [pageSize]="size()"
          [sort]="sort()"
          [order]="order()"
          (pageChange)="page.set($event)"
          (pageSizeChange)="size.set($event); page.set(1)"
          (sortChange)="sort.set($event.sort); order.set($event.order); page.set(1)"
        />
      }
      @case ('work') {
        <app-data-table
          [columns]="workCols"
          [rows]="work()"
          [total]="wTotal()"
          [page]="wPage()"
          [pageSize]="10"
          [loading]="busy()"
          sort="date"
          order="desc"
          (pageChange)="wPage.set($event); load()"
        />
      }
      @case ('employee') {
        <app-data-table
          [columns]="empCols"
          [rows]="days()"
          [total]="dTotal()"
          [page]="dPage()"
          [pageSize]="10"
          [loading]="busy()"
          sort="date"
          order="desc"
          (pageChange)="dPage.set($event); load()"
        />
      }
    }`,
  styles: [
    `
      .rtabs {
        display: flex;
        gap: 0.4rem;
        margin-bottom: 0.8rem;
        overflow-x: auto;
        scroll-snap-type: x proximity;
        padding: 2px 2px 8px;
        scrollbar-width: none;
      }
      .rtabs::-webkit-scrollbar {
        display: none;
      }
      .rtabs button {
        flex: 0 0 auto;
        scroll-snap-align: start;
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        padding: 0.3rem 0.8rem 0.3rem 0.3rem;
        border-radius: 999px;
        border: 1px solid var(--line);
        background: var(--card);
        color: var(--text2);
        font: inherit;
        font-size: 0.84rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.15s;
      }
      .rtabs .ri {
        width: 26px;
        height: 26px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        background: linear-gradient(135deg, var(--c1), var(--c2));
        font-size: 0.85rem;
      }
      .rtabs small {
        display: none;
      }
      .rtabs button.on {
        background: linear-gradient(135deg, var(--c1), var(--c2));
        color: #fff;
        border-color: transparent;
        box-shadow: 0 6px 14px -8px var(--c2);
      }
      .rtabs button.on .ri {
        background: #ffffff33;
      }
      .tiles {
        margin-bottom: 0.8rem;
      }
      @media (max-width: 640px) {
        .rtabs {
          margin: 0 0 0.7rem;
          padding: 4px 4px 8px;
          scroll-padding-inline: 4px;
        }
      }
      :host ::ng-deep td .wrap-text {
        white-space: normal;
        display: block;
        max-width: 520px;
      }
    `,
  ],
})
export class Reports {
  api = inject(Api);
  auth = inject(Auth);
  inr = inr;
  private all = [
    {
      k: 'summary' as Tab,
      l: 'Attendance',
      d: 'Days & pay per employee',
      icon: '📊',
      c1: '#6366f1',
      c2: '#8b5cf6',
      ok: () => this.auth.can('reports'),
    },
    {
      k: 'work' as Tab,
      l: 'Work Done',
      d: 'Daily work by station',
      icon: '🛠️',
      c1: '#10b981',
      c2: '#0d9488',
      ok: () => true,
    },
    {
      k: 'employee' as Tab,
      l: 'Employee',
      d: 'Working days of a person',
      icon: '👷',
      c1: '#f59e0b',
      c2: '#ef4444',
      ok: () => this.auth.can('reports'),
    },
  ];
  tabs = computed(() => {
    this.auth.user();
    return this.all.filter((t) => t.ok());
  });
  tab = signal<Tab>(this.auth.can('reports') ? 'summary' : 'work');
  current = computed(() => this.all.find((t) => t.k === this.tab()));
  range = signal<DateRange | null>(null);
  show = signal(false);
  m = (v: number) => (this.show() ? inr(v) : MASK);
  note = signal('');
  busy = signal(false);

  // Attendance summary
  rows = signal<Row[]>([]);
  page = signal(1);
  size = signal(10);
  sort = signal('name');
  order = signal<'asc' | 'desc'>('asc');
  cols: Column[] = [
    { key: 'name', label: 'Employee', sortable: true },
    {
      key: 'designation',
      label: 'Designation',
      sortable: true,
      format: (r) => r.designation || '—',
    },
    {
      key: 'salary_type',
      label: 'Salary Type',
      sortable: true,
      format: (r) => (r.salary_type === 'monthly' ? 'Monthly fixed' : 'Day salary'),
    },
    {
      key: 'per_day_salary',
      label: 'Salary',
      align: 'right',
      format: (r) => this.m(r.salary_type === 'monthly' ? r.monthly_salary : r.per_day_salary),
    },
    { key: 'days', label: 'Days Worked', sortable: true, align: 'right' },
    {
      key: 'extra',
      label: 'Extra (DS)',
      sortable: true,
      align: 'right',
      format: (r) => (r.extra ? this.m(r.extra) : '—'),
    },
    {
      key: 'earned',
      label: 'Earned',
      sortable: true,
      align: 'right',
      format: (r) => this.m(r.earned),
    },
    {
      key: 'allowances',
      label: '+ Allow.',
      sortable: true,
      align: 'right',
      mobile: false,
      format: (r) => (r.allowances ? this.m(r.allowances) : '—'),
    },
    {
      key: 'deductions',
      label: '− Deduct.',
      sortable: true,
      align: 'right',
      mobile: false,
      format: (r) => (r.deductions ? this.m(r.deductions) : '—'),
    },
    {
      key: 'advance',
      label: '− Advance',
      sortable: true,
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
    },
  ];
  sorted = computed(() => {
    const k = this.sort() as keyof Row,
      dir = this.order() === 'asc' ? 1 : -1;
    return [...this.rows()].sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * dir);
  });
  view = computed(() =>
    this.sorted().slice((this.page() - 1) * this.size(), this.page() * this.size()),
  );

  // Work done
  work = signal<WorkLog[]>([]);
  wTotal = signal(0);
  wPage = signal(1);
  workCols: Column[] = [
    { key: 'date', label: 'Date', format: (r) => dmy(r.date) },
    { key: 'employee_name', label: 'Employee', format: (r) => r.employee_name || '—' },
    { key: 'stations', label: 'Station(s)', format: (r) => r.stations.join(', ') },
    { key: 'content', label: 'Work Done', cls: () => 'wrap-text' },
  ];

  // Employee report
  employees = signal<{ id: number; name: string }[]>([]);
  empId = signal('');
  days = signal<any[]>([]);
  dTotal = signal(0);
  dPage = signal(1);
  empCols: Column[] = [
    { key: 'date', label: 'Date', format: (r) => dmy(r.date) },
    { key: 'employee_name', label: 'Employee' },
    { key: 'designation_name', label: 'Designation', format: (r) => r.designation_name || '—' },
    {
      key: 'station_name',
      label: 'Station',
      format: (r) => `${r.station_name} (${r.station_code})`,
    },
    { key: 'shift_type', label: 'Shift', format: (r) => `${r.shift_type} – ${r.shift_details}` },
    { key: 'check_in', label: 'In', format: (r) => hhmm(r.check_in) },
    { key: 'check_out', label: 'Out', format: (r) => hhmm(r.check_out) },
  ];

  setTab(t: Tab) {
    this.tab.set(t);
    this.note.set('');
    if (t === 'employee' && !this.employees().length) {
      this.api
        .get<{ employees: { id: number; name: string }[] }>('/worklog/options')
        .subscribe((o) => this.employees.set(o.employees));
    }
    this.wPage.set(1);
    this.dPage.set(1);
    this.load();
  }
  private rq() {
    const r = this.range()!;
    return { date_from: r.from, date_to: r.to };
  }
  load() {
    if (!this.range()) return;
    this.note.set('');
    const fail = (e: any) => {
      this.busy.set(false);
      this.note.set(errMsg(e));
    };
    if (this.tab() === 'summary') {
      this.api.get<{ rows: Row[] }>('/reports/monthly-attendance', this.rq()).subscribe({
        next: (x) => {
          this.rows.set(x.rows);
          this.page.set(1);
        },
        error: fail,
      });
    } else if (this.tab() === 'work') {
      this.busy.set(true);
      this.api
        .get<Page<WorkLog>>('/worklog', { ...this.rq(), page: this.wPage(), page_size: 10 })
        .subscribe({
          next: (x) => {
            this.work.set(x.items);
            this.wTotal.set(x.total);
            this.busy.set(false);
          },
          error: fail,
        });
    } else {
      this.busy.set(true);
      this.api
        .get<Page<any>>('/attendance', {
          ...this.rq(),
          employee_id: this.empId(),
          page: this.dPage(),
          page_size: 10,
        })
        .subscribe({
          next: (x) => {
            this.days.set(x.items);
            this.dTotal.set(x.total);
            this.busy.set(false);
          },
          error: fail,
        });
    }
  }
  sum(k: 'days' | 'earned' | 'net_pay') {
    return this.rows().reduce((s, r) => s + (r[k] || 0), 0);
  }

  async sheet(fmt: ExportFormat) {
    try {
      if (!(await exportMonthSheet(this.api, this.range()!, fmt)))
        this.note.set('No employees in this period.');
    } catch (e) {
      this.note.set(errMsg(e));
    }
  }
  async export(fmt: ExportFormat) {
    const label = this.range()!.label;
    try {
      if (this.tab() === 'work') {
        await exportWorkLogs(this.api, this.rq(), label, fmt);
        return;
      }
      if (this.tab() === 'employee') {
        const who = this.employees().find((e) => String(e.id) === String(this.empId()))?.name;
        await exportEmployeeReport(
          this.api,
          { ...this.rq(), employee_id: this.empId() },
          `${who ?? 'All employees'} – ${label}`,
          fmt,
        );
        return;
      }
      await exportDoc(fmt, {
        filename: `attendance_summary_${this.range()!.from}_to_${this.range()!.to}`,
        title: `Attendance Summary – ${label}`,
        subtitle: `${this.rows().length} employees · ${this.sum('days')} days worked · Total net pay ${inr(this.sum('net_pay'))}`,
        headers: [
          'Employee',
          'Designation',
          'Salary Type',
          'Per Day / Fixed',
          'Days Worked',
          'Extra (DS)',
          'Earned',
          'Allowances',
          'Deductions',
          'Advance',
          'Net Pay',
        ],
        numeric: [3, 4, 5, 6, 7, 8, 9, 10],
        rows: this.sorted().map((r) => [
          r.name,
          r.designation,
          r.salary_type === 'monthly' ? 'Monthly fixed' : 'Day salary',
          inr(r.salary_type === 'monthly' ? r.monthly_salary : r.per_day_salary),
          r.days,
          r.extra ? inr(r.extra) : '',
          inr(r.earned),
          r.allowances ? inr(r.allowances) : '',
          r.deductions ? inr(r.deductions) : '',
          r.advance ? inr(r.advance) : '',
          inr(r.net_pay),
        ]),
      });
    } catch (e) {
      this.note.set(errMsg(e));
    }
  }
}
