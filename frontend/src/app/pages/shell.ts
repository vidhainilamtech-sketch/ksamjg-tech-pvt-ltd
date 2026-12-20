import { HeightVar } from '../shared/height-var';
import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { Auth } from '../core/auth';
import { EnquiryAlerts } from '../core/alerts';
import { Backups } from '../core/backup';
import { InstallApp } from '../core/install';
import { Perm } from '../core/api';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  /** colourful icon for the phone tab bar */
  emoji: string;
  perms: Perm[];
  short?: string;
  self?: boolean;
  staffOnly?: boolean;
}

/** perms: any of them grants the page. self: also open to field-staff logins linked to an employee.
 *  staffOnly: only for field-staff logins (who cannot use the full page). */
const NAV: NavItem[] = [
  { path: '/dashboard', short: 'Home', label: 'Dashboard', icon: '▦', emoji: '🏠', perms: [] },
  { path: '/attendance', label: 'Attendance', icon: '✓', emoji: '📅', perms: ['attendance'] },
  {
    path: '/my-attendance',
    short: 'My Days',
    label: 'My Attendance',
    icon: '✓',
    emoji: '📅',
    perms: [],
    staffOnly: true,
  },
  {
    path: '/work-done',
    short: 'Work',
    label: 'Work Done',
    icon: '✎',
    emoji: '🛠️',
    perms: ['worklog'],
  },
  {
    path: '/details',
    label: 'Masters',
    icon: '☰',
    emoji: '🗂️',
    perms: ['stations', 'shifts', 'employees', 'users', 'roles'],
  },
  { path: '/salary', label: 'Payroll', icon: '₹', emoji: '💰', perms: ['salary'] },
  { path: '/reports', label: 'Reports', icon: '▤', emoji: '📊', perms: ['reports', 'worklog'] },
  { path: '/backup', label: 'Backup', icon: '⛁', emoji: '💾', perms: ['backup'] },
  { path: '/profile', short: 'Account', label: 'My Account', icon: '◉', emoji: '👤', perms: [] },
];

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, HeightVar],
  template: ` <div class="shell" [class.open]="menu()" [class.ro]="auth.readOnly()">
    <aside>
      <div class="brand">
        <img src="logo-192.png" alt="" /><span
          >KSAMJG <small>TECHNOLOGIES PRIVATE LIMITED</small></span
        >
      </div>
      <nav>
        @for (n of nav(); track n.path) {
          <a [routerLink]="n.path" routerLinkActive="active" (click)="menu.set(false)"
            ><span class="ic">{{ n.icon }}</span
            >{{ n.label }}</a
          >
        }
        <a class="m-only" (click)="auth.logout()"><span class="ic">⎋</span>Logout</a>
      </nav>
      <div class="theme-sw in-menu" role="group" aria-label="Theme">
        @for (t of themes; track t.k) {
          <button
            type="button"
            [class.on]="theme() === t.k"
            (click)="setTheme(t.k)"
            [title]="t.l + ' theme'"
            [attr.aria-label]="t.l + ' theme'"
          >
            {{ t.i }}
          </button>
        }
      </div>
    </aside>
    <div class="backdrop" (click)="menu.set(false)"></div>
    <main>
      <header heightVar="--hdr-h">
        <button class="icon-btn burger" (click)="menu.set(!menu())" aria-label="Menu">☰</button>
        <img class="m-logo" src="logo-192.png" alt="KSAMJG" />
        <span class="title">{{ title() }}</span>
        <span class="grow"></span>
        <div class="theme-sw" role="group" aria-label="Theme">
          @for (t of themes; track t.k) {
            <button
              type="button"
              [class.on]="theme() === t.k"
              (click)="setTheme(t.k)"
              [title]="t.l + ' theme'"
              [attr.aria-label]="t.l + ' theme'"
            >
              {{ t.i }}
            </button>
          }
        </div>
        @if (auth.can('users')) {
          <a
            class="bell-btn"
            [class.ring]="alerts.count()"
            routerLink="/details/enquiries"
            [title]="alerts.count() ? alerts.count() + ' new enquiries' : 'Enquiries'"
            [attr.aria-label]="alerts.count() + ' new enquiries'"
            >🔔
            @if (alerts.count()) {
              <span class="bell-n">{{ alerts.count() > 9 ? '9+' : alerts.count() }}</span>
            }
          </a>
        }
        <div class="who">
          <span
            ><b>{{ auth.user()?.full_name }}</b
            ><small>{{ auth.user()?.role_name }}</small></span
          >
          <a class="avatar" routerLink="/profile" [title]="auth.user()?.full_name">{{
            initials()
          }}</a>
        </div>
        <button
          class="icon-btn m-out i-out"
          (click)="auth.logout()"
          aria-label="Logout"
          title="Logout"
        ></button>
        <button class="btn i-out sm logout" (click)="auth.logout()">Logout</button>
      </header>
      <section class="content">
        <router-outlet />
        <footer class="app-foot">
          <span>Designed &amp; Developed by</span>
          <a
            class="vn"
            href="https://vidhainilam.com"
            target="_blank"
            rel="noopener"
            title="vidhainilam.com"
            ><img class="vn-grow" src="vidhainilam-mark.png" alt="" width="26" height="26" /><b
              ><span class="v1">Vidhai</span><span class="v2">Nilam</span></b
            ></a
          >
        </footer>
      </section>
      <nav class="tabbar">
        @for (n of tabs(); track n.path) {
          <a [routerLink]="n.path" routerLinkActive="active"
            ><span class="ic emo">{{ n.emoji }}</span
            >{{ n.short || n.label }}</a
          >
        }
        <a (click)="more.set(true)" [class.active]="more()"><span class="ic emo">🧩</span>More</a>
      </nav>
      @if (more()) {
        <div class="more-bg" (click)="more.set(false)">
          <div
            class="more-sheet"
            (click)="$event.stopPropagation()"
            role="dialog"
            aria-label="More"
          >
            <span class="grab"></span>
            <button type="button" class="m-x more-x" (click)="more.set(false)" aria-label="Close">
              ✕
            </button>
            <div class="more-grid">
              @for (n of moreLinks(); track n.path) {
                <a [routerLink]="n.path" routerLinkActive="on" (click)="more.set(false)"
                  ><span class="mi">{{ n.emoji }}</span
                  >{{ n.label }}</a
                >
              }
              @if (app.available()) {
                <a (click)="app.install()" class="install-app"
                  ><span class="mi">📲</span>Install app</a
                >
              }
              <a (click)="auth.logout()" class="out"><span class="mi">🚪</span>Logout</a>
            </div>
            <div class="more-theme" role="group" aria-label="Theme">
              @for (t of themes; track t.k) {
                <button type="button" [class.on]="theme() === t.k" (click)="setTheme(t.k)">
                  {{ t.i }} {{ t.l }}
                </button>
              }
            </div>
          </div>
        </div>
      }
    </main>
  </div>`,
})
export class Shell {
  auth = inject(Auth);
  alerts = inject(EnquiryAlerts);
  app = inject(InstallApp);
  private _a = this.alerts.start();
  /** Daily automatic database backup (if the user switched it on, on this device). */
  private _b = inject(Backups).start();
  menu = signal(false);
  /** Phone "More" bottom sheet (no side menu on phones). */
  more = signal(false);
  moreLinks = computed(() => {
    const shown = new Set(this.tabs().map((t) => t.path));
    return this.nav().filter((n) => !shown.has(n.path));
  });
  themes = [
    { k: 'light', l: 'Light', i: '☀' },
    { k: 'white', l: 'White', i: '◻' },
    { k: 'dark', l: 'Dark', i: '☾' },
  ];
  theme = signal(localStorage.getItem('ksamjg_theme') || 'light');
  setTheme(t: string) {
    this.theme.set(t);
    localStorage.setItem('ksamjg_theme', t);
    document.documentElement.dataset['theme'] = t;
  }
  nav = computed(() => {
    const u = this.auth.user();
    const staff = !!u?.employee_id;
    return NAV.filter((n) =>
      n.staffOnly
        ? staff && !this.auth.can('attendance')
        : !n.perms.length || this.auth.can(...n.perms) || (n.self && staff),
    );
  });
  /** Bottom tab bar on phones: first 4 allowed pages (+ "More" opens the drawer). */
  tabs = computed(() =>
    this.nav()
      .filter((n) => n.path !== '/profile')
      .slice(0, 4),
  );
  private url = toSignal(
    inject(Router).events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => (e as NavigationEnd).urlAfterRedirects),
    ),
    { initialValue: location.pathname },
  );
  title = computed(() => NAV.find((n) => this.url().startsWith(n.path))?.label ?? '');
  initials = computed(() =>
    (this.auth.user()?.full_name ?? '?')
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase(),
  );
}
