import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, concat, last, of } from 'rxjs';
import { Api, Designation, Employee, Page } from '../../core/api';
import { Auth, errMsg } from '../../core/auth';
import { Column, DataTable } from '../../shared/data-table';
import { ListState } from '../../shared/list-state';
import { BLOOD_GROUPS, GENDERS, MASK, dmy, inr } from '../../shared/fmt';

const MAX_MB = 5;

@Component({
  selector: 'app-employees',
  imports: [DataTable, FormsModule],
  template: ` <div class="head">
      <div class="row wrap">
        <input
          class="search"
          placeholder="Search name or code…"
          [ngModel]="q"
          (ngModelChange)="search($event)"
        />
        <select
          [ngModel]="status"
          (ngModelChange)="status = $event; list.setFilter({ status: $event })"
        >
          <option value="">All status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>
      <button class="btn i-add primary" (click)="open()">Add Employee</button>
    </div>
    <app-data-table
      [stickyFirst]="true"
      [expand]="false"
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
          class="btn ico i-view sm primary"
          (click)="showSal.set(false); viewing.set(r)"
          title="View"
          aria-label="View"
        ></button>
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
            [class.i-hide]="r.status === 'active'"
            [class.i-show]="r.status !== 'active'"
            (click)="toggle(r)"
            [title]="r.status === 'active' ? 'Hide' : 'Show'"
            [attr.aria-label]="r.status === 'active' ? 'Hide' : 'Show'"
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
          <h3>{{ f.id ? 'Edit' : 'Add' }} Employee</h3>
          <div class="fgrid">
            <label
              >Employee Name *<input name="name" [(ngModel)]="f.name" required maxlength="120"
            /></label>
            <label
              >Designation *<select name="dg" [(ngModel)]="f.designation_id" required>
                <option [ngValue]="null" disabled>Choose designation</option>
                @for (d of designations(); track d.id) {
                  <option [ngValue]="d.id">{{ d.name }} ({{ d.code }})</option>
                }
              </select>
              @if (!designations().length) {
                <small class="muted">Add designations first (Details → Designations).</small>
              }
            </label>
            <label
              >Employee Code<input
                name="code"
                [(ngModel)]="f.emp_code"
                maxlength="20"
                placeholder="Auto (KSE0001…)"
                style="text-transform:uppercase"
            /></label>
            <label
              >ID No<input
                name="idno"
                [(ngModel)]="f.id_no"
                maxlength="40"
                placeholder="e.g. ID card number"
            /></label>
            <label
              >Date of Birth<input name="dob" type="date" [(ngModel)]="f.dob" [max]="today"
            /></label>
            <label
              >Date of Joining<input name="doj" type="date" [(ngModel)]="f.joining_date"
            /></label>
            <label
              >Gender<select name="g" [(ngModel)]="f.gender">
                <option value="">—</option>
                @for (g of genders; track g) {
                  <option [value]="g">{{ g }}</option>
                }
              </select></label
            >
            <label
              >Blood Group<select name="bg" [(ngModel)]="f.blood_group">
                <option value="">—</option>
                @for (b of bloods; track b) {
                  <option [value]="b">{{ b }}</option>
                }
              </select></label
            >
            <div class="stype">
              <span>Salary Type *</span>
              <div class="seg">
                <button
                  type="button"
                  [class.on]="f.salary_type === 'daily'"
                  (click)="f.salary_type = 'daily'"
                >
                  Day salary
                </button>
                <button
                  type="button"
                  [class.on]="f.salary_type === 'monthly'"
                  (click)="f.salary_type = 'monthly'"
                >
                  Monthly fixed
                </button>
              </div>
            </div>
            @if (f.salary_type === 'monthly') {
              <label
                >Monthly Salary (₹) *<input
                  name="msal"
                  type="number"
                  min="1"
                  step="1"
                  [(ngModel)]="f.monthly_salary"
                  required
                />
                <small class="muted">Fixed every month – not calculated per day.</small></label
              >
            } @else {
              <label
                >Per Day Salary (₹) *<input
                  name="sal"
                  type="number"
                  min="1"
                  step="1"
                  [(ngModel)]="f.per_day_salary"
                  required
                />
                <small class="muted">Paid for each day marked present.</small></label
              >
            }
            <div class="stype">
              <span>Salary Included *</span>
              <div class="seg">
                <button
                  type="button"
                  [class.on]="f.in_payroll !== false"
                  (click)="f.in_payroll = true"
                >
                  ✅ Yes – in payroll
                </button>
                <button
                  type="button"
                  [class.on]="f.in_payroll === false"
                  (click)="f.in_payroll = false"
                >
                  🚫 No
                </button>
              </div>
              <small class="muted"
                >Choose No for people not paid through payroll (e.g. owner).</small
              >
            </div>
            <label
              >Status<select name="st" [(ngModel)]="f.status">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select></label
            >
          </div>
          <label class="full"
            >Other details (notes)<textarea
              name="notes"
              rows="3"
              [(ngModel)]="f.notes"
              maxlength="5000"
              placeholder="Address, phone, bank details, emergency contact, anything else…"
            ></textarea>
          </label>
          <div class="fgrid docs">
            @for (d of docs; track d.kind) {
              <div class="doc">
                <div class="doc-head">
                  <b>{{ d.label }}</b>
                  @if (f['has_' + d.kind] && !files[d.kind]) {
                    <span class="badge b-present">✓ Uploaded</span><span class="grow"></span>
                    <button
                      type="button"
                      class="btn ico i-view sm"
                      (click)="view(f, d.kind)"
                      title="View"
                      aria-label="View"
                    ></button>
                    <button
                      type="button"
                      class="btn ico i-del sm danger"
                      (click)="removeDoc(f, d.kind)"
                      title="Remove"
                      aria-label="Remove"
                    ></button>
                  }
                </div>
                <input type="file" accept="image/jpeg,image/png" (change)="pick(d.kind, $event)" />
                <small class="muted"
                  >Photo only (JPG or PNG) · max {{ maxMb }} MB{{
                    files[d.kind] ? ' · selected: ' + files[d.kind]!.name : ''
                  }}</small
                >
              </div>
            }
          </div>
          @if (err()) {
            <div class="alert err">{{ err() }}</div>
          }
          <div class="row end">
            <button type="button" class="btn" (click)="form.set(null)">Cancel</button>
            <button class="btn primary" [disabled]="fm.invalid || busy()">
              {{ busy() ? 'Saving…' : 'Save' }}
            </button>
          </div>
        </form>
      </div>
    }

    @if (viewing(); as v) {
      <div class="modal-bg" (click)="viewing.set(null)">
        <div class="card modal sm" (click)="$event.stopPropagation()">
          <button
            type="button"
            class="m-x"
            (click)="viewing.set(null)"
            aria-label="Close"
            title="Close"
          >
            ✕
          </button>
          <h3>{{ v.name }}</h3>
          <table class="mini">
            <tbody>
              <tr>
                <td>Employee Code</td>
                <td>{{ v.emp_code }}</td>
              </tr>
              <tr>
                <td>ID No</td>
                <td>{{ v.id_no || '—' }}</td>
              </tr>
              <tr>
                <td>Designation</td>
                <td>{{ v.designation_name || '—' }}</td>
              </tr>
              <tr>
                <td>Date of Joining</td>
                <td>{{ v.joining_date ? dmy(v.joining_date) : '—' }}</td>
              </tr>
              <tr>
                <td>Salary Included</td>
                <td>{{ v.in_payroll === false ? '🚫 No' : '✅ Yes' }}</td>
              </tr>
              <tr>
                <td>Salary Type</td>
                <td>{{ v.salary_type === 'monthly' ? 'Monthly fixed' : 'Day salary' }}</td>
              </tr>
              <tr>
                <td>{{ v.salary_type === 'monthly' ? 'Monthly Salary' : 'Per Day Salary' }}</td>
                <td>
                  <span class="sal"
                    ><b>{{
                      showSal()
                        ? inr(v.salary_type === 'monthly' ? v.monthly_salary : v.per_day_salary)
                        : mask
                    }}</b>
                    <button
                      type="button"
                      class="eye"
                      (click)="showSal.set(!showSal())"
                      [attr.aria-label]="showSal() ? 'Hide salary' : 'Show salary'"
                      [title]="showSal() ? 'Hide salary' : 'Show salary'"
                    >
                      {{ showSal() ? '🙈' : '👁' }}
                    </button></span
                  >
                </td>
              </tr>
              @if (v.notes) {
                <tr>
                  <td>Other details</td>
                  <td style="white-space:pre-wrap">{{ v.notes }}</td>
                </tr>
              }
              <tr>
                <td>Salary paid till</td>
                <td>{{ v.paid_till ? dmy(v.paid_till) : 'Not paid yet' }}</td>
              </tr>
              <tr>
                <td>Date of Birth</td>
                <td>{{ dmy(v.dob) }}</td>
              </tr>
              <tr>
                <td>Gender</td>
                <td>{{ v.gender || '—' }}</td>
              </tr>
              <tr>
                <td>Blood Group</td>
                <td>{{ v.blood_group || '—' }}</td>
              </tr>
              <tr>
                <td>Status</td>
                <td>{{ v.status === 'active' ? 'Active' : 'Inactive' }}</td>
              </tr>
              <tr>
                <td>Aadhaar</td>
                <td>
                  @if (v.has_aadhaar) {
                    <button
                      class="btn ico i-view sm"
                      (click)="view(v, 'aadhaar')"
                      title="View document"
                      aria-label="View document"
                    ></button>
                  } @else {
                    Not uploaded
                  }
                </td>
              </tr>
              <tr>
                <td>ID Card</td>
                <td>
                  @if (v.has_pan) {
                    <button
                      class="btn ico i-view sm"
                      (click)="view(v, 'pan')"
                      title="View document"
                      aria-label="View document"
                    ></button>
                  } @else {
                    Not uploaded
                  }
                </td>
              </tr>
            </tbody>
          </table>
          <div class="row end">
            <button class="btn" (click)="viewing.set(null)">Close</button>
            <button class="btn i-edit primary" (click)="viewing.set(null); open(v)">Edit</button>
          </div>
        </div>
      </div>
    }`,
  styles: [
    `
      .docs {
        margin-top: 1rem;
      }
      .doc-head {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        min-height: 32px;
      }
      .doc-head .grow {
        flex: 1;
      }
      .doc-head .badge {
        font-size: 0.7rem;
      }
      .doc {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        padding: 0.8rem;
        border: 1px dashed #cbd5e1;
        border-radius: 8px;
      }
      .doc .btn {
        align-self: flex-start;
      }
      .sal {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
      }
      .eye {
        border: 1px solid var(--line);
        background: var(--brand-50);
        border-radius: 999px;
        width: 34px;
        height: 34px;
        cursor: pointer;
        font-size: 1rem;
      }
      .stype {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        font-size: 0.85rem;
        color: var(--muted);
      }
      .seg {
        display: grid;
        grid-template-columns: 1fr 1fr;
        background: var(--soft);
        border-radius: 10px;
        padding: 3px;
      }
      .seg button {
        border: 0;
        background: none;
        padding: 0.5rem 0.3rem;
        white-space: nowrap;
        font-size: 0.85rem;
        border-radius: 8px;
        font: inherit;
        font-weight: 600;
        color: var(--muted);
        cursor: pointer;
      }
      .seg button.on {
        background: var(--card);
        color: var(--brand);
        box-shadow: 0 1px 4px #0f172a22;
      }
    `,
  ],
})
export class Employees {
  private api = inject(Api);
  auth = inject(Auth);
  q = '';
  status = '';
  genders = GENDERS;
  bloods = BLOOD_GROUPS;
  maxMb = MAX_MB;
  today = new Date().toISOString().slice(0, 10);
  docs = [
    { kind: 'aadhaar', label: 'Aadhaar' },
    { kind: 'pan', label: 'ID Card' },
  ];
  form = signal<any>(null);
  viewing = signal<Employee | null>(null);
  showSal = signal(false);
  mask = MASK;
  designations = signal<Designation[]>([]);
  inr = inr;
  dmy = dmy;
  files: Record<string, File | null> = {};
  err = signal('');
  busy = signal(false);
  private timer: any;

  list = new ListState<Employee>((q) => this.api.get<Page<Employee>>('/employees', q), {
    sort: 'name',
    order: 'asc',
  });
  cols: Column[] = [
    { key: 'name', label: 'Employee Name', sortable: true },
    { key: 'emp_code', label: 'Code', sortable: true },
    {
      key: 'designation_name',
      label: 'Designation',
      sortable: true,
      format: (r) => r.designation_name || '—',
    },
    { mobile: false, key: 'dob', label: 'DOB', sortable: true, format: (r) => dmy(r.dob) },
    {
      mobile: false,
      key: 'gender',
      label: 'Gender',
      sortable: true,
      format: (r) => r.gender || '—',
    },
    {
      mobile: false,
      key: 'blood_group',
      label: 'Blood',
      sortable: true,
      format: (r) => r.blood_group || '—',
    },
    {
      mobile: false,
      key: 'salary_type',
      label: 'Salary Type',
      sortable: true,
      format: (r) => (r.salary_type === 'monthly' ? 'Monthly fixed' : 'Day salary'),
      cls: (r) => `badge ${r.salary_type === 'monthly' ? 'b-leave' : 'b-generated'}`,
    },
    { mobile: false, key: 'per_day_salary', label: 'Salary', align: 'right', format: () => MASK },
    {
      mobile: false,
      key: 'paid_till',
      label: 'Salary Paid Till',
      format: (r) => (r.paid_till ? '✔ ' + dmy(r.paid_till) : 'Not paid yet'),
      cls: (r) => `badge ${r.paid_till ? 'b-paid' : 'b-generated'}`,
    },
    {
      mobile: false,
      key: 'docs',
      label: 'Documents',
      format: (r) =>
        [r.has_aadhaar && 'Aadhaar', r.has_pan && 'ID Card'].filter(Boolean).join(', ') || '—',
    },
    {
      mobile: false,
      key: 'status',
      label: 'Status',
      sortable: true,
      format: (r) => (r.status === 'active' ? 'Active' : 'Inactive'),
      cls: (r) => `badge b-${r.status === 'active' ? 'present' : 'absent'}`,
    },
  ];

  constructor() {
    this.list.load();
    this.api.get<Designation[]>('/designations/options').subscribe((d) => this.designations.set(d));
  }
  search(v: string) {
    this.q = v;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.list.setFilter({ q: v }), 300);
  }

  open(e?: Employee) {
    this.err.set('');
    this.files = {};
    this.form.set(
      e
        ? { ...e }
        : {
            name: '',
            designation_id: null,
            emp_code: '',
            dob: '',
            gender: '',
            blood_group: '',
            salary_type: 'daily',
            per_day_salary: null,
            monthly_salary: null,
            status: 'active',
          },
    );
  }

  pick(kind: string, ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0] ?? null;
    if (file && file.size > MAX_MB * 1024 * 1024) {
      this.err.set(`${file.name} is larger than ${MAX_MB} MB`);
      (ev.target as HTMLInputElement).value = '';
      return;
    }
    this.err.set('');
    this.files[kind] = file;
  }

  private body(f: any) {
    return {
      name: f.name.trim(),
      designation_id: f.designation_id,
      emp_code: (f.emp_code || '').trim() || null,
      dob: f.dob || null,
      id_no: (f.id_no || '').trim(),
      notes: (f.notes || '').trim(),
      joining_date: f.joining_date || null,
      in_payroll: f.in_payroll !== false,
      gender: f.gender,
      blood_group: f.blood_group,
      salary_type: f.salary_type,
      per_day_salary: f.salary_type === 'daily' ? +f.per_day_salary || 0 : 0,
      monthly_salary: f.salary_type === 'monthly' ? +f.monthly_salary || 0 : 0,
      status: f.status,
    };
  }

  /** Non-super users hide/show instead of deleting (history is kept). */
  toggle(r: any) {
    const hidden = r.status !== 'active';
    if (
      !hidden &&
      !confirm(
        `Hide ${r.name}? It will no longer appear in choices. You can show it again any time.`,
      )
    )
      return;
    this.api
      .put(`/employees/${r.id}`, this.body({ ...r, status: hidden ? 'active' : 'inactive' }))
      .subscribe({
        next: () => this.list.load(),
        error: () => {},
      });
  }

  save() {
    const f = this.form();
    const body = this.body(f);
    this.busy.set(true);
    const req = f.id
      ? this.api.put<Employee>(`/employees/${f.id}`, body)
      : this.api.post<Employee>('/employees', body);
    req.subscribe({
      next: (emp) => {
        // Upload any chosen documents after the record exists.
        const uploads: Observable<unknown>[] = Object.entries(this.files)
          .filter(([, file]) => file)
          .map(([kind, file]) => this.api.upload(`/employees/${emp.id}/documents/${kind}`, file!));
        concat(of(null), ...uploads)
          .pipe(last())
          .subscribe({
            next: () => {
              this.busy.set(false);
              this.form.set(null);
              this.list.load();
            },
            error: (e) => {
              this.busy.set(false);
              this.form.set({ ...f, ...emp });
              this.err.set('Saved, but upload failed: ' + errMsg(e));
              this.list.load();
            },
          });
      },
      error: (e) => {
        this.busy.set(false);
        this.err.set(errMsg(e));
      },
    });
  }

  view(e: Employee, kind: string) {
    this.api.download(
      `/employees/${e.id}/documents/${kind}`,
      {},
      `${e.name} – ${kind === 'pan' ? 'ID card' : 'Aadhaar'}`,
      true,
    );
  }

  removeDoc(e: Employee, kind: string) {
    if (!confirm(`Remove the uploaded ${kind === 'pan' ? 'ID card' : 'Aadhaar'} document?`)) return;
    this.api.delete<Employee>(`/employees/${e.id}/documents/${kind}`).subscribe({
      next: (emp) => {
        this.form.update((f) => ({ ...f, ...emp }));
        this.list.load();
      },
      error: (x) => this.err.set(errMsg(x)),
    });
  }

  remove(e: Employee) {
    if (!confirm(`Delete employee ${e.name} (${e.emp_code})?`)) return;
    this.api
      .delete(`/employees/${e.id}`)
      .subscribe({ next: () => this.list.load(), error: () => {} });
  }
}
