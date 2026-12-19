import { Component, effect, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Loader } from './core/auth';
import { ToastHost } from './shared/toast';
import { DocViewerHost } from './shared/doc-viewer';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastHost, DocViewerHost],
  template: ` <router-outlet />
    <app-toast />
    <app-doc-viewer />
    @if (blocking()) {
      <div class="page-loader" role="status" aria-live="polite" aria-label="Loading">
        <div class="pl-fly">
          <img class="pl-logo" src="logo-transparent-192.png" alt="" width="84" height="84" />
        </div>
        <small>Loading…</small>
      </div>
    }`,
})
export class App {
  loader = inject(Loader);
  /** Full-page "flying logo" overlay: only when a request takes longer than 250 ms (no flicker). */
  blocking = signal(false);
  private t: ReturnType<typeof setTimeout> | undefined;
  constructor() {
    effect(() => {
      const busy = this.loader.busy();
      clearTimeout(this.t);
      if (busy) this.t = setTimeout(() => this.blocking.set(true), 250);
      else this.blocking.set(false);
    });
  }
}
