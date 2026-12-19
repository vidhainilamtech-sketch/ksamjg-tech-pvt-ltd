import {
  HttpBackend,
  HttpClient,
  HttpEventType,
  HttpInterceptorFn,
  HttpErrorResponse,
} from '@angular/common/http';
import { Toast } from '../shared/toast';
import { Injectable, computed, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, finalize, tap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { Perm, User } from './api';

const TOKEN = 'ksamjg_token';
const USER = 'ksamjg_user';

/** Saved session from an older app version (no permissions list) is discarded → user signs in again. */
function loadStoredUser(): User | null {
  try {
    const u = JSON.parse(localStorage.getItem(USER) || 'null');
    if (u && Array.isArray(u.permissions) && typeof u.is_super === 'boolean') return u;
  } catch {
    /* corrupt value */
  }
  localStorage.removeItem(USER);
  localStorage.removeItem(TOKEN);
  return null;
}

@Injectable({ providedIn: 'root' })
export class Auth {
  private http = inject(HttpClient);
  private router = inject(Router);
  readonly user = signal<User | null>(loadStoredUser());
  readonly loggedIn = computed(() => !!this.user());
  readonly isSuper = computed(() => !!this.user()?.is_super);
  /** View-only login (e.g. CEO): sees everything it is given, changes nothing. */
  readonly readOnly = computed(() => !!this.user()?.read_only && !this.user()?.is_super);

  constructor() {
    // Refresh role/permissions on every app load so changes made by Super Admin apply without re-login.
    // Uses HttpBackend (no interceptors): the auth interceptor injects Auth, which would be circular here.
    if (this.token) {
      new HttpClient(inject(HttpBackend))
        .get<User>(`${environment.apiUrl}/auth/me`, {
          headers: { Authorization: `Bearer ${this.token}` },
        })
        .subscribe({
          next: (u) => {
            localStorage.setItem(USER, JSON.stringify(u));
            this.user.set(u);
          },
          error: (e) => {
            if (e.status === 401) this.logout();
          },
        });
    }
  }

  get token() {
    return localStorage.getItem(TOKEN);
  }
  /** Temporary password replaced – unlock the rest of the app. */
  passwordChanged() {
    const u = this.user();
    if (!u) return;
    const nu = { ...u, must_change_password: false };
    localStorage.setItem(USER, JSON.stringify(nu));
    this.user.set(nu);
  }

  login(username: string, password: string) {
    const body = new URLSearchParams({ username, password });
    return this.http
      .post<{ access_token: string; user: User }>(
        `${environment.apiUrl}/auth/login`,
        body.toString(),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
      )
      .pipe(
        tap((r) => {
          localStorage.setItem(TOKEN, r.access_token);
          localStorage.setItem(USER, JSON.stringify(r.user));
          this.user.set(r.user);
        }),
      );
  }

  logout() {
    localStorage.removeItem(TOKEN);
    localStorage.removeItem(USER);
    this.user.set(null);
    this.router.navigate(['/login']);
  }

  /** True if Super Admin or the user's role grants ANY of the given permissions. */
  can(...perms: Perm[]): boolean {
    const u = this.user();
    return !!u && (u.is_super || perms.some((p) => (u.permissions ?? []).includes(p)));
  }
}

/** Counts in-flight HTTP requests to drive the global butterfly loader. */
@Injectable({ providedIn: 'root' })
export class Loader {
  private pending = signal(0);
  readonly busy = computed(() => this.pending() > 0);
  start() {
    this.pending.update((n) => n + 1);
  }
  stop() {
    this.pending.update((n) => Math.max(0, n - 1));
  }
}

/** 1) Login / token: attach the bearer token; an expired session sends the user back to the login page. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(Auth);
  const toast = inject(Toast);
  const t = auth.token;
  if (t) req = req.clone({ setHeaders: { Authorization: `Bearer ${t}` } });
  return next(req).pipe(
    catchError((e: HttpErrorResponse) => {
      if (e.status === 401 && !req.url.endsWith('/auth/login') && auth.loggedIn()) {
        toast.warn('Session expired', 'Please sign in again.');
        auth.logout();
      }
      return throwError(() => e);
    }),
  );
};

/** 2) Loading: every request in flight shows the butterfly loader. */
export const loadingInterceptor: HttpInterceptorFn = (req, next) => {
  const loader = inject(Loader);
  // background work never blocks the page: enquiry alerts, and backups (the daily one runs as the
  // app opens; the Backup page shows its own "Preparing…" state)
  if (req.url.endsWith('/enquiries/alerts') || req.url.includes('/backup/')) return next(req);
  loader.start();
  return next(req).pipe(finalize(() => loader.stop()));
};

/** 3) Errors + success messages: one place decides what pop-up the user sees. */
export const notifyInterceptor: HttpInterceptorFn = (req, next) => {
  const toast = inject(Toast);
  const write =
    ['POST', 'PUT', 'DELETE'].includes(req.method) &&
    !/\/auth\/|\/generate|\/documents\/|\/enquiries$/.test(req.url);
  return next(req).pipe(
    tap((ev) => {
      if (ev.type !== HttpEventType.Response) return;
      if (req.url.endsWith('/auth/login')) {
        const n = (ev.body as any)?.user?.full_name;
        toast.show(`Welcome${n ? ', ' + n : ''}!`, 'Signed in successfully.', 'ok');
        return;
      }
      if (req.url.endsWith('/auth/change-password')) {
        toast.show('Password updated', 'Use your new password next time.', 'ok');
        return;
      }
      if (!write) return;
      const body = req.body as any;
      if (req.method === 'DELETE') toast.deleted();
      else if (req.method === 'PUT' && (body?.is_active === false || body?.status === 'inactive'))
        toast.hidden(body?.name);
      else if (req.method === 'PUT' && body?.is_active === true && Object.keys(body).length <= 3)
        toast.shown(body?.name);
      else if (req.method === 'PUT' && body?.status === 'paid')
        toast.show('Marked as paid', 'Salary is now locked as paid.', 'ok');
      else toast.saved(req.method === 'POST' ? 'Saved' : 'Updated');
    }),
    catchError((e: HttpErrorResponse) => {
      if (e.status === 401) {
        if (req.url.endsWith('/auth/login')) toast.error('Wrong user ID or password.');
      } else if (e.status === 403) toast.warn('Not allowed', errMsg(e));
      else if (e.status === 429) toast.warn('Slow down', errMsg(e));
      else if (e.status === 0)
        toast.error('Cannot reach the server. Check your internet connection.');
      else if (e.status >= 500) toast.error('Please try again in a moment.');
      else if (write || e.status === 404) toast.warn('Please check', errMsg(e));
      return throwError(() => e);
    }),
  );
};

export const authGuard: CanActivateFn = () =>
  inject(Auth).loggedIn() ? true : inject(Router).createUrlTree(['/login']);

/** First login with a temporary password: only My Account is reachable until it is changed. */
export const pwGuard: CanActivateFn = (_r, state) =>
  !inject(Auth).user()?.must_change_password || state.url.startsWith('/profile')
    ? true
    : inject(Router).createUrlTree(['/profile']);

export const permGuard =
  (...perms: Perm[]): CanActivateFn =>
  () =>
    inject(Auth).can(...perms) ? true : inject(Router).createUrlTree(['/dashboard']);

export function errMsg(e: any): string {
  const d = e?.error?.detail;
  if (typeof d === 'string') return d;
  if (Array.isArray(d)) return d.map((x: any) => `${x.loc?.slice(-1)[0]}: ${x.msg}`).join(', ');
  return e?.status === 0 ? 'Cannot reach server' : 'Something went wrong';
}
