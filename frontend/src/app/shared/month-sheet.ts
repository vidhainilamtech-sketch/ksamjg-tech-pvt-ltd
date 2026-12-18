import { firstValueFrom } from 'rxjs';
import { Api } from '../core/api';
import { inr } from './fmt';
import { ExportFormat, exportDoc } from './export';
import { DateRange } from './range-picker';

interface SheetRow {
  name: string;
  designation: string;
  salary_type: 'daily' | 'monthly';
  rate: number;
  days: string[];
  worked: number;
  extra: number;
  total: number;
}

/** Day-by-day sheet: Name | DD/MM/YYYY columns (P / AB / -) | salary | worked days | total. Returns row count. */
export async function exportMonthSheet(
  api: Api,
  range: DateRange,
  fmt: ExportFormat,
): Promise<number> {
  const r = await firstValueFrom(
    api.get<{ dates: string[]; rows: SheetRow[] }>('/reports/month-sheet', {
      date_from: range.from,
      date_to: range.to,
    }),
  );
  if (!r.rows.length) return 0;
  const days = r.dates.map((d) => d.split('-').reverse().join('/'));
  const n = days.length;
  const total = r.rows.reduce((s, x) => s + x.total, 0);
  await exportDoc(fmt, {
    filename: `attendance_salary_${range.from}_to_${range.to}`,
    title: `ATTENDANCE & SALARY – ${range.label.toUpperCase()}`,
    subtitle: `P = Present · AB = Absent · - = Upcoming · ${r.rows.length} employees · Total salary ${inr(total)}`,
    headers: [
      'Name',
      'Designation',
      ...days,
      'Salary Type',
      'Per Day / Fixed',
      'Total Worked Days',
      'Extra (DS)',
      'Total Salary',
    ],
    numeric: [n + 3, n + 4, n + 5, n + 6],
    rows: r.rows.map((x) => [
      x.name,
      x.designation,
      ...x.days,
      x.salary_type === 'monthly' ? 'Fixed (Monthly)' : 'Per Day',
      inr(x.rate),
      x.worked,
      x.extra ? inr(x.extra) : '',
      inr(x.total),
    ]),
  });
  return r.rows.length;
}
