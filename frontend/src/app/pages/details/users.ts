import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, Page, Role, User } from '../../core/api';
import { Auth, errMsg } from '../../core/auth';
import { Column, DataTable } from '../../shared/data-table';
import { ListState } from '../../shared/list-state';

@Component({
  selector: 'app-users',
  imports: [DataTable, FormsModule],
  template: ` <div class="head">
      <input
        class="search"
        placeholder="Search name or username…"
        [ngModel]="q"
        (ngModelChange)="search($event)"
      />
      <button class="btn i-add primary" (click)="open()">Add User</button>
    </div>
    <p class="muted">
      Login accounts. What each user can open is decided by their role (see the Roles tab).
    </p>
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
        @if (!r.is_super || auth.isSuper()) {
          <button
            class="btn ico i-edit sm"
            (click)="open(r)"
            title="Edit"
            aria-label="Edit"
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
          <h3>{{ f.id ? 'Edit' : 'Add' }} User</h3>
          <div class="fgrid">
            <label>Full Name *<input name="fn" [(ngModel)]="f.full_name" required /></label>
            <label
              >Username *<input
                name="un"
                [(ngModel)]="f.username"
                required
                minlength="3"
                [disabled]="!!f.id"
                autocomplete="off"
            /></label>
            <label
              >Role *<select
                name="r"
                [(ngModel)]="f.role_id"
                required
                [disabled]="f.id === auth.user()?.id"
              >
                @for (r of roleOptions(); track r.id) {
                  <option [ngValue]="r.id">{{ r.name }}</option>
                }
              </select></label
            >
            <label
              >{{ f.id ? 'New Password (optional)' : 'Password *'
              }}<input
                name="pw"
                type="password"
                [(ngModel)]="f.password"
                [required]="!f.id"
                minlength="6"
                autocomplete="new-password"
            /></label>
            <label
              >Linked employee (field staff)<select name="emp" [(ngModel)]="f.employee_id">
                <option [ngValue]="null">— None (office login) —</option>
                @for (e of empOptions(); track e.id) {
                  <option
                    [ngValue]="e.id"
                    [disabled]="e.linked_user_id && e.linked_user_id !== f.id"
                  >
                    {{ e.name }} ({{ e.emp_code }}){{
                      e.linked_user_id && e.linked_user_id !== f.id ? ' – has a login' : ''
                    }}
                  </option>
                }
              </select>
              <small class="muted"
                >Linked staff see only their own attendance & work done – never salary.</small
              ></label
            >
            <label>Email<input name="em" type="email" [(ngModel)]="f.email" /></label>
            <label>Phone<input name="ph" [(ngModel)]="f.phone" /></label>
            @if (f.id) {
              <label class="chk"
                ><input
                  name="act"
                  type="checkbox"
                  [(ngModel)]="f.is_active"
                  [disabled]="f.id === auth.user()?.id"
                />
                Active (can log in)</label
              >
            }
          </div>
          @if (err()) {
            <div class="alert err">{{ err() }}</div>
          }
          <div class="row end">
            <button type="button" class="btn" (click)="form.set(null)">Cancel</button>
            <button class="btn primary" [disabled]="fm.invalid">Save</button>
          </div>
        </form>
      </div>
    }`,
})
export class Users {
  private api = inject(Api);
  auth = inject(Auth);
  q = '';
  form = signal<any>(null);
  err = signal('');
  roles = signal<Role[]>([]);
  empOptions = signal<
    { id: number; name: string; emp_code: string; linked_user_id: number | null }[]
  >([]);
  private timer: any;

  list = new ListState<User>((q) => this.api.get<Page<User>>('/users', q), {
    sort: 'full_name',
    order: 'asc',
  });
  cols: Column[] = [
    { key: 'full_name', label: 'Name', sortable: true },
    { key: 'username', label: 'Username', sortable: true },
    {
      key: 'employee_name',
      label: 'Employee',
      mobile: false,
      format: (r) => r.employee_name || '—',
    },
    {
      key: 'role_name',
      label: 'Role',
      sortable: true,
      cls: (r) => (r.is_super ? 'badge b-paid' : 'badge b-leave'),
    },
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
    this.api.get<Role[]>('/roles').subscribe((r) => this.roles.set(r));
    this.api.get<any[]>('/users/employee-options').subscribe((e) => this.empOptions.set(e));
  }
  /** Only Super Admin can hand out the Super Admin role. */
  roleOptions() {
    return this.roles().filter((r) => !r.is_super || this.auth.isSuper());
  }
  search(v: string) {
    this.q = v;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.list.setFilter({ q: v }), 300);
  }

  open(u?: User) {
    this.err.set('');
    const first = this.roleOptions().find((r) => !r.is_super);
    this.form.set(
      u
        ? { ...u, password: '' }
        : {
            full_name: '',
            username: '',
            role_id: first?.id,
            employee_id: null,
            password: '',
            email: '',
            phone: '',
            is_active: true,
          },
    );
  }

  save() {
    const f = this.form();
    const req = f.id
      ? this.api.put(`/users/${f.id}`, {
          full_name: f.full_name,
          email: f.email,
          phone: f.phone,
          is_active: f.is_active,
          employee_id: f.employee_id ?? null,
          ...(f.id !== this.auth.user()?.id ? { role_id: f.role_id } : {}),
          ...(f.password ? { password: f.password } : {}),
        })
      : this.api.post('/users', {
          full_name: f.full_name,
          username: f.username,
          password: f.password,
          role_id: f.role_id,
          employee_id: f.employee_id ?? null,
          email: f.email,
          phone: f.phone,
        });
    req.subscribe({
      next: () => {
        this.form.set(null);
        this.list.load();
        this.api.get<any[]>('/users/employee-options').subscribe((e) => this.empOptions.set(e));
      },
      error: (e) => this.err.set(errMsg(e)),
    });
  }
}
