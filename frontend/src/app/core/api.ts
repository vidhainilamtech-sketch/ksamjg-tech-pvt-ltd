import { DocViewer } from '../shared/doc-viewer';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export type Perm =
  | 'attendance'
  | 'stations'
  | 'shifts'
  | 'employees'
  | 'salary'
  | 'reports'
  | 'worklog'
  | 'users'
  | 'roles'
  | 'backup';

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

/** A login account. */
export interface User {
  id: number;
  username: string;
  full_name: string;
  email: string;
  phone: string;
  role_id: number;
  role_name: string;
  is_active: boolean;
  is_super: boolean;
  read_only?: boolean;
  must_change_password?: boolean;
  permissions: Perm[];
  employee_id: number | null;
  employee_name: string;
}
export interface Role {
  id: number;
  name: string;
  description: string;
  permissions: Perm[];
  is_super: boolean;
  read_only?: boolean;
  user_count: number;
  user_names?: string[];
}
export interface Station {
  id: number;
  name: string;
  code: string;
  is_active: boolean;
}
export interface Shift {
  id: number;
  shift_type: string;
  details: string;
  start_time: string | null;
  end_time: string | null;
  extra_pay: boolean;
  is_active: boolean;
}
export interface Designation {
  id: number;
  name: string;
  code: string;
  in_payroll?: boolean;
  is_active: boolean;
}
export interface Employee {
  id: number;
  emp_code: string;
  name: string;
  designation_id: number | null;
  designation_name: string;
  dob: string | null;
  gender: string;
  blood_group: string;
  salary_type: 'daily' | 'monthly';
  per_day_salary: number;
  monthly_salary: number;
  status: 'active' | 'inactive';
  has_aadhaar: boolean;
  has_pan: boolean;
  paid_till: string | null;
  joining_date?: string | null;
  in_payroll?: boolean;
  id_no?: string;
  notes?: string;
}
export interface Attendance {
  id: number;
  employee_id: number;
  emp_code: string;
  employee_name: string;
  designation_name: string;
  date: string;
  station_id: number;
  station_name: string;
  station_code: string;
  shift_id: number;
  shift_type: string;
  shift_details: string;
  shift_extra_pay: boolean;
  half_day?: boolean;
  absent?: boolean;
  check_in: string | null;
  check_out: string | null;
  per_day_salary: number;
  extra_amount: number;
  amount: number;
  paid: boolean;
}
export interface Salary {
  id: number;
  employee_id: number;
  emp_code: string;
  employee_name: string;
  salary_type: 'daily' | 'monthly';
  date_from: string;
  date_to: string;
  year: number;
  month: number;
  days_present: number;
  extra_total: number;
  earned: number;
  allowances: number;
  deductions: number;
  advance: number;
  net_pay: number;
  status: 'generated' | 'paid';
}

export interface WorkLog {
  id: number;
  date: string;
  employee_id: number | null;
  employee_name: string;
  designation_name: string;
  content: string;
  station_ids: number[];
  all_stations: boolean;
  stations: string[];
  created_by_name: string;
  can_edit: boolean;
}

export interface ListQuery {
  page: number;
  page_size: number;
  sort: string;
  order: 'asc' | 'desc';
  [k: string]: any;
}

@Injectable({ providedIn: 'root' })
export class Api {
  private viewer = inject(DocViewer);
  private http = inject(HttpClient);
  readonly base = environment.apiUrl;

  private params(q: Record<string, any>): HttpParams {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(q))
      if (v !== '' && v !== null && v !== undefined) p = p.set(k, v);
    return p;
  }

  get<T>(path: string, q: Record<string, any> = {}): Observable<T> {
    return this.http.get<T>(this.base + path, { params: this.params(q) });
  }
  post<T>(path: string, body: any): Observable<T> {
    return this.http.post<T>(this.base + path, body);
  }
  put<T>(path: string, body: any): Observable<T> {
    return this.http.put<T>(this.base + path, body);
  }
  delete<T>(path: string): Observable<T> {
    return this.http.delete<T>(this.base + path);
  }

  upload<T>(path: string, file: File): Observable<T> {
    const fd = new FormData();
    fd.append('file', file);
    return this.http.post<T>(this.base + path, fd);
  }

  /** Fetch with auth, then save (or open, for documents) the blob. */
  download(path: string, q: Record<string, any>, filename: string, open = false) {
    this.http
      .get(this.base + path, { params: this.params(q), responseType: 'blob' })
      .subscribe((blob) => {
        const url = URL.createObjectURL(blob);
        if (open) {
          URL.revokeObjectURL(url);
          this.viewer.show(blob, filename);
          return;
        }
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
      });
  }
}
