import { Injectable, signal } from '@angular/core';

const ua = navigator.userAgent;
/** iPhone / iPad Safari: no install prompt — the user adds it from the Share menu. */
const isIos =
  /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
const standalone =
  window.matchMedia?.('(display-mode: standalone)').matches ||
  (navigator as any).standalone === true;

/** "Install app" support: the browser's install prompt, captured once and offered on a button. */
@Injectable({ providedIn: 'root' })
export class InstallApp {
  private prompt: any = (window as any).__ksamjgInstall ?? null;
  /** Install is possible now (Chrome / Edge / Android prompt, or iPhone steps; not once installed). */
  readonly available = signal(!standalone && (!!this.prompt || isIos));
  /** iPhone help popup is open. */
  readonly iosHelp = signal(false);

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
    if (!this.prompt) {
      if (isIos) this.iosHelp.set(true);
      return;
    }
    this.prompt.prompt();
    await this.prompt.userChoice.catch(() => null);
    this.prompt = null;
    this.available.set(false);
  }
}
