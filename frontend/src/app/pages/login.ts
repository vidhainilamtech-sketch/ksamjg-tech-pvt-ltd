import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth, errMsg } from '../core/auth';
import { InstallApp } from '../core/install';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink],
  template: ` <div class="login-bg">
    <form class="card login" (ngSubmit)="submit()">
      <img class="login-logo" src="logo-192.png" alt="KSAMJG logo" />
      <h1>KSAMJG TECHNOLOGIES<br /><small>PRIVATE LIMITED</small></h1>
      <p
        class="muted"
        style="text-align:center;font-size:.8rem;font-weight:600;margin:-.2rem 0 .6rem"
      >
        🔒 Staff login – for KSAMJG employees only
      </p>
      <label
        >Username<input name="u" [(ngModel)]="username" required autocomplete="username" autofocus
      /></label>
      <label
        >Password<input
          name="p"
          type="password"
          [(ngModel)]="password"
          required
          autocomplete="current-password"
      /></label>
      @if (error()) {
        <div class="alert err">{{ error() }}</div>
      }
      <button class="btn primary block" [disabled]="busy() || !username || !password">
        {{ busy() ? 'Signing in…' : 'Sign in' }}
      </button>
      <a routerLink="/" class="muted back">← Back to website</a>
      @if (app.available()) {
        <button type="button" class="btn sm install-app" (click)="app.install()">
          📲 Install app
        </button>
      }
      <p class="foot muted">
        <a class="dev-credit" href="https://vidhainilam.com" target="_blank" rel="noopener"
          >Website designed &amp; developed by
          <span class="vn-pair"
            ><img class="vn-grow" src="vidhainilam-mark.png" alt="" width="24" height="24" /><b
              class="vn-name"
              ><span class="v1">Vidhai</span><span class="v2">Nilam</span></b
            ></span
          ></a
        >
      </p>
    </form>
  </div>`,
})
export class Login {
  app = inject(InstallApp);
  private auth = inject(Auth);
  private router = inject(Router);
  username = '';
  password = '';
  busy = signal(false);
  error = signal('');

  submit() {
    this.busy.set(true);
    this.error.set('');
    this.auth.login(this.username.trim(), this.password).subscribe({
      next: () => this.router.navigate(['/dashboard']),
      error: (e) => {
        this.error.set(errMsg(e));
        this.busy.set(false);
      },
    });
  }
}
