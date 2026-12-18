import { firstValueFrom } from 'rxjs';
import { Api, Page, WorkLog } from '../core/api';
import { ExportFormat, exportDoc } from './export';
import { dmy, hhmm } from './fmt';

/** Every page of a paginated list (100 rows a request). */
export async function fetchAll<T>(api: Api, url: string, q: Record<string, any>): Promise<T[]> {
  const first = await firstValueFrom(api.get<Page<T>>(url, { ...q, page: 1, page_size: 100 }));
  const out = [...first.items];
  for (let p = 2; p <= Math.ceil(first.total / 100); p++) {
    out.push(
      ...(await firstValueFrom(api.get<Page<T>>(url, { ...q, page: p, page_size: 100 }))).items,
    );
  }
  return out;
}

export async function exportWorkLogs(
  api: Api,
  q: Record<string, any>,
  label: string,
  fmt: ExportFormat,
) {
  const rows = await fetchAll<WorkLog>(api, '/worklog', q);
  await exportDoc(fmt, {
    filename: `work_done_${new Date().toISOString().slice(0, 10)}`,
    title: `Work Done Report – ${label}`,
    subtitle: `${rows.length} report(s)`,
    headers: ['Date', 'Employee', 'Designation', 'Station(s)', 'Work Done'],
    rows: rows.map((w) => [
      dmy(w.date),
      w.employee_name,
      w.designation_name,
      w.stations.join(', '),
      w.content,
    ]),
  });
  return rows.length;
}

/** One employee's (or everyone's) attendance days – no salary. */
export async function exportEmployeeReport(
  api: Api,
  q: Record<string, any>,
  label: string,
  fmt: ExportFormat,
) {
  const rows = await fetchAll<any>(api, '/attendance', { ...q, sort: 'date', order: 'desc' });
  await exportDoc(fmt, {
    filename: `employee_report_${new Date().toISOString().slice(0, 10)}`,
    title: `Employee Report – ${label}`,
    subtitle: `${rows.length} working day(s)`,
    headers: ['Date', 'Employee', 'Designation', 'Station', 'Shift', 'In', 'Out'],
    rows: rows.map((a) => [
      dmy(a.date),
      a.employee_name,
      a.designation_name,
      `${a.station_name} (${a.station_code})`,
      `${a.shift_type} – ${a.shift_details}`,
      hhmm(a.check_in, ''),
      hhmm(a.check_out, ''),
    ]),
  });
  return rows.length;
}
