import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { dmy } from '../shared/fmt';
import { Auth, errMsg } from '../core/auth';

const LABELS: Record<string, string> = {
  attendance: 'Attendance',
  stations: 'Stations',
  shifts: 'Shifts',
  employees: 'Employees',
  salary: 'Payroll',
  reports: 'Reports',
  worklog: 'Work Done',
  users: 'Users',
  roles: 'Roles',
};

@Component({
  selector: 'app-profile',
  imports: [FormsModule],
  template: ` @if (auth.user(); as u) {
    @if (u.must_change_password) {
      <div class="card mustpw">
        🔑
        <div>
          <b>Welcome! Please set your own password.</b><br />
          <span
            >You signed in with a temporary password. Enter it as the current password below, then
            choose a new one.</span
          >
        </div>
      </div>
    }
    @if (bio(); as b) {
      <section class="card bio">
        <h3>🪪 My Details</h3>
        <div class="bgrid">
          <div>
            <small>Name</small><b>{{ b.name }}</b>
          </div>
          <div>
            <small>Employee ID</small><b>{{ b.emp_code }}</b>
          </div>
          <div>
            <small>ID No</small><b>{{ b.id_no || '—' }}</b>
          </div>
          <div>
            <small>Designation</small><b>{{ b.designation || '—' }}</b>
          </div>
          <div>
            <small>Date of Joining</small><b>{{ b.joining_date ? dmy(b.joining_date) : '—' }}</b>
          </div>
          <div>
            <small>Date of Birth</small><b>{{ b.dob ? dmy(b.dob) : '—' }}</b>
          </div>
          <div>
            <small>Gender</small><b>{{ b.gender || '—' }}</b>
          </div>
          <div>
            <small>Blood Group</small><b>{{ b.blood_group || '—' }}</b>
          </div>
          <div>
            <small>Status</small><b>{{ b.status === 'active' ? '🟢 Active' : '⚪ Inactive' }}</b>
          </div>
        </div>
        @if (b.notes) {
          <div class="notes">
            <small>Other details</small>
            <p>{{ b.notes }}</p>
          </div>
        }
        <div class="docs">
          <button class="btn" [disabled]="!b.has_aadhaar" (click)="doc('aadhaar')">
            🪪 Aadhaar card{{ b.has_aadhaar ? '' : ' – not uploaded' }}
          </button>
          <button class="btn" [disabled]="!b.has_idcard" (click)="doc('idcard')">
            🆔 ID card{{ b.has_idcard ? '' : ' – not uploaded' }}
          </button>
        </div>
      </section>
    }
    <div class="acc">
      <section class="card pc">
        <div class="ring">
          <div class="av">{{ initials() }}</div>
          <span class="badge-ic">👤</span>
        </div>
        <h3>{{ u.full_name }}</h3>
        <p class="muted">
          &#64;{{ u.username }} · <b class="role">{{ u.role_name }}</b>
        </p>
        <div class="perms">
          @if (u.is_super) {
            <span class="pp all">✨ Full access</span>
          } @else {
            @for (p of u.permissions; track p) {
              <span class="pp">{{ label(p) }}</span>
            } @empty {
              <span class="pp">Dashboard</span>
            }
          }
        </div>
        <table class="mini">
          <tbody>
            <tr>
              <td>📧 Email</td>
              <td>{{ u.email || '—' }}</td>
            </tr>
            <tr>
              <td>📱 Phone</td>
              <td>{{ u.phone || '—' }}</td>
            </tr>
            @if (u.employee_name) {
              <tr>
                <td>👷 Employee</td>
                <td>{{ u.employee_name }}</td>
              </tr>
            }
          </tbody>
        </table>
      </section>

      <form class="card pc" (ngSubmit)="change()" #fm="ngForm">
        <div class="key" [class.spin]="ok()">🔑</div>
        <h3>Change Password</h3>
        <p class="muted small">
          Use at least 6 characters. Keep it secret – even from friends on site 😉
        </p>
        <label
          >Current password<input
            name="o"
            type="password"
            [(ngModel)]="oldPw"
            required
            autocomplete="current-password"
        /></label>
        <label
          >New password<input
            name="n"
            type="password"
            [(ngModel)]="newPw"
            required
            minlength="6"
            autocomplete="new-password"
        /></label>
        <div class="meter">
          <span [style.width.%]="strength() * 25" [class]="'s' + strength()"></span>
        </div>
        <label
          >Confirm new password<input
            name="c"
            type="password"
            [(ngModel)]="confirmPw"
            required
            autocomplete="new-password"
        /></label>
        @if (msg()) {
          <div class="alert" [class.err]="!ok()">{{ msg() }}</div>
        }
        <button class="btn primary block" [disabled]="fm.invalid">Update password</button>
      </form>
    </div>
  }`,
  styles: [
    `
      .mustpw {
        max-width: 900px;
        margin: 0 auto 1.2rem;
        display: flex;
        gap: 0.8rem;
        align-items: flex-start;
        font-size: 1.6rem;
        border: 2px solid #f59e0b;
        background: #fffbeb;
        color: #78350f;
      }
      .mustpw div {
        font-size: 0.9rem;
      }
      .notes {
        margin-top: 0.7rem;
        background: var(--soft);
        border-radius: 12px;
        padding: 0.6rem 0.8rem;
      }
      .notes small {
        color: var(--muted);
        font-size: 0.72rem;
      }
      .notes p {
        margin: 0.2rem 0 0;
        white-space: pre-wrap;
      }
      .bio {
        max-width: 900px;
        margin: 0 auto 1.2rem;
      }
      .bio h3 {
        margin: 0 0 0.8rem;
      }
      .bgrid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
        gap: 0.7rem;
      }
      .bgrid div {
        background: var(--soft);
        border-radius: 12px;
        padding: 0.6rem 0.8rem;
      }
      .bgrid small {
        display: block;
        color: var(--muted);
        font-size: 0.72rem;
      }
      .bgrid b {
        font-size: 0.95rem;
      }
      .docs {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-top: 0.9rem;
      }
      @media (max-width: 640px) {
        .bgrid {
          grid-template-columns: 1fr 1fr;
        }
        .docs .btn {
          flex: 1 1 100%;
        }
      }
      .acc {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
        gap: 1.2rem;
        max-width: 900px;
        margin: 0 auto;
      }
      .pc {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 0.55rem;
        padding: 1.8rem 1.4rem;
        animation: rise 0.5s cubic-bezier(0.2, 0.9, 0.3, 1) both;
      }
      .pc + .pc {
        animation-delay: 0.1s;
      }
      .pc label,
      .pc .alert,
      .pc table,
      .pc .meter {
        width: 100%;
        text-align: left;
      }
      .ring {
        position: relative;
        width: 104px;
        height: 104px;
        border-radius: 50%;
        padding: 4px;
        background: conic-gradient(#6366f1, #ec4899, #f59e0b, #10b981, #6366f1);
        animation: turn 6s linear infinite;
      }
      .av {
        width: 100%;
        height: 100%;
        border-radius: 50%;
        display: grid;
        place-items: center;
        background: var(--card);
        color: var(--brand);
        font-size: 2rem;
        font-weight: 800;
        animation: turn 6s linear infinite reverse;
      }
      .badge-ic {
        position: absolute;
        right: -2px;
        bottom: 2px;
        width: 34px;
        height: 34px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        background: var(--card);
        box-shadow: var(--shadow);
        animation: turn 6s linear infinite reverse;
      }
      .pc h3 {
        margin: 0.3rem 0 0;
        font-size: 1.2rem;
      }
      .pc p {
        margin: 0;
      }
      .small {
        font-size: 0.82rem;
      }
      .role {
        color: var(--brand);
      }
      .perms {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 0.35rem;
        margin: 0.3rem 0 0.6rem;
      }
      .pp {
        padding: 0.25rem 0.65rem;
        border-radius: 999px;
        background: var(--brand-50);
        color: var(--brand);
        font-size: 0.75rem;
        font-weight: 600;
      }
      .pp.all {
        background: linear-gradient(135deg, #6366f1, #ec4899);
        color: #fff;
      }
      .key {
        width: 84px;
        height: 84px;
        border-radius: 26px;
        display: grid;
        place-items: center;
        font-size: 2.4rem;
        background: linear-gradient(135deg, #fef3c7, #fde68a);
        box-shadow: 0 12px 28px -12px #d97706aa;
        animation: wiggle 2.8s ease-in-out infinite;
      }
      .key.spin {
        animation: unlock 0.8s ease;
      }
      .meter {
        height: 6px;
        border-radius: 9px;
        background: var(--soft);
        overflow: hidden;
        margin-top: -0.2rem;
      }
      .meter span {
        display: block;
        height: 100%;
        transition: width 0.3s;
      }
      .s1 {
        background: #ef4444;
      }
      .s2 {
        background: #f59e0b;
      }
      .s3 {
        background: #10b981;
      }
      .s4 {
        background: #059669;
      }
      @keyframes rise {
        from {
          opacity: 0;
          transform: translateY(16px);
        }
      }
      @keyframes turn {
        to {
          transform: rotate(360deg);
        }
      }
      @keyframes wiggle {
        0%,
        70%,
        100% {
          transform: rotate(0);
        }
        78% {
          transform: rotate(-14deg);
        }
        86% {
          transform: rotate(10deg);
        }
        93% {
          transform: rotate(-5deg);
        }
      }
      @keyframes unlock {
        50% {
          transform: rotate(90deg) scale(1.15);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .ring,
        .av,
        .badge-ic,
        .key,
        .pc {
          animation: none;
        }
      }
    `,
  ],
})
export class Profile {
  private api = inject(Api);
  auth = inject(Auth);
  oldPw = '';
  newPw = '';
  confirmPw = '';
  dmy = dmy;
  /** Own employee details (never salary) for staff logins linked to an employee. */
  bio = signal<any>(null);
  constructor() {
    if (this.auth.user()?.employee_id)
      this.api.get<any>('/me/profile').subscribe((b) => this.bio.set(b));
  }
  doc(kind: string) {
    this.api.download(
      `/me/documents/${kind}`,
      {},
      kind === 'idcard' ? 'My ID card' : 'My Aadhaar card',
      true,
    );
  }
  msg = signal('');
  ok = signal(false);
  initials = computed(() =>
    (this.auth.user()?.full_name ?? '?')
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase(),
  );
  label(p: string) {
    return LABELS[p] ?? p;
  }
  strength() {
    const p = this.newPw;
    if (!p) return 0;
    return (
      Math.min(
        4,
        (p.length >= 6 ? 1 : 0) +
          (p.length >= 10 ? 1 : 0) +
          (/[A-Z]/.test(p) && /[a-z]/.test(p) ? 1 : 0) +
          (/[\d\W]/.test(p) ? 1 : 0),
      ) || 1
    );
  }

  change() {
    if (this.newPw !== this.confirmPw) {
      this.ok.set(false);
      this.msg.set('New passwords do not match');
      return;
    }
    this.api
      .post('/auth/change-password', { old_password: this.oldPw, new_password: this.newPw })
      .subscribe({
        next: () => {
          this.ok.set(true);
          this.msg.set('Password updated 🔐 – you can now use the app');
          this.oldPw = this.newPw = this.confirmPw = '';
          this.auth.passwordChanged();
        },
        error: (e) => {
          this.ok.set(false);
          this.msg.set(errMsg(e));
        },
      });
  }
}
