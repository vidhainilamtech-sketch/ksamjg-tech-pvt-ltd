import { Component, effect, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Loader } from './core/auth';
import { ToastHost } from './shared/toast';
import { DocViewerHost } from './shared/doc-viewer';
import { InstallApp } from './core/install';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastHost, DocViewerHost],
  template: ` <router-outlet />
    <app-toast />
    <app-doc-viewer />
    @if (install.iosHelp()) {
      <div class="ios-help" (click)="install.iosHelp.set(false)">
        <div class="box" role="dialog" aria-label="Install app" (click)="$event.stopPropagation()">
          <button class="x" aria-label="Close" (click)="install.iosHelp.set(false)">✕</button>
          <b>📲 Install KSAMJG app</b>
          <ol>
            <li>Tap the <b style="display:inline">Share</b> button (⬆️) in Safari</li>
            <li>Choose <b style="display:inline">Add to Home Screen</b></li>
          </ol>
        </div>
      </div>
    }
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
  install = inject(InstallApp);
  /** Full-page "flying logo" overlay: only when a request takes longer than 250 ms (no flicker). */
  blocking = signal(false);
  private t: ReturnType<typeof setTimeout> | undefined;
  constructor() {
    // The small → on swipeable filter bars scrolls the bar when tapped.
    document.addEventListener('click', (e) => {
      const hint = (e.target as HTMLElement)?.closest?.('.swipe-hint');
      const bar = hint?.parentElement?.querySelector('.fscroll');
      bar?.scrollBy({ left: 200, behavior: 'smooth' });
    });
    effect(() => {
      const busy = this.loader.busy();
      clearTimeout(this.t);
      if (busy) this.t = setTimeout(() => this.blocking.set(true), 250);
      else this.blocking.set(false);
    });
  }
}
