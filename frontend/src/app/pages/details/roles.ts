import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, Perm, Role } from '../../core/api';
import { Auth, errMsg } from '../../core/auth';

@Component({
  selector: 'app-roles',
  imports: [FormsModule],
  template: ` <div class="head">
      <p class="muted">✅ Tick a box to give a role that access. Changes save instantly.</p>
      <button class="btn i-add primary" (click)="open()">Add Role</button>
    </div>
    <input
      class="search rsearch"
      placeholder="Search roles…"
      [ngModel]="q()"
      (ngModelChange)="q.set($event); page.set(1)"
    />
    <div class="card mx-card">
      <div class="mx-wrap">
        <table class="mx">
          <thead>
            <tr>
              <th class="rc">Role</th>
              @for (p of perms(); track p.key) {
                <th>
                  <span class="pi">{{ icon(p.key) }}</span><span class="pl">{{ p.label }}</span>
                </th>
              }
              <th><span class="pi">👁</span><span class="pl">View only</span></th>
              <th class="ac"></th>
            </tr>
          </thead>
          <tbody>
            @for (r of shown(); track r.id) {
              <tr [class.super]="r.is_super">
                <td class="rc">
                  <b>{{ r.name }}</b>
                  <button
                    type="button"
                    class="who"
                    (click)="whoOf.set(whoOf() === r.id ? null : r.id)"
                    [attr.aria-expanded]="whoOf() === r.id"
                    [title]="(r.user_names || []).join(', ')"
                  >
                    👥 {{ r.user_count }} user{{ r.user_count === 1 ? '' : 's' }}
                    {{ whoOf() === r.id ? '▴' : '▾' }}
                  </button>
                  @if (whoOf() === r.id) {
                    <span class="names">
                      @for (n of r.user_names || []; track n) {
                        <i>{{ n }}</i>
                      } @empty {
                        <em>No one yet</em>
                      }
                    </span>
                  } @else if (r.user_count && r.user_count <= 3) {
                    <span class="names">
                      @for (n of r.user_names || []; track n) {
                        <i>{{ n }}</i>
                      }
                    </span>
                  }
                </td>
                @for (p of perms(); track p.key) {
                  <td class="cc">
                    <label
                      class="tick"
                      [class.on]="r.is_super || r.permissions.includes(p.key)"
                      [title]="p.label"
                    >
                      <input
                        type="checkbox"
                        [checked]="r.is_super || r.permissions.includes(p.key)"
                        [disabled]="r.is_super || busy() === r.id || (mine(r) && p.key === 'roles')"
                        (change)="flip(r, p.key, $any($event.target).checked)"
                        [attr.aria-label]="r.name + ' – ' + p.label"
                      /><span>✓</span></label
                    >
                  </td>
                }
                <td class="cc">
                  <label
                    class="tick vo"
                    [class.on]="r.read_only"
                    [class.lock]="mine(r)"
                    [title]="
                      mine(r)
                        ? 'This is your own role – it cannot be made view-only'
                        : 'View only – can see, cannot change'
                    "
                  >
                    <input
                      type="checkbox"
                      [checked]="r.read_only"
                      [disabled]="r.is_super || busy() === r.id || mine(r)"
                      (change)="flipRo(r, $any($event.target).checked)"
                      [attr.aria-label]="r.name + ' – view only'"
                    /><span>👁</span></label
                  >
                </td>
                <td class="ac">
                  @if (!r.is_super) {
                    <button
                      class="btn ico i-edit sm"
                      (click)="open(r)"
                      title="Edit name"
                      aria-label="Edit"
                    ></button>
                    @if (auth.isSuper()) {
                      <button
                        class="btn ico i-del sm danger"
                        (click)="remove(r)"
                        title="Delete"
                        aria-label="Delete"
                      ></button>
                    }
                  }
                </td>
              </tr>
            } @empty {
              <tr>
                <td [attr.colspan]="perms().length + 3" class="muted empty">No roles found.</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div class="pager">
        <span class="muted"
          >{{ filtered().length ? (page() - 1) * size() + 1 : 0 }}–{{
            min(page() * size(), filtered().length)
          }}
          of {{ filtered().length }}</span
        >
        <span class="grow"></span>
        <select
          [ngModel]="size()"
          (ngModelChange)="size.set(+$event); page.set(1)"
          aria-label="Rows per page"
        >
          @for (n of [5, 10, 25, 50]; track n) {
            <option [ngValue]="n">{{ n }}</option>
          }
        </select>
        <button
          class="btn sm"
          [disabled]="page() <= 1"
          (click)="page.set(page() - 1)"
          aria-label="Previous"
        >
          ‹
        </button>
        <span>Page {{ page() }} / {{ pages() }}</span>
        <button
          class="btn sm"
          [disabled]="page() >= pages()"
          (click)="page.set(page() + 1)"
          aria-label="Next"
        >
          ›
        </button>
      </div>
    </div>

    @if (form(); as f) {
      <div class="modal-bg" (click)="form.set(null)">
        <form
          class="card modal sm"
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
          <h3>{{ f.id ? 'Edit' : 'Add' }} Role</h3>
          <label
            >Role Name *<input name="n" [(ngModel)]="f.name" required minlength="2" maxlength="60"
          /></label>
          <label>Description<input name="d" [(ngModel)]="f.description" maxlength="255" /></label>
          <label class="chk"
            ><input
              type="checkbox"
              name="ro"
              [(ngModel)]="f.read_only"
              [disabled]="f.id && f.id === auth.user()?.role_id"
            />
            👁 View only – can see everything ticked, cannot add / edit / hide</label
          >
          <fieldset class="pset">
            <legend>Permissions</legend>
            @for (p of perms(); track p.key) {
              <label class="chk"
                ><input
                  type="checkbox"
                  [name]="'p_' + p.key"
                  [ngModel]="f.permissions.includes(p.key)"
                  (ngModelChange)="toggle(p.key, $event)"
                />
                {{ p.label }}</label
              >
            }
          </fieldset>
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
  styles: [
    `
      .rsearch {
        width: 100%;
        max-width: 320px;
        margin-bottom: 0.8rem;
      }
      :host {
        display: block;
        min-width: 0;
      }
      .mx-card {
        padding: 0;
        overflow: hidden;
        min-width: 0;
        max-width: 100%;
        border-radius: 18px;
      }
      .mx-wrap {
        position: relative;
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
      }
      .mx {
        width: 100%;
        border-collapse: separate;
        border-spacing: 0;
        min-width: 640px;
      }
      .mx th,
      .mx td {
        padding: 0.7rem 0.5rem;
        border-bottom: 1px solid var(--line);
        text-align: center;
        white-space: nowrap;
      }
      .mx thead th {
        background: var(--soft);
        font-size: 0.72rem;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        color: var(--text2);
      }
      .mx th .pi {
        display: block;
        font-size: 1.1rem;
        margin-bottom: 0.15rem;
      }
      .mx th .pl {
        display: block;
        white-space: normal;
        max-width: 112px;
        margin: 0 auto;
        line-height: 1.25;
      }
      .mx thead th {
        vertical-align: bottom;
      }
      .mx .rc {
        text-align: left;
        position: sticky;
        left: 0;
        background: var(--card);
        z-index: 1;
        min-width: 150px;
        box-shadow: 2px 0 6px -4px #0003;
      }
      .mx thead .rc {
        background: var(--soft);
      }
      .who {
        display: inline-block;
        margin-top: 0.2rem;
        border: 0;
        background: var(--soft);
        color: var(--text2);
        font: inherit;
        font-size: 0.72rem;
        padding: 0.15rem 0.5rem;
        border-radius: 999px;
        cursor: pointer;
      }
      .who:hover {
        background: var(--brand-50);
        color: var(--brand);
      }
      .names {
        display: flex;
        flex-wrap: wrap;
        gap: 0.25rem;
        margin-top: 0.3rem;
        max-width: 240px;
        white-space: normal;
      }
      .names i {
        font-style: normal;
        font-size: 0.72rem;
        background: var(--brand-50);
        color: var(--brand);
        padding: 0.1rem 0.45rem;
        border-radius: 6px;
      }
      .names em {
        font-size: 0.72rem;
        color: var(--muted);
      }
      .mx .rc small {
        display: block;
        color: var(--muted);
        font-size: 0.75rem;
        margin-top: 0.1rem;
      }
      .mx tbody tr:hover td {
        background: var(--brand-50);
      }
      .mx tr.super .rc b {
        color: #059669;
      }
      .tick {
        display: inline-grid;
        place-items: center;
        cursor: pointer;
      }
      .tick input {
        position: absolute;
        opacity: 0;
        pointer-events: none;
      }
      .tick span {
        width: 28px;
        height: 28px;
        border-radius: 9px;
        border: 2px solid var(--line);
        display: grid;
        place-items: center;
        color: transparent;
        font-weight: 800;
        transition: all 0.15s;
        background: var(--card);
      }
      .tick.vo.on span {
        background: linear-gradient(135deg, #38bdf8, #0284c7) !important;
        border-color: #0284c7 !important;
      }
      .tick.vo span {
        color: transparent;
      }
      .tick.vo.on span {
        color: #fff;
      }
      .tick.on span {
        background: linear-gradient(135deg, #10b981, #059669);
        border-color: #059669;
        color: #fff;
        box-shadow: 0 3px 8px -2px #05966966;
      }
      .tick:hover span {
        transform: scale(1.08);
      }
      .tick input:focus-visible + span {
        outline: 2px solid var(--brand);
        outline-offset: 2px;
      }
      .tick.lock {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .tick input:disabled + span {
        cursor: default;
        opacity: 0.75;
      }
      .ac {
        display: flex;
        gap: 0.3rem;
        justify-content: center;
      }
      .empty {
        padding: 1.5rem;
      }
      .pager {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.7rem 1rem;
        flex-wrap: wrap;
        font-size: 0.85rem;
      }
      .pager .grow {
        flex: 1;
      }
      .pset {
        border: 1px solid var(--line);
        border-radius: 8px;
        padding: 0.6rem 0.9rem;
        display: grid;
        gap: 0.4rem;
      }
      .pset legend {
        font-size: 0.85rem;
        color: var(--text2);
        padding: 0 0.3rem;
      }
      @media (max-width: 640px) {
        .rsearch {
          max-width: none;
        }
        .mx {
          min-width: 640px;
        }
        .mx th,
        .mx td {
          padding: 0.55rem 0.35rem;
        }
        .mx th .pl {
          font-size: 0.62rem;
        }
        .mx .rc {
          min-width: 118px;
        }
        .tick span {
          width: 26px;
          height: 26px;
        }
        .pager {
          justify-content: center;
        }
        .pager .grow {
          display: none;
        }
      }
    `,
  ],
})
export class Roles {
  private api = inject(Api);
  auth = inject(Auth);
  roles = signal<Role[]>([]);
  perms = signal<{ key: Perm; label: string }[]>([]);
  form = signal<any>(null);
  err = signal('');
  whoOf = signal<number | null>(null);
  q = signal('');
  page = signal(1);
  size = signal(10);
  busy = signal<number | null>(null);
  min = Math.min;
  filtered = computed(() => {
    const t = this.q().trim().toLowerCase();
    return this.roles().filter((r) => !t || r.name.toLowerCase().includes(t));
  });
  pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.size())));
  shown = computed(() =>
    this.filtered().slice((this.page() - 1) * this.size(), this.page() * this.size()),
  );
  private icons: Record<string, string> = {
    attendance: '🗓',
    stations: '🚉',
    shifts: '⏱',
    employees: '👷',
    salary: '💰',
    reports: '📊',
    worklog: '📝',
    users: '👤',
    roles: '🛡',
    backup: '💾',
  };
  icon(k: string) {
    return this.icons[k] ?? '•';
  }
  /** Tick / untick one permission – saved straight away. */
  flip(r: Role, key: Perm, on: boolean) {
    const permissions = on
      ? [...new Set([...r.permissions, key])]
      : r.permissions.filter((p) => p !== key);
    this.busy.set(r.id);
    this.api
      .put(`/roles/${r.id}`, {
        name: r.name,
        description: r.description,
        permissions,
        read_only: !!r.read_only,
      })
      .subscribe({
        next: () => {
          this.busy.set(null);
          this.roles.update((list) => list.map((x) => (x.id === r.id ? { ...x, permissions } : x)));
        },
        error: (e) => {
          this.busy.set(null);
          this.load();
        },
      });
  }

  constructor() {
    this.api.get<any[]>('/permissions').subscribe((p) => this.perms.set(p));
    this.load();
  }
  load() {
    this.api.get<Role[]>('/roles').subscribe((r) => this.roles.set(r));
  }
  open(r?: Role) {
    this.err.set('');
    this.form.set(
      r
        ? { ...r, permissions: [...r.permissions] }
        : { name: '', description: '', permissions: [] },
    );
  }
  flipRo(r: Role, on: boolean) {
    this.busy.set(r.id);
    this.api
      .put(`/roles/${r.id}`, {
        name: r.name,
        description: r.description,
        permissions: r.permissions,
        read_only: on,
      })
      .subscribe({
        next: () => {
          this.busy.set(null);
          this.roles.update((l) => l.map((x) => (x.id === r.id ? { ...x, read_only: on } : x)));
        },
        error: (e) => {
          this.busy.set(null);
          this.load();
        },
      });
  }
  /** The signed-in user's own role: can't be made view-only (that would lock them out). */
  mine(r: Role) {
    return r.id === this.auth.user()?.role_id;
  }
  toggle(key: Perm, on: boolean) {
    this.form.update((f) => ({
      ...f,
      permissions: on ? [...f.permissions, key] : f.permissions.filter((p: Perm) => p !== key),
    }));
  }
  save() {
    const f = this.form();
    const body = {
      name: f.name.trim(),
      description: f.description,
      permissions: f.permissions,
      read_only: !!f.read_only,
    };
    (f.id ? this.api.put(`/roles/${f.id}`, body) : this.api.post('/roles', body)).subscribe({
      next: () => {
        this.form.set(null);
        this.load();
      },
      error: (e) => this.err.set(errMsg(e)),
    });
  }
  remove(r: Role) {
    if (!confirm(`Delete role ${r.name}?`)) return;
    this.api.delete(`/roles/${r.id}`).subscribe({ next: () => this.load(), error: () => {} });
  }
}
