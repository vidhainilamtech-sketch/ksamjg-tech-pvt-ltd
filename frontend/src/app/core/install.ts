import { Injectable, signal } from '@angular/core';

/** "Install app" support: the browser's install prompt, captured once and offered on a button. */
@Injectable({ providedIn: 'root' })
export class InstallApp {
  private prompt: any = (window as any).__ksamjgInstall ?? null;
  /** The browser allows installing right now (Chrome / Edge / Android; not once installed). */
  readonly available = signal(!!this.prompt);

  constructor() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.prompt = e;
      this.available.set(true);
    });
    window.addEventListener('appinstalled', () => {
      this.prompt = null;
      this.available.set(false);
    });
  }

  async install() {
    if (!this.prompt) return;
    this.prompt.prompt();
    await this.prompt.userChoice.catch(() => null);
    this.prompt = null;
    this.available.set(false);
  }
}
