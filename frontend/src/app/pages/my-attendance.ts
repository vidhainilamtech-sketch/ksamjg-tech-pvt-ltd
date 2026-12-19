import { Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../core/api';
import { errMsg } from '../core/auth';
import { Column, DataTable } from '../shared/data-table';
import { DateRange, RangePicker } from '../shared/range-picker';
import { dmy, hhmm } from '../shared/fmt';
import { ExportMenu } from '../shared/export-menu';
import { ExportFormat, exportDoc } from '../shared/export';

interface Day {
  id: number;
  date: string;
  station_name: string;
  station_code: string;
  shift_type: string;
  shift_details: string;
  check_in: string | null;
  check_out: string | null;
}
export interface MySummary {
  employee: { name: string; emp_code: string; designation: string };
  days_present: number;
  days_in_range: number;
  days_elapsed: number;
  work_reports: number;
  by_station: { name: string; count: number }[];
  by_shift: { shift_type: string; details: string; count: number }[];
}

/** Field staff: own working days only (no salary anywhere). */
@Component({
  selector: 'app-my-attendance',
  imports: [DataTable, RangePicker, ExportMenu],
  template: ` <div class="head"><h2>My Attendance</h2></div>
    <div class="filters">
      <app-range (changed)="setRange($event)" /><span class="grow"></span
      ><app-export-menu (chosen)="export($event)" />
    </div>
    @if (err()) {
      <div class="alert err">{{ err() }}</div>
    }
    @if (sum(); as s) {
      <div class="tiles">
        <div class="tile ok">
          <small>Days worked</small><b>{{ s.days_present }}</b>
        </div>
        <div class="tile">
          <small>Days so far</small><b>{{ s.days_elapsed }}</b>
        </div>
        <div class="tile warn">
          <small>Work reports</small><b>{{ s.work_reports }}</b>
        </div>
      </div>
    }
    <app-data-table
      [columns]="cols"
      [rows]="rows()"
      [total]="total()"
      [loading]="loading()"
      [page]="page()"
      [pageSize]="size()"
      sort="date"
      order="desc"
      (pageChange)="page.set($event); load()"
      (pageSizeChange)="size.set($event); page.set(1); load()"
    />`,
})
export class MyAttendance {
  private api = inject(Api);
  range = signal<DateRange | null>(null);
  sum = signal<MySummary | null>(null);
  rows = signal<Day[]>([]);
  total = signal(0);
  loading = signal(false);
  err = signal('');
  page = signal(1);
  size = signal(10);
  cols: Column[] = [
    { key: 'date', label: 'Date', format: (r) => dmy(r.date) },
    {
      key: 'station_name',
      label: 'Station',
      format: (r) =>
        r.station_name ? r.station_name + (r.station_code ? ` (${r.station_code})` : '') : '—',
    },
    {
      key: 'shift_type',
      label: 'Shift',
      format: (r) => (r.shift_type ? `${r.shift_type} – ${r.shift_details}` : '—'),
    },
    { key: 'check_in', label: 'In', format: (r) => hhmm(r.check_in) },
    { key: 'check_out', label: 'Out', format: (r) => hhmm(r.check_out) },
    {
      key: 'absent',
      label: 'Status',
      format: (r) => (r.absent ? 'Absent' : r.half_day ? 'Half day' : 'Present'),
      cls: (r) => 'badge ' + (r.absent ? 'b-absent' : r.half_day ? 'b-half' : 'b-present'),
    },
  ];
  setRange(r: DateRange) {
    this.range.set(r);
    this.page.set(1);
    this.load();
  }
  private q() {
    const r = this.range()!;
    return { date_from: r.from, date_to: r.to };
  }
  load() {
    if (!this.range()) return;
    this.loading.set(true);
    this.api
      .get<MySummary>('/me/summary', this.q())
      .subscribe({ next: (s) => this.sum.set(s), error: (e) => this.err.set(errMsg(e)) });
    this.api
      .get<{ items: Day[]; total: number }>('/me/attendance', {
        ...this.q(),
        page: this.page(),
        page_size: this.size(),
      })
      .subscribe({
        next: (r) => {
          this.rows.set(r.items);
          this.total.set(r.total);
          this.loading.set(false);
        },
        error: (e) => {
          this.loading.set(false);
          this.err.set(errMsg(e));
        },
      });
  }
  async export(fmt: ExportFormat) {
    const r = await firstValueFrom(
      this.api.get<{ items: Day[] }>('/me/attendance', { ...this.q(), page_size: 400 }),
    );
    const s = this.sum();
    await exportDoc(fmt, {
      filename: `my_attendance_${this.range()!.from}_to_${this.range()!.to}`,
      title: `Attendance – ${s?.employee.name ?? ''} (${s?.employee.designation ?? ''}) – ${this.range()!.label}`,
      subtitle: `${r.items.length} day(s) worked`,
      headers: ['Date', 'Station', 'Shift', 'In', 'Out'],
      rows: r.items.map((d) => [
        dmy(d.date),
        `${d.station_name} (${d.station_code})`,
        `${d.shift_type} – ${d.shift_details}`,
        hhmm(d.check_in, ''),
        hhmm(d.check_out, ''),
      ]),
    });
  }
}
